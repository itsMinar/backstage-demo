import {
  ApiBlueprint,
  bitbucketAuthApiRef,
  configApiRef,
  createFrontendModule,
  githubAuthApiRef,
  gitlabAuthApiRef,
  microsoftAuthApiRef,
} from '@backstage/frontend-plugin-api';
import { ScmAuth, scmAuthApiRef } from '@backstage/integration-react';
import { SignInPage } from '@backstage/core-components';
import { SignInPageBlueprint } from '@backstage/plugin-app-react';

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
// for GitHub Enterprise and for the mock GitHub server.
const scmAuth = ApiBlueprint.make({
  name: 'scm-auth',
  params: defineParams =>
    defineParams({
      api: scmAuthApiRef,
      deps: {
        config: configApiRef,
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
  extensions: [scmAuth, signInPage],
});
