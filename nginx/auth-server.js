import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import zlib from 'zlib';
import { handlePipelineRequest } from '../server/pipeline-api.js';

const PORT = process.env.PORT || 8080;
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const HTPASSWD_PATH = path.resolve(process.cwd(), 'nginx/.htpasswd');

// Ensure dist directory exists
if (!fs.existsSync(DIST_DIR)) {
  console.error('❌ Error: Production build directory "dist" not found.');
  console.error('👉 Please run "npm run build" first!');
  process.exit(1);
}

// There is no built-in password: the server won't start until one has been set.
if (!fs.existsSync(HTPASSWD_PATH)) {
  console.error('❌ No login set. Run "npm run setup:auth" first.');
  process.exit(1);
}
let userMap = {};

function loadCredentials() {
  if (fs.existsSync(HTPASSWD_PATH)) {
    const lines = fs.readFileSync(HTPASSWD_PATH, 'utf8').split('\n');
    userMap = {};
    lines.forEach(line => {
      const [u, h] = line.trim().split(':');
      if (u && h) userMap[u] = h;
    });
  }
}
loadCredentials();

function currentUser(req) {
  try {
    return Buffer.from(String(req.headers['authorization'] || '').split(' ')[1] || '', 'base64').toString('utf8').split(':')[0] || 'unknown';
  } catch {
    return 'unknown';
  }
}

function verifyAuth(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Basic ')) return false;

  const credentials = Buffer.from(authHeader.split(' ')[1], 'base64').toString('utf8');
  const split = credentials.indexOf(':');
  if (split < 1) return false;
  const username = credentials.slice(0, split);
  const password = credentials.slice(split + 1); // a password may contain ':'

  if (!Object.hasOwn(userMap, username)) return false;

  const storedHash = userMap[username];
  if (storedHash.startsWith('{SHA}')) {
    const inputHash = '{SHA}' + crypto.createHash('sha1').update(password).digest('base64');
    return inputHash === storedHash;
  } else {
    // Plaintext fallback
    return password === storedHash;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.csv': 'text/csv'
};

const server = http.createServer((req, res) => {
  // Health check endpoint without auth
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('OK');
  }

  // Basic Auth Check
  if (!verifyAuth(req)) {
    res.writeHead(401, {
      'WWW-Authenticate': 'Basic realm="CRM Dashboard - Restricted Office Access"',
      'Content-Type': 'text/plain; charset=utf-8'
    });
    return res.end('401 Unauthorized: Valid credentials required.');
  }

  // Data pipeline API (upload / run / apply / restore)
  if (req.url.startsWith('/api/pipeline/')) {
    req.pipelineUser = currentUser(req);
    handlePipelineRequest(req, res).catch((e) => {
      console.error(e);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    });
    return;
  }

  // File serving with SPA fallback
  let reqPath = decodeURIComponent(req.url.split('?')[0]);
  let filePath = path.join(DIST_DIR, reqPath);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.stat(filePath, (statErr, st) => {
    if (statErr) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      return res.end('Internal Server Error');
    }
    // Data files change when the pipeline applies new data, so browsers must
    // revalidate them (cheap 304 when unchanged). Hashed build assets are immutable.
    const isData = ext === '.csv' || ext === '.html';
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    if (isData && req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag });
      return res.end();
    }
    const headers = {
      'Content-Type': contentType,
      'Cache-Control': isData ? 'no-cache' : 'public, max-age=604800',
      ...(isData ? { ETag: etag, 'Last-Modified': st.mtime.toUTCString() } : {}),
    };
    const compressible = /^(text\/|application\/(javascript|json))|svg/.test(contentType) && st.size > 1024;
    const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const stream = fs.createReadStream(filePath);
    if (compressible && acceptsGzip) {
      res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
      stream.pipe(zlib.createGzip({ level: 6 })).pipe(res);
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': st.size });
      stream.pipe(res);
    }
  });
});

// Detect Local Wi-Fi / LAN IP addresses
function getLocalIpAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

// Large raw-file uploads over office Wi-Fi can take a while
server.requestTimeout = 30 * 60 * 1000;

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIpAddresses();
  console.log('\n=============================================================');
  console.log('🚀 CRM DASHBOARD - AUTHENTICATED LOCAL SERVER READY!');
  console.log('=============================================================');
  console.log(`🔒 Authentication Enabled (HTTP Basic Auth)`);
  console.log('\n🌐 ACCESS URLS FOR USERS ON OFFICE WI-FI:');
  ips.forEach(ip => {
    console.log(`   👉 http://${ip}:${PORT}`);
  });
  console.log(`   👉 http://localhost:${PORT}`);
  console.log('=============================================================\n');
});
