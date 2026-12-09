import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';

const host = '127.0.0.1';
const port = Number(process.env.KEPLER_ROADMAP_PORT ?? 4179);
const statePath = process.env.KEPLER_ROADMAP_STATE ?? resolve(homedir(), '.local/state/kepler/roadmap.json');
const files = new Map([
  ['/', ['kepler-roadmap.html', 'text/html']],
  ['/roadmap.css', ['roadmap.css', 'text/css']],
  ['/roadmap.mjs', ['roadmap.mjs', 'text/javascript']],
]);
const statuses = new Set(['To do', 'In progress', 'In review', 'Blocked', 'Done']);
const legacyStatuses = { 'Da fare': 'To do', 'In corso': 'In progress', 'In verifica': 'In review', Bloccato: 'Blocked', Completato: 'Done' };
const statusLabel = (label) => Object.hasOwn(legacyStatuses, label) ? legacyStatuses[label] : label;
const source = new URL('../docs/kepler-release-plan.md', import.meta.url);

function state() {
  try {
    const data = JSON.parse(readFileSync(statePath, 'utf8'));
    for (const task of data.tasks) task.status = statusLabel(task.status);
    for (const id of Object.keys(data.status)) data.status[id] = statusLabel(data.status[id]);
    return data;
  }
  catch (error) {
    if (error.code === 'ENOENT') return { tasks: [], comments: [], status: {} };
    throw error;
  }
}
function items(overlay) {
  return readFileSync(source, 'utf8').split('\n').filter(line => /^\| K\d+ \|/.test(line))
    .map(line => {
      const [id, priority, status, title, acceptance] = line.split('|').slice(1, -1).map(cell => cell.trim());
      return { id, priority, status: overlay[id] ?? status, title, acceptance };
    });
}
function save(value) {
  mkdirSync(dirname(statePath), { recursive: true, mode: 0o700 });
  const temp = `${statePath}.${randomUUID()}.tmp`;
  writeFileSync(temp, JSON.stringify(value, null, 2), { mode: 0o600, flag: 'wx' });
  renameSync(temp, statePath);
}
function cleaned(value, max) {
  return typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
}
function apply(change) {
  const data = state();
  const valid = items(data.status).some(item => item.id === change.id);
  if (change.kind === 'task-status') {
    const task = data.tasks.find(item => item.taskId === change.id);
    if (!task || !statuses.has(change.status)) return false;
    task.status = change.status;
  } else if (!valid) return false;
  else if (change.kind === 'comment') {
    const author = cleaned(change.author, 160);
    const text = cleaned(change.text, 2000);
    if (!author || !text || data.comments.length >= 10000) return false;
    data.comments.push({ id: change.id, author, text, at: new Date().toISOString() });
  } else if (change.kind === 'task') {
    const title = cleaned(change.title, 160);
    const assignee = cleaned(change.assignee, 160);
    const description = cleaned(change.description, 2000);
    if (!title || !assignee || !description || data.tasks.length >= 10000) return false;
    data.tasks.push({ id: change.id, taskId: randomUUID(), title, assignee, description, status: 'To do', at: new Date().toISOString() });
  } else if (change.kind === 'status' && statuses.has(change.status)) data.status[change.id] = change.status;
  else return false;
  save(data);
  return true;
}

if (process.argv.includes('--queue')) {
  const { tasks } = state();
  process.stdout.write(JSON.stringify(tasks.filter(task => task.assignee.toLowerCase() === 'codex' && task.status !== 'Done'), null, 2) + '\n');
} else {
  const server = createServer(async (req, res) => {
    const send = (code, value) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    if (req.headers.host !== `${host}:${port}`) return send(403, { error: 'Host is not allowed.' });
    try {
      if (req.method === 'GET' && files.has(req.url)) {
        const [file, type] = files.get(req.url);
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
        return res.end(readFileSync(new URL(`../artifacts/${file}`, import.meta.url)));
      }
      if (req.method === 'GET' && req.url === '/api/roadmap') {
        const { tasks, comments, status } = state();
        return send(200, { items: items(status), tasks, comments });
      }
      if (req.method === 'POST' && req.url === '/api/change') {
        if (req.headers.origin !== `http://${host}:${port}`) return send(403, { error: 'Origin is not allowed.' });
        if (req.headers['content-type'] !== 'application/json') return send(415, { error: 'Unsupported request format.' });
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body) > 16000) return send(413, { error: 'Request is too large.' });
        }
        let change;
        try { change = JSON.parse(body); } catch { return send(400, { error: 'Invalid JSON.' }); }
        if (!change || !apply(change)) return send(400, { error: 'Check the form fields.' });
        return send(200, { ok: true });
      }
      return send(404, { error: 'Page not found.' });
    } catch {
      return send(500, { error: 'Could not read or save the roadmap.' });
    }
  });
  server.listen(port, host, () => console.log(`Kepler roadmap at http://${host}:${port}/`));
}
