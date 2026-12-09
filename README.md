# Backstage

This Backstage app includes a local demo catalog, homepage, search, Scaffolder,
TechDocs, notifications, and the standard plugin pages.

## Run locally

```sh
yarn install
yarn start
```

Open `http://localhost:3000` and sign in as a Guest user, or with GitHub once it
is configured (see [Using GitHub](#using-github)).

The local demo includes:

- Example catalog entities and a gRPC API.
- Search results sourced from the example catalog.
- A **Local Node.js Starter** Scaffolder template that does not require GitHub
  credentials. Generated files are kept in the Scaffolder task workspace.
- TechDocs for the `example-website` component, generated locally with MkDocs.
  Install it once with
  `uv tool install --from mkdocs mkdocs --with mkdocs-techdocs-core` (or
  `pip install mkdocs mkdocs-techdocs-core`) and make sure `mkdocs` is on the
  `PATH` of the backend process. Set `techdocs.generator.runIn: 'docker'` to
  use Docker instead.
- Homepage visit tracking stored in local browser settings.
- A random programming joke loaded from JokeAPI; the card displays a retry
  option if the service is unreachable.
- A Jira dashboard with a homepage view of open issues across projects and an
  entity tab for components annotated with a Jira project key.
- An **Amazon ECS** tab for `example-website` backed by a local mock AWS API.

## Access control and teams

The permission backend uses the RBAC plugin instead of the previous allow-all
policy. `user:default/itsMinar` is the configured superuser and RBAC
administrator. All signed-in users get the read-only Viewer baseline; members
of `group:default/developers` additionally get catalog-create and Scaffolder
task permissions, as defined in [`rbac-policies.csv`](./rbac-policies.csv).

Open **RBAC** in the sidebar to inspect roles, permissions, and access
decisions. CSV-defined roles are configuration-managed; edit the CSV and
restart to change their permissions. RBAC UI changes are stored in the local
file-backed SQLite databases under `.backstage/` (git-ignored).

Open **Team Management** in the sidebar to create teams and change membership.
Only `user:default/itsMinar` can make changes. The page updates
[`examples/teams.json`](./examples/teams.json), and the catalog provider
refreshes User and Group entities immediately. The built-in `guests` and
`developers` teams cannot be deleted. Add users to `developers` to grant the
Developer role; other teams can be used as owners and for future role bindings.

## Jira dashboard

The local demo uses a Jira mock API, so no Jira account or credentials are
needed. Start the mock services and Backstage together:

```sh
yarn start:mock
```

Open **Home** to see up to 100 issues assigned to the signed-in Backstage user,
across projects and statuses. Search and paging are enabled. The
`example-website` catalog entity also has a **Jira Dashboard** tab linked to the
mock `WEB` project. The mock API listens on `http://localhost:7010`.

To connect a real Jira Cloud site instead, set these in `.env` and restart with
`source .env && yarn start`:

```sh
export JIRA_BASE_URL=https://your-site.atlassian.net/rest/api/3/
export JIRA_TOKEN="Basic <base64 of your Atlassian email:API token>"
```

The token is sent by the backend only. Create an Atlassian API token with Jira
issue read access. The dashboard lists issues visible to that token; the
home-page query narrows them to issues assigned to the current Backstage user
across projects and statuses. To map that user in Jira Cloud, add their Jira email to the
Backstage User entity's `spec.profile.email`. To show a Jira Dashboard tab on
another catalog entity, add `jira.com/project-key: <PROJECT_KEY>` to its
annotations.

## Using GitHub

GitHub is wired in for sign-in, the catalog, the Scaffolder, and the **GitHub
Actions** and **GitHub Issues** entity tabs
(`@backstage-community/plugin-github-actions` and `-github-issues`). Nothing
works until you provide your own credentials:

1. **Create an OAuth App** (GitHub → Settings → Developer settings → OAuth Apps
   → New OAuth App):
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL:
     `http://localhost:7007/api/auth/github/handler/frame`
   - Copy the **Client ID** and generate a **Client secret**.
2. **Create a personal access token** (Settings → Developer settings → Personal
   access tokens) with the `repo` scope (add `workflow` to let the Scaffolder
   publish workflow files). It is used by the catalog and the Scaffolder.
3. **Export the credentials** in the shell that runs the app. The easiest way is
   to copy [`.env.example`](./.env.example) (it lists every variable for GitHub,
   GitLab, Kubernetes, AWS and production), fill it in, and load it:

   ```sh
   cp .env.example .env   # then edit .env
   source .env && yarn start
   ```

   `.env` is git-ignored. Or put the same values in `app-config.local.yaml`
   (also git-ignored) instead of environment variables.

4. **Sign in with GitHub** on the starting page. Sign-in uses the
   `usernameMatchingUserEntityName` resolver: your GitHub username must match
   the name of a `User` entity. `itsMinar` is defined in
   `examples/teams.json`; add one user record per person who should be able to
   sign in.
   Signing in requests the `repo` and `read:org` scopes, because **Register
   Existing Component** and the GitHub tabs act as the signed-in user (for
   example to open the `catalog-info.yaml` pull request). If you signed in
   before this was added, sign out and sign in again.
5. **Repository discovery:** the backend lists all repositories visible to
   `GITHUB_TOKEN` (owner, collaborator and organization-member access), including
   private repositories, forks and archived repositories. It refreshes every
   10 minutes. Repositories with a `catalog-info.yaml` are imported through that
   descriptor; repositories without one get a generated Component with a
   `github.com/project-slug` annotation. The generated Component owner defaults
   to `user:default/itsminar`; change `catalog.providers.githubRepos.ownerEntityRef`
   in `app-config.yaml` if you want another owner.
6. **Connect repositories manually if needed.** Register a component from GitHub
   (**Register Existing Component**, or a `catalog.locations` `url` entry).
   Components registered from a GitHub URL get a source location automatically.
   For components defined elsewhere, such as `examples/entities.yaml`, add:

   ```yaml
   metadata:
     annotations:
       github.com/project-slug: <owner>/<repo>
       backstage.io/source-location: url:https://github.com/<owner>/<repo>/tree/main/
   ```

   The **GitHub Actions** and **GitHub Issues** tabs then appear on that
   component. Signing in with GitHub also authorizes them.

7. **Scaffolder:** the **Example Node.js Template** publishes to GitHub with
   `GITHUB_TOKEN`. Its repository picker allows `github.com` only (see
   `allowedHosts` in `examples/template/template.yaml`).

For **GitHub Enterprise**, add an `integrations.github` entry with `host` and
`apiBaseUrl`, and set `enterpriseInstanceUrl` under
`auth.providers.github.development` (templates for both are commented in
`app-config.yaml`). The `scm-auth` override in `packages/app/src/modules/auth`
registers GitHub and GitLab auth for every host in `integrations.github` and
`integrations.gitlab`.

The sign-in page itself is defined in `packages/app/src/modules/auth`; remove
a provider from its `providers` list to hide it.

## Using GitLab

GitLab is configured for the self-hosted instance `gitlab.khansoft.com.bd`:
sign-in, **Register Existing Component**, and the Scaffolder's `publish:gitlab`
and `publish:gitlab:merge-request` actions. There is no GitLab entity-page tab:
the community GitLab plugin does not support this app's frontend system.

1. **Create an OAuth application** on GitLab (User Settings → Applications, or
   Admin → Applications):
   - Redirect URI: `http://localhost:7007/api/auth/gitlab/handler/frame`
   - Confidential: yes
   - Scopes: `read_user`, `read_api`, `read_repository`, `write_repository`,
     `api`
   - Copy the **Application ID** and **Secret**.
2. **Create a personal access token** (User Settings → Access tokens) with the
   `api` scope. It is used by the catalog and the Scaffolder.
3. **Export the credentials** next to the GitHub ones and restart:

   ```sh
   export AUTH_GITLAB_CLIENT_ID=<application id>
   export AUTH_GITLAB_CLIENT_SECRET=<secret>
   export GITLAB_TOKEN=<personal access token>
   export GITLAB_BASIC_AUTH_USER=<nginx gate user>
   export GITLAB_BASIC_AUTH_PASSWORD=<nginx gate password>
   ```

4. **Sign in with GitLab** on the starting page. The resolver matches your
   GitLab username to a `User` entity name; `minar` is defined in
   `examples/teams.json`. Signing in requests the scopes above, because catalog
   import and the Scaffolder act as the signed-in user.
5. **Connect projects to components.** Register a project from its URL
   (**Register Existing Component**, for example
   `https://gitlab.khansoft.com.bd/minar/<project>`), or add a `catalog.locations`
   `url` entry. Catalog import opens a merge request that adds
   `catalog-info.yaml`.

A self-hosted GitLab needs `apiBaseUrl` and `baseUrl` in
`integrations.gitlab` (already set). To use another instance, change the host in
`integrations.gitlab` and `auth.providers.gitlab.development.audience`.

**nginx Basic-auth gate on `/oauth/`.** `gitlab.khansoft.com.bd` protects every
`/oauth/` URL with HTTP Basic auth (realm "Khansoft GitLab"), while `/api/` is
open. Without handling it, GitLab sign-in fails after you approve the login with
`Authentication failed, Failed to obtain access token`, because the backend's
token request gets nginx's 401. This app handles it in two parts:

- The browser asks for the gate login once when the sign-in popup opens
  `/oauth/authorize`. Enter the same credentials.
- The backend sends `GITLAB_BASIC_AUTH_USER` / `GITLAB_BASIC_AUTH_PASSWORD` on
  the token request. This is why GitLab uses the local provider in
  `packages/backend/src/modules/gitlabAuth.ts` (a copy of the stock provider with
  that header) instead of `@backstage/plugin-auth-backend-module-gitlab-provider`.

Leave both variables empty if your GitLab has no such gate. If GitLab itself
answers `invalid_client`, nginx is forwarding the gate's `Authorization` header
to GitLab; have the admin add `proxy_set_header Authorization "";` to the
`/oauth/token` location, or exempt `/oauth/token` and `/oauth/userinfo` from
`auth_basic` and drop the two variables.

## Mock Kubernetes and AWS

Kubernetes and the Amazon ECS tab are preconfigured against local mock APIs in
[`mock/`](./mock), so both features work without a cluster or AWS account:

```sh
# start both mock APIs (:7008 Kubernetes, :7009 AWS ECS)
yarn mock

# start the mocks and `yarn start` together, pointing the backend's AWS SDK
# at the mock with AWS_ENDPOINT_URL and dummy credentials
yarn start:mock
```

- **Kubernetes:** the `mock-cluster` cluster serves a deployment, pods, a
  service, an HPA and an ingress for the `example-website` component. Open its
  **Kubernetes** tab. Components are linked to workloads with the
  `backstage.io/kubernetes-id` annotation. The Kubernetes plugin itself
  (`@backstage/plugin-kubernetes` and its backend) was already installed.
- **Amazon ECS:** the mock serves a Fargate cluster (`mock-cluster`) with one
  service (`example-website-service`) and two running tasks for the
  `example-website` component. Open its **Amazon ECS** tab. Components are
  linked to services with the `aws.amazon.com/amazon-ecs-service-arn`
  annotation (see `examples/entities.yaml`). The tab comes from
  `@aws/amazon-ecs-plugin-for-backstage` (plus its backend), which is still a
  legacy-system plugin and is bridged into the new frontend system by
  `packages/app/src/modules/amazon-ecs`.

### Switching to a real cluster or AWS account

- **Kubernetes:** set `K8S_API_URL`, `K8S_SERVICE_ACCOUNT_TOKEN` and optionally
  `K8S_CLUSTER_NAME` before starting the backend. Set `skipTLSVerify: true` on
  the cluster in `app-config.yaml` only if the cluster uses a self-signed
  certificate. Annotate real components with `backstage.io/kubernetes-id` (and
  optionally `backstage.io/kubernetes-namespace`), then stop using the mock
  server.
- **AWS:** skip `start:mock` (or unset `AWS_ENDPOINT_URL`), set
  `AWS_ACCOUNT_ID` and real credentials — either `AWS_ACCESS_KEY_ID` /
  `AWS_SECRET_ACCESS_KEY`, or replace the static keys in the `aws.accounts`
  section of `app-config.yaml` with an IAM role via `roleName` — and annotate
  components with their ECS service ARN, or with
  `aws.amazon.com/amazon-ecs-service-tags` for tag-based discovery.

The **Local Node.js Starter** template needs no credentials.
