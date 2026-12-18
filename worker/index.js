/* QuizParty relay server (Cloudflare Worker + Durable Object).

   Why: WebRTC peer-to-peer often fails on mobile data / phone hotspots (carrier NAT),
   so players could press "Join" and nothing would happen. Here every device opens a
   plain WebSocket to Cloudflare instead, and one Durable Object per game PIN relays
   messages between the host and the players. The game logic itself still runs in
   the host's browser, exactly as before.

   Protocol (JSON text frames):
     host   -> room : { to: playerId, d }      send d to one player
                      { kick: playerId }       close a player's socket
     room   -> host : { sys: 'open' }          room is yours
                      { sys: 'taken' }         another host owns this PIN
                      { sys: 'join', id }      a player socket connected
                      { sys: 'leave', id }     a player socket closed
                      { sys: 'roster', ids }   players still connected (after host reconnect)
                      { from: playerId, d }    message from a player
     player -> room : { d }                    forwarded to the host
     room   -> player:{ sys: 'open' }          connected, host present
                      { sys: 'nohost' }        no game with this PIN
                      { sys: 'hostaway' }      host temporarily disconnected
                      { sys: 'hostback' }
                      { d }                    message from the host
*/

const HOST_GRACE_MS = 3 * 60 * 1000;   // keep players around this long if the host drops

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected a WebSocket', { status: 426 });
      }
      const pin = url.searchParams.get('pin') || '';
      if (!/^\d{6}$/.test(pin)) return new Response('Bad PIN', { status: 400 });
      const stub = env.ROOMS.get(env.ROOMS.idFromName(pin));
      return stub.fetch(request);
    }
    if (url.pathname === '/api/relay') {
      return Response.json({ relay: true });
    }
    return env.ASSETS.fetch(request);
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    // keep-alive pings are answered without waking the object up
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  live(tag, except) {
    return this.ctx.getWebSockets(tag).filter(ws => ws !== except && ws.readyState === 1);
  }

  host(except) { return this.live('host', except)[0] || null; }
  playerSockets(id, except) { return this.live('p:' + id, except); }
  players() { return this.live('player'); }

  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const reject = (sys, code) => {
      this.ctx.acceptWebSocket(server, ['reject']);
      server.send(JSON.stringify({ sys }));
      server.close(code, sys);
      return new Response(null, { status: 101, webSocket: client });
    };

    if (role === 'host') {
      const key = String(url.searchParams.get('key') || '').slice(0, 64);
      if (!key) return reject('taken', 4001);
      const owner = await this.ctx.storage.get('hostKey');
      const current = this.host();
      const sameHost = owner && owner === key;
      // PIN belongs to another live (or recently live) game
      if (!sameHost && (current || this.players().length)) return reject('taken', 4001);
      // the same host reconnecting: retire its old socket
      if (current) { try { current.close(4000, 'replaced'); } catch (e) {} }
      await this.ctx.storage.put('hostKey', key);
      await this.ctx.storage.deleteAlarm();
      this.ctx.acceptWebSocket(server, ['host']);
      server.serializeAttachment({ role: 'host' });
      server.send(JSON.stringify({ sys: 'open' }));
      if (sameHost) {
        const ids = this.players().map(ws => ws.deserializeAttachment().id);
        server.send(JSON.stringify({ sys: 'roster', ids }));
        for (const ws of this.players()) safeSend(ws, { sys: 'hostback' });
      }
      return new Response(null, { status: 101, webSocket: client });
    }

    // player
    const id = String(url.searchParams.get('id') || '').replace(/[^\w-]/g, '').slice(0, 40);
    const host = this.host();
    if (!id || !host) return reject('nohost', 4004);
    // the same player reconnecting (e.g. phone screen was locked): drop the stale socket
    for (const old of this.playerSockets(id)) { try { old.close(4000, 'replaced'); } catch (e) {} }
    this.ctx.acceptWebSocket(server, ['player', 'p:' + id]);
    server.serializeAttachment({ role: 'player', id });
    server.send(JSON.stringify({ sys: 'open' }));
    safeSend(host, { sys: 'join', id });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const att = ws.deserializeAttachment();
    if (!att) return;
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg !== 'object') return;

    if (att.role === 'host') {
      if (msg.ping) return;
      if (msg.to) {
        for (const p of this.playerSockets(msg.to)) safeSend(p, { d: msg.d });
      } else if (msg.kick) {
        for (const p of this.playerSockets(msg.kick)) { try { p.close(4003, 'kicked'); } catch (e) {} }
      }
    } else if (att.role === 'player') {
      if (msg.ping) return;
      const host = this.host();
      if (host) safeSend(host, { from: att.id, d: msg.d });
    }
  }

  async webSocketClose(ws, code, reason) {
    try { ws.close(code === 1005 ? 1000 : code, reason); } catch (e) {}   // complete the close handshake
    await this.onGone(ws);
  }
  async webSocketError(ws) { await this.onGone(ws); }

  async onGone(ws) {
    const att = ws.deserializeAttachment();
    if (!att) return;
    if (att.role === 'player') {
      // a newer socket for the same player exists: this was just a reconnect
      if (this.playerSockets(att.id, ws).length) return;
      const host = this.host();
      if (host) safeSend(host, { sys: 'leave', id: att.id });
    } else if (att.role === 'host') {
      if (this.host(ws)) return;   // replaced by a newer host socket
      for (const p of this.players()) safeSend(p, { sys: 'hostaway' });
      await this.ctx.storage.setAlarm(Date.now() + HOST_GRACE_MS);
    }
  }

  async alarm() {
    if (this.host()) return;
    for (const p of this.players()) {
      safeSend(p, { sys: 'nohost' });
      try { p.close(4004, 'host gone'); } catch (e) {}
    }
    await this.ctx.storage.deleteAll();
  }
}

function safeSend(ws, obj) {
  try { ws.send(JSON.stringify(obj)); } catch (e) {}
}
