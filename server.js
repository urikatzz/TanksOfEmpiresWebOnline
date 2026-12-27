// Tiny static server with no dependencies: `npm start`, then open the printed address.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
const port = Number(process.env.PORT ?? 5180);

createServer(async (req, res) => {
  try {
    let path = join(root, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!(path + sep).startsWith(root)) throw new Error('outside root');
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    const body = await readFile(path);
    const head = { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
    // Safari only streams music from servers that hand out parts of a file.
    const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '') ?? [], last = Math.min(to ? +to : Infinity, body.length - 1);
    if (from === undefined || +from > last) { res.writeHead(200, head); res.end(body); return; }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${from}-${last}/${body.length}` }); res.end(body.subarray(+from, last + 1));
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Tanks Empires is ready: http://localhost:${port}`));
