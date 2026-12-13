const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const GameData = require('../public/gameData.js');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function createFishingServer(options = {}) {
  const publicDir = options.publicDir || null;
  const dataDir = options.dataDir || '/tmp/how-to-fish-data';
  const serveStatic = Boolean(options.serveStatic && publicDir);
  const saveFile = path.join(dataDir, 'leaderboard.json');

  // Persistent leaderboard & player profiles
  let db = {
    players: {}
  };

  function loadDb() {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      if (fs.existsSync(saveFile)) {
        const raw = fs.readFileSync(saveFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.players === 'object') {
          db = parsed;
        }
      }
    } catch (err) {
      console.warn('Leaderboard storage fallback to memory:', err.message);
    }
  }

  let saveTimer = null;
  function scheduleSaveDb() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        if (!fs.existsSync(dataDir)) {
          fs.mkdirSync(dataDir, { recursive: true });
        }
        fs.writeFileSync(saveFile, JSON.stringify(db, null, 2), 'utf8');
      } catch (_) {
        // Ignore read-only filesystem errors in serverless environments
      }
    }, 500);
  }

  loadDb();

  function getLeaderboards() {
    const entries = Object.values(db.players);
    const topMoney = entries
      .slice()
      .sort((a, b) => (b.money || 0) - (a.money || 0))
      .slice(0, 15)
      .map((p) => ({
        name: p.name,
        money: Math.round(p.money || 0)
      }));

    const topFish = entries
      .filter((p) => (p.biggestKg || 0) > 0)
      .slice()
      .sort((a, b) => (b.biggestKg || 0) - (a.biggestKg || 0))
      .slice(0, 15)
      .map((p) => ({
        name: p.name,
        kg: Math.round((p.biggestKg || 0) * 10) / 10,
        fishName: p.biggestFishName || 'Unknown',
        rarity: p.biggestRarity || 'Common'
      }));

    return { topMoney, topFish };
  }

  function sanitizeName(name) {
    const cleaned = String(name || 'Angler')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .slice(0, 18);
    return cleaned || 'Angler';
  }

  function upsertPlayerRecord(name, patch) {
    const key = name.toLowerCase();
    const existing = db.players[key] || {
      name,
      money: 0,
      biggestKg: 0,
      biggestFishName: '',
      biggestRarity: 'Common',
      totalCaught: 0,
      updatedAt: Date.now()
    };

    existing.name = name;
    if (typeof patch.money === 'number' && Number.isFinite(patch.money)) {
      existing.money = Math.max(0, Math.round(patch.money));
    }
    if (typeof patch.biggestKg === 'number' && patch.biggestKg > (existing.biggestKg || 0)) {
      existing.biggestKg = Math.round(patch.biggestKg * 10) / 10;
      existing.biggestFishName = patch.biggestFishName || existing.biggestFishName;
      existing.biggestRarity = patch.biggestRarity || existing.biggestRarity;
    }
    if (typeof patch.addCaught === 'number') {
      existing.totalCaught = (existing.totalCaught || 0) + patch.addCaught;
    }
    existing.updatedAt = Date.now();
    db.players[key] = existing;
    scheduleSaveDb();
    return existing;
  }

  const clients = new Map();
  let nextClientId = 1;

  function sendWsFrame(socket, opcode, payloadBuffer) {
    if (!socket || socket.destroyed || !socket.writable) return;
    const len = payloadBuffer.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | opcode;
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    try {
      socket.write(Buffer.concat([header, payloadBuffer]));
    } catch (_) {}
  }

  function sendJson(client, obj) {
    if (!client || !client.socket || client.socket.destroyed) return;
    sendWsFrame(client.socket, 0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
  }

  function broadcastJson(obj, excludeId = null) {
    const data = Buffer.from(JSON.stringify(obj), 'utf8');
    for (const [id, client] of clients.entries()) {
      if (excludeId !== null && id === excludeId) continue;
      sendWsFrame(client.socket, 0x1, data);
    }
  }

  function parseWsFrames(client, chunk) {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    while (client.buffer.length >= 2) {
      const firstByte = client.buffer[0];
      const secondByte = client.buffer[1];
      const opcode = firstByte & 0x0f;
      const masked = (secondByte & 0x80) !== 0;
      let payloadLen = secondByte & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (client.buffer.length < 4) return;
        payloadLen = client.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (client.buffer.length < 10) return;
        const bigLen = client.buffer.readBigUInt64BE(2);
        if (bigLen > 1024n * 1024n) {
          client.socket.destroy();
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (client.buffer.length < offset + maskLen + payloadLen) return;

      let maskKey = null;
      if (masked) {
        maskKey = client.buffer.subarray(offset, offset + 4);
        offset += 4;
      }

      const payload = Buffer.from(client.buffer.subarray(offset, offset + payloadLen));
      client.buffer = client.buffer.subarray(offset + payloadLen);

      if (masked && maskKey) {
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i % 4];
        }
      }

      if (opcode === 0x8) {
        sendWsFrame(client.socket, 0x8, Buffer.alloc(0));
        client.socket.end();
        return;
      } else if (opcode === 0x9) {
        sendWsFrame(client.socket, 0xa, payload);
      } else if (opcode === 0x1) {
        try {
          const msg = JSON.parse(payload.toString('utf8'));
          handleClientMessage(client, msg);
        } catch (_) {}
      }
    }
  }

  function handleClientMessage(client, msg) {
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'join': {
        const name = sanitizeName(msg.name);
        const rod = GameData.getRodById(msg.rodId);
        client.playerState = {
          id: client.id,
          name,
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 1.2,
          z: Number(msg.z) || 15,
          rotY: Number(msg.rotY) || 0,
          state: 'idle',
          rodId: rod.id,
          shirtColor: String(msg.shirtColor || '#f59e0b').slice(0, 20),
          hatColor: String(msg.hatColor || '#fde047').slice(0, 20),
          pantsColor: String(msg.pantsColor || '#1e3a8a').slice(0, 20),
          bobber: null,
          lastCatch: null
        };

        const incomingMoney = typeof msg.money === 'number' ? Math.max(0, Math.round(msg.money)) : 0;
        const incomingBiggestKg = typeof msg.biggestKg === 'number' ? Math.max(0, msg.biggestKg) : 0;
        upsertPlayerRecord(name, {
          money: incomingMoney,
          biggestKg: incomingBiggestKg,
          biggestFishName: msg.biggestFishName || '',
          biggestRarity: msg.biggestRarity || 'Common'
        });

        const others = [];
        for (const [id, other] of clients.entries()) {
          if (id !== client.id && other.playerState) {
            others.push(other.playerState);
          }
        }

        sendJson(client, {
          type: 'welcome',
          id: client.id,
          players: others,
          leaderboards: getLeaderboards()
        });

        broadcastJson({ type: 'player_join', player: client.playerState }, client.id);
        broadcastJson({ type: 'chat', system: true, text: `${name} arrived at Sunny Beach!` });
        broadcastJson({ type: 'leaderboards', leaderboards: getLeaderboards() });
        break;
      }

      case 'move': {
        if (!client.playerState) return;
        client.playerState.x = Number(msg.x) || 0;
        client.playerState.y = Number(msg.y) || 0;
        client.playerState.z = Number(msg.z) || 0;
        client.playerState.rotY = Number(msg.rotY) || 0;
        client.playerState.state = String(msg.state || 'idle').slice(0, 16);
        if (msg.rodId) {
          client.playerState.rodId = GameData.getRodById(msg.rodId).id;
        }
        if (msg.shirtColor) client.playerState.shirtColor = String(msg.shirtColor).slice(0, 20);
        if (msg.hatColor) client.playerState.hatColor = String(msg.hatColor).slice(0, 20);
        client.playerState.bobber = msg.bobber && typeof msg.bobber.x === 'number'
          ? { x: msg.bobber.x, y: msg.bobber.y, z: msg.bobber.z }
          : null;
        break;
      }

      case 'catch': {
        if (!client.playerState) return;
        const fish = GameData.getFishById(msg.fishId);
        const kg = Math.max(0.1, Math.min(10000, Math.round((Number(msg.kg) || 1) * 10) / 10));

        const prevTopKg = getLeaderboards().topFish[0]?.kg || 0;
        upsertPlayerRecord(client.playerState.name, {
          biggestKg: kg,
          biggestFishName: fish.name,
          biggestRarity: fish.rarity,
          addCaught: 1
        });

        client.playerState.lastCatch = {
          fishId: fish.id,
          fishName: fish.name,
          rarity: fish.rarity,
          kg,
          at: Date.now()
        };

        broadcastJson({
          type: 'player_catch',
          playerId: client.id,
          playerName: client.playerState.name,
          fishId: fish.id,
          fishName: fish.name,
          rarity: fish.rarity,
          kg
        });

        const order = GameData.RARITIES[fish.rarity]?.order || 1;
        if (order >= 3 || kg > prevTopKg) {
          const recordNote = kg > prevTopKg ? ' 🏆 NEW SERVER RECORD!' : '';
          broadcastJson({
            type: 'chat',
            system: true,
            rarity: fish.rarity,
            text: `${client.playerState.name} reeled in a ${kg.toFixed(1)} kg ${fish.name} (${fish.rarity})!${recordNote}`
          });
        }

        broadcastJson({ type: 'leaderboards', leaderboards: getLeaderboards() });
        break;
      }

      case 'sync_money': {
        if (!client.playerState) return;
        const money = Math.max(0, Math.round(Number(msg.money) || 0));
        upsertPlayerRecord(client.playerState.name, { money });
        broadcastJson({ type: 'leaderboards', leaderboards: getLeaderboards() });
        break;
      }

      case 'chat': {
        if (!client.playerState) return;
        const text = String(msg.text || '').trim().slice(0, 160);
        if (!text) return;
        broadcastJson({
          type: 'chat',
          system: false,
          sender: client.playerState.name,
          text
        });
        break;
      }
    }
  }

  // Broadcast world snapshot at 20Hz
  const tickTimer = setInterval(() => {
    if (clients.size === 0) return;
    const snapshot = [];
    for (const client of clients.values()) {
      if (client.playerState) snapshot.push(client.playerState);
    }
    if (snapshot.length > 0) {
      broadcastJson({ type: 'state', players: snapshot });
    }
  }, 50);
  if (tickTimer.unref) tickTimer.unref();

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/api/leaderboards') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(getLeaderboards()));
      return;
    }

    if (urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, playersOnline: clients.size }));
      return;
    }

    if (!serveStatic) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    let filePath = path.join(publicDir, urlPath === '/' ? 'index.html' : urlPath);
    filePath = path.normalize(filePath);
    if (!filePath.startsWith(publicDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(content);
    });
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '',
      ''
    ];
    socket.write(headers.join('\r\n'));

    const id = String(nextClientId++);
    const client = {
      id,
      socket,
      playerState: null,
      buffer: Buffer.alloc(0)
    };
    clients.set(id, client);

    socket.on('data', (chunk) => parseWsFrames(client, chunk));

    const cleanup = () => {
      if (!clients.has(id)) return;
      const name = client.playerState?.name;
      clients.delete(id);
      if (name) {
        broadcastJson({ type: 'player_leave', id });
        broadcastJson({ type: 'chat', system: true, text: `${name} left the beach.` });
      }
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });

  return server;
}

module.exports = { createFishingServer };
