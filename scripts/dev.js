import { spawn } from 'node:child_process';

const apiPort = Number(process.env.API_PORT || 3001);
const api = spawn(process.execPath, ['server.js'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: String(apiPort) },
});
let vite;
let stopped = false;

const stop = code => {
  if (stopped) return;
  stopped = true;
  api.kill();
  vite?.kill();
  process.exitCode = code;
};

api.on('error', error => {
  console.error('Could not start the local API server:', error.message);
  stop(1);
});
api.on('exit', code => {
  if (!stopped) {
    console.error(`The local API server stopped${code == null ? '' : ` (exit ${code})`}.`);
    stop(code || 1);
  }
});

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

const healthUrl = `http://127.0.0.1:${apiPort}/health`;
const deadline = Date.now() + 15000;
while (!stopped && Date.now() < deadline) {
  try {
    const response = await fetch(healthUrl, { signal: AbortSignal.timeout(1000) });
    if (response.ok) break;
  } catch { /* Wait for Express to finish starting. */ }
  await new Promise(resolve => setTimeout(resolve, 250));
}

if (stopped) process.exit(1);
try {
  const response = await fetch(healthUrl);
  if (!response.ok) throw new Error(`health endpoint returned ${response.status}`);
} catch (error) {
  console.error('The local API server did not become ready:', error.message);
  stop(1);
}

if (!stopped) {
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], {
    stdio: 'inherit',
    env: { ...process.env, API_PORT: String(apiPort) },
  });
  vite.on('error', error => {
    console.error('Could not start the Vite dev server:', error.message);
    stop(1);
  });
  vite.on('exit', code => {
    if (!stopped) stop(code || 0);
  });
}
