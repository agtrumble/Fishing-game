(function () {
  const { RARITIES, RODS, FISH_INDEX, getRodById, getFishById, rollCatch } = window.GameData;
  const {
    createBeachWorld,
    createFishermanModel,
    createFishMesh,
    createNameSprite,
    getGroundHeight,
    getFishingZone,
    isOnPier
  } = window.BeachWorld;

  // =============================================
  // WEB AUDIO SOUND EFFECTS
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
    castGood: () => {
      playTone(440, 0.12, 'triangle', 0.14, 780);
      setTimeout(() => playTone(880, 0.14, 'sine', 0.12), 70);
    },
    castMed: () => playTone(320, 0.18, 'triangle', 0.13, 500),
    castBad: () => playTone(220, 0.22, 'sawtooth', 0.08, 140),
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
    catchGood: () => {
      playTone(523, 0.12, 'triangle', 0.16);
      setTimeout(() => playTone(659, 0.12, 'triangle', 0.16), 90);
      setTimeout(() => playTone(784, 0.12, 'triangle', 0.16), 180);
      setTimeout(() => playTone(1046, 0.35, 'triangle', 0.18), 270);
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
  const STORAGE_KEY = 'simple_fishing_save_v1';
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
      indexStats: {}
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
  // THREE.JS SCENE & CHROMEBOOK QUALITY SETUP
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
    rotY: Math.PI,
    onGround: true,
    animState: 'idle',
    walkPhase: 0,
    castSwingTimer: 0,
    fpDistAccum: 0,
    fpLeft: false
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

  // Stylized 3D Caught Fish Mesh above player
  const catchFishVisual = createFishMesh();
  catchFishVisual.group.visible = false;
  scene.add(catchFishVisual.group);
  let catchPropTimer = 0;

  // =============================================
  // FISHING, WATER AIMING & VERTICAL BARS STATE
  // =============================================
  const raycaster = new THREE.Raycaster();
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerNDC = new THREE.Vector2(0, 0);
  let hoveredWaterSpot = null; // { x, z, boosted }

  const fishing = {
    phase: 'idle', // 'idle' | 'timing' | 'flying' | 'waiting' | 'bite' | 'reeling'
    aimTarget: new THREE.Vector3(),
    // Up-and-down timing cast bar
    timingPos: 0.5,
    timingDir: 1,
    castQuality: 'good', // 'good' | 'medium' | 'bad'
    // Bobber parabolic arc
    flyStart: new THREE.Vector3(),
    flyEnd: new THREE.Vector3(),
    flyTime: 0,
    flyDur: 0.65,
    bobberPos: new THREE.Vector3(),
    waitTimer: 0,
    biteTimer: 0,
    reelingInLine: false,
    hookedRoll: null,
    activeSpotIndex: null,
    // Vertical Fisch reel bar mechanics (0 = bottom, 1 = top)
    barPos: 0.35,
    barVel: 0,
    barHeight: 0.28,
    fishPos: 0.5,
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
  const remotePlayers = new Map();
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
      setConnStatus(true, 'Online · Simple Fishing');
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
          showCenterToast(`${msg.playerName} caught a ${msg.kg.toFixed(1)} kg ${msg.fishName}!`, msg.rarity, false);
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
  let camYaw = 0;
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
      if (fishing.phase === 'timing') {
        finishTimingCast();
        e.preventDefault();
      } else if (fishing.phase === 'reeling') {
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

    if (e.code === 'KeyR' && fishing.phase === 'waiting' && !isModalOpen()) {
      fishing.reelingInLine = true;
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

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'Space') fishing.holdingInput = false;
    if (e.code === 'KeyR') fishing.reelingInLine = false;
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
    if (locked) {
      pointerNDC.set(0, 0);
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
      pointerNDC.set(0, 0);
      return;
    }
    pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;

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

  const fischEl = document.getElementById('fisch-minigame');
  fischEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (fishing.phase === 'reeling') fishing.holdingInput = true;
  });
  const castWrapEl = document.getElementById('cast-timing-wrap');
  castWrapEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (fishing.phase === 'timing') finishTimingCast();
  });
  window.addEventListener('pointerup', () => {
    fishing.holdingInput = false;
  });

  // =============================================
  // WATER CLICK AIMING & TIMING CAST BAR
  // =============================================
  function updateWaterAim() {
    if (!started || isModalOpen() || fishing.phase !== 'idle') {
      world.aimReticle.visible = false;
      hoveredWaterSpot = null;
      return;
    }

    raycaster.setFromCamera(pointerNDC, camera);
    const hit = new THREE.Vector3();
    const ok = raycaster.ray.intersectPlane(waterPlane, hit);
    if (!ok || hit.z >= 6.4) {
      world.aimReticle.visible = false;
      hoveredWaterSpot = null;
      return;
    }

    // Clamp aim point within max casting range (28m) from player
    const dx = hit.x - playerState.x;
    const dz = hit.z - playerState.z;
    const dist = Math.hypot(dx, dz);
    const maxRange = 28;
    if (dist > maxRange) {
      hit.x = playerState.x + (dx / dist) * maxRange;
      hit.z = playerState.z + (dz / dist) * maxRange;
    }
    if (hit.z >= 6.4) {
      world.aimReticle.visible = false;
      hoveredWaterSpot = null;
      return;
    }

    const boost = world.getBoostAt(hit.x, hit.z);
    hoveredWaterSpot = { x: hit.x, z: hit.z, boost };
    world.aimReticle.visible = true;
    world.aimReticle.position.set(hit.x, 0.12, hit.z);
    world.aimInner.material.color.set(boost ? 0xfacc15 : 0x4ade80);
  }

  function handlePrimaryPress() {
    if (fishing.phase === 'idle') {
      if (!hoveredWaterSpot) {
        showCenterToast('Click directly on the blue ocean water to aim your cast!', 'Common', false);
        return;
      }
      fishing.aimTarget.set(hoveredWaterSpot.x, 0, hoveredWaterSpot.z);
      fishing.phase = 'timing';
      fishing.timingPos = 0.1;
      fishing.timingDir = 1;

      // Turn player toward aimed water spot
      playerState.rotY = Math.atan2(
        fishing.aimTarget.x - playerState.x,
        fishing.aimTarget.z - playerState.z
      );

      world.aimReticle.visible = false;
      document.getElementById('cast-timing-wrap').style.display = 'flex';
    } else if (fishing.phase === 'timing') {
      finishTimingCast();
    } else if (fishing.phase === 'bite') {
      startReelingMinigame();
    } else if (fishing.phase === 'reeling') {
      fishing.holdingInput = true;
    }
  }

  function handlePrimaryRelease() {
    if (fishing.phase === 'reeling') {
      fishing.holdingInput = false;
    }
  }

  function finishTimingCast() {
    document.getElementById('cast-timing-wrap').style.display = 'none';
    const p = fishing.timingPos; // 0 (bottom) .. 1 (top), green is 0.39..0.61

    let quality = 'bad';
    let scatterMin = 5.2;
    let scatterMax = 8.4;
    if (p >= 0.39 && p <= 0.61) {
      quality = 'good';
      scatterMin = 0.1;
      scatterMax = 0.65;
      SFX.castGood();
      showCenterToast('🎯 GOOD CAST! Pinpoint accuracy!', 'Uncommon', false);
    } else if (p >= 0.18 && p <= 0.82) {
      quality = 'medium';
      scatterMin = 2.0;
      scatterMax = 4.2;
      SFX.castMed();
      showCenterToast('👌 MEDIUM CAST! Slightly off target.', 'Common', false);
    } else {
      quality = 'bad';
      SFX.castBad();
      showCenterToast('💨 BAD CAST! Bobber drifted far!', 'Common', false);
    }
    fishing.castQuality = quality;

    const ang = Math.random() * Math.PI * 2;
    const rad = scatterMin + Math.random() * (scatterMax - scatterMin);
    const landX = Math.max(-55, Math.min(55, fishing.aimTarget.x + Math.cos(ang) * rad));
    const landZ = Math.min(6.0, Math.max(-56, fishing.aimTarget.z + Math.sin(ang) * rad));

    fishing.flyStart.set(
      playerState.x + Math.sin(playerState.rotY) * 1.3,
      playerState.y + 2.4,
      playerState.z + Math.cos(playerState.rotY) * 1.3
    );
    fishing.flyEnd.set(landX, 0, landZ);
    fishing.flyTime = 0;
    fishing.flyDur = 0.55;
    fishing.phase = 'flying';
    playerState.castSwingTimer = 0.38;

    bobberGroup.position.copy(fishing.flyStart);
    bobberGroup.visible = true;
    lineMesh.visible = true;
  }

  function updateWaitActionButtons() {
    const show = fishing.phase === 'waiting';
    document.getElementById('btn-reel').style.display = show ? 'flex' : 'none';
    document.getElementById('btn-cancel-cast').style.display = show ? 'flex' : 'none';
  }

  function cancelFishing() {
    fishing.phase = 'idle';
    fishing.holdingInput = false;
    fishing.reelingInLine = false;
    fishing.activeSpotIndex = null;
    bobberGroup.visible = false;
    lineMesh.visible = false;
    document.getElementById('bite-alert').style.display = 'none';
    document.getElementById('fisch-minigame').style.display = 'none';
    document.getElementById('cast-timing-wrap').style.display = 'none';
    updateWaitActionButtons();
  }

  function startReelingMinigame() {
    const rod = getRodById(profile.equippedRodId);
    const zone = getFishingZone(fishing.bobberPos.z);
    const boost = world.getBoostAt(fishing.bobberPos.x, fishing.bobberPos.z);
    fishing.activeSpotIndex = boost ? boost.spotIndex : null;

    const castLuck = fishing.castQuality === 'good' ? 1.2 : 1.0;
    const totalLuck = (boost ? boost.luckMult : 1.0) * castLuck;
    const roll = rollCatch(rod.id, zone, totalLuck);

    fishing.hookedRoll = roll;
    fishing.phase = 'reeling';
    fishing.reelingInLine = false;
    fishing.barHeight = rod.control;
    fishing.barPos = 0.5 - rod.control / 2;
    fishing.barVel = 0;
    fishing.fishPos = 0.5;
    fishing.fishTarget = 0.25 + Math.random() * 0.5;
    fishing.fishMoveTimer = 0.3;
    fishing.progress = 0.34;
    fishing.holdingInput = false;

    updateWaitActionButtons();
    document.getElementById('bite-alert').style.display = 'none';
    const barEl = document.getElementById('fisch-control-bar');
    barEl.style.height = `${(fishing.barHeight * 100).toFixed(1)}%`;

    const warnEl = document.getElementById('fisch-warning');
    warnEl.style.display = roll.overweight ? 'inline' : 'none';
    warnEl.textContent = `⚠ HEAVY (${roll.kg.toFixed(1)}kg > ${rod.maxKg}kg)`;

    document.getElementById('fisch-minigame').style.display = 'block';
  }

  function updateFishing(dt, elapsed) {
    if (fishing.phase === 'timing') {
      fishing.timingPos += fishing.timingDir * 1.95 * dt;
      if (fishing.timingPos >= 1) {
        fishing.timingPos = 1;
        fishing.timingDir = -1;
      } else if (fishing.timingPos <= 0) {
        fishing.timingPos = 0;
        fishing.timingDir = 1;
      }
      document.getElementById('cast-timing-marker').style.bottom = `${(fishing.timingPos * 100).toFixed(1)}%`;
    } else if (fishing.phase === 'flying') {
      fishing.flyTime += dt;
      const t = Math.min(1, fishing.flyTime / fishing.flyDur);
      fishing.bobberPos.lerpVectors(fishing.flyStart, fishing.flyEnd, t);
      fishing.bobberPos.y += Math.sin(t * Math.PI) * 3.8;
      bobberGroup.position.copy(fishing.bobberPos);

      if (t >= 1) {
        const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
        fishing.bobberPos.y = waveY;
        fishing.phase = 'waiting';
        const rod = getRodById(profile.equippedRodId);
        const boost = world.getBoostAt(fishing.bobberPos.x, fishing.bobberPos.z);
        const speedMult = (rod.lureSpeed || 1) * (boost ? boost.speedMult : 1) * (fishing.castQuality === 'good' ? 1.2 : 1);
        fishing.waitTimer = (1.6 + Math.random() * 2.5) / speedMult;
        SFX.splash();
        updateWaitActionButtons();
        if (boost) {
          showCenterToast('✨ Landed in Boosted Ripple Spot! (2.1x Luck!)', 'Rare', false);
        }
      }
    } else if (fishing.phase === 'waiting') {
      // Allow slowly reeling in toward player!
      if (fishing.reelingInLine || keys['KeyR']) {
        const dx = playerState.x - fishing.bobberPos.x;
        const dz = playerState.z - fishing.bobberPos.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.6 || fishing.bobberPos.z >= 6.4) {
          cancelFishing();
          return;
        }
        const pullSpeed = 4.6 * dt;
        fishing.bobberPos.x += (dx / d) * pullSpeed;
        fishing.bobberPos.z += (dz / d) * pullSpeed;
      }

      // If player walks too far from bobber, gently drag or snap in
      const lineDist = Math.hypot(playerState.x - fishing.bobberPos.x, playerState.z - fishing.bobberPos.z);
      if (lineDist > 36) {
        const dx = playerState.x - fishing.bobberPos.x;
        const dz = playerState.z - fishing.bobberPos.z;
        fishing.bobberPos.x += (dx / lineDist) * (lineDist - 36);
        fishing.bobberPos.z += (dz / lineDist) * (lineDist - 36);
        if (fishing.bobberPos.z >= 6.5) {
          cancelFishing();
          return;
        }
      }

      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      fishing.bobberPos.y = waveY + Math.sin(elapsed * 4) * 0.04;
      bobberGroup.position.copy(fishing.bobberPos);

      const boost = world.getBoostAt(fishing.bobberPos.x, fishing.bobberPos.z);
      fishing.waitTimer -= dt * (boost ? 1.35 : 1.0);
      if (fishing.waitTimer <= 0) {
        fishing.phase = 'bite';
        fishing.biteTimer = 2.7;
        fishing.reelingInLine = false;
        updateWaitActionButtons();
        document.getElementById('bite-alert').style.display = 'block';
        SFX.bite();
      }
    } else if (fishing.phase === 'bite') {
      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      fishing.bobberPos.y = waveY - 0.14 + Math.sin(elapsed * 22) * 0.09;
      bobberGroup.position.copy(fishing.bobberPos);

      fishing.biteTimer -= dt;
      if (fishing.biteTimer <= 0) {
        showCenterToast('Too slow! The fish got away.', 'Common', false);
        SFX.fail();
        cancelFishing();
      }
    } else if (fishing.phase === 'reeling') {
      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      fishing.bobberPos.y = waveY - 0.06 + Math.sin(elapsed * 18) * 0.08;
      bobberGroup.position.copy(fishing.bobberPos);

      updateFischMinigame(dt);
    }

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

    // Vertical Up/Down Control Bar Physics (Hold Click/Space moves UP; Release falls DOWN)
    const accel = fishing.holdingInput ? 2.65 : -2.15;
    fishing.barVel += accel * dt;
    fishing.barVel *= Math.pow(0.08, dt);
    fishing.barPos += fishing.barVel * dt;

    const maxBottom = 1 - fishing.barHeight;
    if (fishing.barPos < 0) {
      fishing.barPos = 0;
      fishing.barVel = Math.max(0, -fishing.barVel * 0.28);
    } else if (fishing.barPos > maxBottom) {
      fishing.barPos = maxBottom;
      fishing.barVel = Math.min(0, -fishing.barVel * 0.28);
    }

    // Fish AI swimming up and down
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
    if (Math.abs(dir) <= fishSpeed) fishing.fishPos = fishing.fishTarget;
    else fishing.fishPos += Math.sign(dir) * fishSpeed;

    const inside = fishing.fishPos >= fishing.barPos && fishing.fishPos <= fishing.barPos + fishing.barHeight;
    if (inside) {
      fishing.progress += 0.29 * dt;
    } else {
      const drainRate = roll.overweight ? 0.32 : 0.20;
      fishing.progress -= drainRate * dt;
    }
    fishing.progress = Math.max(0, Math.min(1, fishing.progress));

    const barEl = document.getElementById('fisch-control-bar');
    const fishEl = document.getElementById('fisch-fish-icon');
    const progEl = document.getElementById('fisch-progress-fill');

    barEl.style.bottom = `${(fishing.barPos * 100).toFixed(2)}%`;
    barEl.classList.toggle('locked-on', inside);
    fishEl.style.bottom = `${(fishing.fishPos * 100).toFixed(2)}%`;
    progEl.style.height = `${(fishing.progress * 100).toFixed(1)}%`;
    progEl.style.background = inside
      ? 'linear-gradient(0deg, #38bdf8, #4ade80)'
      : 'linear-gradient(0deg, #fb7185, #f59e0b)';

    if (fishing.progress >= 1) {
      completeCatch(roll);
    } else if (fishing.progress <= 0) {
      SFX.fail();
      showCenterToast(
        roll.overweight
          ? `Line snapped! ${roll.fish.name} (${roll.kg.toFixed(1)} kg) was too heavy for your rod!`
          : `The ${roll.fish.name} escaped!`,
        'Common',
        false
      );
      cancelFishing();
    }
  }

  function completeCatch(roll) {
    const { fish, kg, value } = roll;
    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (fishing.activeSpotIndex !== null) {
      world.consumeBoostSpot(fishing.activeSpotIndex);
    }

    profile.bucket.push({ uid, fishId: fish.id, kg, value, locked: false });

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

    // Show stylized 3D fish above player
    catchFishVisual.setColors(fish.color, fish.accent);
    const scaleBoost = Math.min(2.3, 0.75 + Math.log10(kg + 1) * 0.55);
    catchFishVisual.group.scale.setScalar(scaleBoost);
    catchFishVisual.group.visible = true;
    catchPropTimer = 2.8;

    // Trigger glowing aura & fanfare for good catches (Uncommon+ or new best/species)
    const rOrder = RARITIES[fish.rarity]?.order || 1;
    const isGoodFish = rOrder >= 2 || isNewBest;
    if (isGoodFish) {
      SFX.catchGood();
      const glowColor = RARITIES[fish.rarity]?.color || '#facc15';
      world.triggerCatchGlow(playerState.x, playerState.y, playerState.z, glowColor);
    } else {
      SFX.catch();
    }

    const tags = [];
    if (isNewSpecies) tags.push('✨ NEW INDEX!');
    if (isNewBest) tags.push('⚖️ PERSONAL BEST!');
    showCenterToast(
      `Caught ${fish.name} — ${kg.toFixed(1)} kg ($${value})! ${tags.join(' ')}`,
      fish.rarity,
      isGoodFish
    );

    if (isOnline) {
      sendNet({ type: 'catch', fishId: fish.id, kg });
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
  function showCenterToast(text, rarity, glow = false) {
    const el = document.getElementById('catch-toast');
    const rStyle = RARITIES[rarity] || RARITIES.Common;
    el.style.borderColor = rStyle.color;
    el.classList.toggle('glow-good', Boolean(glow));
    el.innerHTML = `<div style="font-size:12px;font-weight:800;color:${rStyle.color};text-transform:uppercase;margin-bottom:3px;">${rarity}</div><div style="font-size:16px;font-weight:800;">${text}</div>`;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.style.display = 'none';
      el.classList.remove('glow-good');
    }, 3200);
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
          <div>Control (Bar Height): <strong>${Math.round(rod.control * 100)}%</strong></div>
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
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--muted);padding:26px;">Your bucket is empty! Click the water to cast and catch fish.</div>';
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

  const btnReel = document.getElementById('btn-reel');
  btnReel.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (fishing.phase === 'waiting') fishing.reelingInLine = true;
  });
  btnReel.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    fishing.reelingInLine = false;
  });
  document.getElementById('btn-cancel-cast').onclick = cancelFishing;

  let nearInteract = null;
  function triggerNearbyInteract() {
    if (nearInteract === 'sell') openSellArea();
    else if (nearInteract === 'shop') openShop();
  }

  // =============================================
  // ENHANCED CHARACTER ANIMATIONS & MAIN LOOP
  // =============================================
  let lastTime = performance.now();
  let netSyncTimer = 0;

  function animateAvatar(avatar, state, walkPhase, dt, castSwing = 0) {
    if (castSwing > 0) {
      // Snappy forward casting whip
      const t = castSwing / 0.38;
      avatar.rightArmPivot.rotation.x = -2.2 * t - 0.3;
      avatar.leftArmPivot.rotation.x = -0.5;
      avatar.body.rotation.x = (1 - t) * 0.22;
      return;
    }

    if (state === 'run') {
      const swing = Math.sin(walkPhase) * 0.95;
      avatar.leftLegPivot.rotation.x = swing;
      avatar.rightLegPivot.rotation.x = -swing;
      avatar.leftArmPivot.rotation.x = -swing * 0.95;
      avatar.rightArmPivot.rotation.x = -0.35 + swing * 0.55;
      avatar.body.position.y = Math.abs(Math.cos(walkPhase)) * 0.14;
      avatar.body.rotation.x = 0.16;
      avatar.headGroup.rotation.z = Math.sin(walkPhase) * 0.05;
    } else if (state === 'walk') {
      const swing = Math.sin(walkPhase) * 0.65;
      avatar.leftLegPivot.rotation.x = swing;
      avatar.rightLegPivot.rotation.x = -swing;
      avatar.leftArmPivot.rotation.x = -swing * 0.7;
      avatar.rightArmPivot.rotation.x = -0.3 + swing * 0.25;
      avatar.body.position.y = Math.abs(Math.cos(walkPhase)) * 0.08;
      avatar.body.rotation.x = 0.05;
      avatar.headGroup.rotation.z = 0;
    } else if (state === 'windup') {
      avatar.leftLegPivot.rotation.x = 0;
      avatar.rightLegPivot.rotation.x = 0;
      avatar.leftArmPivot.rotation.x = -0.35;
      avatar.rightArmPivot.rotation.x = -2.35; // cocked back ready to cast!
      avatar.body.rotation.x = -0.14;
      avatar.body.position.y = 0;
    } else if (state === 'reel') {
      const t = performance.now() * 0.014;
      avatar.leftLegPivot.rotation.x = 0.12;
      avatar.rightLegPivot.rotation.x = -0.12;
      avatar.leftArmPivot.rotation.x = -0.85 + Math.sin(t * 1.4) * 0.42; // cranking reel!
      avatar.rightArmPivot.rotation.x = -1.05 + Math.sin(t) * 0.22;
      avatar.body.rotation.x = -0.12;
      avatar.body.position.y = 0;
    } else if (state === 'cast') {
      avatar.leftLegPivot.rotation.x = 0;
      avatar.rightLegPivot.rotation.x = 0;
      avatar.leftArmPivot.rotation.x = -0.25;
      avatar.rightArmPivot.rotation.x = -0.78;
      avatar.body.rotation.x = 0;
      avatar.body.position.y = 0;
    } else {
      avatar.leftLegPivot.rotation.x *= Math.pow(0.01, dt);
      avatar.rightLegPivot.rotation.x *= Math.pow(0.01, dt);
      avatar.leftArmPivot.rotation.x *= Math.pow(0.01, dt);
      avatar.rightArmPivot.rotation.x = -0.25;
      avatar.body.rotation.x *= Math.pow(0.01, dt);
      avatar.body.position.y = 0;
      avatar.headGroup.rotation.z = 0;
    }
  }

  function updateLocalPlayer(dt) {
    if (playerState.castSwingTimer > 0) {
      playerState.castSwingTimer = Math.max(0, playerState.castSwingTimer - dt);
    }

    if (started && !isModalOpen()) {
      if (keys['KeyQ']) camYaw += 1.9 * dt;
      if (keys['KeyE']) camYaw -= 1.9 * dt;

      let moveX = 0;
      let moveZ = 0;
      if (keys['KeyW'] || keys['ArrowUp']) moveZ -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) moveZ += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) moveX -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) moveX += 1;

      const canWalk = fishing.phase === 'idle' || fishing.phase === 'waiting';
      const moving = (moveX !== 0 || moveZ !== 0) && canWalk;

      if (moving) {
        const len = Math.hypot(moveX, moveZ);
        moveX /= len;
        moveZ /= len;

        const sinY = Math.sin(camYaw);
        const cosY = Math.cos(camYaw);
        const worldDX = moveX * cosY + moveZ * sinY;
        const worldDZ = -moveX * sinY + moveZ * cosY;

        const sprinting = keys['ShiftLeft'] || keys['ShiftRight'];
        const speed = sprinting ? 10.6 : 6.6;
        const prevX = playerState.x;
        const prevZ = playerState.z;
        const nextX = Math.max(-52, Math.min(52, playerState.x + worldDX * speed * dt));
        const nextZ = Math.max(-32.5, Math.min(40, playerState.z + worldDZ * speed * dt));

        const allowed = isOnPier(nextX, nextZ) || nextZ >= 4.4;
        if (allowed) {
          playerState.x = nextX;
          playerState.z = nextZ;
        } else if (isOnPier(playerState.x, nextZ) || nextZ >= 4.4) {
          playerState.z = nextZ;
        } else if (isOnPier(nextX, playerState.z) || playerState.z >= 4.4) {
          playerState.x = nextX;
        }

        // Sand Footprints
        const movedStep = Math.hypot(playerState.x - prevX, playerState.z - prevZ);
        if (playerState.onGround && movedStep > 0) {
          playerState.fpDistAccum += movedStep;
          if (playerState.fpDistAccum >= 0.85) {
            playerState.fpDistAccum = 0;
            playerState.fpLeft = !playerState.fpLeft;
            world.addFootprint(playerState.x, playerState.z, playerState.rotY, playerState.fpLeft);
          }
        }

        const targetRot = Math.atan2(worldDX, worldDZ);
        let diff = targetRot - playerState.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerState.rotY += diff * Math.min(1, dt * 12);

        playerState.walkPhase += dt * (sprinting ? 15 : 10);
        playerState.animState = sprinting ? 'run' : 'walk';
      } else if (fishing.phase === 'timing') {
        playerState.animState = 'windup';
      } else if (fishing.phase === 'reeling' || fishing.phase === 'bite' || fishing.reelingInLine || keys['KeyR']) {
        playerState.animState = 'reel';
      } else if (fishing.phase !== 'idle') {
        playerState.animState = 'cast';
      } else {
        playerState.animState = 'idle';
      }
    }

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
    animateAvatar(localAvatar, playerState.animState, playerState.walkPhase, dt, playerState.castSwingTimer);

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
      const prevX = rp.avatar.root.position.x;
      const prevZ = rp.avatar.root.position.z;
      rp.avatar.root.position.x += (rp.targetX - prevX) * Math.min(1, dt * 12);
      rp.avatar.root.position.y += (rp.targetY - rp.avatar.root.position.y) * Math.min(1, dt * 12);
      rp.avatar.root.position.z += (rp.targetZ - prevZ) * Math.min(1, dt * 12);

      let diff = rp.targetRotY - rp.avatar.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rp.avatar.root.rotation.y += diff * Math.min(1, dt * 12);

      if (rp.state === 'run') rp.walkPhase += dt * 15;
      else if (rp.state === 'walk') rp.walkPhase += dt * 10;
      animateAvatar(rp.avatar, rp.state, rp.walkPhase, dt, 0);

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

    world.update(elapsed, dt, playerState);
    updateLocalPlayer(dt);
    updateWaterAim();
    updateFishing(dt, elapsed);
    updateRemotePlayers(dt);
    updateCamera();

    if (catchPropTimer > 0) {
      catchPropTimer -= dt;
      catchFishVisual.group.position.set(
        playerState.x,
        playerState.y + 3.15 + Math.sin(elapsed * 8) * 0.14,
        playerState.z
      );
      catchFishVisual.group.rotation.y += dt * 4.5;
      if (catchPropTimer <= 0) catchFishVisual.group.visible = false;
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
