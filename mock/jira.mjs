import http from 'node:http';

const PROJECTS = [
  { key: 'WEB', name: 'Website', projectTypeKey: 'software' },
  { key: 'PLAT', name: 'Platform', projectTypeKey: 'software' },
  { key: 'OPS', name: 'Operations', projectTypeKey: 'service_desk' },
];

const ISSUES = [
  {
    key: 'WEB-104',
    id: '9104',
    assignee: 'itsMinar',
    summary: 'Improve dashboard loading performance',
    status: 'In Progress',
    priority: 'High',
    issueType: 'Story',
    project: 'WEB',
    updated: '2026-12-08T10:20:00.000+0600',
  },
  {
    key: 'PLAT-82',
    id: '9082',
    assignee: 'itsMinar',
    summary: 'Add health checks to backend services',
    status: 'To Do',
    priority: 'Medium',
    issueType: 'Task',
    project: 'PLAT',
    updated: '2026-12-08T08:15:00.000+0600',
  },
  {
    key: 'OPS-37',
    id: '9037',
    assignee: 'itsMinar',
    summary: 'Review deployment alert thresholds',
    status: 'Selected for Development',
    priority: 'Low',
    issueType: 'Task',
    project: 'OPS',
    updated: '2026-12-07T16:30:00.000+0600',
  },
  {
    key: 'WEB-99',
    id: '9099',
    assignee: 'guest',
    summary: 'Fix account settings validation',
    status: 'In Progress',
    priority: 'Highest',
    issueType: 'Bug',
    project: 'WEB',
    updated: '2026-12-07T12:05:00.000+0600',
  },
  {
    key: 'PLAT-79',
    id: '9079',
    assignee: 'guest',
    summary: 'Add a readiness probe to the API service',
    status: 'To Do',
    priority: 'Medium',
    issueType: 'Task',
    project: 'PLAT',
    updated: '2026-12-07T09:30:00.000+0600',
  },
  {
    key: 'OPS-41',
    id: '9041',
    assignee: 'guest',
    summary: 'Investigate elevated response times',
    status: 'In Progress',
    priority: 'High',
    issueType: 'Bug',
    project: 'OPS',
    updated: '2026-12-06T14:10:00.000+0600',
  },
  {
    key: 'PLAT-68',
    id: '9068',
    assignee: 'guest',
    summary: 'Publish the first service release',
    status: 'Done',
    priority: 'Low',
    issueType: 'Task',
    project: 'PLAT',
    updated: '2026-12-05T11:00:00.000+0600',
    resolved: true,
  },
  {
    key: 'PLAT-76',
    id: '9076',
    assignee: 'itsMinar',
    summary: 'Document local development workflow',
    status: 'Done',
    priority: 'Medium',
    issueType: 'Task',
    project: 'PLAT',
    updated: '2026-12-06T09:00:00.000+0600',
    resolved: true,
  },
];

const issueToJira = issue => {
  const project = PROJECTS.find(item => item.key === issue.project);
  return {
    id: issue.id,
    key: issue.key,
    self: `http://localhost:7010/rest/api/3/issue/${issue.key}`,
    fields: {
      summary: issue.summary,
      status: {
        name: issue.status,
        statusCategory: {
          key: issue.status === 'Done' ? 'done' : 'indeterminate',
          name: issue.status === 'Done' ? 'Done' : 'In Progress',
          colorName: issue.status === 'Done' ? 'green' : 'yellow',
        },
      },
      priority: { name: issue.priority },
      issuetype: { name: issue.issueType },
      assignee: {
        displayName: issue.assignee,
        emailAddress: `${issue.assignee.toLowerCase()}@example.com`,
        accountId: `mock-${issue.assignee.toLowerCase()}`,
      },
      project: {
        key: project.key,
        name: project.name,
        projectTypeKey: project.projectTypeKey,
      },
      created: '2026-12-01T09:00:00.000+0600',
      updated: issue.updated,
      resolution: issue.resolved ? { name: 'Done' } : null,
    },
  };
};

function searchIssues(jql, maxResults = 50, startAt = 0) {
  const assignee = jql.match(/assignee\s*=\s*["']([^"']+)["']/i)?.[1];
  const projectMatch = jql.match(/\bproject\s+in\s*\(([^)]+)\)/i);
  const projectEquals = jql.match(
    /\bproject\s*=\s*["']?([A-Z][A-Z0-9]+)["']?/i,
  );
  const projectKeys = projectMatch
    ? projectMatch[1].split(',').map(value => value.trim().replace(/["']/g, ''))
    : projectEquals
    ? [projectEquals[1]]
    : undefined;
  const onlyUnresolved =
    /resolution\s*=\s*unresolved|resolution\s+is\s+empty/i.test(jql);

  const matches = ISSUES.filter(issue => {
    if (assignee && issue.assignee.toLowerCase() !== assignee.toLowerCase()) {
      return false;
    }
    if (projectKeys && !projectKeys.includes(issue.project)) {
      return false;
    }
    if (onlyUnresolved && issue.resolved) {
      return false;
    }
    return true;
  }).sort((a, b) => b.updated.localeCompare(a.updated));

  return {
    issues: matches.slice(startAt, startAt + maxResults).map(issueToJira),
    startAt,
    maxResults,
    total: matches.length,
    isLast: startAt + maxResults >= matches.length,
  };
}

export function startJiraMock(port = 7010) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (req.method === 'GET' && url.pathname === '/rest/api/3/myself') {
      return send(200, {
        accountId: 'mock-itsminar',
        displayName: 'ItsMinar',
        emailAddress: 'itsminar@example.com',
        active: true,
      });
    }

    const projectMatch = url.pathname.match(
      /^\/rest\/api\/3\/project\/([^/]+)$/,
    );
    if (req.method === 'GET' && projectMatch) {
      const key = decodeURIComponent(projectMatch[1]).toUpperCase();
      const project = PROJECTS.find(item => item.key === key);
      if (!project) {
        return send(404, {
          errorMessages: [`No project could be found with key '${key}'.`],
          errors: {},
        });
      }
      return send(200, {
        ...project,
        id: project.key,
        self: `http://localhost:${port}/rest/api/3/project/${project.key}`,
        description: `${project.name} demo project served by the local Jira mock`,
        lead: { displayName: 'ItsMinar' },
        avatarUrls: {},
        components: [],
      });
    }

    const issueMatch = url.pathname.match(/^\/rest\/api\/3\/issue\/([^/]+)$/);
    if (req.method === 'GET' && issueMatch) {
      const issue = ISSUES.find(
        item =>
          item.key.toLowerCase() ===
          decodeURIComponent(issueMatch[1]).toLowerCase(),
      );
      if (!issue) {
        return send(404, {
          errorMessages: ['Issue does not exist.'],
          errors: {},
        });
      }
      return send(200, issueToJira(issue));
    }

    if (
      ['GET', 'POST'].includes(req.method) &&
      ['/rest/api/3/search/jql', '/rest/api/3/search'].includes(url.pathname)
    ) {
      if (req.method === 'GET') {
        return send(
          200,
          searchIssues(
            url.searchParams.get('jql') ?? '',
            Number(url.searchParams.get('maxResults') ?? 50),
            Number(url.searchParams.get('startAt') ?? 0),
          ),
        );
      }

      let body = '';
      req.on('data', chunk => {
        body += chunk;
      });
      req.on('end', () => {
        const input = JSON.parse(body || '{}');
        send(
          200,
          searchIssues(
            input.jql ?? '',
            Number(input.maxResults ?? 50),
            Number(input.startAt ?? 0),
          ),
        );
      });
      return;
    }

    const filterMatch = url.pathname.match(/^\/rest\/api\/3\/filter\/([^/]+)$/);
    if (req.method === 'GET' && filterMatch) {
      return send(404, { errorMessages: ['Filter not found.'], errors: {} });
    }

    return send(404, {
      errorMessages: ['Jira mock endpoint not found.'],
      errors: {},
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[mock] Jira API on http://localhost:${port}`);
  });
  return server;
}
