import http from 'node:http';

const BASE = port => `http://localhost:${port}`;

const CATALOG_INFO = `apiVersion: backstage.io/v1alpha1
kind: Component
metadata:
  name: mock-service
  description: A mock service registered from the mock GitHub server
  annotations:
    github.com/project-slug: acme/mock-service
    backstage.io/kubernetes-id: mock-service
    backstage.io/source-location: url:http://localhost/acme/mock-service/tree/main/
  links:
    - url: http://localhost:7009/acme/mock-service
      title: Repository
spec:
  type: service
  lifecycle: experimental
  owner: group:default/guests
  system: examples
`;

const USER = {
  login: 'mock-user',
  id: 1,
  node_id: 'MDQ6VXNlcjE=',
  name: 'Mock User',
  email: 'mock-user@example.com',
  avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
  html_url: 'http://localhost:7009/mock-user',
  type: 'User',
};

function makeRepo(fullName, description, files = {}) {
  return { fullName, description, files, defaultBranch: 'main' };
}

const REPOS = {
  'acme/mock-service': makeRepo(
    'acme/mock-service',
    'Mock service hosted on the mock GitHub server',
    {
      'catalog-info.yaml': CATALOG_INFO,
      'README.md': '# mock-service\n\nServed by the mock GitHub server.\n',
    },
  ),
  'acme/example-website': makeRepo(
    'acme/example-website',
    'Example website hosted on the mock GitHub server',
  ),
};

const ISSUE_TITLES = [
  'Add health check endpoint',
  'Upgrade base image to Node 24',
  'Intermittent 502 behind ingress',
];

function buildRuns(repo, port) {
  const [owner, name] = repo.fullName.split('/');
  const outcomes = [
    ['completed', 'success'],
    ['completed', 'failure'],
    ['in_progress', null],
    ['completed', 'success'],
  ];
  return outcomes.map(([status, conclusion], i) => {
    const id = (owner === 'acme' && name === 'mock-service' ? 1000 : 2000) + i;
    const created = new Date(Date.UTC(2026, 11, 7, 12 - i, 0, 0)).toISOString();
    return {
      id,
      name: 'CI',
      workflow_id: 10,
      run_number: 40 - i,
      event: 'push',
      status,
      conclusion,
      head_branch: i === 3 ? 'feature/health-check' : 'main',
      head_sha: `a1b2c3d4e5f6${id}`,
      html_url: `${BASE(port)}/${repo.fullName}/actions/runs/${id}`,
      url: `${BASE(port)}/api/v3/repos/${repo.fullName}/actions/runs/${id}`,
      created_at: created,
      updated_at: created,
      run_started_at: created,
      head_commit: {
        id: `a1b2c3d4e5f6${id}`,
        message: [
          'Fix build',
          'Bump dependencies',
          'Add tests',
          'Add health check',
        ][i],
        author: { name: 'Mock User', email: USER.email },
      },
      head_repository: {
        branches_url: `${BASE(port)}/api/v3/repos/${
          repo.fullName
        }/branches{/branch}`,
      },
      repository: { full_name: repo.fullName, name, owner: { login: owner } },
    };
  });
}

function buildJobs(run) {
  const started = run.created_at;
  const step = (number, stepName, conclusion = run.conclusion) => ({
    name: stepName,
    status: run.status,
    conclusion,
    number,
    started_at: started,
    completed_at: run.status === 'completed' ? started : null,
  });
  return [
    {
      id: run.id * 10,
      run_id: run.id,
      name: 'build',
      status: run.status,
      conclusion: run.conclusion,
      html_url: `${run.html_url}/job/${run.id * 10}`,
      started_at: started,
      completed_at: run.status === 'completed' ? started : null,
      steps: [
        step(1, 'Set up job', run.status === 'completed' ? 'success' : null),
        step(2, 'Install dependencies'),
        step(3, 'Run tests'),
      ],
    },
  ];
}

function issuesFor(fullName) {
  return ISSUE_TITLES.map((title, i) => ({
    node: {
      assignees: {
        edges: [{ node: { avatarUrl: USER.avatar_url, login: USER.login } }],
      },
      author: { login: USER.login },
      repository: { nameWithOwner: fullName },
      title,
      url: `http://localhost:7009/${fullName}/issues/${i + 1}`,
      updatedAt: new Date(Date.UTC(2026, 11, 6, 10 + i)).toISOString(),
      createdAt: new Date(Date.UTC(2026, 11, 1, 10 + i)).toISOString(),
      comments: { totalCount: i },
    },
  }));
}

export function startGithubMock(port = 7009) {
  const server = http.createServer((req, res) => {
    const origin = req.headers.origin ?? '*';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers':
        'authorization, content-type, accept, x-github-api-version, x-requested-with',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Expose-Headers': 'etag, link, x-ratelimit-remaining',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const sendJson = (status, body, headers = {}) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        ...cors,
        ...headers,
      });
      res.end(JSON.stringify(body));
    };
    const sendText = (content, status = 200) => {
      res.writeHead(status, {
        'Content-Type': 'text/plain; charset=utf-8',
        ...cors,
      });
      res.end(content);
    };
    const notFound = () => sendJson(404, { message: 'Not Found' });

    const parts = url.pathname.split('/').filter(Boolean);

    // OAuth for the Backstage GitHub auth provider (enterpriseInstanceUrl).
    if (url.pathname === '/login/oauth/authorize') {
      const redirect = new URL(url.searchParams.get('redirect_uri'));
      redirect.searchParams.set('code', 'mock-oauth-code');
      const state = url.searchParams.get('state');
      if (state) {
        redirect.searchParams.set('state', state);
      }
      res.writeHead(302, { Location: redirect.toString() });
      return res.end();
    }
    if (url.pathname === '/login/oauth/access_token') {
      return sendJson(200, {
        access_token: 'mock-github-oauth-token',
        token_type: 'bearer',
        scope: 'read:user,repo',
      });
    }

    // GraphQL (used by the GitHub Issues plugin). Octokit may call either path.
    if (
      req.method === 'POST' &&
      (url.pathname === '/api/graphql' || url.pathname === '/api/v3/graphql')
    ) {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
      });
      req.on('end', () => {
        const query = JSON.parse(body || '{}').query ?? '';
        const data = {};
        for (const [, alias, name, owner] of query.matchAll(
          /(\w+):\s*repository\(name:\s*"([^"]+)",\s*owner:\s*"([^"]+)"\)/g,
        )) {
          const edges = REPOS[`${owner}/${name}`]
            ? issuesFor(`${owner}/${name}`)
            : [];
          data[alias] = { issues: { totalCount: edges.length, edges } };
        }
        sendJson(200, { data });
      });
      return;
    }

    // GitHub Enterprise style REST API: /api/v3/...
    if (parts[0] === 'api' && parts[1] === 'v3') {
      if (parts[2] === 'user') {
        return sendJson(200, USER);
      }
      if (parts[2] !== 'repos') {
        return notFound();
      }

      const repo = REPOS[`${parts[3]}/${parts[4]}`];
      if (!repo) {
        return notFound();
      }
      const section = parts[5];
      const base = `/${repo.fullName}`;

      if (parts.length === 5) {
        return sendJson(200, {
          full_name: repo.fullName,
          name: parts[4],
          owner: { login: parts[3] },
          description: repo.description,
          default_branch: repo.defaultBranch,
          html_url: `${BASE(port)}${base}`,
          private: false,
        });
      }
      if (section === 'branches') {
        return sendJson(200, [
          { name: 'main', protected: true },
          { name: 'feature/health-check', protected: false },
        ]);
      }
      if (section === 'contents') {
        const content = repo.files[parts.slice(6).join('/')];
        if (content === undefined) {
          return notFound();
        }
        if ((req.headers.accept ?? '').includes('raw')) {
          return sendText(content);
        }
        return sendJson(200, {
          type: 'file',
          encoding: 'base64',
          content: Buffer.from(content).toString('base64'),
        });
      }
      if (section === 'actions') {
        const runs = buildRuns(repo, port);
        if (parts[6] === 'runs' && parts.length === 7) {
          const branch = url.searchParams.get('branch');
          const filtered = branch
            ? runs.filter(run => run.head_branch === branch)
            : runs;
          return sendJson(200, {
            total_count: filtered.length,
            workflow_runs: filtered,
          });
        }
        if (parts[6] === 'runs') {
          const run = runs.find(r => String(r.id) === parts[7]);
          if (!run) {
            return notFound();
          }
          if (parts[8] === 'jobs') {
            const jobs = buildJobs(run);
            return sendJson(200, { total_count: jobs.length, jobs });
          }
          if (parts[8] === 'rerun') {
            return sendJson(201, {});
          }
          return sendJson(200, run);
        }
        if (parts[6] === 'workflows') {
          return sendJson(200, {
            id: 10,
            name: 'CI',
            path: '.github/workflows/ci.yml',
            state: 'active',
            html_url: `${BASE(port)}${base}/actions/workflows/ci.yml`,
          });
        }
        if (parts[6] === 'jobs' && parts[8] === 'logs') {
          return sendText(
            `2026-12-07T12:00:00Z Set up job\n2026-12-07T12:00:05Z Install dependencies\n2026-12-07T12:00:30Z Run tests\n2026-12-07T12:01:10Z All steps finished (mock log)\n`,
          );
        }
      }
      return notFound();
    }

    // Raw file access: /raw/<owner>/<repo>/<ref>/<path>
    if (parts[0] === 'raw') {
      const repo = REPOS[`${parts[1]}/${parts[2]}`];
      const content = repo?.files[parts.slice(4).join('/')];
      return content === undefined ? notFound() : sendText(content);
    }

    // Minimal web UI so repository links in the catalog resolve.
    const repo = REPOS[`${parts[0]}/${parts[1]}`];
    if (repo) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(
        `<h1>${repo.fullName}</h1><p>${repo.description}</p><p>Mock GitHub server</p>`,
      );
    }
    return notFound();
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[mock] GitHub API on http://localhost:${port}`);
  });
  return server;
}
