/* 局域网联机服务器：静态托管 web/ + WebSocket 房间中继（零依赖） */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const ROOT = path.resolve(__dirname, '..', 'web');
const PORT = Number(process.env.PORT || 8787);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/rooms') {
    const list = Array.from(rooms.values()).map(r => ({
      code: r.code,
      host: (r.players.get(r.hostId) || {}).name || '',
      players: Array.from(r.players.values()).map(x => x.name), locked: !!r.locked
    }));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify(list));
  }
  if (p === '/' || p === '') p = '/index.html';
  const file = path.join(ROOT, path.normalize(p).replace(/^([/\\])+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
});

/* ---------------- 极简 WebSocket ---------------- */
function frame(payload) {
  const data = Buffer.from(payload);
  const len = data.length;
  let head;
  if (len < 126) head = Buffer.from([0x81, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, data]);
}

const rooms = new Map();
let nextId = 1;
const uid = () => 'p' + (nextId++) + Math.random().toString(36).slice(2, 6);
const roomCode = () => {
  let c;
  do { c = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(c));
  return c;
};

function roster(room) {
  return Array.from(room.players.values()).map(p => ({ id: p.id, name: p.name, ready: !!p.ready, host: p.id === room.hostId, offline: !!p.offline }));
}
function broadcast(room, msg, except) {
  const buf = frame(JSON.stringify(msg));
  for (const p of room.players.values()) if (p.id !== except && p.socket && p.socket.writable) p.socket.write(buf);
}
function send(socket, msg) { if (socket.writable) socket.write(frame(JSON.stringify(msg))); }
function sendPlayers(room) { broadcast(room, { type: 'players', players: roster(room) }); }

function leave(room, id) {
  const p = room.players.get(id);
  if (!p) return;
  room.players.delete(id);
  broadcast(room, { type: 'left', id, name: p.name });
  if (room.hostId === id && room.players.size) {
    room.hostId = room.players.keys().next().value;
    broadcast(room, { type: 'host', id: room.hostId, config: room.config || null });
  }
  if (!room.players.size) rooms.delete(room.code);
  else sendPlayers(room);
}

function markOffline(room, id) {
  const p = room.players.get(id);
  if (!p || p.offline) return;
  p.socket = null; p.offline = true;
  if (room.hostId === id && room.players.size > 1) {
    // 房主掉线：立即交接（与原行为一致），宽限期内回归则作为普通成员
    const next = Array.from(room.players.values()).find(x => !x.offline);
    if (next) { room.hostId = next.id; broadcast(room, { type: 'host', id: next.id, config: room.config || null }); }
  }
  sendPlayers(room);
  p.timer = setTimeout(function () { if (p.offline) { leave(room, id); sendPlayers(room); } }, 30000);
}

server.on('upgrade', (req, socket) => {
  if (!/websocket/i.test(req.headers.upgrade || '')) { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');

  let buf = Buffer.alloc(0);
  let room = null, me = null;

  const joinRoom = (code, name, asHost) => {
    let r = rooms.get(code);
    if (!r) {
      if (!asHost) { send(socket, { type: 'error', message: '房间不存在' }); return; }
      r = { code, hostId: null, players: new Map() };
      rooms.set(code, r);
    }
    if (r.locked && !asHost) { send(socket, { type: 'error', message: '房间已上锁' }); return; }
    room = r;
    var baseName = String(name || '玩家').trim() || '玩家';
    var uname = baseName, ukn = 2;
    while (Array.from(r.players.values()).some(function (x) { return x.name === uname; })) { uname = baseName + '#' + ukn; ukn++; }
    me = { id: uid(), name: uname, ready: false, socket };
    if (!r.hostId) r.hostId = me.id;
    r.players.set(me.id, me);
    send(socket, { type: 'welcome', id: me.id, room: r.code, hostId: r.hostId, players: roster(r) });
    sendPlayers(r);
  };

  const onMessage = (text) => {
    let m;
    try { m = JSON.parse(text); } catch (e) { return; }
    if (!room && m.type === 'rejoin') {
      var rr = rooms.get(String(m.room || ''));
      var pp = rr && rr.players.get(m.id);
      if (!pp) { send(socket, { type: 'error', message: '房间已关闭或重连已超时' }); return; }
      if (rr.inGame) { send(socket, { type: 'error', message: '对局进行中，无法重连' }); return; }
      room = rr; me = pp; pp.socket = socket; pp.offline = false; if (pp.timer) { clearTimeout(pp.timer); pp.timer = null; }
      send(socket, { type: 'welcome', id: me.id, room: rr.code, hostId: rr.hostId, players: roster(rr) });
      sendPlayers(rr);
      return;
    }
    if (!room) {
      if (m.type === 'create') joinRoom(roomCode(), m.name, true);
      else if (m.type === 'join') joinRoom(String(m.room || ''), m.name, false);
      return;
    }
    if (m.type === 'ready') { me.ready = !!m.ready; sendPlayers(room); return; }
    if (m.type === 'lock') {
      if (me.id !== room.hostId) { return; }
      room.locked = !!m.locked;
      broadcast(room, { type: 'relay', from: me.id, name: me.name, data: { type: 'lock', locked: room.locked } }, me.id);
      return;
    }
    if (m.type === 'rename') {
      var nn = String(m.name || '').trim().slice(0, 12);
      if (nn) { me.name = nn; sendPlayers(room); }
      return;
    }
    if (m.type === 'transfer') {
      if (me.id !== room.hostId) { return; }
      var tt = room.players.get(m.targetId);
      if (!tt || tt.id === room.hostId) { return; }
      room.hostId = tt.id;
      broadcast(room, { type: 'host', id: tt.id, config: room.config || null });
      sendPlayers(room);
      return;
    }
    if (m.type === 'kick') {
      if (me.id !== room.hostId) { return; }
      var kt = room.players.get(m.targetId);
      if (!kt || kt.id === room.hostId) { return; }
      send(kt.socket, { type: 'kicked', message: '你已被房主移出房间' });
      room.players.delete(kt.id);
      try { kt.socket.end(); } catch (e) {}
      sendPlayers(room);
      return;
    }
    if (m.type === 'leave') { leave(room, me.id); socket.end(); return; }
    if (m.type === 'ping') { send(socket, { type: 'pong' }); return; }
    if (m.type === 'roomConfig' && me.id === room.hostId) { room.config = m.config || null; }
    if (m.type === 'start') { room.inGame = true; }
    if (m.type === 'gameEnd' || m.type === 'abortLobby') { room.inGame = false; }
    // 其余消息：房主权威逻辑，服务器只做中继（默认广播给房间其他人）
    broadcast(room, { type: 'relay', from: me.id, name: me.name, data: m }, me.id);
  };

  socket.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const opcode0 = buf[0] & 0x0f;
      const b1 = buf[1];
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = (b1 & 0x80) !== 0;
      const maskOff = off;
      if (masked) off += 4;
      if (buf.length < off + len) return;
      let payload = buf.slice(off, off + len);
      if (masked) {
        const mask = buf.slice(maskOff, maskOff + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      }
      buf = buf.slice(off + len);
      const opcode = opcode0;
      if (opcode === 0x8) { if (room && me && room.players.has(me.id)) markOffline(room, me.id); socket.end(); return; }
      if (opcode === 0x9) { socket.write(Buffer.concat([Buffer.from([0x8a, 0]), payload])); continue; }
      if (opcode === 0x1) onMessage(payload.toString('utf8'));
    }
  }).on('close', () => { if (room && me && room.players.has(me.id)) markOffline(room, me.id); })
    .on('error', () => { if (room && me && room.players.has(me.id)) markOffline(room, me.id); });
});

server.listen(PORT, () => {
  const nets = os.networkInterfaces();
  const ips = [];
  Object.values(nets).forEach(list => (list || []).forEach(i => {
    if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
  }));
  console.log('Draw&Guess LAN server');
  console.log('  本机:   http://localhost:' + PORT + '/');
  ips.forEach(ip => console.log('  局域网: http://' + ip + ':' + PORT + '/'));
});