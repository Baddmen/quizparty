'use strict';

/* Networking layer.

   Two transports:
   - "relay": a WebSocket to the Cloudflare Worker this site is served from (worker/index.js).
     Works on any network — mobile data, phone hotspots, different Wi-Fi networks —
     and survives short drops (phone screen locks, hotspot hiccups) by reconnecting.
   - "peerjs": the original WebRTC peer-to-peer mode, used automatically when the site is
     served from a plain static host (e.g. GitHub Pages) that has no relay endpoint.

   RelayHostPeer mimics the small part of the PeerJS API that host.js uses, so the game
   logic doesn't care which transport is active. */

let RELAY = false;

async function detectRelay() {
  try {
    const r = await fetch('/api/relay', { cache: 'no-store' });
    if (r.ok) RELAY = !!(await r.json()).relay;
  } catch (e) { RELAY = false; }
  return RELAY;
}

function relayUrl(params) {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws?` + new URLSearchParams(params);
}

function setNetBanner(text) {
  const el = document.getElementById('net-banner');
  if (!el) return;
  el.textContent = text || '';
  el.hidden = !text;
}

/* Tiny event-emitter base */
class Emitter {
  constructor() { this._h = {}; }
  on(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; }
  emit(ev, ...a) { for (const fn of this._h[ev] || []) { try { fn(...a); } catch (e) { console.error(e); } } }
}

const KEEPALIVE_MS = 10000;   // ping interval
const DEAD_AFTER_MS = 25000;  // no pong for this long = the connection is dead, reconnect

/* Sends pings and calls onDead() if the server stops answering. Phones often keep a
   dead socket "open" for minutes after a network change; this notices in seconds. */
function watchdog(sock, onDead) {
  let lastPong = Date.now();
  const timer = setInterval(() => {
    if (sock.readyState !== 1) return;
    if (Date.now() - lastPong > DEAD_AFTER_MS) { clearInterval(timer); onDead(); return; }
    try { sock.send('ping'); } catch (e) {}
  }, KEEPALIVE_MS);
  return {
    pong() { lastPong = Date.now(); },
    stop() { clearInterval(timer); },
    /* quick check, e.g. when a phone wakes up: dead unless a pong arrives within 4 s */
    probe() {
      const asked = Date.now();
      try { sock.send('ping'); } catch (e) {}
      setTimeout(() => { if (lastPong < asked && sock.readyState <= 1) { clearInterval(timer); onDead(); } }, 4000);
    },
  };
}

/* ===================== HOST SIDE ===================== */

class RelayConn extends Emitter {
  constructor(hostPeer, id) {
    super();
    this.hostPeer = hostPeer;
    this.connectionId = id;
    this.open = true;
  }
  send(d) { if (this.open) this.hostPeer._send({ to: this.connectionId, d }); }
  close() {
    if (!this.open) return;
    this.hostPeer._send({ kick: this.connectionId });
    this.hostPeer._drop(this.connectionId);
  }
}

class RelayHostPeer extends Emitter {
  constructor(pin) {
    super();
    this.pin = pin;
    this.key = uid() + uid();
    this.conns = new Map();
    this.everOpened = false;
    this.destroyed = false;
    this.tries = 0;
    this._connect();
    this.firstTimer = setTimeout(() => {
      if (!this.everOpened && !this.destroyed) {
        this.emit('error', { type: 'network' });
        this.destroy();
      }
    }, 15000);
  }

  _connect() {
    if (this.destroyed) return;
    const ws = new WebSocket(relayUrl({ pin: this.pin, role: 'host', key: this.key }));
    this.ws = ws;
    if (this.dog) this.dog.stop();
    const dog = this.dog = watchdog(ws, () => { this._retry(); try { ws.close(); } catch (e) {} });
    ws.onmessage = e => { dog.pong(); this._onMessage(e.data); };
    ws.onclose = () => {
      dog.stop();
      if (this.ws !== ws) return;
      this._retry();
    };
  }

  _retry() {
    if (this.destroyed || this.taken) return;
    this.ws = null;
    if (this.everOpened) setNetBanner('Соединение прервано; переподключение…');
    const delay = Math.min(5000, 500 * 2 ** Math.min(this.tries++, 4));
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this._connect(), delay);
  }

  _onMessage(raw) {
    if (raw === 'pong') return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.sys === 'open') {
      this.tries = 0;
      setNetBanner('');
      if (!this.everOpened) {
        this.everOpened = true;
        clearTimeout(this.firstTimer);
        this.emit('open', this.pin);
      }
    } else if (m.sys === 'taken') {
      this.taken = true;
      clearTimeout(this.firstTimer);
      this.emit('error', { type: 'unavailable-id' });
    } else if (m.sys === 'join') {
      if (this.conns.has(m.id)) this._drop(m.id);   // reconnect: retire the old connection
      const conn = new RelayConn(this, m.id);
      this.conns.set(m.id, conn);
      this.emit('connection', conn);
    } else if (m.sys === 'leave') {
      this._drop(m.id);
    } else if (m.sys === 'roster') {
      const live = new Set(m.ids);
      for (const id of [...this.conns.keys()]) if (!live.has(id)) this._drop(id);
      for (const id of m.ids) if (!this.conns.has(id)) {
        const conn = new RelayConn(this, id);
        this.conns.set(id, conn);
        this.emit('connection', conn);
      }
    } else if (m.from) {
      const conn = this.conns.get(m.from);
      if (conn) conn.emit('data', m.d);
    }
  }

  _drop(id) {
    const conn = this.conns.get(id);
    if (!conn) return;
    this.conns.delete(id);
    conn.open = false;
    conn.emit('close');
  }

  _send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  reconnect() {}

  destroy() {
    this.destroyed = true;
    clearTimeout(this.firstTimer);
    clearTimeout(this.retryTimer);
    if (this.dog) this.dog.stop();
    setNetBanner('');
    if (this.ws) try { this.ws.close(1000); } catch (e) {}
  }
}

function createHostPeer(pin) {
  return RELAY ? new RelayHostPeer(pin) : new Peer(PEER_PREFIX + pin, { debug: 1 });
}

/* ===================== PLAYER SIDE =====================
   openPlayerLink(pin, handlers) -> { send(d), ready, close() }
   handlers: onOpen()      connected to the host (send your join message now)
             onData(d)     message from the host
             onFail(msg)   could not join at all (show on the join form)
             onDrop(msg)   lost the game for good after having joined                */

function playerId(pin) {
  const k = 'qp-pid-' + pin;
  try {
    let id = sessionStorage.getItem(k);
    if (!id) { id = uid() + uid(); sessionStorage.setItem(k, id); }
    return id;
  } catch (e) { return uid() + uid(); }
}

const JOIN_TIMEOUT_MS = 12000;

function openPlayerLink(pin, h) {
  return RELAY ? relayPlayerLink(pin, h) : peerPlayerLink(pin, h);
}

function relayPlayerLink(pin, h) {
  const id = playerId(pin);
  let ws = null, dog = null, joined = false, closed = false, tries = 0, retryTimer = null;

  const timer = setTimeout(() => {
    if (!joined && !closed) { link.close(); h.onFail('Не удалось подключиться к серверу игры. Проверьте интернет и попробуйте снова.'); }
  }, JOIN_TIMEOUT_MS);

  const giveUp = msg => {
    if (closed) return;
    link.close();
    if (joined) h.onDrop(msg); else h.onFail(msg);
  };

  const connect = () => {
    if (closed) return;
    clearTimeout(retryTimer);
    if (dog) dog.stop();
    const sock = new WebSocket(relayUrl({ pin, role: 'player', id }));
    ws = sock;
    let ended = false;   // server told us the game is over / we were kicked
    const myDog = dog = watchdog(sock, () => { if (ws === sock) retry(); try { sock.close(); } catch (e) {} });
    sock.onmessage = e => {
      myDog.pong();
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.sys === 'open') {
        tries = 0;
        setNetBanner('');
        if (!joined) { joined = true; clearTimeout(timer); }
        h.onOpen();
      } else if (m.sys === 'nohost') {
        ended = true;
        giveUp(joined ? 'Ведущий покинул игру.' : 'Игра с таким кодом не найдена; проверьте код ещё раз.');
      } else if (m.sys === 'hostaway') {
        setNetBanner('Связь с ведущим потеряна; ждём его возвращения…');
      } else if (m.sys === 'hostback') {
        setNetBanner('');
        h.onOpen();      // re-introduce ourselves so the host can resync us
      } else if ('d' in m) {
        h.onData(m.d);
      }
    };
    sock.onclose = ev => {
      myDog.stop();
      if (sock !== ws || closed || ended) return;
      if (ev.code === 4003) { giveUp('Ведущий удалил вас из игры.'); return; }
      if (ev.code === 4000) return;          // replaced by a newer connection of ours
      if (!joined) return;                    // still within the join timeout; it will report
      retry();
    };
  };

  const retry = () => {
    if (closed) return;
    ws = null;
    if (tries >= 40) { giveUp('Соединение с игрой прервано.'); return; }
    setNetBanner('Соединение прервано; переподключение…');
    const delay = Math.min(4000, 400 * 2 ** Math.min(tries++, 4));
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, delay);
  };

  /* phones kill sockets when the screen locks; reconnect as soon as we're visible again */
  const onVisible = () => {
    if (document.visibilityState !== 'visible' || !joined || closed) return;
    tries = 0;
    if (ws && ws.readyState === 1 && dog) dog.probe();   // looks open — make sure it really is
    else if (!ws || ws.readyState > 1) connect();
  };
  document.addEventListener('visibilitychange', onVisible);

  const link = {
    send(d) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ d })); },
    get ready() { return !!(ws && ws.readyState === 1); },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      clearTimeout(retryTimer);
      if (dog) dog.stop();
      document.removeEventListener('visibilitychange', onVisible);
      setNetBanner('');
      if (ws) try { ws.close(1000); } catch (e) {}
    },
  };
  connect();
  return link;
}

function peerPlayerLink(pin, h) {
  const peer = new Peer({ debug: 1 });
  let conn = null, opened = false, closed = false;

  const timer = setTimeout(() => {
    if (!opened && !closed) {
      link.close();
      h.onFail('Не удалось подключиться к ведущему. На мобильном интернете или точке доступа прямое соединение часто не работает; попробуйте ту же Wi-Fi сеть, что и у ведущего.');
    }
  }, JOIN_TIMEOUT_MS);

  peer.on('open', () => {
    conn = peer.connect(PEER_PREFIX + pin, { reliable: true });
    conn.on('open', () => { opened = true; clearTimeout(timer); h.onOpen(); });
    conn.on('data', d => h.onData(d));
    conn.on('close', () => { if (!closed) { link.close(); h.onDrop('Соединение с ведущим прервано.'); } });
  });
  peer.on('error', err => {
    if (closed) return;
    link.close();
    if (opened) h.onDrop('Соединение с ведущим прервано.');
    else if (err.type === 'peer-unavailable') h.onFail('Игра с таким кодом не найдена; проверьте код ещё раз.');
    else h.onFail('Не удалось подключиться (' + err.type + '). Вы подключены к интернету?');
  });

  const link = {
    send(d) { if (conn && conn.open) conn.send(d); },
    get ready() { return !!(conn && conn.open); },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      try { peer.destroy(); } catch (e) {}
    },
  };
  return link;
}
