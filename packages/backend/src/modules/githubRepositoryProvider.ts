import {
  coreServices,
  createBackendModule,
  type LoggerService,
} from '@backstage/backend-plugin-api';
import {
  DefaultGithubCredentialsProvider,
  ScmIntegrations,
} from '@backstage/integration';
import {
  catalogProcessingExtensionPoint,
  type EntityProvider,
  type EntityProviderConnection,
} from '@backstage/plugin-catalog-node';
import {
  ANNOTATION_LOCATION,
  ANNOTATION_ORIGIN_LOCATION,
  ANNOTATION_SOURCE_LOCATION,
  type Entity,
} from '@backstage/catalog-model';
import { Octokit } from '@octokit/rest';

const providerName = 'github-repository-discovery';

type GithubRepository = {
  full_name: string;
  name: string;
  owner: { login: string };
  html_url: string;
  description: string | null;
  default_branch: string | null;
  archived: boolean;
  fork: boolean;
  private: boolean;
  language: string | null;
};

class GithubRepositoryProvider implements EntityProvider {
  private connection?: EntityProviderConnection;

  constructor(
    private readonly options: {
      octokit: Octokit;
      host: string;
      ownerEntityRef: string;
      logger: LoggerService;
    },
  ) {}

  getProviderName(): string {
    return providerName;
  }

  async connect(connection: EntityProviderConnection): Promise<void> {
    this.connection = connection;
  }

  async refresh(): Promise<void> {
    if (!this.connection) {
      throw new Error(
        'GitHub repository provider is not connected to the catalog',
      );
    }

    const repositories = await this.options.octokit.paginate(
      this.options.octokit.rest.repos.listForAuthenticatedUser,
      {
        affiliation: 'owner,collaborator,organization_member',
        per_page: 100,
        visibility: 'all',
      },
    );

    const entities: Array<{ entity: Entity; locationKey?: string }> = [];
    for (const repository of repositories as GithubRepository[]) {
      const catalogInfoLocation = await this.findCatalogInfo(repository);

      if (catalogInfoLocation) {
        entities.push({
          entity: catalogInfoLocation,
          locationKey: this.repositoryLocation(repository),
        });
      } else {
        entities.push({
          entity: this.createComponent(repository),
          locationKey: this.repositoryLocation(repository),
        });
      }
    }

    await this.connection.applyMutation({ type: 'full', entities });
    this.options.logger.info(
      `Discovered ${repositories.length} GitHub repositories for the catalog`,
    );
  }

  private async findCatalogInfo(
    repository: GithubRepository,
  ): Promise<Entity | undefined> {
    if (!repository.default_branch) {
      return undefined;
    }

    try {
      await this.options.octokit.rest.repos.getContent({
        owner: repository.owner.login,
        repo: repository.name,
        path: 'catalog-info.yaml',
        ref: repository.default_branch,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 404
      ) {
        return undefined;
      }
      throw error;
    }

    const entityName = this.entityName(repository, '-catalog');
    const repositoryLocation = this.repositoryLocation(repository);
    const target = `https://${this.options.host}/${
      repository.full_name
    }/blob/${encodeURIComponent(repository.default_branch)}/catalog-info.yaml`;

    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Location',
      metadata: {
        name: entityName,
        annotations: {
          [ANNOTATION_LOCATION]: repositoryLocation,
          [ANNOTATION_ORIGIN_LOCATION]: repositoryLocation,
        },
      },
      spec: {
        type: 'url',
        target,
      },
    };
  }

  private createComponent(repository: GithubRepository): Entity {
    const repositoryLocation = this.repositoryLocation(repository);
    const annotations: Record<string, string> = {
      'github.com/project-slug': repository.full_name,
      [ANNOTATION_LOCATION]: repositoryLocation,
      [ANNOTATION_ORIGIN_LOCATION]: repositoryLocation,
      [ANNOTATION_SOURCE_LOCATION]: repositoryLocation.slice('url:'.length),
    };

    if (repository.fork) {
      annotations['github.com/fork'] = 'true';
    }
    if (repository.archived) {
      annotations['github.com/archived'] = 'true';
    }
    if (repository.private) {
      annotations['github.com/private'] = 'true';
    }

    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Component',
      metadata: {
        name: this.entityName(repository),
        title: repository.full_name,
        ...(repository.description
          ? { description: repository.description }
          : {}),
        annotations,
        links: [{ url: repository.html_url, title: 'Repository' }],
        ...(repository.language
          ? {
              tags: [
                repository.language.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
              ],
            }
          : {}),
      },
      spec: {
        type: 'other',
        lifecycle: repository.archived ? 'deprecated' : 'experimental',
        owner: this.options.ownerEntityRef,
      },
    };
  }

  private entityName(repository: GithubRepository, suffix = ''): string {
    return `${repository.full_name}${suffix}`
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-');
  }

  private repositoryLocation(repository: GithubRepository): string {
    return `url:https://${this.options.host}/${repository.full_name}`;
  }
}

export default createBackendModule({
  pluginId: 'catalog',
  moduleId: 'github-repository-discovery',
  register(reg) {
    reg.registerInit({
      deps: {
        config: coreServices.rootConfig,
        logger: coreServices.logger,
        scheduler: coreServices.scheduler,
        catalog: catalogProcessingExtensionPoint,
      },
      async init({ config, logger, scheduler, catalog }) {
        const integrations = ScmIntegrations.fromConfig(config);
        const githubIntegration = integrations.github.byHost('github.com');
        if (!githubIntegration) {
          logger.warn(
            'GitHub repository discovery is disabled: no github.com integration is configured',
          );
          return;
        }

        const credentialsProvider =
          DefaultGithubCredentialsProvider.fromIntegrations(integrations);
        const credentials = await credentialsProvider.getCredentials({
          url: 'https://github.com/',
        });
        if (!credentials.token) {
          logger.warn(
            'GitHub repository discovery is disabled: configure GITHUB_TOKEN in integrations.github',
          );
          return;
        }

        const provider = new GithubRepositoryProvider({
          octokit: new Octokit({
            auth: credentials.token,
            baseUrl: githubIntegration.config.apiBaseUrl,
          }),
          host: githubIntegration.config.host,
          ownerEntityRef:
            config.getOptionalString(
              'catalog.providers.githubRepos.ownerEntityRef',
            ) ?? 'user:default/itsminar',
          logger,
        });
        catalog.addEntityProvider(provider);

        const refreshInterval =
          config.getOptionalNumber(
            'catalog.providers.githubRepos.refreshIntervalMinutes',
          ) ?? 10;
        if (!Number.isInteger(refreshInterval) || refreshInterval < 1) {
          throw new Error(
            'catalog.providers.githubRepos.refreshIntervalMinutes must be a positive integer',
          );
        }

        const taskRunner = scheduler.createScheduledTaskRunner({
          frequency: { minutes: refreshInterval },
          timeout: { minutes: 5 },
          initialDelay: { seconds: 15 },
        });
        await taskRunner.run({
          id: providerName,
          fn: async () => {
            try {
              await provider.refresh();
            } catch (error) {
              logger.error(
                'Failed to refresh GitHub repository discovery',
                error instanceof Error ? error : new Error(String(error)),
              );
              throw error;
            }
          },
        });
      },
    });
  },
});
