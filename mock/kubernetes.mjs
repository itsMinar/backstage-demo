import http from 'node:http';

const NAMESPACE = 'default';
const SERVICES = ['example-website', 'mock-service'];
const CREATED = '2026-12-01T09:00:00Z';

function meta(name, service, extra = {}) {
  return {
    name,
    namespace: NAMESPACE,
    uid: `uid-${name}`,
    creationTimestamp: CREATED,
    labels: { 'backstage.io/kubernetes-id': service, app: service },
    ...extra,
  };
}

function buildService(service) {
  const rsName = `${service}-6d8f7c9b5`;
  const owner = (kind, name) => [
    { apiVersion: 'apps/v1', kind, name, uid: `uid-${name}`, controller: true },
  ];

  const pods = ['x7k2p', 'q9m4t'].map((suffix, i) => ({
    apiVersion: 'v1',
    kind: 'Pod',
    metadata: meta(`${rsName}-${suffix}`, service, {
      ownerReferences: owner('ReplicaSet', rsName),
    }),
    spec: {
      nodeName: 'mock-node-1',
      containers: [
        {
          name: service,
          image: `registry.example.com/${service}:1.4.2`,
          ports: [{ containerPort: 8080 }],
          resources: {
            requests: { cpu: '100m', memory: '128Mi' },
            limits: { cpu: '500m', memory: '256Mi' },
          },
        },
      ],
    },
    status: {
      phase: 'Running',
      hostIP: '10.0.0.10',
      podIP: `10.1.0.${10 + i}`,
      startTime: CREATED,
      conditions: [
        { type: 'Ready', status: 'True' },
        { type: 'ContainersReady', status: 'True' },
      ],
      containerStatuses: [
        {
          name: service,
          image: `registry.example.com/${service}:1.4.2`,
          ready: true,
          restartCount: 0,
          started: true,
          state: { running: { startedAt: CREATED } },
        },
      ],
    },
  }));

  return {
    pods,
    metrics: pods.map((pod, i) => ({
      metadata: {
        name: pod.metadata.name,
        namespace: NAMESPACE,
        labels: pod.metadata.labels,
        creationTimestamp: CREATED,
      },
      timestamp: CREATED,
      window: '30s',
      containers: [
        {
          name: service,
          usage: { cpu: `${20 + i * 15}m`, memory: `${64 + i * 16}Mi` },
        },
      ],
    })),
    services: [
      {
        apiVersion: 'v1',
        kind: 'Service',
        metadata: meta(service, service),
        spec: {
          type: 'ClusterIP',
          clusterIP: '10.96.0.20',
          selector: { app: service },
          ports: [{ port: 80, targetPort: 8080, protocol: 'TCP' }],
        },
      },
    ],
    configmaps: [
      {
        apiVersion: 'v1',
        kind: 'ConfigMap',
        metadata: meta(`${service}-config`, service),
        data: { LOG_LEVEL: 'info' },
      },
    ],
    deployments: [
      {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: meta(service, service),
        spec: {
          replicas: 2,
          selector: { matchLabels: { app: service } },
          strategy: { type: 'RollingUpdate' },
        },
        status: {
          replicas: 2,
          readyReplicas: 2,
          availableReplicas: 2,
          updatedReplicas: 2,
          conditions: [
            { type: 'Available', status: 'True' },
            { type: 'Progressing', status: 'True' },
          ],
        },
      },
    ],
    replicasets: [
      {
        apiVersion: 'apps/v1',
        kind: 'ReplicaSet',
        metadata: meta(rsName, service, {
          ownerReferences: owner('Deployment', service),
        }),
        spec: { replicas: 2, selector: { matchLabels: { app: service } } },
        status: { replicas: 2, readyReplicas: 2, availableReplicas: 2 },
      },
    ],
    horizontalpodautoscalers: [
      {
        apiVersion: 'autoscaling/v2',
        kind: 'HorizontalPodAutoscaler',
        metadata: meta(service, service),
        spec: {
          scaleTargetRef: {
            apiVersion: 'apps/v1',
            kind: 'Deployment',
            name: service,
          },
          minReplicas: 2,
          maxReplicas: 5,
        },
        status: { currentReplicas: 2, desiredReplicas: 2 },
      },
    ],
    ingresses: [
      {
        apiVersion: 'networking.k8s.io/v1',
        kind: 'Ingress',
        metadata: meta(service, service),
        spec: {
          rules: [
            {
              host: `${service}.example.com`,
              http: {
                paths: [
                  {
                    path: '/',
                    pathType: 'Prefix',
                    backend: {
                      service: { name: service, port: { number: 80 } },
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    ],
  };
}

const DATA = SERVICES.map(buildService);
const EMPTY_RESOURCES = [
  'limitranges',
  'resourcequotas',
  'jobs',
  'cronjobs',
  'statefulsets',
  'daemonsets',
  'secrets',
  'persistentvolumes',
  'persistentvolumeclaims',
];
const LIST_KINDS = {
  pods: 'PodList',
  services: 'ServiceList',
  configmaps: 'ConfigMapList',
  deployments: 'DeploymentList',
  replicasets: 'ReplicaSetList',
  horizontalpodautoscalers: 'HorizontalPodAutoscalerList',
  ingresses: 'IngressList',
};

function matchesSelector(labels = {}, selector) {
  if (!selector) {
    return true;
  }
  return selector.split(',').every(term => {
    const [key, value] = term.split('=');
    return value === undefined ? key in labels : labels[key] === value;
  });
}

function listItems(collection, namespace, selector) {
  return DATA.flatMap(service => service[collection]).filter(
    item =>
      (!namespace || item.metadata.namespace === namespace) &&
      matchesSelector(item.metadata.labels, selector),
  );
}

export function startKubernetesMock(port = 7008) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const notFound = () =>
      send(404, { kind: 'Status', status: 'Failure', code: 404 });

    const match = url.pathname.match(
      /^\/(?:api\/v1|apis\/([^/]+)\/[^/]+)(?:\/namespaces\/([^/]+))?\/([^/]+)$/,
    );
    if (!match) {
      return notFound();
    }

    const [, group, namespace, plural] = match;
    const selector = url.searchParams.get('labelSelector');

    if (group === 'metrics.k8s.io' && plural === 'pods') {
      return send(200, {
        kind: 'PodMetricsList',
        apiVersion: 'metrics.k8s.io/v1beta1',
        items: listItems('metrics', namespace, selector),
      });
    }
    if (EMPTY_RESOURCES.includes(plural)) {
      return send(200, { kind: 'List', items: [] });
    }
    if (!(plural in LIST_KINDS)) {
      return notFound();
    }
    return send(200, {
      kind: LIST_KINDS[plural],
      items: listItems(plural, namespace, selector),
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[mock] Kubernetes API on http://localhost:${port}`);
  });
  return server;
}
