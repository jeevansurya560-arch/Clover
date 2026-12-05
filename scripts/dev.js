import { spawn } from 'node:child_process';

console.log('====================================================');
console.log('         ROOMSYNC UNIFIED DEV RUNNER                ');
console.log('====================================================');
console.log('Starting Fastify API (port 4000) & Next.js (port 3000)...\n');

const webEnv = {
  ...process.env,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000',
  NEXT_PUBLIC_SOCKET_URL: process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000'
};

const api = spawn('node', ['apps/api/src/server.js'], { stdio: 'inherit' });
const web = spawn('npm', ['run', 'dev', '--workspace=apps/web'], { stdio: 'inherit', shell: true, env: webEnv });

process.on('SIGINT', () => {
  api.kill();
  web.kill();
  process.exit();
});
