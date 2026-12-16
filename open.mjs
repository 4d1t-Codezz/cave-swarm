// Serves the finished build on this computer only and opens it in the default browser.
import http from 'node:http'; import { createReadStream, statSync } from 'node:fs'; import { resolve, extname, sep, dirname } from 'node:path'; import { exec } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), 'dist'), port = 5188, url = `http://localhost:${port}/`;
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const show = () => { if (!process.argv.includes('--quiet')) exec(`start "" "${url}"`); };
http.createServer((q, r) => {
  let f; try { const p = decodeURIComponent(new URL(q.url, url).pathname); f = resolve(root, '.' + (p === '/' ? '/index.html' : p)); if (!f.startsWith(root + sep)) throw 0; const s = statSync(f); if (!s.isFile()) throw 0; r.writeHead(200, { 'content-type': type[extname(f)] || 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-cache' }); createReadStream(f).pipe(r); } catch { r.writeHead(404).end('Not found'); }
}).on('error', e => { if (e.code === 'EADDRINUSE') { show(); setTimeout(() => process.exit(), 800); } else throw e; }).listen(port, '127.0.0.1', () => { console.log('\n  Cave Swarm is running at ' + url + '\n  Keep this window open while you use it. Close it when you are done.\n'); show(); });
