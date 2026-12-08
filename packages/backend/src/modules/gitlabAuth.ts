import { createBackendModule } from '@backstage/backend-plugin-api';
import { gitlabSignInResolvers } from '@backstage/plugin-auth-backend-module-gitlab-provider';
import {
  PassportOAuthAuthenticatorHelper,
  authProvidersExtensionPoint,
  commonSignInResolvers,
  createOAuthAuthenticator,
  createOAuthProviderFactory,
  type PassportOAuthDoneCallback,
  type PassportOAuthResult,
  type PassportProfile,
} from '@backstage/plugin-auth-node';
import { Strategy as GitlabStrategy } from 'passport-gitlab2';

/**
 * Same as the stock GitLab auth provider, plus optional HTTP Basic credentials
 * (`basicAuth.username` / `basicAuth.password` in the provider config) sent
 * with the OAuth token request. This is needed when a reverse proxy in front
 * of GitLab protects `/oauth/` with its own Basic auth.
 *
 * The profile request is not affected: it sets its own bearer Authorization
 * header, which takes precedence over the custom header.
 */
const gitlabAuthenticator = createOAuthAuthenticator({
  defaultProfileTransform:
    PassportOAuthAuthenticatorHelper.defaultProfileTransform,
  scopes: {
    required: ['read_user'],
  },
  initialize({ callbackUrl, config }) {
    const clientId = config.getString('clientId');
    const clientSecret = config.getString('clientSecret');
    const baseUrl =
      config.getOptionalString('audience') || 'https://gitlab.com';

    const username = config.getOptionalString('basicAuth.username');
    const password = config.getOptionalString('basicAuth.password');
    const customHeaders =
      username && password
        ? {
            Authorization: `Basic ${Buffer.from(
              `${username}:${password}`,
            ).toString('base64')}`,
          }
        : undefined;

    return PassportOAuthAuthenticatorHelper.from(
      new GitlabStrategy(
        {
          clientID: clientId,
          clientSecret,
          callbackURL: callbackUrl,
          baseURL: baseUrl,
          authorizationURL: `${baseUrl}/oauth/authorize`,
          tokenURL: `${baseUrl}/oauth/token`,
          profileURL: `${baseUrl}/api/v4/user`,
          customHeaders,
        },
        (
          accessToken: string,
          refreshToken: string,
          params: PassportOAuthResult['params'],
          fullProfile: PassportProfile,
          done: PassportOAuthDoneCallback,
        ) => {
          done(
            undefined,
            { fullProfile, params, accessToken },
            { refreshToken },
          );
        },
      ),
    );
  },
  async start(input, helper) {
    return helper.start(input, {
      accessType: 'offline',
      prompt: 'consent',
    });
  },
  async authenticate(input, helper) {
    return helper.authenticate(input);
  },
  async refresh(input, helper) {
    return helper.refresh(input);
  },
});

export default createBackendModule({
  pluginId: 'auth',
  moduleId: 'gitlab-provider-basic-auth',
  register(reg) {
    reg.registerInit({
      deps: { providers: authProvidersExtensionPoint },
      async init({ providers }) {
        providers.registerProvider({
          providerId: 'gitlab',
          factory: createOAuthProviderFactory({
            authenticator: gitlabAuthenticator,
            signInResolverFactories: {
              ...gitlabSignInResolvers,
              ...commonSignInResolvers,
            },
          }),
        });
      },
    });
  },
});
