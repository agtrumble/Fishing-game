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
  const dataDir = options.dataDir || '/tmp/simple-fishing-data';
  const serveStatic = Boolean(options.serveStatic && publicDir);
  const saveFile = path.join(dataDir, 'leaderboard.json');

  let db = {
    players: {},     // nameLower -> full profile + leaderboard stats
    banRecords: [],  // [{ id, name, nameLower, token, ip, reason, appealText, appealStatus }]
    ownerClaim: null // { token, nameLower } | null (persists across owner disconnects!)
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
          db.players = parsed.players;
          db.banRecords = Array.isArray(parsed.banRecords) ? parsed.banRecords : [];
          db.ownerClaim = parsed.ownerClaim || null;
        }
      }
    } catch (err) {
      console.warn('Storage fallback to memory:', err.message);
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
      } catch (_) {}
    }, 350);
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
    const cleaned = String(name || '')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .slice(0, 18);
    return cleaned || 'Angler';
  }

  function hashPassword(password, salt) {
    return crypto.scryptSync(String(password), String(salt), 32).toString('hex');
  }

  function verifyPassword(password, salt, expectedHex) {
    try {
      const actual = Buffer.from(hashPassword(password, salt), 'hex');
      const expected = Buffer.from(String(expectedHex || ''), 'hex');
      if (actual.length !== expected.length) return false;
      return crypto.timingSafeEqual(actual, expected);
    } catch (_) {
      return false;
    }
  }

  function findBanRecord(nameLower, token, ip) {
    return db.banRecords.find((r) =>
      (token && r.token && r.token === token) ||
      (ip && ip !== 'unknown' && r.ip && r.ip === ip) ||
      (nameLower && r.nameLower === nameLower)
    ) || null;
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
      passwordHash: '',
      passwordSalt: '',
      authProof: '',
      profileData: null,
      updatedAt: Date.now()
    };

    existing.name = name;
    if (patch.passwordHash) existing.passwordHash = patch.passwordHash;
    if (patch.passwordSalt) existing.passwordSalt = patch.passwordSalt;
    if (patch.authProof) existing.authProof = patch.authProof;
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
    if (patch.profileData && typeof patch.profileData === 'object') {
      existing.profileData = patch.profileData;
    }
    existing.updatedAt = Date.now();
    db.players[key] = existing;
    scheduleSaveDb();
    return existing;
  }

  const clients = new Map();
  let nextClientId = 1;
  let activeOwnerSocketId = null;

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
      if (client.bannedRecord) continue;
      sendWsFrame(client.socket, 0x1, data);
    }
  }

  function sendBansToOwner() {
    if (!activeOwnerSocketId) return;
    const ownerClient = clients.get(activeOwnerSocketId);
    if (ownerClient && ownerClient.isOwner) {
      sendJson(ownerClient, { type: 'owner_bans', bans: db.banRecords });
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

    // Banned clients may ONLY submit an appeal
    if (client.bannedRecord) {
      if (msg.type === 'appeal_request') {
        const rec = db.banRecords.find((b) => b.id === client.bannedRecord.id);
        if (rec && rec.appealStatus !== 'pending') {
          rec.appealText = String(msg.message || 'Please unban me!').trim().slice(0, 180) || 'Please unban me!';
          rec.appealStatus = 'pending';
          client.bannedRecord = rec;
          scheduleSaveDb();
          sendJson(client, { type: 'appeal_sent' });
          sendBansToOwner();
        }
      }
      return;
    }

    switch (msg.type) {
      case 'join': {
        const rawTrimmed = String(msg.name || '').replace(/[^\w\s-]/g, '').trim().slice(0, 18);
        if (rawTrimmed.length < 2) {
          sendJson(client, { type: 'auth_error', message: 'Username must be at least 2 characters (letters, numbers, spaces, _ or -).' });
          return;
        }
        const name = rawTrimmed;
        const key = name.toLowerCase();
        const token = String(msg.clientToken || '').slice(0, 64);
        client.clientToken = token;

        const banMatch = findBanRecord(key, token, client.ip);
        if (banMatch) {
          // Bind any new name/token they tried onto the ban record so changing names never bypasses
          if (token && !banMatch.token) banMatch.token = token;
          scheduleSaveDb();
          client.bannedRecord = banMatch;
          sendJson(client, {
            type: 'banned',
            reason: banMatch.reason || 'You are banned from Simple Fishing.',
            appealStatus: banMatch.appealStatus || 'none'
          });
          return;
        }

        const authMode = msg.authMode === 'register' ? 'register' : (msg.authMode === 'reconnect' ? 'reconnect' : 'login');
        const password = String(msg.password || '');
        const existing = db.players[key];
        let passwordSalt = existing?.passwordSalt || '';
        let passwordHash = existing?.passwordHash || '';
        let authProof = existing?.authProof || '';

        if (authMode === 'reconnect') {
          if (!existing || !existing.authProof || String(msg.authProof || '') !== existing.authProof) {
            sendJson(client, { type: 'auth_error', message: 'Session expired. Please log in again.' });
            return;
          }
        } else {
          if (password.length < 4) {
            sendJson(client, { type: 'auth_error', message: 'Password must be at least 4 characters long.' });
            return;
          }
          if (authMode === 'register') {
            if (existing && existing.passwordHash) {
              sendJson(client, { type: 'auth_error', message: 'That username is already taken! Try Log In or choose another username.' });
              return;
            }
            passwordSalt = crypto.randomBytes(8).toString('hex');
            passwordHash = hashPassword(password, passwordSalt);
            authProof = crypto.randomBytes(16).toString('hex');
          } else {
            if (!existing) {
              sendJson(client, { type: 'auth_error', message: 'No account with that username exists yet. Switch to Create Account!' });
              return;
            }
            if (existing.passwordHash) {
              if (!verifyPassword(password, existing.passwordSalt, existing.passwordHash)) {
                sendJson(client, { type: 'auth_error', message: 'Incorrect password! Please try again.' });
                return;
              }
            } else {
              // Migrate legacy password-less account on first login
              passwordSalt = crypto.randomBytes(8).toString('hex');
              passwordHash = hashPassword(password, passwordSalt);
            }
            if (!authProof) authProof = crypto.randomBytes(16).toString('hex');
          }
        }

        const wasJoined = Boolean(client.playerState);
        const rod = GameData.getRodById(msg.rodId);
        const safeRodId = (rod.ownerOnly && !client.isOwner) ? 'driftwood' : rod.id;

        client.playerState = {
          id: client.id,
          name,
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 1.2,
          z: Number(msg.z) || 15,
          rotY: Number(msg.rotY) || 0,
          state: 'idle',
          rodId: safeRodId,
          hatId: String(msg.hatId || 'bucket').slice(0, 24),
          accessoryId: String(msg.accessoryId || 'none').slice(0, 24),
          shirtColor: String(msg.shirtColor || '#f59e0b').slice(0, 20),
          hatColor: String(msg.hatColor || '#fde047').slice(0, 20),
          pantsColor: String(msg.pantsColor || '#1e3a8a').slice(0, 20),
          ownerTexture: client.isOwner ? String(msg.ownerTexture || 'none').slice(0, 20) : 'none',
          isOwner: Boolean(client.isOwner),
          showOwnerTag: Boolean(client.isOwner && msg.showOwnerTag !== false),
          flying: false,
          bobber: null,
          lastCatch: null
        };

        const incomingMoney = typeof msg.money === 'number' ? Math.max(0, Math.round(msg.money)) : 0;
        const incomingBiggestKg = typeof msg.biggestKg === 'number' ? Math.max(0, msg.biggestKg) : 0;
        const useProfileData = (authMode === 'register' || !existing?.profileData)
          ? (msg.profileData || existing?.profileData || null)
          : existing.profileData;

        upsertPlayerRecord(name, {
          passwordHash,
          passwordSalt,
          authProof,
          money: authMode === 'register' ? Math.max(incomingMoney, existing?.money || 0) : (existing?.money || 0),
          biggestKg: incomingBiggestKg,
          biggestFishName: msg.biggestFishName || '',
          biggestRarity: msg.biggestRarity || 'Common',
          profileData: useProfileData
        });

        const others = [];
        for (const [id, other] of clients.entries()) {
          if (id !== client.id && other.playerState && !other.bannedRecord) {
            others.push(other.playerState);
          }
        }

        sendJson(client, {
          type: 'welcome',
          id: client.id,
          name,
          authProof,
          players: others,
          leaderboards: getLeaderboards(),
          savedProfile: db.players[key]?.profileData || null
        });

        broadcastJson({ type: 'player_join', player: client.playerState }, client.id);
        if (!wasJoined) {
          broadcastJson({ type: 'chat', system: true, text: `${name} arrived at the beach!` });
        }
        broadcastJson({ type: 'leaderboards', leaderboards: getLeaderboards() });
        break;
      }

      case 'save_sync': {
        if (!client.playerState || !msg.profileData) return;
        const p = msg.profileData;
        upsertPlayerRecord(client.playerState.name, {
          money: typeof p.money === 'number' ? p.money : undefined,
          profileData: p
        });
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
        client.playerState.flying = Boolean(client.isOwner && msg.flying);
        client.playerState.showOwnerTag = Boolean(client.isOwner && msg.showOwnerTag !== false);
        client.playerState.ownerTexture = client.isOwner ? String(msg.ownerTexture || 'none').slice(0, 20) : 'none';
        if (msg.rodId) {
          const r = GameData.getRodById(msg.rodId);
          client.playerState.rodId = (r.ownerOnly && !client.isOwner) ? 'driftwood' : r.id;
        }
        if (msg.hatId) client.playerState.hatId = String(msg.hatId).slice(0, 24);
        if (msg.accessoryId) client.playerState.accessoryId = String(msg.accessoryId).slice(0, 24);
        if (msg.shirtColor) client.playerState.shirtColor = String(msg.shirtColor).slice(0, 20);
        if (msg.hatColor) client.playerState.hatColor = String(msg.hatColor).slice(0, 20);
        if (msg.pantsColor) client.playerState.pantsColor = String(msg.pantsColor).slice(0, 20);
        client.playerState.bobber = msg.bobber && typeof msg.bobber.x === 'number'
          ? { x: msg.bobber.x, y: msg.bobber.y, z: msg.bobber.z }
          : null;
        break;
      }

      case 'catch': {
        if (!client.playerState) return;
        const fish = GameData.getFishById(msg.fishId);
        const kg = Math.max(0.1, Math.min(25000, Math.round((Number(msg.kg) || 1) * 10) / 10));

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

        if (!client.isOwner && !GameData.QUICK_CHATS.includes(text)) {
          return;
        }

        broadcastJson({
          type: 'chat',
          system: false,
          playerId: client.id,
          sender: client.playerState.name,
          isOwner: Boolean(client.isOwner && client.playerState.showOwnerTag),
          text
        });
        break;
      }

      case 'claim_owner': {
        if (!client.playerState) return;
        if (msg.code !== 'ooo000') return;
        const token = client.clientToken || String(msg.clientToken || '').slice(0, 64);

        // Persistent single-owner lock: even if owner logs off, nobody else can claim it!
        if (db.ownerClaim && db.ownerClaim.token !== token) {
          sendJson(client, { type: 'owner_status', granted: false });
          return;
        }

        db.ownerClaim = {
          token,
          nameLower: client.playerState.name.toLowerCase()
        };
        scheduleSaveDb();

        activeOwnerSocketId = client.id;
        client.isOwner = true;
        client.playerState.isOwner = true;
        client.playerState.showOwnerTag = true;
        sendJson(client, { type: 'owner_status', granted: true, bans: db.banRecords });
        break;
      }

      case 'release_owner': {
        if (!client.isOwner) return;
        client.isOwner = false;
        if (client.playerState) {
          client.playerState.isOwner = false;
          client.playerState.showOwnerTag = false;
          client.playerState.flying = false;
          client.playerState.ownerTexture = 'none';
          if (GameData.getRodById(client.playerState.rodId).ownerOnly) {
            client.playerState.rodId = 'driftwood';
          }
        }
        db.ownerClaim = null;
        if (activeOwnerSocketId === client.id) activeOwnerSocketId = null;
        scheduleSaveDb();
        sendJson(client, { type: 'owner_status', granted: false, released: true });
        break;
      }

      case 'owner_action': {
        if (!client.isOwner || !client.playerState) return;
        const targetId = msg.targetId;
        const targets = targetId === 'all'
          ? Array.from(clients.values()).filter((c) => c.playerState && !c.bannedRecord)
          : (clients.get(targetId)?.playerState && !clients.get(targetId).bannedRecord ? [clients.get(targetId)] : []);

        switch (msg.action) {
          case 'give_money': {
            const amt = Math.max(1, Math.min(10000000, Math.round(Number(msg.amount) || 0)));
            for (const t of targets) sendJson(t, { type: 'owner_grant', kind: 'money', amount: amt });
            break;
          }
          case 'take_money': {
            const amt = Math.max(1, Math.min(10000000, Math.round(Number(msg.amount) || 0)));
            for (const t of targets) sendJson(t, { type: 'owner_grant', kind: 'take_money', amount: amt });
            break;
          }
          case 'give_fish': {
            const fish = GameData.getFishById(msg.fishId);
            const kg = Math.max(0.1, Math.min(25000, Math.round((Number(msg.kg) || fish.maxKg) * 10) / 10));
            for (const t of targets) sendJson(t, { type: 'owner_grant', kind: 'fish', fishId: fish.id, kg });
            break;
          }
          case 'give_rod': {
            const rod = GameData.getRodById(msg.rodId);
            for (const t of targets) sendJson(t, { type: 'owner_grant', kind: 'rod', rodId: rod.id });
            break;
          }
          case 'set_luck': {
            const luckBonus = Math.max(0.25, Math.min(20, Number(msg.luckBonus) || 1));
            for (const t of targets) sendJson(t, { type: 'owner_grant', kind: 'luck', luckBonus });
            break;
          }
          case 'screen_msg': {
            const bannerText = String(msg.text || '').trim().slice(0, 140);
            if (!bannerText) return;
            for (const t of targets) {
              sendJson(t, { type: 'screen_banner', text: bannerText, from: client.playerState.name });
            }
            break;
          }
          case 'kick': {
            for (const t of targets) {
              if (t.id === client.id) continue;
              sendJson(t, { type: 'kicked', reason: 'You were kicked by the server owner.' });
              setTimeout(() => t.socket.end(), 120);
            }
            break;
          }
          case 'ban': {
            for (const t of targets) {
              if (t.id === client.id) continue;
              const banKey = t.playerState.name.toLowerCase();
              const record = {
                id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: t.playerState.name,
                nameLower: banKey,
                token: t.clientToken || '',
                ip: t.ip || '',
                reason: 'Banned by the server owner.',
                appealText: '',
                appealStatus: 'none'
              };
              db.banRecords.push(record);
              scheduleSaveDb();

              const leftName = t.playerState.name;
              const leftId = t.id;
              t.bannedRecord = record;
              t.playerState = null;
              broadcastJson({ type: 'player_leave', id: leftId });
              broadcastJson({ type: 'chat', system: true, text: `${leftName} was banned.` });
              sendJson(t, {
                type: 'banned',
                reason: record.reason,
                appealStatus: 'none'
              });
            }
            sendBansToOwner();
            break;
          }
          case 'unban_record': {
            const banId = String(msg.banId || '');
            const rec = db.banRecords.find((b) => b.id === banId);
            if (!rec) return;
            db.banRecords = db.banRecords.filter((b) => b.id !== banId);
            scheduleSaveDb();
            for (const c of clients.values()) {
              if (c.bannedRecord && c.bannedRecord.id === banId) {
                c.bannedRecord = null;
                sendJson(c, { type: 'unbanned' });
              }
            }
            sendBansToOwner();
            break;
          }
          case 'decline_appeal': {
            const banId = String(msg.banId || '');
            const rec = db.banRecords.find((b) => b.id === banId);
            if (!rec) return;
            rec.appealStatus = 'declined';
            scheduleSaveDb();
            for (const c of clients.values()) {
              if (c.bannedRecord && c.bannedRecord.id === banId) {
                c.bannedRecord = rec;
                sendJson(c, { type: 'appeal_declined' });
              }
            }
            sendBansToOwner();
            break;
          }
        }
        break;
      }
    }
  }

  const tickTimer = setInterval(() => {
    if (clients.size === 0) return;
    const snapshot = [];
    for (const client of clients.values()) {
      if (client.playerState && !client.bannedRecord) snapshot.push(client.playerState);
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

    const fwd = req.headers['x-forwarded-for'];
    const ip = (typeof fwd === 'string' ? fwd.split(',')[0].trim() : '') || socket.remoteAddress || 'unknown';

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
      ip,
      clientToken: '',
      bannedRecord: null,
      playerState: null,
      isOwner: false,
      buffer: Buffer.alloc(0)
    };
    clients.set(id, client);

    socket.on('data', (chunk) => parseWsFrames(client, chunk));

    const cleanup = () => {
      if (!clients.has(id)) return;
      const name = client.playerState?.name;
      if (activeOwnerSocketId === id) activeOwnerSocketId = null;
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
