import { spawn } from 'node:child_process';
import { createApp } from './server.js';

const port = Number(process.env.PORT) || 4870;
const url = `http://localhost:${port}`;
const open = () => {
  if (process.env.NO_OPEN) return;
  const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
};
const server = createApp();
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log(`Higgsfold deja khddama: ${url}`); open(); process.exitCode = 0; } else { console.error(e.message); process.exitCode = 1; }
});
server.listen(port, '127.0.0.1', () => { console.log(`\n  Higgsfold khddama: ${url}\n  Khlli had lfenetre me7loula. Bach tseddha: Ctrl+C\n`); open(); });
