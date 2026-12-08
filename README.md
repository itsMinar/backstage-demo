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
3. **Export the credentials** in the shell that runs the app:

   ```sh
   export AUTH_GITHUB_CLIENT_ID=<client id>
   export AUTH_GITHUB_CLIENT_SECRET=<client secret>
   export GITHUB_TOKEN=<personal access token>
   yarn start
   ```

   Or put the same values in `app-config.local.yaml` (git-ignored) instead of
   environment variables.

4. **Sign in with GitHub** on the starting page. Sign-in uses the
   `usernameMatchingUserEntityName` resolver: your GitHub username must match
   the name of a `User` entity. `ranimbhai` is defined in
   `examples/org.yaml`; add one entry per person who should be able to sign in.
   Signing in requests the `repo` and `read:org` scopes, because **Register
   Existing Component** and the GitHub tabs act as the signed-in user (for
   example to open the `catalog-info.yaml` pull request). If you signed in
   before this was added, sign out and sign in again.
5. **Connect repositories to components.** Register a component from GitHub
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

6. **Scaffolder:** the **Example Node.js Template** publishes to GitHub with
   `GITHUB_TOKEN`. Its repository picker allows `github.com` only (see
   `allowedHosts` in `examples/template/template.yaml`).

For **GitHub Enterprise**, add an `integrations.github` entry with `host` and
`apiBaseUrl`, and set `enterpriseInstanceUrl` under
`auth.providers.github.development` (templates for both are commented in
`app-config.yaml`). The `scm-auth` override in `packages/app/src/modules/github`
registers GitHub auth for every host in `integrations.github`.

The sign-in page itself is defined in `packages/app/src/modules/github`; remove
the GitHub entry from its `providers` list to go back to Guest only.

## Mock Kubernetes

Kubernetes is preconfigured against a local mock API in [`mock/`](./mock), so
the feature works without a cluster:

```sh
yarn mock         # start only the mock Kubernetes API (:7008)
yarn start:mock   # start the mock API and `yarn start` together
```

- **Kubernetes:** the `mock-cluster` cluster serves a deployment, pods, a
  service, an HPA and an ingress for the `example-website` component. Open its
  **Kubernetes** tab. Components are linked to workloads with the
  `backstage.io/kubernetes-id` annotation. The Kubernetes plugin itself
  (`@backstage/plugin-kubernetes` and its backend) was already installed.

### Switching to a real cluster

- **Kubernetes:** set `K8S_API_URL`, `K8S_SERVICE_ACCOUNT_TOKEN` and optionally
  `K8S_CLUSTER_NAME` before starting the backend. Set `skipTLSVerify: true` on
  the cluster in `app-config.yaml` only if the cluster uses a self-signed
  certificate. Annotate real components with `backstage.io/kubernetes-id` (and
  optionally `backstage.io/kubernetes-namespace`), then stop using the mock
  server.

The **Local Node.js Starter** template needs no credentials.
