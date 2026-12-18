/* 局域网联机客户端：WebSocket 房间 + 房主权威消息总线 */
(function () {
  'use strict';
  var listeners = {};
  var ws = null;
  var self = { id: null, room: null, hostId: null, players: [], isHost: false, connected: false };

  function emit(type, payload) {
    (listeners[type] || []).forEach(function (fn) { try { fn(payload); } catch (e) {} });
  }

  function defaultUrl() {
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      var host = location.hostname || '127.0.0.1';
      var port = location.port || '8787';
      return 'ws://' + host + ':' + port + '/ws';
    }
    return 'ws://127.0.0.1:8787/ws';
  }

  function handle(msg) {
    if (msg.type === 'welcome') {
      self.id = msg.id; self.room = msg.room; self.hostId = msg.hostId;
      self.inGame = !!msg.inGame;
      self.players = msg.players || []; self.connected = true;
      self.isHost = self.id === self.hostId;
      emit('welcome', self);
      return;
    }
    if (msg.type === 'players') {
      self.players = msg.players || [];
      emit('players', self.players);
      return;
    }
    if (msg.type === 'host') { self.hostId = msg.id; self.isHost = self.id === self.hostId; emit('host', msg); return; }
    if (msg.type === 'left') { emit('left', msg); return; }
    if (msg.type === 'error') { emit('error', msg); return; }
    if (msg.type === 'kicked') { emit('kicked', msg); return; }
    if (msg.type === 'pong') { return; }
    if (msg.type === 'relay') { emit(msg.data && msg.data.type, msg.data, msg); emit('message', msg.data, msg); return; }
  }

  function connect(url, onOpen) {
    if (ws && ws.readyState <= 1) { try { ws.close(); } catch (e) {} }
    ws = new WebSocket(url || defaultUrl());
    ws.onmessage = function (ev) { try { handle(JSON.parse(ev.data)); } catch (e) {} };
    ws.onopen = function () { onOpen && onOpen(); };
    ws.onclose = function () { self.connected = false; emit('close'); };
    ws.onerror = function () { emit('error', { message: '无法连接服务器' }); };
  }

  function send(obj) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(obj)); } }

  window.DG_Net = {
    state: self,
    on: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    defaultUrl: defaultUrl,
    create: function (name) { connect(self.url || defaultUrl(), function () { send({ type: 'create', name: name }); }); },
    join: function (room, name) { connect(self.url || defaultUrl(), function () { send({ type: 'join', room: room, name: name }); }); },
    rejoin: function (id, room) { connect(self.url || defaultUrl(), function () { send({ type: 'rejoin', id: id, room: room }); }); },
    setUrl: function (u) { self.url = u; },
    ready: function (flag) { send({ type: 'ready', ready: !!flag }); },
    rename: function (name) { send({ type: 'rename', name: name }); },
    leave: function () { try { sessionStorage.removeItem('dg_rejoin'); } catch (e) {} send({ type: 'leave' }); if (ws) { try { ws.close(); } catch (e) {} } },
    transferHost: function (id) { send({ type: 'transfer', targetId: id }); },
    kick: function (id) { send({ type: 'kick', targetId: id }); },
    send: send,
    broadcast: function (msg) { send(msg); }
  };
})();