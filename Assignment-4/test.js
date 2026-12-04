/**
 * Offline end-to-end self test (no MongoDB needed).
 * The Mongoose models and DB connector are replaced with tiny in-memory stubs so the REAL
 * routes, middleware, bcrypt hashing, JWT and Socket.IO code can be exercised anywhere.
 * Run: npm test      (use the real database by running: npm start)
 */
require('dotenv').config();
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');

// ---------- in-memory stubs ----------
const oid = () => crypto.randomBytes(12).toString('hex');
function makeModel(defaults = {}, uniques = []) {
  const rows = [];
  const wrap = (arr, sorter) => {
    const p = Promise.resolve(arr);
    p.sort = () => wrap([...arr].sort((a, b) => a.createdAt - b.createdAt));
    p.select = (f) => wrap(arr.map((r) => { const c = { ...r }; if (f.startsWith('-')) delete c[f.slice(1)]; return c; }));
    p.limit = (n) => wrap(arr.slice(-0 || undefined).slice(0, n));
    p.lean = () => p;
    return p;
  };
  const match = (r, q) =>
    Object.entries(q).every(([k, v]) => {
      if (k === '$or') return v.some((c) => match(r, c));
      return String(r[k]) === String(v);
    });
  const one = (arr) => {
    const p = Promise.resolve(arr);
    p.select = (f) => one(arr && (() => { const c = { ...arr }; if (f.startsWith('-')) delete c[f.slice(1)]; return c; })());
    return p;
  };
  return {
    rows,
    async create(d) { const now = new Date(); const r = { _id: oid(), ...defaults, ...d, createdAt: now, updatedAt: now }; rows.push(r); return r; },
    findOne(q) { return one(rows.find((r) => match(r, q)) || null); },
    findById(id) { return one(rows.find((r) => r._id === String(id)) || null); },
    find(q = {}) { return wrap(rows.filter((r) => match(r, q))); },
    async findOneAndUpdate(q, u) { const r = rows.find((x) => match(x, q)); if (r) Object.assign(r, u, { updatedAt: new Date() }); return r || null; },
    findByIdAndUpdate(id, u) { const r = rows.find((x) => x._id === String(id)); if (r) Object.assign(r, u); return one(r || null); },
    async findOneAndDelete(q) { const i = rows.findIndex((r) => match(r, q)); return i < 0 ? null : rows.splice(i, 1)[0]; },
  };
}
const stubs = {
  'models/User': makeModel({ role: 'user' }),
  'models/Note': makeModel(),
  'models/Message': makeModel(),
  'config/db': async () => console.log('[db] using in-memory stub'),
};
for (const [rel, mod] of Object.entries(stubs)) {
  const file = require.resolve(path.join(__dirname, rel));
  require.cache[file] = { id: file, filename: file, loaded: true, exports: mod };
}
// isValidObjectId only needs to accept our 24-hex ids
const mongoose = require('mongoose');

const { io: Client } = require('socket.io-client');
const { start } = require('./server');

(async () => {
  const { server, io } = await start('stub', 0);
  const base = `http://localhost:${server.address().port}`;

  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  const ok = (name) => console.log(`  PASS  ${name}`);

  // Auth
  let r = await call('POST', '/api/auth/signup', { username: 'victor', email: 'victor@example.com', password: '123456' });
  assert.equal(r.status, 201); assert.equal(r.body.message, 'User registered'); ok('signup 201');
  r = await call('POST', '/api/auth/signup', { username: 'victor', email: 'victor@example.com', password: '123456' });
  assert.equal(r.status, 409); ok('duplicate signup 409');
  r = await call('POST', '/api/auth/signup', { username: 'x', email: 'bad', password: '1' });
  assert.equal(r.status, 400); ok('validation 400');
  r = await call('POST', '/api/auth/login', { email: 'victor@example.com', password: 'wrong' });
  assert.equal(r.status, 401); ok('bad password 401');
  r = await call('POST', '/api/auth/login', { email: 'victor@example.com', password: '123456' });
  assert.equal(r.status, 200); assert.ok(r.body.token); ok('login 200 + token');
  const token = r.body.token;

  // Protected / notes
  r = await call('GET', '/api/notes');
  assert.equal(r.status, 403); assert.equal(r.body.message, 'No token provided'); ok('notes blocked without token');
  r = await call('GET', '/api/notes', null, 'garbage');
  assert.equal(r.status, 401); ok('invalid token 401');
  r = await call('POST', '/api/notes', { title: 'My First Note', content: 'hello' }, token);
  assert.equal(r.status, 201); const noteId = r.body._id; ok('create note');
  r = await call('GET', '/api/notes', null, token);
  assert.equal(r.body.length, 1); ok('list notes');
  r = await call('PUT', `/api/notes/${noteId}`, { title: 'Edited' }, token);
  assert.equal(r.body.title, 'Edited'); ok('update note');

  // Ownership isolation
  await call('POST', '/api/auth/signup', { username: 'mallory', email: 'm@example.com', password: '123456' });
  const t2 = (await call('POST', '/api/auth/login', { email: 'm@example.com', password: '123456' })).body.token;
  r = await call('GET', `/api/notes/${noteId}`, null, t2);
  assert.equal(r.status, 404); ok("other user cannot read someone's note");
  r = await call('DELETE', `/api/notes/${noteId}`, null, t2);
  assert.equal(r.status, 404); ok("other user cannot delete someone's note");

  // RBAC
  r = await call('GET', '/api/admin/users', null, token);
  assert.equal(r.status, 403); ok('RBAC: user blocked from admin route');
  await call('POST', '/api/auth/signup', { username: 'admin', email: 'admin@example.com', password: 'adminpass' });
  const adminToken = (await call('POST', '/api/auth/login', { email: 'admin@example.com', password: 'adminpass' })).body.token;
  r = await call('GET', '/api/admin/users', null, adminToken);
  assert.equal(r.status, 200); assert.equal(r.body.length, 3); assert.ok(!r.body[0].password); ok('RBAC: admin allowed');

  r = await call('DELETE', `/api/notes/${noteId}`, null, token);
  assert.equal(r.status, 200); ok('delete note');

  // Socket.IO
  await new Promise((resolve, reject) => {
    const noAuth = Client(base, { reconnection: false });
    noAuth.on('connect_error', (e) => { assert.ok(/No token/.test(e.message)); ok('socket rejected without token'); noAuth.close(); resolve(); });
    setTimeout(() => reject(new Error('socket auth timeout')), 4000);
  });

  await new Promise((resolve, reject) => {
    const a = Client(base, { auth: { token } });
    const b = Client(base, { auth: { token: t2 } });
    b.on('chat_message', (m) => {
      assert.equal(m.username, 'victor'); assert.equal(m.text, 'Hey team');
      ok('real-time message delivered to other client'); a.close(); b.close(); resolve();
    });
    b.on('joined', () => a.emit('chat_message', { room: 'general', text: 'Hey team' }));
    // Wait until both are in the room before sending
    let joined = 0;
    const ready = () => { if (++joined === 2) a.emit('chat_message', { room: 'general', text: 'Hey team' }); };
    a.on('joined', ready); b.on('joined', ready);
    b.off('joined');
    b.on('joined', ready);
    setTimeout(() => reject(new Error('chat timeout')), 5000);
  });

  io.close(); server.close();
  console.log('\nAll tests passed.');
  process.exit(0);
})().catch((e) => { console.error('TEST FAILED:', e); process.exit(1); });
