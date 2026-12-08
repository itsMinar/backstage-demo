# Backstage

This Backstage app includes a local demo catalog, homepage, search, Scaffolder,
TechDocs, notifications, and the standard plugin pages.

## Run locally

```sh
yarn install
yarn start
```

Open `http://localhost:3000` and sign in as a Guest user.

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

## Mock GitHub and Kubernetes

GitHub and Kubernetes are preconfigured against local mock servers in
[`mock/`](./mock), so those features work without credentials:

```sh
yarn mock         # start only the mock servers (GitHub :7009, Kubernetes :7008)
yarn start:mock   # start the mock servers and `yarn start` together
```

- **GitHub:** the `localhost` integration (API at `localhost:7009`) serves the
  `acme/mock-service` and `acme/example-website` repositories. The catalog
  imports `mock-service` from its `catalog-info.yaml` through the regular GitHub
  URL reader. The integration is named `localhost` without a port because the
  GitHub plugins match integrations by hostname only.
- **GitHub sign-in:** the starting page offers **Guest** and **GitHub**. GitHub
  sign-in is resolved with `usernameMatchingUserEntityName`, so the GitHub login
  must match a `User` entity in the catalog. The mock server logs in as
  `mock-user` (defined in `examples/org.yaml`); with real GitHub, add a `User`
  entity for each person who should be able to sign in. Signing in with GitHub
  also authorizes the GitHub Actions and Issues tabs, so no second prompt
  appears.
- **GitHub plugins:** the **GitHub Actions** and **GitHub Issues** tabs
  (`@backstage-community/plugin-github-actions` and `-github-issues`) appear on
  components with a `github.com/project-slug` annotation. On first use they
  show a **Log in** prompt that completes against the mock OAuth server. The
  `scm-auth` override in `packages/app/src/modules/github` registers GitHub auth
  for every host in `integrations.github`.
- **Kubernetes:** the `mock-cluster` cluster serves a deployment, pods, a
  service, an HPA and an ingress for the `example-website` and `mock-service`
  components. Open the **Kubernetes** tab on either component. Components are
  linked to workloads with the `backstage.io/kubernetes-id` annotation. The
  Kubernetes plugin itself (`@backstage/plugin-kubernetes` and its backend)
  was already installed.

### Switching to real services

- **GitHub:** set `GITHUB_TOKEN` for `github.com` (the existing integration in
  `app-config.yaml`), or add a GitHub Enterprise host there. For the Actions and
  Issues tabs, create a GitHub OAuth app and set `AUTH_GITHUB_CLIENT_ID` and
  `AUTH_GITHUB_CLIENT_SECRET`; remove the `enterpriseInstanceUrl` line unless
  you use GitHub Enterprise (then set `AUTH_GITHUB_ENTERPRISE_URL`). Delete the
  `localhost` integration and the `http://localhost/...` catalog location, and
  point each component's `github.com/project-slug` and
  `backstage.io/source-location` annotations at the real repository.
  `examples/template/template.yaml` can then publish to GitHub.
- **Kubernetes:** set `K8S_API_URL`, `K8S_SERVICE_ACCOUNT_TOKEN` and optionally
  `K8S_CLUSTER_NAME` before starting the backend. Set `skipTLSVerify: true` on
  the cluster in `app-config.yaml` only if the cluster uses a self-signed
  certificate. Annotate real components with `backstage.io/kubernetes-id` (and
  optionally `backstage.io/kubernetes-namespace`), then stop using the mock
  servers.

The **Example Node.js Template** publishes to GitHub and needs a real
`GITHUB_TOKEN`; the **Local Node.js Starter** needs nothing.
