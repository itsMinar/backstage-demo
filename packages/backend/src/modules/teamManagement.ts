import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import {
  ANNOTATION_LOCATION,
  ANNOTATION_ORIGIN_LOCATION,
  stringifyEntityRef,
  type Entity,
} from '@backstage/catalog-model';
import { InputError, NotAllowedError, NotFoundError } from '@backstage/errors';
import {
  catalogProcessingExtensionPoint,
  type DeferredEntity,
  type EntityProvider,
  type EntityProviderConnection,
} from '@backstage/plugin-catalog-node';
import express from 'express';
import Router from 'express-promise-router';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

type ManagedUser = {
  name: string;
  namespace: string;
  displayName: string;
  email?: string;
};

type ManagedTeam = {
  name: string;
  description: string;
  members: string[];
};

type TeamData = {
  users: ManagedUser[];
  teams: ManagedTeam[];
};

const providerName = 'team-management-store';
const validName = /^[a-z0-9][a-z0-9-]*$/;
const builtInTeams = new Set(['guests', 'developers']);

class TeamStore implements EntityProvider {
  private connection?: EntityProviderConnection;
  private readonly locationRef: string;

  constructor(
    private readonly filePath: string,
    private readonly adminUsers: string[],
  ) {
    this.locationRef = `url:${pathToFileURL(filePath).href}`;
  }

  getProviderName(): string {
    return providerName;
  }

  async connect(connection: EntityProviderConnection): Promise<void> {
    this.connection = connection;
    await this.refresh();
  }

  async refresh(): Promise<void> {
    if (!this.connection) {
      throw new Error('Team catalog provider is not connected');
    }

    await this.connection.applyMutation({
      type: 'full',
      entities: this.toEntities(await this.read()),
    });
  }

  async list(): Promise<TeamData> {
    return this.read();
  }

  async create(input: {
    name: unknown;
    description: unknown;
  }): Promise<TeamData> {
    const data = await this.read();
    const name = this.validateName(input.name);
    if (data.teams.some(team => team.name === name)) {
      throw new InputError(`Team '${name}' already exists`);
    }

    data.teams.push({
      name,
      description: this.validateDescription(input.description),
      members: [],
    });
    await this.saveAndRefresh(data);
    return data;
  }

  async update(
    name: string,
    input: { description: unknown; members: unknown },
  ): Promise<TeamData> {
    const data = await this.read();
    const team = data.teams.find(item => item.name === name);
    if (!team) {
      throw new NotFoundError(`Team '${name}' does not exist`);
    }
    if (!Array.isArray(input.members)) {
      throw new InputError(
        'Team members must be an array of User entity references',
      );
    }

    const availableUsers = new Set(
      data.users.map(user =>
        stringifyEntityRef({
          kind: 'User',
          namespace: user.namespace,
          name: user.name,
        }),
      ),
    );
    const members = [
      ...new Set(
        input.members.map(member => {
          if (typeof member !== 'string') {
            throw new InputError('Team member references must be strings');
          }
          return member.trim().toLowerCase();
        }),
      ),
    ];
    for (const member of members) {
      if (!availableUsers.has(member)) {
        throw new InputError(`Unknown catalog user '${member}'`);
      }
    }

    team.description = this.validateDescription(input.description);
    team.members = members;
    await this.saveAndRefresh(data);
    return data;
  }

  async delete(name: string): Promise<TeamData> {
    if (builtInTeams.has(name)) {
      throw new InputError(`The built-in '${name}' team cannot be deleted`);
    }
    const data = await this.read();
    const nextTeams = data.teams.filter(team => team.name !== name);
    if (nextTeams.length === data.teams.length) {
      throw new NotFoundError(`Team '${name}' does not exist`);
    }
    data.teams = nextTeams;
    await this.saveAndRefresh(data);
    return data;
  }

  isAdmin(userEntityRef: string): boolean {
    return this.adminUsers.includes(userEntityRef.toLowerCase());
  }

  private validateName(value: unknown): string {
    if (typeof value !== 'string') {
      throw new InputError('Team name is required');
    }
    const name = value.trim().toLowerCase();
    if (!validName.test(name)) {
      throw new InputError(
        'Team names must start with a lowercase letter or number and contain only lowercase letters, numbers, and hyphens',
      );
    }
    return name;
  }

  private validateDescription(value: unknown): string {
    if (typeof value !== 'string') {
      throw new InputError('Team description must be a string');
    }
    const description = value.trim();
    if (description.length > 300) {
      throw new InputError('Team descriptions must be 300 characters or fewer');
    }
    return description;
  }

  private async read(): Promise<TeamData> {
    const contents = await readFile(this.filePath, 'utf8');
    const data: unknown = JSON.parse(contents);
    if (
      typeof data !== 'object' ||
      data === null ||
      !('users' in data) ||
      !Array.isArray(data.users) ||
      !('teams' in data) ||
      !Array.isArray(data.teams)
    ) {
      throw new Error(`Invalid team data file: ${this.filePath}`);
    }
    return data as TeamData;
  }

  private async saveAndRefresh(data: TeamData): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
    await rename(temporaryPath, this.filePath);
    await this.refresh();
  }

  private toEntities(data: TeamData): DeferredEntity[] {
    const annotations = {
      [ANNOTATION_LOCATION]: this.locationRef,
      [ANNOTATION_ORIGIN_LOCATION]: this.locationRef,
    };
    const teamRefs = new Map(
      data.teams.map(team => [team.name, `group:default/${team.name}`]),
    );

    const users: Entity[] = data.users.map(user => {
      const userRef = stringifyEntityRef({
        kind: 'User',
        namespace: user.namespace,
        name: user.name,
      });
      return {
        apiVersion: 'backstage.io/v1alpha1',
        kind: 'User',
        metadata: {
          name: user.name,
          namespace: user.namespace,
          annotations: { ...annotations },
        },
        spec: {
          profile: {
            displayName: user.displayName,
            ...(user.email ? { email: user.email } : {}),
          },
          memberOf: data.teams
            .filter(team =>
              team.members.some(member => member.toLowerCase() === userRef),
            )
            .map(team => teamRefs.get(team.name)!),
        },
      };
    });

    const groups: Entity[] = data.teams.map(team => ({
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Group',
      metadata: {
        name: team.name,
        namespace: 'default',
        description: team.description,
        annotations: { ...annotations },
      },
      spec: {
        type: 'team',
        children: [],
      },
    }));

    return [...users, ...groups].map(entity => ({
      entity,
      locationKey: this.locationRef,
    }));
  }
}

export default createBackendModule({
  pluginId: 'catalog',
  moduleId: 'team-management',
  register(reg) {
    reg.registerInit({
      deps: {
        catalog: catalogProcessingExtensionPoint,
        config: coreServices.rootConfig,
        httpAuth: coreServices.httpAuth,
        httpRouter: coreServices.httpRouter,
      },
      async init({ catalog, config, httpAuth, httpRouter }) {
        const admins =
          config
            .getOptionalConfigArray('permission.rbac.admin.users')
            ?.map(admin => admin.getString('name').toLowerCase()) ?? [];
        const configuredFilePath =
          config.getOptionalString('teamManagement.storePath') ??
          '../../examples/teams.json';
        const store = new TeamStore(
          resolve(process.cwd(), configuredFilePath),
          admins,
        );
        catalog.addEntityProvider(store);

        const router = Router();
        router.use(express.json({ limit: '1mb' }));

        const requireTeamAdmin = async (
          request: Parameters<typeof httpAuth.credentials>[0],
        ) => {
          const credentials = await httpAuth.credentials(request, {
            allow: ['user'],
          });
          if (
            credentials.principal.type !== 'user' ||
            !store.isAdmin(credentials.principal.userEntityRef)
          ) {
            throw new NotAllowedError(
              'Only configured team administrators can manage teams',
            );
          }
        };

        router.get('/teams', async (request, response) => {
          await requireTeamAdmin(request);
          response.json(await store.list());
        });
        router.post('/teams', async (request, response) => {
          await requireTeamAdmin(request);
          response.status(201).json(
            await store.create({
              name: request.body?.name,
              description: request.body?.description ?? '',
            }),
          );
        });
        router.put('/teams/:name', async (request, response) => {
          await requireTeamAdmin(request);
          response.json(
            await store.update(request.params.name, {
              description: request.body?.description ?? '',
              members: request.body?.members,
            }),
          );
        });
        router.delete('/teams/:name', async (request, response) => {
          await requireTeamAdmin(request);
          response.json(await store.delete(request.params.name));
        });

        httpRouter.use(router);
      },
    });
  },
});
