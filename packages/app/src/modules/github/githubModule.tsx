import { GithubAuth } from '@backstage/core-app-api';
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
          ]}
        />
      ),
  },
});

// The default ScmAuth only handles github.com. This registers the GitHub auth
// provider for every host in `integrations.github` as well, which is required
// for GitHub Enterprise hosts.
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
        const githubHosts = (
          config.getOptionalConfigArray('integrations.github') ?? []
        )
          .map(integration => integration.getString('host'))
          .filter(host => host !== 'github.com');

        return ScmAuth.merge(
          ScmAuth.forGithub(github),
          ...githubHosts.map(host => ScmAuth.forGithub(github, { host })),
          ScmAuth.forGitlab(gitlab),
          ScmAuth.forAzure(azure),
          ScmAuth.forBitbucket(bitbucket),
        );
      },
    }),
});

export const githubModule = createFrontendModule({
  pluginId: 'app',
  extensions: [githubAuth, scmAuth, signInPage],
});
