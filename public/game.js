(function () {
  const { RARITIES, RODS, FISH_INDEX, getRodById, getFishById, rollCatch } = window.GameData;
  const {
    createBeachWorld,
    createFishermanModel,
    createNameSprite,
    getGroundHeight,
    getFishingZone,
    isOnPier
  } = window.BeachWorld;

  // =============================================
  // WEB AUDIO SOUND EFFECTS (Zero external files)
  // =============================================
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, dur, type = 'sine', gainVal = 0.12, slideTo = null) {
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  const SFX = {
    cast: () => playTone(260, 0.22, 'triangle', 0.14, 520),
    splash: () => playTone(180, 0.25, 'sine', 0.16, 75),
    bite: () => {
      playTone(660, 0.1, 'square', 0.1);
      setTimeout(() => playTone(880, 0.14, 'square', 0.1), 90);
    },
    catch: () => {
      playTone(523, 0.12, 'triangle', 0.14);
      setTimeout(() => playTone(659, 0.12, 'triangle', 0.14), 100);
      setTimeout(() => playTone(784, 0.24, 'triangle', 0.16), 200);
    },
    fail: () => playTone(280, 0.3, 'sawtooth', 0.1, 110),
    cash: () => {
      playTone(987, 0.08, 'sine', 0.14);
      setTimeout(() => playTone(1318, 0.2, 'sine', 0.14), 75);
    }
  };

  // =============================================
  // PLAYER SAVE PROFILE
  // =============================================
  const STORAGE_KEY = 'how_to_fish_beach_save_v1';
  const SHIRT_COLORS = ['#f59e0b', '#ef4444', '#0ea5e9', '#22c55e', '#a855f7', '#ec4899', '#334155'];
  const HAT_COLORS = ['#fde047', '#f8fafc', '#fb923c', '#38bdf8', '#4ade80', '#f472b6', '#1e293b'];

  function loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return {
      name: 'Angler' + Math.floor(100 + Math.random() * 900),
      shirtColor: SHIRT_COLORS[0],
      hatColor: HAT_COLORS[0],
      money: 0,
      ownedRods: ['driftwood'],
      equippedRodId: 'driftwood',
      bucket: [],
      indexStats: {} // { fishId: { count, bestKg } }
    };
  }

  const profile = loadProfile();
  function saveProfile() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (_) {}
  }

  function getPersonalBestFish() {
    let bestKg = 0;
    let bestFishName = '';
    let bestRarity = 'Common';
    for (const [fishId, st] of Object.entries(profile.indexStats)) {
      if ((st.bestKg || 0) > bestKg) {
        const f = getFishById(fishId);
        bestKg = st.bestKg;
        bestFishName = f.name;
        bestRarity = f.rarity;
      }
    }
    return { bestKg, bestFishName, bestRarity };
  }

  // =============================================
  // THREE.JS SCENE & WORLD INIT
  // =============================================
  const canvas = document.getElementById('game-canvas');
  const isChromebook = /CrOS/i.test(navigator.userAgent || '') || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  let qualityMode = isChromebook ? 'fast' : 'high';

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isChromebook, powerPreference: 'high-performance' });
  function applyQualityMode(mode) {
    qualityMode = mode;
    const isFast = mode === 'fast';
    renderer.setPixelRatio(isFast ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isFast;
    if (!isFast) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(window.innerWidth, window.innerHeight);
    const qBtn = document.getElementById('btn-quality');
    if (qBtn) qBtn.textContent = isFast ? '⚙️ Fast (CB)' : '⚙️ High';
  }
  applyQualityMode(qualityMode);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 300);

  const world = createBeachWorld(scene);

  // Local Player Model
  const localAvatar = createFishermanModel({
    shirtColor: profile.shirtColor,
    hatColor: profile.hatColor,
    pantsColor: '#1e3a8a'
  });
  localAvatar.setRodStyle(getRodById(profile.equippedRodId));
  scene.add(localAvatar.root);

  const playerState = {
    x: 0,
    y: getGroundHeight(0, 15),
    z: 15,
    vy: 0,
    rotY: Math.PI, // face the ocean (-Z)
    onGround: true,
    animState: 'idle',
    walkPhase: 0
  };
  localAvatar.root.position.set(playerState.x, playerState.y, playerState.z);
  localAvatar.root.rotation.y = playerState.rotY;

  // Bobber & Fishing Line for Local Player
  const bobberGroup = new THREE.Group();
  const bobTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xef4444 })
  );
  const bobBot = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xffffff })
  );
  bobberGroup.add(bobTop, bobBot);
  bobberGroup.visible = false;
  scene.add(bobberGroup);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3()
  ]);
  const lineMesh = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85 })
  );
  lineMesh.visible = false;
  scene.add(lineMesh);

  // Celebratory 3D Caught Fish Mesh above player
  const catchPropGroup = new THREE.Group();
  const propBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8 })
  );
  propBody.scale.set(0.55, 0.75, 1.45);
  const propTail = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.4, 4),
    new THREE.MeshStandardMaterial({ color: 0xfacc15 })
  );
  propTail.rotation.x = Math.PI / 2;
  propTail.position.z = -0.58;
  catchPropGroup.add(propBody, propTail);
  catchPropGroup.visible = false;
  scene.add(catchPropGroup);
  let catchPropTimer = 0;

  // =============================================
  // FISHING & FISCH MINIGAME STATE
  // =============================================
  const fishing = {
    phase: 'idle', // 'idle' | 'charging' | 'flying' | 'waiting' | 'bite' | 'reeling'
    charge: 0,
    bobberPos: new THREE.Vector3(),
    bobberVel: new THREE.Vector3(),
    waitTimer: 0,
    biteTimer: 0,
    hookedRoll: null,
    // Fisch bar mechanics
    barPos: 0.35,      // left edge [0 .. 1 - barWidth]
    barVel: 0,
    barWidth: 0.28,
    fishPos: 0.5,      // [0.04 .. 0.96]
    fishTarget: 0.5,
    fishMoveTimer: 0,
    progress: 0.32,
    holdingInput: false
  };

  // =============================================
  // MULTIPLAYER WEBSOCKET CLIENT
  // =============================================
  let ws = null;
  let myNetId = null;
  let isOnline = false;
  let reconnectTimer = null;
  const remotePlayers = new Map(); // id -> { avatar, nameSprite, bobber, line, targetX, targetY, targetZ, targetRotY, state, bobberPos }
  let serverLeaderboards = { topMoney: [], topFish: [] };
  let activeLbTab = 'money';

  function scheduleReconnect() {
    if (reconnectTimer || window.location.protocol === 'file:' || !started) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!isOnline && started) connectMultiplayer();
    }, 4000);
  }

  function connectMultiplayer() {
    if (window.location.protocol === 'file:') {
      setConnStatus(false, 'Offline Solo Mode (deploy to Netlify or run server.js)');
      updateLocalLeaderboards();
      return;
    }

    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      ws = new WebSocket(url);
    } catch (_) {
      setConnStatus(false, 'Offline Solo Mode — retrying...');
      updateLocalLeaderboards();
      scheduleReconnect();
      return;
    }

    ws.addEventListener('open', () => {
      isOnline = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      setConnStatus(true, 'Online · Sunny Beach');
      const best = getPersonalBestFish();
      ws.send(JSON.stringify({
        type: 'join',
        name: profile.name,
        shirtColor: profile.shirtColor,
        hatColor: profile.hatColor,
        rodId: profile.equippedRodId,
        x: playerState.x,
        y: playerState.y,
        z: playerState.z,
        rotY: playerState.rotY,
        money: profile.money,
        biggestKg: best.bestKg,
        biggestFishName: best.bestFishName,
        biggestRarity: best.bestRarity
      }));
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      handleServerMessage(msg);
    });

    ws.addEventListener('close', () => {
      isOnline = false;
      setConnStatus(false, 'Reconnecting...');
      for (const id of remotePlayers.keys()) removeRemotePlayer(id);
      updateLocalLeaderboards();
      scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      isOnline = false;
      setConnStatus(false, 'Offline Solo Mode — retrying...');
      updateLocalLeaderboards();
      scheduleReconnect();
    });
  }

  function sendNet(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  }

  function handleServerMessage(msg) {
    switch (msg.type) {
      case 'welcome':
        myNetId = msg.id;
        if (Array.isArray(msg.players)) {
          for (const p of msg.players) upsertRemotePlayer(p);
        }
        if (msg.leaderboards) {
          serverLeaderboards = msg.leaderboards;
          renderLeaderboard();
        }
        break;
      case 'player_join':
        if (msg.player && msg.player.id !== myNetId) {
          upsertRemotePlayer(msg.player);
        }
        break;
      case 'player_leave':
        removeRemotePlayer(msg.id);
        break;
      case 'state':
        if (Array.isArray(msg.players)) {
          for (const p of msg.players) {
            if (p.id === myNetId) continue;
            upsertRemotePlayer(p);
          }
        }
        break;
      case 'leaderboards':
        if (msg.leaderboards) {
          serverLeaderboards = msg.leaderboards;
          renderLeaderboard();
        }
        break;
      case 'chat':
        appendChat(msg);
        break;
      case 'player_catch':
        if (msg.playerId !== myNetId) {
          showCenterToast(`${msg.playerName} caught a ${msg.kg.toFixed(1)} kg ${msg.fishName}!`, msg.rarity);
        }
        break;
    }
  }

  function upsertRemotePlayer(p) {
    let rp = remotePlayers.get(p.id);
    if (!rp) {
      const avatar = createFishermanModel({
        shirtColor: p.shirtColor,
        hatColor: p.hatColor,
        pantsColor: p.pantsColor || '#1e3a8a'
      });
      avatar.setRodStyle(getRodById(p.rodId));
      const nameSprite = createNameSprite(p.name || 'Angler');
      nameSprite.position.set(0, 2.95, 0);
      avatar.root.add(nameSprite);
      avatar.root.position.set(p.x || 0, p.y || 1, p.z || 15);
      scene.add(avatar.root);

      const bobber = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444 })
      );
      bobber.visible = false;
      scene.add(bobber);

      const rLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const rLine = new THREE.Line(rLineGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
      rLine.visible = false;
      scene.add(rLine);

      rp = {
        id: p.id,
        avatar,
        bobber,
        line: rLine,
        targetX: p.x || 0,
        targetY: p.y || 1,
        targetZ: p.z || 15,
        targetRotY: p.rotY || 0,
        state: p.state || 'idle',
        bobberPos: p.bobber || null,
        walkPhase: 0,
        rodId: p.rodId
      };
      remotePlayers.set(p.id, rp);
    } else {
      rp.targetX = p.x;
      rp.targetY = p.y;
      rp.targetZ = p.z;
      rp.targetRotY = p.rotY;
      rp.state = p.state || 'idle';
      rp.bobberPos = p.bobber || null;
      if (p.rodId && p.rodId !== rp.rodId) {
        rp.rodId = p.rodId;
        rp.avatar.setRodStyle(getRodById(p.rodId));
      }
      rp.avatar.setOutfit(p.shirtColor, p.hatColor);
    }
  }

  function removeRemotePlayer(id) {
    const rp = remotePlayers.get(id);
    if (!rp) return;
    scene.remove(rp.avatar.root);
    scene.remove(rp.bobber);
    scene.remove(rp.line);
    remotePlayers.delete(id);
  }

  function updateLocalLeaderboards() {
    if (isOnline) return;
    const best = getPersonalBestFish();
    serverLeaderboards = {
      topMoney: [{ name: profile.name, money: profile.money }],
      topFish: best.bestKg > 0
        ? [{ name: profile.name, kg: best.bestKg, fishName: best.bestFishName, rarity: best.bestRarity }]
        : []
    };
    renderLeaderboard();
  }

  // =============================================
  // INPUT & CAMERA CONTROLS
  // =============================================
  const keys = {};
  let camYaw = 0; // looking from +Z toward ocean (-Z)
  let camPitch = 0.36;
  let camDist = 9.0;
  let isRightDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let started = false;

  function isModalOpen() {
    return document.querySelectorAll('.modal-backdrop.open').length > 0;
  }

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === chatInput) {
      if (e.key === 'Enter') {
        const txt = chatInput.value.trim();
        if (txt) {
          if (isOnline) sendNet({ type: 'chat', text: txt });
          else appendChat({ sender: profile.name, text: txt });
        }
        chatInput.value = '';
        chatInput.blur();
      } else if (e.key === 'Escape') {
        chatInput.blur();
      }
      return;
    }

    if (e.key === 'Enter' && started && !isModalOpen()) {
      e.preventDefault();
      chatInput.focus();
      return;
    }

    keys[e.code] = true;

    if (!started) return;

    if (e.code === 'Space') {
      if (fishing.phase === 'reeling') {
        fishing.holdingInput = true;
        e.preventDefault();
      } else if (fishing.phase === 'bite') {
        startReelingMinigame();
        e.preventDefault();
      } else if (!isModalOpen() && playerState.onGround) {
        playerState.vy = 7.4;
        playerState.onGround = false;
      }
    }

    if (e.code === 'KeyI' && !isModalOpen()) openFishIndex();
    if (e.code === 'KeyC' && !isModalOpen()) togglePointerLook();
    if (e.code === 'KeyL' && !isModalOpen()) {
      document.getElementById('leaderboard-panel').classList.toggle('collapsed');
    }
    if (e.code === 'KeyF' && !isModalOpen()) {
      triggerNearbyInteract();
    }
    if (e.code === 'Escape') {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      closeAllModals();
    }
  });

  function togglePointerLook() {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    } else if (canvas.requestPointerLock) {
      canvas.requestPointerLock();
    }
  }

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    const lookBtn = document.getElementById('btn-look');
    if (lookBtn) lookBtn.classList.toggle('primary', locked);
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'Space') {
      fishing.holdingInput = false;
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('mousedown', (e) => {
    ensureAudio();
    if (!started || isModalOpen()) return;
    if (e.button === 2) {
      isRightDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    } else if (e.button === 0) {
      handlePrimaryPress();
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && started && !isModalOpen()) {
      camYaw -= (e.movementX || 0) * 0.0045;
      camPitch = Math.max(0.12, Math.min(1.05, camPitch + (e.movementY || 0) * 0.004));
      return;
    }
    if (!isRightDragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    camYaw -= dx * 0.0065;
    camPitch = Math.max(0.12, Math.min(1.05, camPitch + dy * 0.005));
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) isRightDragging = false;
    if (e.button === 0) handlePrimaryRelease();
  });

  canvas.addEventListener('wheel', (e) => {
    camDist = Math.max(4.5, Math.min(16, camDist + e.deltaY * 0.008));
  }, { passive: true });

  // Also support touch/pointer on the Fisch minigame box directly
  const fischEl = document.getElementById('fisch-minigame');
  fischEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (fishing.phase === 'reeling') fishing.holdingInput = true;
  });
  window.addEventListener('pointerup', () => {
    fishing.holdingInput = false;
  });

  // =============================================
  // FISHING LOGIC & FISCH REEL BAR
  // =============================================
  function canCastHere() {
    // Allow casting from pier or near water/beach facing ocean
    return isOnPier(playerState.x, playerState.z) || playerState.z < 15.5;
  }

  function handlePrimaryPress() {
    if (fishing.phase === 'idle') {
      if (!canCastHere()) {
        showCenterToast('Walk closer to the ocean or onto the pier to cast!', 'Common');
        return;
      }
      fishing.phase = 'charging';
      fishing.charge = 0;
      document.getElementById('cast-power-wrap').style.display = 'block';
    } else if (fishing.phase === 'waiting') {
      // Cancel cast early
      cancelFishing();
    } else if (fishing.phase === 'bite') {
      startReelingMinigame();
    } else if (fishing.phase === 'reeling') {
      fishing.holdingInput = true;
    }
  }

  function handlePrimaryRelease() {
    if (fishing.phase === 'reeling') {
      fishing.holdingInput = false;
      return;
    }
    if (fishing.phase === 'charging') {
      document.getElementById('cast-power-wrap').style.display = 'none';
      launchBobber(Math.max(0.25, fishing.charge));
    }
  }

  function launchBobber(power) {
    fishing.phase = 'flying';
    const dirX = Math.sin(playerState.rotY);
    const dirZ = Math.cos(playerState.rotY);

    const startPos = new THREE.Vector3(
      playerState.x + dirX * 1.4,
      playerState.y + 2.3,
      playerState.z + dirZ * 1.4
    );
    fishing.bobberPos.copy(startPos);
    const speed = 9 + power * 15;
    fishing.bobberVel.set(dirX * speed, 4.5 + power * 4.5, dirZ * speed);

    bobberGroup.position.copy(startPos);
    bobberGroup.visible = true;
    lineMesh.visible = true;
    SFX.cast();
  }

  function cancelFishing() {
    fishing.phase = 'idle';
    fishing.holdingInput = false;
    bobberGroup.visible = false;
    lineMesh.visible = false;
    document.getElementById('bite-alert').style.display = 'none';
    document.getElementById('fisch-minigame').style.display = 'none';
    document.getElementById('cast-power-wrap').style.display = 'none';
  }

  function startReelingMinigame() {
    const rod = getRodById(profile.equippedRodId);
    const zone = getFishingZone(fishing.bobberPos.z);
    const roll = rollCatch(rod.id, zone);

    fishing.hookedRoll = roll;
    fishing.phase = 'reeling';
    fishing.barWidth = rod.control;
    fishing.barPos = 0.5 - rod.control / 2;
    fishing.barVel = 0;
    fishing.fishPos = 0.5;
    fishing.fishTarget = 0.25 + Math.random() * 0.5;
    fishing.fishMoveTimer = 0.3;
    fishing.progress = 0.34;
    fishing.holdingInput = false;

    document.getElementById('bite-alert').style.display = 'none';
    const barEl = document.getElementById('fisch-control-bar');
    barEl.style.width = `${(fishing.barWidth * 100).toFixed(1)}%`;

    const warnEl = document.getElementById('fisch-warning');
    warnEl.style.display = roll.overweight ? 'inline' : 'none';
    warnEl.textContent = `⚠ HEAVY (${roll.kg.toFixed(1)}kg > ${rod.maxKg}kg Max)`;

    document.getElementById('fisch-minigame').style.display = 'block';
  }

  function updateFishing(dt, elapsed) {
    if (fishing.phase === 'charging') {
      fishing.charge = Math.min(1, fishing.charge + dt * 1.15);
      document.getElementById('cast-fill').style.width = `${Math.round(fishing.charge * 100)}%`;
    } else if (fishing.phase === 'flying') {
      fishing.bobberVel.y -= 18 * dt;
      fishing.bobberPos.addScaledVector(fishing.bobberVel, dt);
      bobberGroup.position.copy(fishing.bobberPos);

      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      // Landed in water?
      if (fishing.bobberPos.z < 6.8 && fishing.bobberPos.y <= waveY) {
        fishing.bobberPos.y = waveY;
        fishing.phase = 'waiting';
        const rod = getRodById(profile.equippedRodId);
        fishing.waitTimer = (1.6 + Math.random() * 2.6) / (rod.lureSpeed || 1);
        SFX.splash();
      } else if (fishing.bobberPos.z >= 6.8 && fishing.bobberPos.y <= getGroundHeight(fishing.bobberPos.x, fishing.bobberPos.z)) {
        // Landed on dry sand!
        showCenterToast('Cast into the blue ocean water, not the sand!', 'Common');
        cancelFishing();
      }
    } else if (fishing.phase === 'waiting') {
      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      fishing.bobberPos.y = waveY + Math.sin(elapsed * 4) * 0.04;
      bobberGroup.position.copy(fishing.bobberPos);

      fishing.waitTimer -= dt;
      if (fishing.waitTimer <= 0) {
        fishing.phase = 'bite';
        fishing.biteTimer = 2.6;
        document.getElementById('bite-alert').style.display = 'block';
        SFX.bite();
      }
    } else if (fishing.phase === 'bite') {
      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      fishing.bobberPos.y = waveY - 0.14 + Math.sin(elapsed * 22) * 0.09;
      bobberGroup.position.copy(fishing.bobberPos);

      fishing.biteTimer -= dt;
      if (fishing.biteTimer <= 0) {
        showCenterToast('Too slow! The fish got away.', 'Common');
        SFX.fail();
        cancelFishing();
      }
    } else if (fishing.phase === 'reeling') {
      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      fishing.bobberPos.y = waveY - 0.06 + Math.sin(elapsed * 18) * 0.08;
      bobberGroup.position.copy(fishing.bobberPos);

      updateFischMinigame(dt);
    }

    // Update 3D Fishing Line from rod tip to bobber
    if (lineMesh.visible) {
      localAvatar.root.updateMatrixWorld(true);
      const tipWorld = new THREE.Vector3();
      localAvatar.rodTipMarker.getWorldPosition(tipWorld);
      const posArr = lineMesh.geometry.attributes.position;
      posArr.setXYZ(0, tipWorld.x, tipWorld.y, tipWorld.z);
      posArr.setXYZ(1, fishing.bobberPos.x, fishing.bobberPos.y, fishing.bobberPos.z);
      posArr.needsUpdate = true;
    }
  }

  function updateFischMinigame(dt) {
    const rod = getRodById(profile.equippedRodId);
    const roll = fishing.hookedRoll;
    const diff = roll.fish.difficulty;

    // 1. Control Bar Physics (Hold Click/Space accelerates right; Release pulls left)
    const accel = fishing.holdingInput ? 2.65 : -2.15;
    fishing.barVel += accel * dt;
    fishing.barVel *= Math.pow(0.08, dt); // gentle damping so it feels snappy
    fishing.barPos += fishing.barVel * dt;

    const maxLeft = 1 - fishing.barWidth;
    if (fishing.barPos < 0) {
      fishing.barPos = 0;
      fishing.barVel = Math.max(0, -fishing.barVel * 0.28);
    } else if (fishing.barPos > maxLeft) {
      fishing.barPos = maxLeft;
      fishing.barVel = Math.min(0, -fishing.barVel * 0.28);
    }

    // 2. Fish AI Darting (calmed by Rod Resilience)
    const calmFactor = 1 - rod.resilience * 0.72;
    const overweightBoost = roll.overweight ? 1.38 : 1.0;
    const effectiveDiff = Math.min(1.25, diff * calmFactor * overweightBoost);

    fishing.fishMoveTimer -= dt;
    if (fishing.fishMoveTimer <= 0) {
      const maxJump = 0.22 + effectiveDiff * 0.55;
      const delta = (Math.random() * 2 - 1) * maxJump;
      fishing.fishTarget = Math.max(0.04, Math.min(0.96, fishing.fishPos + delta));
      fishing.fishMoveTimer = Math.max(0.18, 0.95 - effectiveDiff * 0.65) + Math.random() * 0.35;
    }

    const fishSpeed = (0.35 + effectiveDiff * 1.15) * dt;
    const dir = fishing.fishTarget - fishing.fishPos;
    if (Math.abs(dir) <= fishSpeed) {
      fishing.fishPos = fishing.fishTarget;
    } else {
      fishing.fishPos += Math.sign(dir) * fishSpeed;
    }

    // 3. Overlap Check & Progress
    const inside = fishing.fishPos >= fishing.barPos && fishing.fishPos <= fishing.barPos + fishing.barWidth;
    if (inside) {
      fishing.progress += 0.29 * dt;
    } else {
      const drainRate = roll.overweight ? 0.32 : 0.20;
      fishing.progress -= drainRate * dt;
    }
    fishing.progress = Math.max(0, Math.min(1, fishing.progress));

    // Update UI DOM
    const barEl = document.getElementById('fisch-control-bar');
    const fishEl = document.getElementById('fisch-fish-icon');
    const progEl = document.getElementById('fisch-progress-fill');

    barEl.style.left = `${(fishing.barPos * 100).toFixed(2)}%`;
    barEl.classList.toggle('locked-on', inside);
    fishEl.style.left = `${(fishing.fishPos * 100).toFixed(2)}%`;
    progEl.style.width = `${(fishing.progress * 100).toFixed(1)}%`;
    progEl.style.background = inside
      ? 'linear-gradient(90deg, #38bdf8, #4ade80)'
      : 'linear-gradient(90deg, #fb7185, #f59e0b)';

    if (fishing.progress >= 1) {
      completeCatch(roll);
    } else if (fishing.progress <= 0) {
      SFX.fail();
      showCenterToast(
        roll.overweight
          ? `Line snapped! ${roll.fish.name} (${roll.kg.toFixed(1)} kg) was too heavy for your rod!`
          : `The ${roll.fish.name} escaped!`,
        'Common'
      );
      cancelFishing();
    }
  }

  function completeCatch(roll) {
    SFX.catch();
    const { fish, kg, value } = roll;
    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    profile.bucket.push({
      uid,
      fishId: fish.id,
      kg,
      value,
      locked: false
    });

    const prev = profile.indexStats[fish.id] || { count: 0, bestKg: 0 };
    const isNewSpecies = prev.count === 0;
    const isNewBest = kg > prev.bestKg;
    profile.indexStats[fish.id] = {
      count: prev.count + 1,
      bestKg: Math.max(prev.bestKg, kg)
    };

    saveProfile();
    refreshHud();
    cancelFishing();

    // Show 3D fish above player
    propBody.material.color.set(fish.color);
    propTail.material.color.set(fish.accent);
    const scaleBoost = Math.min(2.2, 0.7 + Math.log10(kg + 1) * 0.55);
    catchPropGroup.scale.setScalar(scaleBoost);
    catchPropGroup.visible = true;
    catchPropTimer = 2.6;

    const tags = [];
    if (isNewSpecies) tags.push('✨ NEW INDEX!');
    if (isNewBest) tags.push('⚖️ PERSONAL BEST!');
    showCenterToast(
      `Caught ${fish.name} — ${kg.toFixed(1)} kg ($${value})! ${tags.join(' ')}`,
      fish.rarity
    );

    if (isOnline) {
      sendNet({
        type: 'catch',
        fishId: fish.id,
        kg
      });
    } else {
      updateLocalLeaderboards();
    }
  }

  // =============================================
  // UI RENDERERS (HUD, SHOP, SELL, INDEX, LB)
  // =============================================
  const chatMessages = document.getElementById('chat-messages');
  const chatInput = document.getElementById('chat-input');

  function appendChat(msg) {
    const div = document.createElement('div');
    div.className = 'chat-line' + (msg.system ? ' system' : '');
    if (msg.system) {
      div.textContent = msg.text;
    } else {
      const s = document.createElement('span');
      s.className = 'chat-sender';
      s.textContent = `${msg.sender}: `;
      div.appendChild(s);
      div.appendChild(document.createTextNode(msg.text));
    }
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  let toastTimer = null;
  function showCenterToast(text, rarity) {
    const el = document.getElementById('catch-toast');
    const rStyle = RARITIES[rarity] || RARITIES.Common;
    el.style.borderColor = rStyle.color;
    el.innerHTML = `<div style="font-size:12px;font-weight:800;color:${rStyle.color};text-transform:uppercase;margin-bottom:3px;">${rarity}</div><div style="font-size:16px;font-weight:800;">${text}</div>`;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3200);
  }

  function setConnStatus(online, text) {
    const dot = document.getElementById('conn-dot');
    dot.className = 'dot ' + (online ? 'online' : 'offline');
    document.getElementById('conn-text').textContent = text;
  }

  function refreshHud() {
    document.getElementById('hud-name').textContent = profile.name;
    document.getElementById('hud-money').textContent = `$${profile.money.toLocaleString()}`;
    document.getElementById('hud-rod').textContent = getRodById(profile.equippedRodId).name;
    document.getElementById('hud-bucket').textContent = profile.bucket.length;
    document.getElementById('shop-cash').textContent = `$${profile.money.toLocaleString()}`;
  }

  function renderLeaderboard() {
    const list = document.getElementById('lb-list');
    list.innerHTML = '';
    const rows = activeLbTab === 'money' ? serverLeaderboards.topMoney : serverLeaderboards.topFish;
    if (!rows || rows.length === 0) {
      const li = document.createElement('li');
      li.className = 'lb-item';
      li.innerHTML = '<span style="color:var(--muted);">Catch fish to claim #1!</span>';
      list.appendChild(li);
      return;
    }

    rows.forEach((row, idx) => {
      const li = document.createElement('li');
      const isMe = row.name && row.name.toLowerCase() === profile.name.toLowerCase();
      li.className = 'lb-item' + (isMe ? ' me' : '');

      const scoreHtml = activeLbTab === 'money'
        ? `$${(row.money || 0).toLocaleString()}`
        : `${Number(row.kg || 0).toFixed(1)} kg<span class="lb-sub">${row.fishName}</span>`;

      li.innerHTML = `
        <span class="lb-rank">#${idx + 1}</span>
        <span class="lb-name">${escapeHtml(row.name)}</span>
        <span class="lb-score">${scoreHtml}</span>
      `;
      list.appendChild(li);
    });
  }

  function makeFishSvg(fish, locked) {
    const bodyCol = locked ? '#334155' : fish.color;
    const accCol = locked ? '#1e293b' : fish.accent;
    return `
      <svg width="110" height="52" viewBox="0 0 110 52">
        <polygon points="18,26 4,10 8,26 4,42" fill="${accCol}" />
        <ellipse cx="56" cy="26" rx="34" ry="15" fill="${bodyCol}" />
        <polygon points="48,12 62,4 66,14" fill="${accCol}" />
        <circle cx="76" cy="22" r="3.5" fill="#ffffff" />
        <circle cx="77" cy="22" r="1.8" fill="#0f172a" />
      </svg>
    `;
  }

  function openShop() {
    closeAllModals();
    refreshHud();
    const grid = document.getElementById('shop-grid');
    grid.innerHTML = '';

    for (const rod of RODS) {
      const owned = profile.ownedRods.includes(rod.id);
      const equipped = profile.equippedRodId === rod.id;
      const canAfford = profile.money >= rod.price;

      const card = document.createElement('div');
      card.className = 'item-card' + (equipped ? ' equipped' : '');
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:15px;">${rod.name}</strong>
          <span style="width:14px;height:14px;border-radius:50%;background:${rod.color};border:2px solid #fff;"></span>
        </div>
        <div style="font-size:12px;color:#94a3b8;">${rod.desc}</div>
        <div class="stat-bars">
          <div>Control (Bar Width): <strong>${Math.round(rod.control * 100)}%</strong></div>
          <div>Resilience (Calm Fish): <strong>${Math.round(rod.resilience * 100)}%</strong></div>
          <div>Luck: <strong>${rod.luck.toFixed(2)}x</strong> · Speed: <strong>${rod.lureSpeed.toFixed(2)}x</strong></div>
          <div>Max Weight: <strong>${rod.maxKg.toLocaleString()} kg</strong></div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.className = 'btn-action ' + (equipped ? 'muted' : owned ? 'blue' : 'green');
      if (equipped) {
        btn.textContent = '✓ Equipped';
        btn.disabled = true;
      } else if (owned) {
        btn.textContent = 'Equip Rod';
        btn.onclick = () => {
          profile.equippedRodId = rod.id;
          localAvatar.setRodStyle(rod);
          saveProfile();
          refreshHud();
          openShop();
        };
      } else {
        btn.textContent = `Buy — $${rod.price.toLocaleString()}`;
        btn.disabled = !canAfford;
        btn.onclick = () => {
          if (profile.money < rod.price) return;
          profile.money -= rod.price;
          profile.ownedRods.push(rod.id);
          profile.equippedRodId = rod.id;
          localAvatar.setRodStyle(rod);
          SFX.cash();
          saveProfile();
          refreshHud();
          if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
          else updateLocalLeaderboards();
          openShop();
        };
      }
      card.appendChild(btn);
      grid.appendChild(card);
    }

    document.getElementById('modal-shop').classList.add('open');
  }

  function openSellArea() {
    closeAllModals();
    const grid = document.getElementById('sell-grid');
    grid.innerHTML = '';

    let unlockedTotal = 0;
    for (const item of profile.bucket) {
      if (!item.locked) unlockedTotal += item.value;
    }
    document.getElementById('sell-total-val').textContent = `$${unlockedTotal.toLocaleString()}`;
    const sellAllBtn = document.getElementById('btn-sell-all');
    sellAllBtn.disabled = unlockedTotal === 0;
    sellAllBtn.onclick = () => {
      if (unlockedTotal === 0) return;
      profile.money += unlockedTotal;
      profile.bucket = profile.bucket.filter((item) => item.locked);
      SFX.cash();
      saveProfile();
      refreshHud();
      if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
      else updateLocalLeaderboards();
      openSellArea();
    };

    if (profile.bucket.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--muted);padding:26px;">Your bucket is empty! Cast your rod in the ocean to catch fish.</div>';
    } else {
      profile.bucket.forEach((item, index) => {
        const fish = getFishById(item.fishId);
        const r = RARITIES[fish.rarity] || RARITIES.Common;
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="fish-art">${makeFishSvg(fish, false)}</div>
          <span class="rarity-pill" style="color:${r.color};background:${r.bg};">${fish.rarity}</span>
          <strong>${fish.name}</strong>
          <div style="font-size:13px;color:#cbd5e1;">Weight: <strong>${item.kg.toFixed(1)} kg</strong> · Value: <strong style="color:var(--green);">$${item.value.toLocaleString()}</strong></div>
        `;

        const rowBtns = document.createElement('div');
        rowBtns.style.display = 'flex';
        rowBtns.style.gap = '6px';

        const sellBtn = document.createElement('button');
        sellBtn.className = 'btn-action green';
        sellBtn.style.flex = '1';
        sellBtn.textContent = `Sell $${item.value}`;
        sellBtn.disabled = item.locked;
        sellBtn.onclick = () => {
          profile.money += item.value;
          profile.bucket.splice(index, 1);
          SFX.cash();
          saveProfile();
          refreshHud();
          if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
          else updateLocalLeaderboards();
          openSellArea();
        };

        const lockBtn = document.createElement('button');
        lockBtn.className = 'btn-action muted';
        lockBtn.textContent = item.locked ? '🔒' : '🔓';
        lockBtn.title = 'Lock favorite fish so Sell All skips it';
        lockBtn.onclick = () => {
          item.locked = !item.locked;
          saveProfile();
          openSellArea();
        };

        rowBtns.append(sellBtn, lockBtn);
        card.appendChild(rowBtns);
        grid.appendChild(card);
      });
    }

    document.getElementById('modal-sell').classList.add('open');
  }

  function openFishIndex() {
    closeAllModals();
    const grid = document.getElementById('index-grid');
    grid.innerHTML = '';

    let discoveredCount = 0;
    for (const fish of FISH_INDEX) {
      const stat = profile.indexStats[fish.id];
      const unlocked = stat && stat.count > 0;
      if (unlocked) discoveredCount++;
      const r = RARITIES[fish.rarity] || RARITIES.Common;

      const card = document.createElement('div');
      card.className = 'item-card' + (unlocked ? '' : ' locked');
      card.innerHTML = `
        <div class="fish-art">${makeFishSvg(fish, !unlocked)}</div>
        <span class="rarity-pill" style="color:${r.color};background:${r.bg};">${fish.rarity} · ${fish.zone.toUpperCase()}</span>
        <strong>${unlocked ? fish.name : '??? (Undiscovered)'}</strong>
        <div style="font-size:12px;color:#94a3b8;">${unlocked ? fish.desc : `Swim zone: ${fish.zone}. Catch to unlock!`}</div>
        <div class="stat-bars">
          <div>Best Caught: <strong>${unlocked ? stat.bestKg.toFixed(1) + ' kg' : '--'}</strong></div>
          <div>Total Caught: <strong>${unlocked ? stat.count : 0}</strong> · Range: ${fish.minKg}–${fish.maxKg} kg</div>
        </div>
      `;
      grid.appendChild(card);
    }

    document.getElementById('index-progress').textContent = `${discoveredCount}/${FISH_INDEX.length}`;
    document.getElementById('modal-index').classList.add('open');
  }

  function closeAllModals() {
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.remove('open'));
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  // =============================================
  // START & CUSTOMIZER SETUP
  // =============================================
  function buildSwatches(containerId, colors, current, onPick) {
    const wrap = document.getElementById(containerId);
    wrap.innerHTML = '';
    colors.forEach((col) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch' + (col === current ? ' selected' : '');
      btn.style.background = col;
      btn.onclick = () => {
        wrap.querySelectorAll('.swatch').forEach((s) => s.classList.remove('selected'));
        btn.classList.add('selected');
        onPick(col);
      };
      wrap.appendChild(btn);
    });
  }

  const nameInput = document.getElementById('input-name');
  nameInput.value = profile.name;
  buildSwatches('swatches-shirt', SHIRT_COLORS, profile.shirtColor, (col) => {
    profile.shirtColor = col;
    localAvatar.setOutfit(col, null);
  });
  buildSwatches('swatches-hat', HAT_COLORS, profile.hatColor, (col) => {
    profile.hatColor = col;
    localAvatar.setOutfit(null, col);
  });

  document.getElementById('btn-play').onclick = () => {
    ensureAudio();
    const cleaned = nameInput.value.trim().slice(0, 18) || profile.name;
    profile.name = cleaned;
    saveProfile();
    refreshHud();
    closeAllModals();

    if (!started) {
      started = true;
      connectMultiplayer();
    } else if (isOnline) {
      const best = getPersonalBestFish();
      sendNet({
        type: 'join',
        name: profile.name,
        shirtColor: profile.shirtColor,
        hatColor: profile.hatColor,
        rodId: profile.equippedRodId,
        x: playerState.x,
        y: playerState.y,
        z: playerState.z,
        rotY: playerState.rotY,
        money: profile.money,
        biggestKg: best.bestKg,
        biggestFishName: best.bestFishName,
        biggestRarity: best.bestRarity
      });
    }
  };

  // Button & Tab bindings
  document.querySelectorAll('.close-btn[data-close]').forEach((btn) => {
    btn.onclick = () => document.getElementById(btn.dataset.close).classList.remove('open');
  });

  document.querySelectorAll('.tab-btn[data-lb]').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.tab-btn[data-lb]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeLbTab = btn.dataset.lb;
      renderLeaderboard();
    };
  });

  document.getElementById('lb-toggle').onclick = () => {
    document.getElementById('leaderboard-panel').classList.toggle('collapsed');
  };

  document.getElementById('btn-shop').onclick = openShop;
  document.getElementById('btn-sell').onclick = openSellArea;
  document.getElementById('btn-index').onclick = openFishIndex;
  document.getElementById('btn-look').onclick = togglePointerLook;
  document.getElementById('btn-quality').onclick = () => {
    applyQualityMode(qualityMode === 'fast' ? 'high' : 'fast');
  };
  document.getElementById('btn-customize').onclick = () => {
    closeAllModals();
    document.getElementById('modal-start').classList.add('open');
  };

  const btnCast = document.getElementById('btn-cast');
  btnCast.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    ensureAudio();
    if (!started || isModalOpen()) return;
    handlePrimaryPress();
  });
  btnCast.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    handlePrimaryRelease();
  });

  let nearInteract = null; // 'sell' | 'shop' | null
  function triggerNearbyInteract() {
    if (nearInteract === 'sell') openSellArea();
    else if (nearInteract === 'shop') openShop();
  }

  // =============================================
  // MAIN GAME LOOP
  // =============================================
  let lastTime = performance.now();
  let netSyncTimer = 0;

  function animateAvatar(avatar, state, walkPhase, dt) {
    if (state === 'walk') {
      const swing = Math.sin(walkPhase) * 0.65;
      avatar.leftLegPivot.rotation.x = swing;
      avatar.rightLegPivot.rotation.x = -swing;
      avatar.leftArmPivot.rotation.x = -swing * 0.7;
      avatar.rightArmPivot.rotation.x = -0.3 + swing * 0.25;
      avatar.body.position.y = Math.abs(Math.cos(walkPhase)) * 0.08;
    } else if (state === 'cast' || state === 'reel') {
      avatar.leftLegPivot.rotation.x = 0;
      avatar.rightLegPivot.rotation.x = 0;
      avatar.leftArmPivot.rotation.x = -0.25;
      avatar.rightArmPivot.rotation.x = state === 'reel'
        ? -0.95 + Math.sin(performance.now() * 0.015) * 0.18
        : -0.75;
      avatar.body.position.y = 0;
    } else {
      avatar.leftLegPivot.rotation.x *= Math.pow(0.01, dt);
      avatar.rightLegPivot.rotation.x *= Math.pow(0.01, dt);
      avatar.leftArmPivot.rotation.x *= Math.pow(0.01, dt);
      avatar.rightArmPivot.rotation.x = -0.25;
      avatar.body.position.y = 0;
    }
  }

  function updateLocalPlayer(dt) {
    if (started && !isModalOpen()) {
      if (keys['KeyQ']) camYaw += 1.9 * dt;
      if (keys['KeyE']) camYaw -= 1.9 * dt;

      let moveX = 0;
      let moveZ = 0;
      if (keys['KeyW'] || keys['ArrowUp']) moveZ -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) moveZ += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) moveX -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) moveX += 1;

      const moving = (moveX !== 0 || moveZ !== 0) && fishing.phase === 'idle';
      if (moving) {
        const len = Math.hypot(moveX, moveZ);
        moveX /= len;
        moveZ /= len;

        // Rotate movement by camera yaw
        const sinY = Math.sin(camYaw);
        const cosY = Math.cos(camYaw);
        const worldDX = moveX * cosY + moveZ * sinY;
        const worldDZ = -moveX * sinY + moveZ * cosY;

        const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? 10.5 : 6.6;
        const nextX = Math.max(-52, Math.min(52, playerState.x + worldDX * speed * dt));
        const nextZ = Math.max(-32.5, Math.min(40, playerState.z + worldDZ * speed * dt));

        // Keep player on beach or on the pier (prevent walking straight into deep ocean)
        const allowed = isOnPier(nextX, nextZ) || nextZ >= 4.4;
        if (allowed) {
          playerState.x = nextX;
          playerState.z = nextZ;
        } else if (isOnPier(playerState.x, nextZ) || nextZ >= 4.4) {
          playerState.z = nextZ;
        } else if (isOnPier(nextX, playerState.z) || playerState.z >= 4.4) {
          playerState.x = nextX;
        }

        // Smoothly face movement direction
        const targetRot = Math.atan2(worldDX, worldDZ);
        let diff = targetRot - playerState.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerState.rotY += diff * Math.min(1, dt * 12);

        playerState.walkPhase += dt * (keys['ShiftLeft'] ? 14 : 10);
        playerState.animState = 'walk';
      } else if (fishing.phase === 'reeling' || fishing.phase === 'bite') {
        playerState.animState = 'reel';
      } else if (fishing.phase !== 'idle') {
        playerState.animState = 'cast';
      } else {
        playerState.animState = 'idle';
      }
    }

    // Gravity & Ground clamping
    const groundY = getGroundHeight(playerState.x, playerState.z);
    playerState.vy -= 21 * dt;
    playerState.y += playerState.vy * dt;
    if (playerState.y <= groundY) {
      playerState.y = groundY;
      playerState.vy = 0;
      playerState.onGround = true;
    }

    localAvatar.root.position.set(playerState.x, playerState.y, playerState.z);
    localAvatar.root.rotation.y = playerState.rotY;
    animateAvatar(localAvatar, playerState.animState, playerState.walkPhase, dt);

    // Zone indicator & Proximity checks
    const zoneLabel = isOnPier(playerState.x, playerState.z)
      ? (playerState.z < -25 ? 'Deep Pier' : 'Wooden Pier')
      : (playerState.z < 10 ? 'Shoreline' : 'Sunny Beach');
    document.getElementById('hud-zone').textContent = zoneLabel;

    const dSell = Math.hypot(playerState.x - world.sellPos.x, playerState.z - (world.sellPos.z + 1.2));
    const dShop = Math.hypot(playerState.x - world.shopPos.x, playerState.z - (world.shopPos.z + 1.2));
    const promptEl = document.getElementById('center-prompt');
    const btnSell = document.getElementById('btn-sell');
    const btnShop = document.getElementById('btn-shop');

    if (dSell < 4.5 && fishing.phase === 'idle') {
      nearInteract = 'sell';
      promptEl.textContent = '💰 Press [F] to Sell Fish at Fresh Catch Market';
      promptEl.style.display = 'block';
      btnSell.classList.add('sell-highlight');
      btnShop.classList.remove('shop-highlight');
    } else if (dShop < 4.5 && fishing.phase === 'idle') {
      nearInteract = 'shop';
      promptEl.textContent = '🎣 Press [F] to Browse Rods at Tackle Shop';
      promptEl.style.display = 'block';
      btnShop.classList.add('shop-highlight');
      btnSell.classList.remove('sell-highlight');
    } else {
      nearInteract = null;
      promptEl.style.display = 'none';
      btnSell.classList.remove('sell-highlight');
      btnShop.classList.remove('shop-highlight');
    }
  }

  function updateRemotePlayers(dt) {
    for (const rp of remotePlayers.values()) {
      rp.avatar.root.position.x += (rp.targetX - rp.avatar.root.position.x) * Math.min(1, dt * 12);
      rp.avatar.root.position.y += (rp.targetY - rp.avatar.root.position.y) * Math.min(1, dt * 12);
      rp.avatar.root.position.z += (rp.targetZ - rp.avatar.root.position.z) * Math.min(1, dt * 12);

      let diff = rp.targetRotY - rp.avatar.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rp.avatar.root.rotation.y += diff * Math.min(1, dt * 12);

      if (rp.state === 'walk') rp.walkPhase += dt * 10;
      animateAvatar(rp.avatar, rp.state, rp.walkPhase, dt);

      if (rp.bobberPos) {
        rp.bobber.visible = true;
        rp.bobber.position.set(rp.bobberPos.x, rp.bobberPos.y, rp.bobberPos.z);
        rp.avatar.root.updateMatrixWorld(true);
        const tip = new THREE.Vector3();
        rp.avatar.rodTipMarker.getWorldPosition(tip);
        const arr = rp.line.geometry.attributes.position;
        arr.setXYZ(0, tip.x, tip.y, tip.z);
        arr.setXYZ(1, rp.bobberPos.x, rp.bobberPos.y, rp.bobberPos.z);
        arr.needsUpdate = true;
        rp.line.visible = true;
      } else {
        rp.bobber.visible = false;
        rp.line.visible = false;
      }
    }
  }

  function updateCamera() {
    const target = new THREE.Vector3(playerState.x, playerState.y + 1.85, playerState.z);
    const offsetX = Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    const offsetY = Math.sin(camPitch) * camDist;
    const offsetZ = Math.cos(camYaw) * Math.cos(camPitch) * camDist;
    camera.position.set(target.x + offsetX, target.y + offsetY, target.z + offsetZ);
    camera.lookAt(target);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsed = now / 1000;

    world.update(elapsed);
    updateLocalPlayer(dt);
    updateFishing(dt, elapsed);
    updateRemotePlayers(dt);
    updateCamera();

    if (catchPropTimer > 0) {
      catchPropTimer -= dt;
      catchPropGroup.position.set(
        playerState.x,
        playerState.y + 3.1 + Math.sin(elapsed * 8) * 0.14,
        playerState.z
      );
      catchPropGroup.rotation.y += dt * 4.5;
      if (catchPropTimer <= 0) catchPropGroup.visible = false;
    }

    if (started && isOnline) {
      netSyncTimer += dt;
      if (netSyncTimer >= 0.05) {
        netSyncTimer = 0;
        sendNet({
          type: 'move',
          x: Math.round(playerState.x * 100) / 100,
          y: Math.round(playerState.y * 100) / 100,
          z: Math.round(playerState.z * 100) / 100,
          rotY: Math.round(playerState.rotY * 100) / 100,
          state: playerState.animState,
          rodId: profile.equippedRodId,
          shirtColor: profile.shirtColor,
          hatColor: profile.hatColor,
          bobber: bobberGroup.visible
            ? {
                x: Math.round(fishing.bobberPos.x * 100) / 100,
                y: Math.round(fishing.bobberPos.y * 100) / 100,
                z: Math.round(fishing.bobberPos.z * 100) / 100
              }
            : null
        });
      }
    }

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  refreshHud();
  updateLocalLeaderboards();
  requestAnimationFrame(loop);
})();
