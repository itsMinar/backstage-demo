import { spawn } from 'node:child_process';
import { startAwsMock } from './aws.mjs';
import { startJiraMock } from './jira.mjs';
import { startKubernetesMock } from './kubernetes.mjs';

const servers = [startKubernetesMock(), startAwsMock(), startJiraMock()];

if (process.argv.includes('--start')) {
  // Point every AWS SDK client in the backend at the local AWS mock and give
  // it credentials to sign requests with. Override any of these to target a
  // real AWS account instead.
  const env = {
    ...process.env,
    AWS_ENDPOINT_URL: process.env.AWS_ENDPOINT_URL ?? 'http://localhost:7009',
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID ?? 'mock-access-key-id',
    AWS_SECRET_ACCESS_KEY:
      process.env.AWS_SECRET_ACCESS_KEY ?? 'mock-secret-access-key',
    AWS_REGION: process.env.AWS_REGION ?? 'us-east-1',
    JIRA_BASE_URL:
      process.env.JIRA_BASE_URL || 'http://localhost:7010/rest/api/3/',
    JIRA_TOKEN: process.env.JIRA_TOKEN || 'Bearer mock-jira-token',
  };
  const app = spawn('yarn', ['start'], { stdio: 'inherit', env });
  const stop = () => {
    servers.forEach(server => server.close());
    app.kill('SIGTERM');
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  app.on('exit', code => {
    servers.forEach(server => server.close());
    process.exit(code ?? 0);
  });
}
