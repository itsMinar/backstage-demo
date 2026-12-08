import { GithubAuth, GitlabAuth } from '@backstage/core-app-api';
import { SignInPage } from '@backstage/core-components';
import {
  ApiBlueprint,
  bitbucketAuthApiRef,
  coreApis,
  createFrontendModule,
  githubAuthApiRef,
  gitlabAuthApiRef,
  microsoftAuthApiRef,
} from '@backstage/frontend-plugin-api';
import { ScmAuth, scmAuthApiRef } from '@backstage/integration-react';
import { SignInPageBlueprint } from '@backstage/plugin-app-react';

// The built-in GitHub auth only requests `read:user`. Catalog import and the
// GitHub plugins act as the signed-in user and need `repo` (for example to
// open the catalog-info.yaml pull request), so request it at sign-in.
const githubAuth = ApiBlueprint.make({
  name: 'github-auth',
  params: defineParams =>
    defineParams({
      api: githubAuthApiRef,
      deps: {
        discoveryApi: coreApis.discovery,
        oauthRequestApi: coreApis.internal.oauthRequest,
        configApi: coreApis.config,
      },
      factory: ({ discoveryApi, oauthRequestApi, configApi }) =>
        GithubAuth.create({
          configApi,
          discoveryApi,
          oauthRequestApi,
          defaultScopes: ['read:user', 'repo', 'read:org'],
          environment: configApi.getOptionalString('auth.environment'),
        }),
    }),
});

// The built-in GitLab auth only requests `read_user`. Catalog import and the
// Scaffolder act as the signed-in user, and ScmAuth asks for these exact scopes
// (including `api` for opening merge requests), so request them at sign-in.
const gitlabAuth = ApiBlueprint.make({
  name: 'gitlab-auth',
  params: defineParams =>
    defineParams({
      api: gitlabAuthApiRef,
      deps: {
        discoveryApi: coreApis.discovery,
        oauthRequestApi: coreApis.internal.oauthRequest,
        configApi: coreApis.config,
      },
      factory: ({ discoveryApi, oauthRequestApi, configApi }) =>
        GitlabAuth.create({
          configApi,
          discoveryApi,
          oauthRequestApi,
          defaultScopes: [
            'read_user',
            'read_api',
            'read_repository',
            'write_repository',
            'api',
          ],
          environment: configApi.getOptionalString('auth.environment'),
        }),
    }),
});

const signInPage = SignInPageBlueprint.make({
  params: {
    loader: async () => props =>
      (
        <SignInPage
          {...props}
          providers={[
            'guest',
            {
              id: 'github-auth-provider',
              title: 'GitHub',
              message: 'Sign in using GitHub',
              apiRef: githubAuthApiRef,
            },
            {
              id: 'gitlab-auth-provider',
              title: 'GitLab',
              message: 'Sign in using GitLab',
              apiRef: gitlabAuthApiRef,
            },
          ]}
        />
      ),
  },
});

// The default ScmAuth only handles github.com and gitlab.com. This registers the
// GitHub and GitLab auth providers for every host in `integrations.github` and
// `integrations.gitlab` as well, which is required for GitHub Enterprise and
// self-hosted GitLab.
const scmAuth = ApiBlueprint.make({
  name: 'scm-auth',
  params: defineParams =>
    defineParams({
      api: scmAuthApiRef,
      deps: {
        config: coreApis.config,
        github: githubAuthApiRef,
        gitlab: gitlabAuthApiRef,
        azure: microsoftAuthApiRef,
        bitbucket: bitbucketAuthApiRef,
      },
      factory: ({ config, github, gitlab, azure, bitbucket }) => {
        const hostsOf = (key: string, defaultHost: string) =>
          (config.getOptionalConfigArray(key) ?? [])
            .map(integration => integration.getString('host'))
            .filter(host => host !== defaultHost);

        return ScmAuth.merge(
          ScmAuth.forGithub(github),
          ...hostsOf('integrations.github', 'github.com').map(host =>
            ScmAuth.forGithub(github, { host }),
          ),
          ScmAuth.forGitlab(gitlab),
          ...hostsOf('integrations.gitlab', 'gitlab.com').map(host =>
            ScmAuth.forGitlab(gitlab, { host }),
          ),
          ScmAuth.forAzure(azure),
          ScmAuth.forBitbucket(bitbucket),
        );
      },
    }),
});

export const authModule = createFrontendModule({
  pluginId: 'app',
  extensions: [githubAuth, gitlabAuth, scmAuth, signInPage],
});
