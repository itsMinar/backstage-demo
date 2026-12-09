import http from 'node:http';

// Minimal stand-in for the Amazon ECS API (https://ecs.console.aws.amazon.com).
// The AWS SDK v3 speaks the "AWS JSON 1.1" protocol to ECS: every operation
// is a POST to / with an `X-Amz-Target: AmazonEC2ContainerServiceV20141113.<Op>`
// header and a JSON body. Point the SDK at this server with
// AWS_ENDPOINT_URL=http://localhost:7009 (see mock/index.mjs).
//
// The data models the `example-website` component (see examples/entities.yaml),
// which is linked to the service below through the
// `aws.amazon.com/amazon-ecs-service-arn` annotation.

const ACCOUNT_ID = '123456789012';
const REGION = 'us-east-1';
const CLUSTER_NAME = 'mock-cluster';
const SERVICE_NAME = 'example-website-service';
const SERVICE = 'example-website';
// AWS JSON protocol timestamps are epoch seconds.
const CREATED = Math.floor(Date.parse('2026-12-01T09:00:00Z') / 1000);

const clusterArn = `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:cluster/${CLUSTER_NAME}`;
const serviceArn = `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:service/${CLUSTER_NAME}/${SERVICE_NAME}`;
const taskDefinitionArn = `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:task-definition/${SERVICE}:7`;

const cluster = {
  clusterArn,
  clusterName: CLUSTER_NAME,
  status: 'ACTIVE',
  registeredContainerInstancesCount: 0,
  runningTasksCount: 2,
  pendingTasksCount: 0,
  activeServicesCount: 1,
  configuration: { executeCommandConfiguration: { logging: 'DEFAULT' } },
  tags: [
    { key: 'backstage.io/component', value: `component:default/${SERVICE}` },
  ],
};

const service = {
  serviceName: SERVICE_NAME,
  serviceArn,
  clusterArn,
  status: 'ACTIVE',
  desiredCount: 2,
  runningCount: 2,
  pendingCount: 0,
  launchType: 'FARGATE',
  platformVersion: '1.4.0',
  schedulingStrategy: 'REPLICA',
  taskDefinition: taskDefinitionArn,
  taskDefinitionArn,
  createdAt: CREATED,
  deploymentConfiguration: {
    deploymentCircuitBreaker: { enable: false, rollback: false },
    maximumPercent: 200,
    minimumHealthyPercent: 100,
  },
  networkConfiguration: {
    awsvpcConfiguration: {
      subnets: ['subnet-0a1b2c3d', 'subnet-4e5f6a7b'],
      securityGroups: ['sg-0123456789abcdef0'],
      assignPublicIp: 'ENABLED',
    },
  },
  loadBalancers: [
    {
      targetGroupArn: `arn:aws:elasticloadbalancing:${REGION}:${ACCOUNT_ID}:targetgroup/${SERVICE}-tg/3fb8a8f5e6d4c2b1`,
      containerName: SERVICE,
      containerPort: 8080,
    },
  ],
  events: [
    {
      eventId: 'evt-0001',
      createdAt: CREATED,
      message: `(service ${SERVICE_NAME}) has reached a steady state.`,
      severity: 'INFO',
    },
  ],
  tags: [
    { key: 'backstage.io/component', value: `component:default/${SERVICE}` },
  ],
};

const tasks = [
  'b8f2c4e1a9d74f5b9c0d1e2f3a4b5c6d',
  'd3e5f7a9c1b34e6f8a0b2c4d6e8f0a1b',
].map((id, i) => ({
  taskArn: `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:task/${CLUSTER_NAME}/${id}`,
  clusterArn,
  containerInstanceArn: `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:container-instance/${CLUSTER_NAME}/${id.slice(
    0,
    12,
  )}`,
  taskDefinitionArn,
  version: '2',
  desiredStatus: 'RUNNING',
  lastStatus: 'RUNNING',
  healthStatus: 'HEALTHY',
  group: `service:${SERVICE_NAME}`,
  startedBy: `ecs-schedule/${SERVICE_NAME}`,
  launchType: 'FARGATE',
  capacityProviderName: 'FARGATE',
  platformVersion: '1.4.0',
  cpu: '256',
  memory: '512',
  createdAt: CREATED,
  startedAt: CREATED + i,
  connectivity: 'CONNECTED',
  connectivityAt: CREATED + i,
  containers: [
    {
      containerArn: `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:container/${CLUSTER_NAME}/${id}/c1`,
      taskArn: `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:task/${CLUSTER_NAME}/${id}`,
      image: `registry.example.com/${SERVICE}:1.4.2`,
      imageDigest: `sha256:${id}${id}`,
      name: SERVICE,
      runtimeId: `runtime-${id.slice(0, 8)}`,
      lastStatus: 'RUNNING',
      healthStatus: 'HEALTHY',
      cpuReserved: '256',
      memoryReserved: '512',
      networkInterfaces: [
        {
          attachmentId: `eni-${id.slice(0, 8)}`,
          privateIpv4Address: `10.1.0.${20 + i}`,
          ipv6Address: '',
        },
      ],
    },
  ],
  tags: [
    { key: 'backstage.io/component', value: `component:default/${SERVICE}` },
  ],
}));

// Accepts either short names or full ARNs, matching real ECS behaviour.
// An omitted request list returns everything, like the real API does.
function pick(items, requested, getName, getArn) {
  if (!requested || requested.length === 0) {
    return items;
  }
  return requested
    .map(ref =>
      items.find(item => getName(item) === ref || getArn(item) === ref),
    )
    .filter(Boolean);
}

function handleOperation(operation, input) {
  switch (operation) {
    case 'ListClusters':
      return { clusterArns: [clusterArn] };
    case 'DescribeClusters':
      return {
        clusters: pick(
          [cluster],
          input.clusters,
          c => c.clusterName,
          c => c.clusterArn,
        ),
        failures: [],
      };
    case 'ListServices':
      return { serviceArns: [serviceArn] };
    case 'DescribeServices':
      return {
        services: pick(
          [service],
          input.services,
          s => s.serviceName,
          s => s.serviceArn,
        ),
        failures: [],
      };
    case 'ListTasks':
      return { taskArns: tasks.map(t => t.taskArn) };
    case 'DescribeTasks':
      return {
        tasks: pick(
          tasks,
          input.tasks,
          t => t.taskArn,
          t => t.taskArn,
        ),
        failures: [],
      };
    default:
      return undefined;
  }
}

export function startAwsMock(port = 7009) {
  const server = http.createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/x-amz-json-1.1' });
      res.end(JSON.stringify(body));
    };

    if (req.method !== 'POST' || req.url.split('?')[0] !== '/') {
      return send(404, {
        __type: 'com.amazonaws.ecs#InvalidParameterException',
        message: `Unsupported route: ${req.method} ${req.url}`,
      });
    }

    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      const operation = String(req.headers['x-amz-target'] ?? '')
        .split('.')
        .pop();
      let input;
      try {
        input = body ? JSON.parse(body) : {};
      } catch {
        return send(400, {
          __type: 'com.amazonaws.ecs#InvalidParameterException',
          message: 'Malformed JSON request body',
        });
      }
      const output = handleOperation(operation, input);
      if (!output) {
        return send(400, {
          __type: 'com.amazonaws.ecs#InvalidParameterException',
          message: `Unsupported ECS operation: ${operation}`,
        });
      }
      return send(200, output);
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[mock] AWS ECS API on http://localhost:${port}`);
  });
  return server;
}
