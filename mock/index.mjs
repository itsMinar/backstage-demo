import { spawn } from 'node:child_process';
import { startGithubMock } from './github.mjs';
import { startKubernetesMock } from './kubernetes.mjs';

const servers = [startKubernetesMock(), startGithubMock()];

if (process.argv.includes('--start')) {
  const app = spawn('yarn', ['start'], { stdio: 'inherit' });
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
