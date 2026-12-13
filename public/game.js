(function () {
  const {
    RARITIES,
    QUICK_CHATS,
    HATS,
    ACCESSORIES,
    OUTFITS,
    OWNER_TEXTURES,
    RODS,
    FISH_INDEX,
    getRodById,
    getFishById,
    getOutfitById,
    getHatById,
    getAccessoryById,
    getWeightDifficulty,
    calculateFishValue,
    rollCatch
  } = window.GameData;

  const {
    createBeachWorld,
    createFishermanModel,
    createFishMesh,
    createNameSprite,
    createChatBubbleSprite,
    getGroundHeight,
    getFishingZone,
    isOnPier
  } = window.BeachWorld;

  // =============================================
  // SETTINGS, CLIENT TOKEN & AUDIO / MUSIC
  // =============================================
  const isChromebook = /CrOS/i.test(navigator.userAgent || '') || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  const SETTINGS_KEY = 'simple_fishing_settings_v1';
  const TOKEN_KEY = 'simple_fishing_device_token_v1';
  const BANNED_FLAG_KEY = 'simple_fishing_banned_v1';

  function getClientToken() {
    try {
      let tok = localStorage.getItem(TOKEN_KEY);
      if (!tok) {
        tok = 'sf_' + Math.random().toString(36).slice(2, 12) + '_' + Date.now().toString(36);
        localStorage.setItem(TOKEN_KEY, tok);
      }
      return tok;
    } catch (_) {
      return 'sf_session_' + Math.random().toString(36).slice(2, 12);
    }
  }
  const clientToken = getClientToken();

  function loadSettings() {
    const defaults = {
      quality: isChromebook ? 'fast' : 'high',
      sound: true,
      music: true,
      timeOfDay: 'day',
      sensitivity: 1.0,
      footprints: true,
      bubbles: true
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return Object.assign(defaults, JSON.parse(raw));
    } catch (_) {}
    return defaults;
  }
  const settings = loadSettings();
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_) {}
  }

  let audioCtx = null;
  let isOwner = false;
  let ownerFlying = false;
  let showOwnerTag = true;
  let serverBans = [];
  let isBanned = false;
  let started = false;

  function ensureAudio() {
    if (!settings.sound && !settings.music) return;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    syncMusicState();
  }

  function playTone(freq, dur, type = 'sine', gainVal = 0.12, slideTo = null) {
    if (!settings.sound) return;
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

  // Calming Beach Ambient Music Loop
  const CALM_NOTES = [261.63, 329.63, 392.00, 493.88, 392.00, 329.63, 293.66, 392.00, 440.00, 523.25, 440.00, 329.63];
  let musicTimer = null;
  let musicStep = 0;

  function playCalmNote() {
    if (!settings.music || !audioCtx || audioCtx.state !== 'running' || isBanned) return;
    const now = audioCtx.currentTime;
    const freq = CALM_NOTES[musicStep % CALM_NOTES.length];
    musicStep++;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.2);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 2.3);

    if (musicStep % 4 === 1) {
      const pad = audioCtx.createOscillator();
      const padGain = audioCtx.createGain();
      pad.type = 'triangle';
      pad.frequency.setValueAtTime(freq * 0.5, now);
      padGain.gain.setValueAtTime(0.0001, now);
      padGain.gain.linearRampToValueAtTime(0.018, now + 0.6);
      padGain.gain.exponentialRampToValueAtTime(0.0006, now + 3.4);
      pad.connect(padGain);
      padGain.connect(audioCtx.destination);
      pad.start(now);
      pad.stop(now + 3.5);
    }
  }

  function syncMusicState() {
    if (settings.music && !isBanned && audioCtx) {
      if (!musicTimer) {
        playCalmNote();
        musicTimer = setInterval(playCalmNote, 1350);
      }
    } else if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  const SFX = {
    castGood: () => {
      playTone(440, 0.12, 'triangle', 0.14, 780);
      setTimeout(() => playTone(880, 0.14, 'sine', 0.12), 70);
    },
    castMed: () => playTone(320, 0.18, 'triangle', 0.13, 500),
    castBad: () => playTone(220, 0.22, 'sawtooth', 0.08, 140),
    splash: () => playTone(180, 0.25, 'sine', 0.16, 75),
    bounce: () => playTone(260, 0.22, 'sine', 0.16, 640),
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
  // ACCOUNT SAVE SYNC BY NAME (Persists Across Updates)
  // =============================================
  const ACCOUNTS_KEY = 'simple_fishing_accounts_v1';
  const LAST_NAME_KEY = 'simple_fishing_last_name_v1';

  function defaultProfile(name) {
    return {
      name: name || 'Angler' + Math.floor(100 + Math.random() * 900),
      shirtColor: '#f59e0b',
      hatColor: '#fde047',
      pantsColor: '#1e3a8a',
      ownedOutfits: ['beach_starter'],
      equippedOutfitId: 'beach_starter',
      ownedHats: ['bucket'],
      equippedHatId: 'bucket',
      ownedAccessories: ['none'],
      equippedAccessoryId: 'none',
      ownerTexture: 'none',
      luckBonus: 1.0,
      money: 0,
      ownedRods: ['driftwood'],
      equippedRodId: 'driftwood',
      bucket: [],
      indexStats: {}
    };
  }

  function loadAccountsMap() {
    try {
      const raw = localStorage.getItem(ACCOUNTS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    // Migrate previous single-profile save if any
    const map = {};
    for (const oldKey of ['simple_fishing_save_v1', 'how_to_fish_beach_save_v1']) {
      try {
        const rawOld = localStorage.getItem(oldKey);
        if (rawOld) {
          const parsed = JSON.parse(rawOld);
          if (parsed && parsed.name) {
            const p = Object.assign(defaultProfile(parsed.name), parsed);
            map[parsed.name.toLowerCase()] = p;
          }
        }
      } catch (_) {}
    }
    return map;
  }

  const accountsMap = loadAccountsMap();
  let lastName = '';
  try { lastName = localStorage.getItem(LAST_NAME_KEY) || ''; } catch (_) {}
  if (!lastName) {
    const first = Object.values(accountsMap)[0];
    lastName = first ? first.name : 'Angler' + Math.floor(100 + Math.random() * 900);
  }

  let profile = accountsMap[lastName.toLowerCase()] || defaultProfile(lastName);

  function saveProfile(syncToServer = true) {
    if (!profile.ownedOutfits) profile.ownedOutfits = ['beach_starter'];
    if (!profile.equippedOutfitId) profile.equippedOutfitId = 'beach_starter';
    if (!profile.ownedHats) profile.ownedHats = ['bucket'];
    if (!profile.equippedHatId) profile.equippedHatId = 'bucket';
    if (!profile.ownedAccessories) profile.ownedAccessories = ['none'];
    if (!profile.equippedAccessoryId) profile.equippedAccessoryId = 'none';
    if (typeof profile.luckBonus !== 'number') profile.luckBonus = 1.0;

    accountsMap[profile.name.toLowerCase()] = profile;
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accountsMap));
      localStorage.setItem(LAST_NAME_KEY, profile.name);
    } catch (_) {}
    if (syncToServer && isOnline && !isBanned) {
      sendNet({
        type: 'save_sync',
        profileData: {
          money: profile.money,
          luckBonus: profile.luckBonus,
          ownedRods: profile.ownedRods.filter((r) => !getRodById(r).ownerOnly),
          equippedRodId: getRodById(profile.equippedRodId).ownerOnly ? 'driftwood' : profile.equippedRodId,
          ownedOutfits: profile.ownedOutfits.filter((o) => !getOutfitById(o).ownerOnly),
          equippedOutfitId: getOutfitById(profile.equippedOutfitId).ownerOnly ? 'beach_starter' : profile.equippedOutfitId,
          ownedHats: profile.ownedHats,
          equippedHatId: profile.equippedHatId,
          ownedAccessories: profile.ownedAccessories,
          equippedAccessoryId: profile.equippedAccessoryId,
          shirtColor: profile.shirtColor,
          hatColor: profile.hatColor,
          pantsColor: profile.pantsColor,
          bucket: profile.bucket,
          indexStats: profile.indexStats
        }
      });
    }
  }

  function switchAccountByName(newName) {
    const cleaned = newName.trim().slice(0, 18) || profile.name;
    const key = cleaned.toLowerCase();
    if (accountsMap[key]) {
      profile = Object.assign(defaultProfile(cleaned), accountsMap[key]);
    } else {
      profile = defaultProfile(cleaned);
    }
    profile.name = cleaned;
    applyProfileVisuals();
    saveProfile(false);
    refreshHud();
  }

  function mergeServerProfile(srv) {
    if (!srv || typeof srv !== 'object') return;
    if (typeof srv.money === 'number' && srv.money > profile.money) {
      profile.money = srv.money;
    }
    if (Array.isArray(srv.ownedRods)) {
      for (const r of srv.ownedRods) {
        if (!profile.ownedRods.includes(r) && !getRodById(r).ownerOnly) profile.ownedRods.push(r);
      }
    }
    if (Array.isArray(srv.ownedOutfits)) {
      for (const o of srv.ownedOutfits) {
        if (!profile.ownedOutfits.includes(o) && !getOutfitById(o).ownerOnly) profile.ownedOutfits.push(o);
      }
    }
    if (Array.isArray(srv.ownedHats)) {
      for (const h of srv.ownedHats) {
        if (!profile.ownedHats.includes(h)) profile.ownedHats.push(h);
      }
    }
    if (Array.isArray(srv.ownedAccessories)) {
      for (const a of srv.ownedAccessories) {
        if (!profile.ownedAccessories.includes(a)) profile.ownedAccessories.push(a);
      }
    }
    if (srv.indexStats && typeof srv.indexStats === 'object') {
      for (const [fid, st] of Object.entries(srv.indexStats)) {
        const cur = profile.indexStats[fid] || { count: 0, bestKg: 0 };
        profile.indexStats[fid] = {
          count: Math.max(cur.count || 0, st.count || 0),
          bestKg: Math.max(cur.bestKg || 0, st.bestKg || 0)
        };
      }
    }
    if (Array.isArray(srv.bucket) && profile.bucket.length === 0 && srv.bucket.length > 0) {
      profile.bucket = srv.bucket;
    }
    if (srv.equippedRodId && profile.ownedRods.includes(srv.equippedRodId)) {
      profile.equippedRodId = srv.equippedRodId;
    }
    if (srv.equippedOutfitId && profile.ownedOutfits.includes(srv.equippedOutfitId)) {
      profile.equippedOutfitId = srv.equippedOutfitId;
    }
    if (srv.equippedHatId && profile.ownedHats.includes(srv.equippedHatId)) {
      profile.equippedHatId = srv.equippedHatId;
    }
    if (srv.equippedAccessoryId && profile.ownedAccessories.includes(srv.equippedAccessoryId)) {
      profile.equippedAccessoryId = srv.equippedAccessoryId;
    }
    if (typeof srv.luckBonus === 'number') {
      profile.luckBonus = srv.luckBonus;
    }
    if (srv.shirtColor) profile.shirtColor = srv.shirtColor;
    if (srv.hatColor) profile.hatColor = srv.hatColor;
    if (srv.pantsColor) profile.pantsColor = srv.pantsColor;
    applyProfileVisuals();
    saveProfile(false);
    refreshHud();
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
  // THREE.JS SCENE & QUALITY SETUP
  // =============================================
  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isChromebook, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 800);
  const world = createBeachWorld(scene);

  function applyTimeOfDay(tod) {
    settings.timeOfDay = tod || 'day';
    saveSettings();
    world.setTimeOfDay(settings.timeOfDay);
    const sel = document.getElementById('set-time-select');
    if (sel) sel.value = settings.timeOfDay;
  }
  applyTimeOfDay(settings.timeOfDay);

  function applyQualityMode(mode) {
    settings.quality = mode;
    saveSettings();
    const isFast = mode === 'fast';
    renderer.setPixelRatio(isFast ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isFast;
    if (!isFast) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(window.innerWidth, window.innerHeight);
    world.setWaterQuality(mode);
    const qBtn = document.getElementById('set-quality-btn');
    if (qBtn) qBtn.textContent = isFast ? 'Fast (Chromebook)' : 'High (PEAK Water)';
  }
  applyQualityMode(settings.quality);

  // Local Player Model + Bubble + Local Nametag (only visible when Owner)
  const localAvatar = createFishermanModel({
    shirtColor: profile.shirtColor,
    hatColor: profile.hatColor,
    pantsColor: profile.pantsColor
  });
  localAvatar.setRodStyle(getRodById(profile.equippedRodId));
  const localBubble = createChatBubbleSprite();
  localBubble.position.set(0, 3.65, 0);
  localAvatar.root.add(localBubble);

  const localOwnerTag = createNameSprite(profile.name, true);
  localOwnerTag.position.set(0, 2.95, 0);
  localOwnerTag.visible = false;
  localAvatar.root.add(localOwnerTag);

  scene.add(localAvatar.root);

  let localBubbleTimer = 0;

  function applyProfileVisuals() {
    localAvatar.setOwnerTexture(isOwner ? (profile.ownerTexture || 'none') : 'none');
    localAvatar.setOutfit(profile.shirtColor, profile.hatColor, profile.pantsColor);
    localAvatar.setHat(profile.equippedHatId || 'bucket');
    localAvatar.setAccessory(profile.equippedAccessoryId || 'none');
    localAvatar.setRodStyle(getRodById(profile.equippedRodId));
  }
  applyProfileVisuals();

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

  // Bobber & Line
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

  const catchFishVisual = createFishMesh();
  catchFishVisual.group.visible = false;
  scene.add(catchFishVisual.group);
  let catchPropTimer = 0;

  // =============================================
  // OWNER & BAN HELPERS
  // =============================================
  function showBannedScreen(reason, appealStatus) {
    isBanned = true;
    syncMusicState();
    cancelFishing();
    closeAllModals();
    try {
      localStorage.setItem(BANNED_FLAG_KEY, JSON.stringify({ reason, appealStatus }));
    } catch (_) {}
    document.getElementById('ban-reason-text').textContent = reason || 'You are banned from Simple Fishing.';
    const btn = document.getElementById('ban-appeal-btn');
    const st = document.getElementById('ban-appeal-status');
    if (appealStatus === 'pending') {
      btn.disabled = true;
      st.style.color = '#38bdf8';
      st.textContent = 'Appeal sent to the Owner. Waiting for review...';
    } else if (appealStatus === 'declined') {
      btn.disabled = false;
      st.style.color = '#fb7185';
      st.textContent = 'Previous appeal was declined. You may send another request.';
    } else {
      btn.disabled = false;
      st.textContent = '';
    }
    document.getElementById('banned-screen').classList.add('open');
  }

  function hideBannedScreen() {
    isBanned = false;
    try { localStorage.removeItem(BANNED_FLAG_KEY); } catch (_) {}
    document.getElementById('banned-screen').classList.remove('open');
    syncMusicState();
  }

  function setOwnerState(active) {
    isOwner = active;
    if (!active) {
      ownerFlying = false;
      showOwnerTag = true;
      profile.ownerTexture = 'none';
      if (getRodById(profile.equippedRodId).ownerOnly) {
        profile.equippedRodId = 'driftwood';
      }
      if (getOutfitById(profile.equippedOutfitId).ownerOnly) {
        const starter = getOutfitById('beach_starter');
        profile.equippedOutfitId = starter.id;
        profile.shirtColor = starter.shirtColor;
        profile.hatColor = starter.hatColor;
        profile.pantsColor = starter.pantsColor;
      }
      applyProfileVisuals();
    }
    localAvatar.setOwnerCrown(active && showOwnerTag);
    localOwnerTag.updateName(profile.name, true);
    localOwnerTag.visible = active && showOwnerTag;
    document.getElementById('btn-owner-panel').style.display = active ? 'flex' : 'none';
    document.getElementById('owner-chat-input').style.display = active ? 'block' : 'none';
    const flyBtn = document.getElementById('own-fly-btn');
    if (flyBtn) flyBtn.textContent = ownerFlying ? '🕊️ Fly: ON' : '🕊️ Fly: OFF';
    const tagBtn = document.getElementById('own-tag-btn');
    if (tagBtn) tagBtn.textContent = showOwnerTag ? '👑 Tag & Crown: ON' : '👑 Tag & Crown: OFF';
    refreshHud();
  }

  // =============================================
  // FISHING, WATER AIMING & VERTICAL BARS STATE
  // =============================================
  const raycaster = new THREE.Raycaster();
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerNDC = new THREE.Vector2(0, 0);
  let hoveredWaterSpot = null;

  const fishing = {
    phase: 'idle',
    aimTarget: new THREE.Vector3(),
    timingPos: 0.5,
    timingDir: 1,
    castQuality: 'good',
    flyStart: new THREE.Vector3(),
    flyEnd: new THREE.Vector3(),
    flyTime: 0,
    flyDur: 0.55,
    bobberPos: new THREE.Vector3(),
    waitTimer: 0,
    biteTimer: 0,
    reelingInLine: false,
    hookedRoll: null,
    activeSpotIndex: null,
    barPos: 0.35,
    barVel: 0,
    barHeight: 0.28,
    fishPos: 0.5,
    fishTarget: 0.5,
    fishMoveTimer: 0,
    progress: 0.32,
    holdingInput: false
  };

  let catchStreak = 0;
  let frenzyActive = false;
  let frenzyTimer = 45;

  function updateSpiceHud() {
    const streakEl = document.getElementById('hud-streak');
    if (streakEl) {
      if (catchStreak >= 2) {
        streakEl.style.display = 'inline-block';
        streakEl.textContent = `🔥 ${catchStreak}x Streak`;
      } else {
        streakEl.style.display = 'none';
      }
    }
    const frenzyEl = document.getElementById('hud-frenzy');
    if (frenzyEl) {
      if (frenzyActive) {
        frenzyEl.style.display = 'inline-block';
        frenzyEl.textContent = `🌊 FRENZY ${Math.ceil(frenzyTimer)}s (1.5x Luck!)`;
      } else {
        frenzyEl.style.display = 'none';
      }
    }
  }

  function updateFrenzy(dt) {
    if (!started || isBanned) return;
    frenzyTimer -= dt;
    if (frenzyActive) {
      if (frenzyTimer <= 0) {
        frenzyActive = false;
        frenzyTimer = 55;
        showCenterToast('🌊 Feeding Frenzy calmed down. Keep casting!', 'Common', false);
      }
      updateSpiceHud();
    } else if (frenzyTimer <= 0) {
      frenzyActive = true;
      frenzyTimer = 25;
      SFX.catchGood();
      showCenterToast('🌊 OCEAN FEEDING FRENZY! Faster bites & 1.5x Luck for 25s!', 'Epic', true);
      updateSpiceHud();
    }
  }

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

  let authMode = 'login';
  let pendingAuth = null; // { mode, name, password }
  let sessionAuthProof = '';
  let authFallbackTimer = null;

  function simpleLocalHash(pw, salt) {
    const str = String(salt || '') + ':' + String(pw || '');
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return (h1 >>> 0).toString(16) + '_' + (h2 >>> 0).toString(16);
  }

  function showAuthError(msg) {
    const el = document.getElementById('auth-error');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.style.display = 'block';
    } else {
      el.textContent = '';
      el.style.display = 'none';
    }
  }

  function setPlayBtnLoading(loading) {
    const btn = document.getElementById('btn-play');
    if (!btn) return;
    btn.disabled = loading;
    if (loading) {
      btn.textContent = '⏳ Connecting...';
    } else {
      btn.textContent = authMode === 'register'
        ? '✨ Create Account & Hit the Beach!'
        : '🌊 Log In & Hit the Beach!';
    }
  }

  function sendJoinPayload(mode, password, authProof, overrideName) {
    const useName = overrideName || profile.name;
    const isFreshRegister = mode === 'register';
    const sendProfile = isFreshRegister ? defaultProfile(useName) : profile;
    const best = isFreshRegister
      ? { bestKg: 0, bestFishName: '', bestRarity: 'Common' }
      : getPersonalBestFish();
    sendNet({
      type: 'join',
      authMode: mode,
      password: password || '',
      authProof: authProof || '',
      clientToken,
      name: useName,
      shirtColor: sendProfile.shirtColor,
      hatColor: sendProfile.hatColor,
      pantsColor: sendProfile.pantsColor,
      hatId: sendProfile.equippedHatId,
      accessoryId: sendProfile.equippedAccessoryId,
      ownerTexture: isOwner ? (sendProfile.ownerTexture || 'none') : 'none',
      showOwnerTag,
      rodId: sendProfile.equippedRodId,
      x: playerState.x,
      y: playerState.y,
      z: playerState.z,
      rotY: playerState.rotY,
      money: sendProfile.money,
      biggestKg: best.bestKg,
      biggestFishName: best.bestFishName,
      biggestRarity: best.bestRarity,
      profileData: {
        money: sendProfile.money,
        luckBonus: sendProfile.luckBonus,
        ownedRods: sendProfile.ownedRods.filter((r) => !getRodById(r).ownerOnly),
        equippedRodId: getRodById(sendProfile.equippedRodId).ownerOnly ? 'driftwood' : sendProfile.equippedRodId,
        ownedOutfits: sendProfile.ownedOutfits.filter((o) => !getOutfitById(o).ownerOnly),
        equippedOutfitId: getOutfitById(sendProfile.equippedOutfitId).ownerOnly ? 'beach_starter' : sendProfile.equippedOutfitId,
        ownedHats: sendProfile.ownedHats,
        equippedHatId: sendProfile.equippedHatId,
        ownedAccessories: sendProfile.ownedAccessories,
        equippedAccessoryId: sendProfile.equippedAccessoryId,
        shirtColor: sendProfile.shirtColor,
        hatColor: sendProfile.hatColor,
        pantsColor: sendProfile.pantsColor,
        bucket: sendProfile.bucket,
        indexStats: sendProfile.indexStats
      }
    });
  }

  function scheduleReconnect() {
    if (reconnectTimer || window.location.protocol === 'file:' || (!started && !isBanned)) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!isOnline && (started || isBanned)) connectMultiplayer();
    }, 4000);
  }

  function finishOfflineAuth(mode, cleanName, pw) {
    const key = cleanName.toLowerCase();
    const existing = accountsMap[key];
    if (mode === 'register') {
      if (existing && existing.localPwHash) {
        setPlayBtnLoading(false);
        showAuthError('That username already exists locally! Switch to Log In or pick another username.');
        return false;
      }
      switchAccountByName(cleanName);
      profile.localPwHash = simpleLocalHash(pw, key);
      saveProfile(false);
    } else {
      if (existing && existing.localPwHash && existing.localPwHash !== simpleLocalHash(pw, key)) {
        setPlayBtnLoading(false);
        showAuthError('Incorrect password for that local account!');
        return false;
      }
      switchAccountByName(cleanName);
      if (!profile.localPwHash) {
        profile.localPwHash = simpleLocalHash(pw, key);
        saveProfile(false);
      }
    }
    pendingAuth = null;
    started = true;
    setPlayBtnLoading(false);
    showAuthError('');
    refreshHud();
    closeAllModals();
    updateLocalLeaderboards();
    syncMusicState();
    return true;
  }

  function connectMultiplayer() {
    if (window.location.protocol === 'file:') {
      setConnStatus(false, 'Offline Solo Mode');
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
      if (pendingAuth) {
        const pa = pendingAuth;
        finishOfflineAuth(pa.mode, pa.name, pa.password);
      } else {
        scheduleReconnect();
      }
      return;
    }

    ws.addEventListener('open', () => {
      isOnline = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (authFallbackTimer) {
        clearTimeout(authFallbackTimer);
        authFallbackTimer = null;
      }
      setConnStatus(true, 'Online · Simple Fishing');
      if (pendingAuth) {
        sendJoinPayload(pendingAuth.mode, pendingAuth.password, '', pendingAuth.name);
      } else if (sessionAuthProof) {
        sendJoinPayload('reconnect', '', sessionAuthProof);
      } else if (isBanned) {
        sendJoinPayload('reconnect', '', '');
      }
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
      if (pendingAuth && !started) {
        const pa = pendingAuth;
        finishOfflineAuth(pa.mode, pa.name, pa.password);
      } else {
        scheduleReconnect();
      }
    });

    ws.addEventListener('error', () => {
      isOnline = false;
      setConnStatus(false, 'Offline Solo Mode');
      updateLocalLeaderboards();
      if (pendingAuth && !started) {
        const pa = pendingAuth;
        finishOfflineAuth(pa.mode, pa.name, pa.password);
      } else {
        scheduleReconnect();
      }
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
        if (msg.authProof) sessionAuthProof = msg.authProof;
        if (pendingAuth) {
          const authName = msg.name || pendingAuth.name;
          switchAccountByName(authName);
          profile.localPwHash = simpleLocalHash(pendingAuth.password, authName.toLowerCase());
          pendingAuth = null;
        }
        if (authFallbackTimer) {
          clearTimeout(authFallbackTimer);
          authFallbackTimer = null;
        }
        started = true;
        setPlayBtnLoading(false);
        showAuthError('');
        if (msg.savedProfile) {
          mergeServerProfile(msg.savedProfile);
        } else {
          saveProfile(false);
        }
        refreshHud();
        document.getElementById('modal-start').classList.remove('open');
        syncMusicState();
        if (Array.isArray(msg.players)) {
          for (const p of msg.players) upsertRemotePlayer(p);
        }
        if (msg.leaderboards) {
          serverLeaderboards = msg.leaderboards;
          renderLeaderboard();
        }
        break;
      case 'auth_error':
        if (authFallbackTimer) {
          clearTimeout(authFallbackTimer);
          authFallbackTimer = null;
        }
        pendingAuth = null;
        setPlayBtnLoading(false);
        showAuthError(msg.message || 'Authentication failed.');
        document.getElementById('modal-start').classList.add('open');
        break;
      case 'player_join':
        if (msg.player && msg.player.id !== myNetId) {
          upsertRemotePlayer(msg.player);
        }
        refreshOwnerTargets();
        break;
      case 'player_leave':
        removeRemotePlayer(msg.id);
        refreshOwnerTargets();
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
        if (!msg.system && settings.bubbles) {
          if (msg.playerId === myNetId) {
            localBubble.setBubbleText(msg.text, msg.isOwner);
            localBubbleTimer = 4.5;
          } else {
            const rp = remotePlayers.get(msg.playerId);
            if (rp) {
              rp.bubble.setBubbleText(msg.text, msg.isOwner);
              rp.bubbleTimer = 4.5;
            }
          }
        }
        break;
      case 'player_catch':
        if (msg.playerId !== myNetId) {
          showCenterToast(`${msg.playerName} caught a ${msg.kg.toFixed(1)} kg ${msg.fishName}!`, msg.rarity, false);
        }
        break;
      case 'owner_status':
        if (msg.granted) {
          setOwnerState(true);
          serverBans = Array.isArray(msg.bans) ? msg.bans : [];
          openOwnerPanel();
        } else {
          setOwnerState(false);
          if (msg.released) {
            closeAllModals();
          }
        }
        break;
      case 'owner_bans':
        serverBans = Array.isArray(msg.bans) ? msg.bans : [];
        renderBansList();
        break;
      case 'owner_grant':
        if (msg.kind === 'money') {
          profile.money += msg.amount;
          SFX.cash();
          saveProfile(true);
          refreshHud();
          sendNet({ type: 'sync_money', money: profile.money });
          showCenterToast(`Received $${msg.amount.toLocaleString()}!`, 'Legendary', true);
        } else if (msg.kind === 'take_money') {
          const taken = Math.min(profile.money, Math.max(0, Number(msg.amount) || 0));
          profile.money = Math.max(0, profile.money - taken);
          saveProfile(true);
          refreshHud();
          sendNet({ type: 'sync_money', money: profile.money });
          showCenterToast(`💸 $${taken.toLocaleString()} was removed from your balance.`, 'Common', false);
        } else if (msg.kind === 'fish') {
          const fish = getFishById(msg.fishId);
          const value = calculateFishValue(fish, msg.kg);
          profile.bucket.push({
            uid: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            fishId: fish.id,
            kg: msg.kg,
            value,
            locked: false
          });
          const prev = profile.indexStats[fish.id] || { count: 0, bestKg: 0 };
          profile.indexStats[fish.id] = {
            count: prev.count + 1,
            bestKg: Math.max(prev.bestKg, msg.kg)
          };
          SFX.catchGood();
          saveProfile(true);
          refreshHud();
          sendNet({ type: 'catch', fishId: fish.id, kg: msg.kg });
          showCenterToast(`Received ${msg.kg.toFixed(1)} kg ${fish.name}!`, fish.rarity, true);
        } else if (msg.kind === 'rod') {
          const rod = getRodById(msg.rodId);
          if (!profile.ownedRods.includes(rod.id)) profile.ownedRods.push(rod.id);
          profile.equippedRodId = rod.id;
          applyProfileVisuals();
          SFX.catchGood();
          saveProfile(true);
          refreshHud();
          showCenterToast(`Unlocked ${rod.name}!`, 'Mythic', true);
        } else if (msg.kind === 'luck') {
          profile.luckBonus = Math.max(0.25, Math.min(20, Number(msg.luckBonus) || 1));
          saveProfile(true);
          showCenterToast(
            profile.luckBonus === 1 ? 'Luck reset to 1.0x!' : `Luck boosted to ${profile.luckBonus.toFixed(2)}x!`,
            profile.luckBonus > 1 ? 'Legendary' : 'Common',
            profile.luckBonus > 1
          );
        }
        break;
      case 'screen_banner':
        showScreenBanner(msg.from, msg.text);
        break;
      case 'kicked':
        alert(msg.reason || 'Disconnected from server.');
        window.location.reload();
        break;
      case 'banned':
        showBannedScreen(msg.reason, msg.appealStatus);
        break;
      case 'appeal_sent': {
        const btn = document.getElementById('ban-appeal-btn');
        const st = document.getElementById('ban-appeal-status');
        btn.disabled = true;
        st.style.color = '#38bdf8';
        st.textContent = 'Appeal sent to the Owner. Waiting for review...';
        break;
      }
      case 'appeal_declined': {
        const btn = document.getElementById('ban-appeal-btn');
        const st = document.getElementById('ban-appeal-status');
        btn.disabled = false;
        st.style.color = '#fb7185';
        st.textContent = 'Your appeal was declined by the Owner. You can try again.';
        break;
      }
      case 'unbanned':
        hideBannedScreen();
        showCenterToast('You have been unbanned! Welcome back to the beach!', 'Rare', true);
        started = false;
        setPlayBtnLoading(false);
        showAuthError('');
        document.getElementById('modal-start').classList.add('open');
        break;
    }
  }

  function upsertRemotePlayer(p) {
    let rp = remotePlayers.get(p.id);
    if (!rp) {
      const showTag = Boolean(p.isOwner && p.showOwnerTag !== false);
      const avatar = createFishermanModel({
        shirtColor: p.shirtColor,
        hatColor: p.hatColor,
        pantsColor: p.pantsColor || '#1e3a8a'
      });
      avatar.setRodStyle(getRodById(p.rodId));
      avatar.setOwnerTexture(p.isOwner ? (p.ownerTexture || 'none') : 'none');
      avatar.setHat(p.hatId || 'bucket');
      avatar.setAccessory(p.accessoryId || 'none');
      avatar.setOwnerCrown(showTag);

      const nameSprite = createNameSprite(p.name || 'Angler', showTag);
      nameSprite.position.set(0, 2.95, 0);
      avatar.root.add(nameSprite);

      const bubble = createChatBubbleSprite();
      bubble.position.set(0, 3.65, 0);
      avatar.root.add(bubble);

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
        name: p.name || 'Angler',
        avatar,
        nameSprite,
        bubble,
        bubbleTimer: 0,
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
      rp.name = p.name || rp.name;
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
      const showTag = Boolean(p.isOwner && p.showOwnerTag !== false);
      rp.avatar.setOwnerTexture(p.isOwner ? (p.ownerTexture || 'none') : 'none');
      rp.avatar.setOutfit(p.shirtColor, p.hatColor, p.pantsColor);
      rp.avatar.setHat(p.hatId || 'bucket');
      rp.avatar.setAccessory(p.accessoryId || 'none');
      rp.avatar.setOwnerCrown(showTag);
      rp.nameSprite.updateName(rp.name, showTag);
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
  // INPUT, CAMERA & SECRET OWNER TRIGGER
  // =============================================
  const keys = {};
  let camYaw = 0;
  let camPitch = 0.36;
  let camDist = 9.0;
  let isRightDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let secretComboBuf = '';

  function isModalOpen() {
    return document.querySelectorAll('.modal-backdrop.open').length > 0;
  }

  const ownerChatInput = document.getElementById('owner-chat-input');

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === ownerChatInput) {
      if (e.key === 'Enter') {
        const txt = ownerChatInput.value.trim();
        if (txt && isOwner) {
          if (isOnline) sendNet({ type: 'chat', text: txt });
          else {
            appendChat({ sender: profile.name, isOwner: true, text: txt });
            if (settings.bubbles) {
              localBubble.setBubbleText(txt, true);
              localBubbleTimer = 4.5;
            }
          }
        }
        ownerChatInput.value = '';
        ownerChatInput.blur();
      } else if (e.key === 'Escape') {
        ownerChatInput.blur();
      }
      return;
    }

    keys[e.code] = true;

    // Secret trigger
    const activeTag = document.activeElement?.tagName;
    if (keys['Backspace'] && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && started && !isBanned) {
      if (e.code === 'Backspace') e.preventDefault();
      if (e.key && e.key.length === 1) {
        secretComboBuf = (secretComboBuf + e.key.toLowerCase()).slice(-6);
        if (secretComboBuf === 'ooo000') {
          secretComboBuf = '';
          if (isOwner) {
            openOwnerPanel();
          } else if (isOnline) {
            sendNet({ type: 'claim_owner', code: 'ooo000', clientToken });
          } else {
            setOwnerState(true);
            openOwnerPanel();
          }
        }
      }
      return;
    } else if (!keys['Backspace']) {
      secretComboBuf = '';
    }

    if (!started || isBanned || activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (e.code === 'Enter' && isOwner && !isModalOpen()) {
      e.preventDefault();
      ownerChatInput.focus();
      return;
    }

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
      } else if (!ownerFlying && !isModalOpen() && playerState.onGround) {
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
    if (e.code === 'Backspace') secretComboBuf = '';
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
    if (locked) pointerNDC.set(0, 0);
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
    const sens = settings.sensitivity || 1.0;
    if (document.pointerLockElement === canvas && started && !isModalOpen()) {
      camYaw -= (e.movementX || 0) * 0.0045 * sens;
      camPitch = Math.max(0.12, Math.min(1.05, camPitch + (e.movementY || 0) * 0.004 * sens));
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
    camYaw -= dx * 0.0065 * sens;
    camPitch = Math.max(0.12, Math.min(1.05, camPitch + dy * 0.005 * sens));
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) isRightDragging = false;
    if (e.button === 0) handlePrimaryRelease();
  });

  canvas.addEventListener('wheel', (e) => {
    camDist = Math.max(4.5, Math.min(16, camDist + e.deltaY * 0.008));
  }, { passive: true });

  document.getElementById('fisch-minigame').addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (fishing.phase === 'reeling') fishing.holdingInput = true;
  });
  document.getElementById('cast-timing-wrap').addEventListener('pointerdown', (e) => {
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
    world.aimReticle.position.set(hit.x, 0.14, hit.z);
    world.aimInner.material.color.set(boost ? 0xfacc15 : 0x4ade80);
  }

  function handlePrimaryPress() {
    if (fishing.phase === 'idle') {
      if (!hoveredWaterSpot) {
        showCenterToast('Click directly on the ocean water to aim your cast!', 'Common', false);
        return;
      }
      fishing.aimTarget.set(hoveredWaterSpot.x, 0, hoveredWaterSpot.z);
      fishing.phase = 'timing';
      fishing.timingPos = 0.08;
      fishing.timingDir = 1;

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
    const p = fishing.timingPos;

    let quality = 'bad';
    let scatterMin = 5.2;
    let scatterMax = 8.4;
    if (p >= 0.46 && p <= 0.54) {
      quality = 'perfect';
      scatterMin = 0.05;
      scatterMax = 0.35;
      SFX.castGood();
      showCenterToast('⚡ PERFECT CAST! Pinpoint + 1.45x Luck!', 'Mythic', true);
    } else if (p >= 0.39 && p <= 0.61) {
      quality = 'good';
      scatterMin = 0.15;
      scatterMax = 0.7;
      SFX.castGood();
      showCenterToast('🎯 GOOD CAST! Pinpoint accuracy!', 'Uncommon', false);
    } else if (p >= 0.20 && p <= 0.80) {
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
    const landZ = Math.min(5.8, Math.max(-56, fishing.aimTarget.z + Math.sin(ang) * rad));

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

    const castLuck = fishing.castQuality === 'perfect' ? 1.45 : fishing.castQuality === 'good' ? 1.2 : 1.0;
    const streakLuck = 1 + Math.min(0.6, catchStreak * 0.08);
    const frenzyLuck = frenzyActive ? 1.5 : 1.0;
    const totalLuck = (boost ? boost.luckMult : 1.0) * castLuck * streakLuck * frenzyLuck * (profile.luckBonus || 1.0);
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
    document.getElementById('fisch-control-bar').style.height = `${(fishing.barHeight * 100).toFixed(1)}%`;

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
        const castSpeed = fishing.castQuality === 'perfect' ? 1.35 : fishing.castQuality === 'good' ? 1.2 : 1.0;
        const speedMult = (rod.lureSpeed || 1) * (boost ? boost.speedMult : 1) * castSpeed * (frenzyActive ? 1.5 : 1.0);
        fishing.waitTimer = (1.6 + Math.random() * 2.5) / speedMult;
        SFX.splash();
        updateWaitActionButtons();
        if (boost) showCenterToast('✨ Landed in Boosted Ripple Spot! (2.1x Luck!)', 'Rare', false);
      }
    } else if (fishing.phase === 'waiting') {
      if (fishing.reelingInLine || keys['KeyR']) {
        const dx = playerState.x - fishing.bobberPos.x;
        const dz = playerState.z - fishing.bobberPos.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.6 || fishing.bobberPos.z >= 6.3) {
          cancelFishing();
          return;
        }
        const pullSpeed = 4.6 * dt;
        fishing.bobberPos.x += (dx / d) * pullSpeed;
        fishing.bobberPos.z += (dz / d) * pullSpeed;
      }

      const lineDist = Math.hypot(playerState.x - fishing.bobberPos.x, playerState.z - fishing.bobberPos.z);
      if (lineDist > 36) {
        const dx = playerState.x - fishing.bobberPos.x;
        const dz = playerState.z - fishing.bobberPos.z;
        fishing.bobberPos.x += (dx / lineDist) * (lineDist - 36);
        fishing.bobberPos.z += (dz / lineDist) * (lineDist - 36);
        if (fishing.bobberPos.z >= 6.4) {
          cancelFishing();
          return;
        }
      }

      const waveY = world.getWaveHeightAt(fishing.bobberPos.x, fishing.bobberPos.z, elapsed);
      fishing.bobberPos.y = waveY + Math.sin(elapsed * 4) * 0.04;
      bobberGroup.position.copy(fishing.bobberPos);

      const boost = world.getBoostAt(fishing.bobberPos.x, fishing.bobberPos.z);
      fishing.waitTimer -= dt * (boost ? 1.35 : 1.0) * (frenzyActive ? 1.5 : 1.0);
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
        catchStreak = 0;
        updateSpiceHud();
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
    const weightDiff = getWeightDifficulty(roll.kg);
    const diff = weightDiff * 0.72 + roll.fish.difficulty * 0.28;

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
    if (inside) fishing.progress += 0.29 * dt;
    else fishing.progress -= (roll.overweight ? 0.32 : 0.20) * dt;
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
      catchStreak = 0;
      updateSpiceHud();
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

    catchStreak++;
    const streakBonus = catchStreak >= 2 ? Math.round(value * Math.min(0.8, (catchStreak - 1) * 0.1)) : 0;
    const finalValue = value + streakBonus;

    profile.bucket.push({ uid, fishId: fish.id, kg, value: finalValue, locked: false });

    const prev = profile.indexStats[fish.id] || { count: 0, bestKg: 0 };
    const isNewSpecies = prev.count === 0;
    const isNewBest = kg > prev.bestKg;
    profile.indexStats[fish.id] = {
      count: prev.count + 1,
      bestKg: Math.max(prev.bestKg, kg)
    };

    saveProfile(true);
    refreshHud();
    cancelFishing();

    catchFishVisual.setColors(fish.color, fish.accent);
    const scaleBoost = Math.min(2.3, 0.75 + Math.log10(kg + 1) * 0.55);
    catchFishVisual.group.scale.setScalar(scaleBoost);
    catchFishVisual.group.visible = true;
    catchPropTimer = 2.8;

    const rOrder = RARITIES[fish.rarity]?.order || 1;
    const isGoodFish = rOrder >= 2 || isNewBest;
    if (isGoodFish) {
      SFX.catchGood();
      world.triggerCatchGlow(playerState.x, playerState.y, playerState.z, RARITIES[fish.rarity]?.color || '#facc15');
    } else {
      SFX.catch();
    }

    const tags = [];
    if (isNewSpecies) tags.push('✨ NEW INDEX!');
    if (isNewBest) tags.push('⚖️ PERSONAL BEST!');
    if (streakBonus > 0) tags.push(`🔥 ${catchStreak}x STREAK (+$${streakBonus})!`);
    showCenterToast(
      `Caught ${fish.name} — ${kg.toFixed(1)} kg ($${finalValue})! ${tags.join(' ')}`,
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
  // QUICK CHAT, UI MODALS & OWNER PANEL
  // =============================================
  const chatMessages = document.getElementById('chat-messages');
  const qcGrid = document.getElementById('quick-chat-grid');
  QUICK_CHATS.forEach((phrase) => {
    const btn = document.createElement('button');
    btn.className = 'qc-btn';
    btn.textContent = phrase;
    btn.onclick = () => {
      if (!started) return;
      if (isOnline) {
        sendNet({ type: 'chat', text: phrase });
      } else {
        appendChat({ sender: profile.name, isOwner, text: phrase });
        if (settings.bubbles) {
          localBubble.setBubbleText(phrase, isOwner);
          localBubbleTimer = 4.5;
        }
      }
    };
    qcGrid.appendChild(btn);
  });

  function appendChat(msg) {
    const div = document.createElement('div');
    div.className = 'chat-line' + (msg.system ? ' system' : '');
    if (msg.system) {
      div.textContent = msg.text;
    } else {
      const s = document.createElement('span');
      s.className = 'chat-sender' + (msg.isOwner ? ' owner' : '');
      s.textContent = `${msg.isOwner ? '👑 ' : ''}${msg.sender}: `;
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

  let bannerTimer = null;
  function showScreenBanner(from, text) {
    const el = document.getElementById('screen-banner');
    document.getElementById('sb-from').textContent = `📢 MESSAGE FROM ${from || 'OWNER'}`;
    document.getElementById('sb-text').textContent = text;
    el.style.display = 'block';
    SFX.catchGood();
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.style.display = 'none'; }, 5000);
  }

  function setConnStatus(online, text) {
    const dot = document.getElementById('conn-dot');
    dot.className = 'dot ' + (online ? 'online' : 'offline');
    document.getElementById('conn-text').textContent = text;
  }

  function refreshHud() {
    document.getElementById('hud-name').textContent = (isOwner && showOwnerTag ? '👑 ' : '') + profile.name;
    document.getElementById('hud-money').textContent = `$${profile.money.toLocaleString()}`;
    document.getElementById('hud-rod').textContent = getRodById(profile.equippedRodId).name;
    document.getElementById('hud-bucket').textContent = profile.bucket.length;
    document.getElementById('shop-cash').textContent = `$${profile.money.toLocaleString()}`;
    document.getElementById('outfit-cash').textContent = `$${profile.money.toLocaleString()}`;
    updateSpiceHud();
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
      if (rod.ownerOnly && !isOwner) continue;
      const owned = profile.ownedRods.includes(rod.id) || (rod.ownerOnly && isOwner);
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
          applyProfileVisuals();
          saveProfile(true);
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
          applyProfileVisuals();
          SFX.cash();
          saveProfile(true);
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

  let activeCosmeticTab = 'hats';

  function openOutfitShop() {
    closeAllModals();
    refreshHud();
    const grid = document.getElementById('outfit-grid');
    grid.innerHTML = '';

    document.querySelectorAll('.tab-btn[data-cosmetic]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cosmetic === activeCosmeticTab);
    });

    if (activeCosmeticTab === 'hats') {
      for (const hat of HATS) {
        const owned = profile.ownedHats.includes(hat.id);
        const equipped = profile.equippedHatId === hat.id;
        const canAfford = profile.money >= hat.price;

        const card = document.createElement('div');
        card.className = 'item-card' + (equipped ? ' equipped' : '');
        card.innerHTML = `
          <strong style="font-size:15px;">👒 ${hat.name}</strong>
          <div style="font-size:12px;color:#94a3b8;">${hat.desc}</div>
        `;

        const btn = document.createElement('button');
        btn.className = 'btn-action ' + (equipped ? 'muted' : owned ? 'blue' : 'green');
        if (equipped) {
          btn.textContent = '✓ Equipped';
          btn.disabled = true;
        } else if (owned) {
          btn.textContent = 'Equip Hat';
          btn.onclick = () => {
            profile.equippedHatId = hat.id;
            applyProfileVisuals();
            saveProfile(true);
            openOutfitShop();
          };
        } else {
          btn.textContent = `Buy — $${hat.price.toLocaleString()}`;
          btn.disabled = !canAfford;
          btn.onclick = () => {
            if (profile.money < hat.price) return;
            profile.money -= hat.price;
            profile.ownedHats.push(hat.id);
            profile.equippedHatId = hat.id;
            applyProfileVisuals();
            SFX.cash();
            saveProfile(true);
            refreshHud();
            if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
            else updateLocalLeaderboards();
            openOutfitShop();
          };
        }
        card.appendChild(btn);
        grid.appendChild(card);
      }
    } else if (activeCosmeticTab === 'accessories') {
      for (const acc of ACCESSORIES) {
        const owned = profile.ownedAccessories.includes(acc.id);
        const equipped = profile.equippedAccessoryId === acc.id;
        const canAfford = profile.money >= acc.price;

        const card = document.createElement('div');
        card.className = 'item-card' + (equipped ? ' equipped' : '');
        card.innerHTML = `
          <strong style="font-size:15px;">🕶️ ${acc.name}</strong>
          <div style="font-size:12px;color:#94a3b8;">${acc.desc}</div>
        `;

        const btn = document.createElement('button');
        btn.className = 'btn-action ' + (equipped ? 'muted' : owned ? 'blue' : 'green');
        if (equipped) {
          btn.textContent = '✓ Equipped';
          btn.disabled = true;
        } else if (owned) {
          btn.textContent = 'Equip Accessory';
          btn.onclick = () => {
            profile.equippedAccessoryId = acc.id;
            applyProfileVisuals();
            saveProfile(true);
            openOutfitShop();
          };
        } else {
          btn.textContent = `Buy — $${acc.price.toLocaleString()}`;
          btn.disabled = !canAfford;
          btn.onclick = () => {
            if (profile.money < acc.price) return;
            profile.money -= acc.price;
            profile.ownedAccessories.push(acc.id);
            profile.equippedAccessoryId = acc.id;
            applyProfileVisuals();
            SFX.cash();
            saveProfile(true);
            refreshHud();
            if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
            else updateLocalLeaderboards();
            openOutfitShop();
          };
        }
        card.appendChild(btn);
        grid.appendChild(card);
      }
    } else {
      for (const outfit of OUTFITS) {
        if (outfit.ownerOnly && !isOwner) continue;
        const owned = profile.ownedOutfits.includes(outfit.id) || (outfit.ownerOnly && isOwner);
        const equipped = profile.equippedOutfitId === outfit.id;
        const canAfford = profile.money >= outfit.price;

        const card = document.createElement('div');
        card.className = 'item-card' + (equipped ? ' equipped' : '');
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:15px;">${outfit.name}</strong>
            <div style="display:flex;gap:4px;">
              <span style="width:14px;height:14px;border-radius:50%;background:${outfit.shirtColor};border:1px solid #fff;"></span>
              <span style="width:14px;height:14px;border-radius:50%;background:${outfit.hatColor};border:1px solid #fff;"></span>
              <span style="width:14px;height:14px;border-radius:50%;background:${outfit.pantsColor};border:1px solid #fff;"></span>
            </div>
          </div>
          <div style="font-size:12px;color:#94a3b8;">${outfit.desc}</div>
        `;

        const btn = document.createElement('button');
        btn.className = 'btn-action ' + (equipped ? 'muted' : owned ? 'blue' : 'green');
        if (equipped) {
          btn.textContent = '✓ Equipped';
          btn.disabled = true;
        } else if (owned) {
          btn.textContent = 'Equip Outfit';
          btn.onclick = () => {
            profile.ownerTexture = 'none';
            profile.equippedOutfitId = outfit.id;
            profile.shirtColor = outfit.shirtColor;
            profile.hatColor = outfit.hatColor;
            profile.pantsColor = outfit.pantsColor;
            applyProfileVisuals();
            saveProfile(true);
            openOutfitShop();
          };
        } else {
          btn.textContent = `Buy — $${outfit.price.toLocaleString()}`;
          btn.disabled = !canAfford;
          btn.onclick = () => {
            if (profile.money < outfit.price) return;
            profile.money -= outfit.price;
            profile.ownerTexture = 'none';
            profile.ownedOutfits.push(outfit.id);
            profile.equippedOutfitId = outfit.id;
            profile.shirtColor = outfit.shirtColor;
            profile.hatColor = outfit.hatColor;
            profile.pantsColor = outfit.pantsColor;
            applyProfileVisuals();
            SFX.cash();
            saveProfile(true);
            refreshHud();
            if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
            else updateLocalLeaderboards();
            openOutfitShop();
          };
        }
        card.appendChild(btn);
        grid.appendChild(card);
      }
    }

    document.getElementById('modal-outfits').classList.add('open');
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
      saveProfile(true);
      refreshHud();
      if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
      else updateLocalLeaderboards();
      openSellArea();
    };

    if (profile.bucket.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--muted);padding:26px;">Your bucket is empty! Click the ocean water to cast and catch fish.</div>';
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
          saveProfile(true);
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
          saveProfile(true);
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

  function openSettings() {
    closeAllModals();
    document.getElementById('set-quality-btn').textContent = settings.quality === 'fast' ? 'Fast (Chromebook)' : 'High (PEAK Water)';
    document.getElementById('set-sound-btn').textContent = settings.sound ? 'On' : 'Off';
    document.getElementById('set-sound-btn').className = 'btn-action ' + (settings.sound ? 'green' : 'muted');
    document.getElementById('set-music-btn').textContent = settings.music ? 'On' : 'Off';
    document.getElementById('set-music-btn').className = 'btn-action ' + (settings.music ? 'green' : 'muted');
    document.getElementById('set-time-select').value = settings.timeOfDay || 'day';
    document.getElementById('set-sens').value = settings.sensitivity;
    document.getElementById('set-footprints-btn').textContent = settings.footprints ? 'On' : 'Off';
    document.getElementById('set-footprints-btn').className = 'btn-action ' + (settings.footprints ? 'green' : 'muted');
    document.getElementById('set-bubbles-btn').textContent = settings.bubbles ? 'On' : 'Off';
    document.getElementById('set-bubbles-btn').className = 'btn-action ' + (settings.bubbles ? 'green' : 'muted');
    document.getElementById('modal-settings').classList.add('open');
  }

  // Owner Panel helpers (populated only when opened)
  function refreshOwnerTargets() {
    const sel = document.getElementById('own-target');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '';

    const optAll = document.createElement('option');
    optAll.value = 'all';
    optAll.textContent = 'Everyone';
    sel.appendChild(optAll);

    if (myNetId) {
      const optMe = document.createElement('option');
      optMe.value = myNetId;
      optMe.textContent = `${profile.name} (You)`;
      sel.appendChild(optMe);
    }

    for (const [id, rp] of remotePlayers.entries()) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = rp.name;
      sel.appendChild(opt);
    }
    if (prev && Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
  }

  function renderBansList() {
    const el = document.getElementById('own-bans-list');
    const badge = document.getElementById('own-bans-badge');
    const pendingCount = Array.isArray(serverBans)
      ? serverBans.filter((b) => b.appealStatus === 'pending').length
      : 0;
    if (badge) {
      badge.textContent = String(pendingCount);
      badge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
    }
    if (!el) return;
    el.innerHTML = '';
    if (!serverBans || serverBans.length === 0) {
      el.textContent = 'None';
      return;
    }
    serverBans.forEach((b) => {
      const card = document.createElement('div');
      card.className = 'ban-card';
      const statusText = b.appealStatus === 'pending'
        ? '🟡 APPEAL PENDING'
        : b.appealStatus === 'declined'
          ? '🔴 DECLINED'
          : '⚪ NO APPEAL';

      const top = document.createElement('div');
      top.style.display = 'flex';
      top.style.justifyContent = 'space-between';
      top.style.alignItems = 'center';
      top.innerHTML = `<strong>${escapeHtml(b.name || 'Player')}</strong><span style="font-size:11px;font-weight:800;">${statusText}</span>`;
      card.appendChild(top);

      if (b.appealText) {
        const msgEl = document.createElement('div');
        msgEl.style.fontSize = '12px';
        msgEl.style.color = '#e2e8f0';
        msgEl.textContent = `"${b.appealText}"`;
        card.appendChild(msgEl);
      }

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';

      const unbanBtn = document.createElement('button');
      unbanBtn.className = 'btn-action green';
      unbanBtn.textContent = '✅ Unban';
      unbanBtn.onclick = () => sendNet({ type: 'owner_action', action: 'unban_record', banId: b.id });
      actions.appendChild(unbanBtn);

      if (b.appealStatus === 'pending') {
        const decBtn = document.createElement('button');
        decBtn.className = 'btn-action';
        decBtn.style.background = '#dc2626';
        decBtn.style.color = '#fff';
        decBtn.textContent = '❌ Decline';
        decBtn.onclick = () => sendNet({ type: 'owner_action', action: 'decline_appeal', banId: b.id });
        actions.appendChild(decBtn);
      }

      card.appendChild(actions);
      el.appendChild(card);
    });
  }

  function openOwnerPanel() {
    if (!isOwner) return;
    closeAllModals();
    refreshOwnerTargets();

    const fishSel = document.getElementById('own-fish-id');
    if (fishSel.options.length === 0) {
      FISH_INDEX.forEach((f) => {
        const o = document.createElement('option');
        o.value = f.id;
        o.textContent = `${f.name} (${f.rarity})`;
        fishSel.appendChild(o);
      });
    }
    const rodSel = document.getElementById('own-rod-id');
    if (rodSel.options.length === 0) {
      RODS.forEach((r) => {
        const o = document.createElement('option');
        o.value = r.id;
        o.textContent = r.name;
        rodSel.appendChild(o);
      });
    }
    const texSel = document.getElementById('own-tex-select');
    if (texSel && texSel.options.length === 0) {
      OWNER_TEXTURES.forEach((t) => {
        const o = document.createElement('option');
        o.value = t.id;
        o.textContent = t.name;
        texSel.appendChild(o);
      });
    }
    if (texSel) texSel.value = profile.ownerTexture || 'none';
    const tagBtn = document.getElementById('own-tag-btn');
    if (tagBtn) tagBtn.textContent = showOwnerTag ? '👑 Tag & Crown: ON' : '👑 Tag & Crown: OFF';
    renderBansList();
    document.getElementById('modal-owner').classList.add('open');
  }

  function closeAllModals() {
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.remove('open'));
    if (!started && !isBanned) {
      document.getElementById('modal-start').classList.add('open');
    }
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
  // START / LOGIN & CREATE ACCOUNT BINDINGS
  // =============================================
  const nameInput = document.getElementById('input-name');
  const pwInput = document.getElementById('input-password');
  const pwConfirmInput = document.getElementById('input-password-confirm');
  const confirmPwGroup = document.getElementById('confirm-pw-group');

  function setAuthMode(mode) {
    authMode = mode === 'register' ? 'register' : 'login';
    document.querySelectorAll('.tab-btn[data-auth]').forEach((b) => {
      b.classList.toggle('active', b.dataset.auth === authMode);
    });
    confirmPwGroup.style.display = authMode === 'register' ? 'block' : 'none';
    pwInput.autocomplete = authMode === 'register' ? 'new-password' : 'current-password';
    showAuthError('');
    setPlayBtnLoading(false);
  }

  document.querySelectorAll('.tab-btn[data-auth]').forEach((btn) => {
    btn.onclick = () => setAuthMode(btn.dataset.auth);
  });

  if (Object.keys(accountsMap).length > 0) {
    nameInput.value = profile.name;
    setAuthMode('login');
  } else {
    nameInput.value = '';
    setAuthMode('register');
  }

  function submitAuthForm() {
    ensureAudio();
    showAuthError('');
    const cleanName = nameInput.value.replace(/[^\w\s-]/g, '').trim().slice(0, 18);
    const pw = pwInput.value;
    const pwConfirm = pwConfirmInput.value;

    if (cleanName.length < 2) {
      showAuthError('Username must be at least 2 characters (letters, numbers, spaces, _ or -).');
      return;
    }
    if (pw.length < 4) {
      showAuthError('Password must be at least 4 characters long.');
      return;
    }
    if (authMode === 'register' && pw !== pwConfirm) {
      showAuthError('Passwords do not match! Please re-enter them.');
      return;
    }

    if (window.location.protocol === 'file:') {
      finishOfflineAuth(authMode, cleanName, pw);
      return;
    }

    pendingAuth = { mode: authMode, name: cleanName, password: pw };
    setPlayBtnLoading(true);

    if (authFallbackTimer) clearTimeout(authFallbackTimer);
    authFallbackTimer = setTimeout(() => {
      authFallbackTimer = null;
      if (pendingAuth && !isOnline && !started) {
        const pa = pendingAuth;
        finishOfflineAuth(pa.mode, pa.name, pa.password);
      }
    }, 3500);

    if (isOnline) {
      sendJoinPayload(pendingAuth.mode, pendingAuth.password, '', pendingAuth.name);
    } else {
      connectMultiplayer();
    }
  }

  document.getElementById('btn-play').onclick = submitAuthForm;
  [nameInput, pwInput, pwConfirmInput].forEach((inp) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitAuthForm();
      }
    });
  });

  document.getElementById('ban-appeal-btn').onclick = () => {
    const input = document.getElementById('ban-appeal-input');
    const message = input.value.trim() || 'Please unban me!';
    if (isOnline) {
      sendNet({ type: 'appeal_request', message });
    } else {
      connectMultiplayer();
      document.getElementById('ban-appeal-status').textContent = 'Connecting to server... click Request Unban again in a moment.';
    }
  };

  document.querySelectorAll('.tab-btn[data-cosmetic]').forEach((btn) => {
    btn.onclick = () => {
      activeCosmeticTab = btn.dataset.cosmetic;
      openOutfitShop();
    };
  });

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
  document.getElementById('btn-outfits').onclick = openOutfitShop;
  document.getElementById('btn-index').onclick = openFishIndex;
  document.getElementById('btn-look').onclick = togglePointerLook;
  document.getElementById('btn-settings').onclick = openSettings;
  document.getElementById('btn-owner-panel').onclick = openOwnerPanel;

  // Settings bindings
  document.getElementById('set-quality-btn').onclick = () => {
    applyQualityMode(settings.quality === 'fast' ? 'high' : 'fast');
  };
  document.getElementById('set-sound-btn').onclick = () => {
    settings.sound = !settings.sound;
    saveSettings();
    openSettings();
  };
  document.getElementById('set-music-btn').onclick = () => {
    settings.music = !settings.music;
    saveSettings();
    if (settings.music) ensureAudio();
    else syncMusicState();
    openSettings();
  };
  document.getElementById('set-time-select').onchange = (e) => {
    applyTimeOfDay(e.target.value);
  };
  document.getElementById('set-sens').oninput = (e) => {
    settings.sensitivity = Number(e.target.value) || 1.0;
    saveSettings();
  };
  document.getElementById('set-footprints-btn').onclick = () => {
    settings.footprints = !settings.footprints;
    saveSettings();
    openSettings();
  };
  document.getElementById('set-bubbles-btn').onclick = () => {
    settings.bubbles = !settings.bubbles;
    saveSettings();
    openSettings();
  };
  document.getElementById('set-switch-acct').onclick = () => {
    closeAllModals();
    nameInput.value = profile.name;
    pwInput.value = '';
    pwConfirmInput.value = '';
    setAuthMode('login');
    document.getElementById('modal-start').classList.add('open');
  };

  // Owner Panel tabs & bindings
  document.querySelectorAll('.tab-btn[data-owner-tab]').forEach((btn) => {
    btn.onclick = () => {
      const targetTab = btn.dataset.ownerTab;
      document.querySelectorAll('.tab-btn[data-owner-tab]').forEach((b) => {
        b.classList.toggle('active', b.dataset.ownerTab === targetTab);
      });
      document.querySelectorAll('.owner-tab-pane').forEach((pane) => {
        pane.classList.toggle('active', pane.dataset.ownerPane === targetTab);
      });
    };
  });

  document.getElementById('own-fly-btn').onclick = () => {
    if (!isOwner) return;
    ownerFlying = !ownerFlying;
    document.getElementById('own-fly-btn').textContent = ownerFlying ? '🕊️ Fly: ON' : '🕊️ Fly: OFF';
  };
  document.getElementById('own-tag-btn').onclick = () => {
    if (!isOwner) return;
    showOwnerTag = !showOwnerTag;
    localAvatar.setOwnerCrown(isOwner && showOwnerTag);
    localOwnerTag.visible = isOwner && showOwnerTag;
    document.getElementById('own-tag-btn').textContent = showOwnerTag ? '👑 Tag & Crown: ON' : '👑 Tag & Crown: OFF';
    refreshHud();
  };
  document.getElementById('own-rod-btn').onclick = () => {
    if (!isOwner) return;
    if (!profile.ownedRods.includes('owner_rod')) profile.ownedRods.push('owner_rod');
    profile.equippedRodId = 'owner_rod';
    applyProfileVisuals();
    refreshHud();
  };
  document.getElementById('own-apply-colors').onclick = () => {
    if (!isOwner) return;
    profile.ownerTexture = 'none';
    const texSel = document.getElementById('own-tex-select');
    if (texSel) texSel.value = 'none';
    profile.shirtColor = document.getElementById('own-col-shirt').value;
    profile.hatColor = document.getElementById('own-col-hat').value;
    profile.pantsColor = document.getElementById('own-col-pants').value;
    applyProfileVisuals();
  };
  document.getElementById('own-apply-tex').onclick = () => {
    if (!isOwner) return;
    profile.ownerTexture = document.getElementById('own-tex-select').value || 'none';
    applyProfileVisuals();
  };
  document.getElementById('own-give-luck').onclick = () => {
    if (!isOwner) return;
    const targetId = document.getElementById('own-target').value;
    const luckBonus = Math.max(0.25, Math.min(20, Number(document.getElementById('own-luck-val').value) || 5));
    if (isOnline) {
      sendNet({ type: 'owner_action', action: 'set_luck', targetId, luckBonus });
    } else {
      handleServerMessage({ type: 'owner_grant', kind: 'luck', luckBonus });
    }
  };
  document.getElementById('own-reset-luck').onclick = () => {
    if (!isOwner) return;
    const targetId = document.getElementById('own-target').value;
    if (isOnline) {
      sendNet({ type: 'owner_action', action: 'set_luck', targetId, luckBonus: 1 });
    } else {
      handleServerMessage({ type: 'owner_grant', kind: 'luck', luckBonus: 1 });
    }
  };
  document.getElementById('own-stepdown-btn').onclick = () => {
    if (!isOwner) return;
    if (isOnline) sendNet({ type: 'release_owner' });
    setOwnerState(false);
    closeAllModals();
  };
  document.getElementById('own-give-money').onclick = () => {
    if (!isOwner) return;
    const targetId = document.getElementById('own-target').value;
    const amt = Number(document.getElementById('own-money-amt').value) || 500;
    if (isOnline) {
      sendNet({ type: 'owner_action', action: 'give_money', targetId, amount: amt });
    } else {
      handleServerMessage({ type: 'owner_grant', kind: 'money', amount: amt });
    }
  };
  document.getElementById('own-take-money').onclick = () => {
    if (!isOwner) return;
    const targetId = document.getElementById('own-target').value;
    const amt = Math.max(1, Math.round(Number(document.getElementById('own-money-amt').value) || 500));
    if (isOnline) {
      sendNet({ type: 'owner_action', action: 'take_money', targetId, amount: amt });
    } else {
      handleServerMessage({ type: 'owner_grant', kind: 'take_money', amount: amt });
    }
  };
  document.getElementById('own-give-fish').onclick = () => {
    if (!isOwner) return;
    const targetId = document.getElementById('own-target').value;
    const fishId = document.getElementById('own-fish-id').value;
    const kg = Number(document.getElementById('own-fish-kg').value) || 50;
    if (isOnline) {
      sendNet({ type: 'owner_action', action: 'give_fish', targetId, fishId, kg });
    } else {
      handleServerMessage({ type: 'owner_grant', kind: 'fish', fishId, kg });
    }
  };
  document.getElementById('own-give-rod').onclick = () => {
    if (!isOwner) return;
    const targetId = document.getElementById('own-target').value;
    const rodId = document.getElementById('own-rod-id').value;
    if (isOnline) {
      sendNet({ type: 'owner_action', action: 'give_rod', targetId, rodId });
    } else {
      handleServerMessage({ type: 'owner_grant', kind: 'rod', rodId });
    }
  };
  document.getElementById('own-kick').onclick = () => {
    if (!isOwner || !isOnline) return;
    const targetId = document.getElementById('own-target').value;
    sendNet({ type: 'owner_action', action: 'kick', targetId });
  };
  document.getElementById('own-ban').onclick = () => {
    if (!isOwner || !isOnline) return;
    const targetId = document.getElementById('own-target').value;
    sendNet({ type: 'owner_action', action: 'ban', targetId });
  };
  document.getElementById('own-send-screen').onclick = () => {
    if (!isOwner) return;
    const targetId = document.getElementById('own-target').value;
    const text = document.getElementById('own-screen-text').value.trim();
    if (!text) return;
    if (isOnline) sendNet({ type: 'owner_action', action: 'screen_msg', targetId, text });
    else showScreenBanner(profile.name, text);
    document.getElementById('own-screen-text').value = '';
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
  // CHARACTER ANIMATIONS & MAIN LOOP
  // =============================================
  let lastTime = performance.now();
  let netSyncTimer = 0;

  function animateAvatar(avatar, state, walkPhase, dt, castSwing = 0) {
    if (castSwing > 0) {
      const t = castSwing / 0.38;
      avatar.rightArmPivot.rotation.x = -2.2 * t - 0.3;
      avatar.leftArmPivot.rotation.x = -0.5;
      avatar.body.rotation.x = (1 - t) * 0.22;
      return;
    }

    if (state === 'fly') {
      avatar.leftLegPivot.rotation.x = 0.25;
      avatar.rightLegPivot.rotation.x = 0.45;
      avatar.leftArmPivot.rotation.x = -0.45;
      avatar.rightArmPivot.rotation.x = -0.45;
      avatar.body.rotation.x = 0.25;
      avatar.body.position.y = Math.sin(performance.now() * 0.006) * 0.14;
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
      avatar.rightArmPivot.rotation.x = -2.35;
      avatar.body.rotation.x = -0.14;
      avatar.body.position.y = 0;
    } else if (state === 'reel') {
      const t = performance.now() * 0.014;
      avatar.leftLegPivot.rotation.x = 0.12;
      avatar.rightLegPivot.rotation.x = -0.12;
      avatar.leftArmPivot.rotation.x = -0.85 + Math.sin(t * 1.4) * 0.42;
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

      if (ownerFlying) {
        const flySpeed = (keys['ShiftLeft'] || keys['ShiftRight']) ? 22 : 13;
        if (moving) {
          const len = Math.hypot(moveX, moveZ);
          moveX /= len;
          moveZ /= len;
          const sinY = Math.sin(camYaw);
          const cosY = Math.cos(camYaw);
          const worldDX = moveX * cosY + moveZ * sinY;
          const worldDZ = -moveX * sinY + moveZ * cosY;
          playerState.x = Math.max(-75, Math.min(75, playerState.x + worldDX * flySpeed * dt));
          playerState.z = Math.max(-65, Math.min(55, playerState.z + worldDZ * flySpeed * dt));
          const targetRot = Math.atan2(worldDX, worldDZ);
          let diff = targetRot - playerState.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerState.rotY += diff * Math.min(1, dt * 12);
        }
        if (keys['Space']) playerState.y += flySpeed * dt;
        if (keys['KeyX'] || keys['ControlLeft']) playerState.y -= flySpeed * dt;
        playerState.y = Math.max(getGroundHeight(playerState.x, playerState.z), Math.min(45, playerState.y));
        playerState.vy = 0;
        playerState.animState = 'fly';
      } else if (moving) {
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

        const col = world.resolveCollisions(nextX, playerState.y, nextZ);
        const cx = Math.max(-52, Math.min(52, col.x));
        const cz = Math.max(-32.5, Math.min(40, col.z));

        const allowed = isOnPier(cx, cz) || cz >= 4.4;
        if (allowed) {
          playerState.x = cx;
          playerState.z = cz;
        } else {
          const colZ = world.resolveCollisions(playerState.x, playerState.y, nextZ);
          if (isOnPier(colZ.x, colZ.z) || colZ.z >= 4.4) {
            playerState.x = colZ.x;
            playerState.z = colZ.z;
          } else {
            const colX = world.resolveCollisions(nextX, playerState.y, playerState.z);
            if (isOnPier(colX.x, colX.z) || colX.z >= 4.4) {
              playerState.x = colX.x;
              playerState.z = colX.z;
            }
          }
        }

        const movedStep = Math.hypot(playerState.x - prevX, playerState.z - prevZ);
        if (settings.footprints && playerState.onGround && movedStep > 0) {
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

    if (!ownerFlying) {
      const groundY = getGroundHeight(playerState.x, playerState.z);
      playerState.vy -= 21 * dt;
      playerState.y += playerState.vy * dt;

      if (world.checkUmbrellaBounce(playerState.x, playerState.y, playerState.z, playerState.vy)) {
        playerState.vy = 17.5;
        playerState.onGround = false;
        SFX.bounce();
      } else if (playerState.y <= groundY) {
        playerState.y = groundY;
        playerState.vy = 0;
        playerState.onGround = true;
      }
    }

    localAvatar.root.position.set(playerState.x, playerState.y, playerState.z);
    localAvatar.root.rotation.y = playerState.rotY;
    animateAvatar(localAvatar, playerState.animState, playerState.walkPhase, dt, playerState.castSwingTimer);

    if (started && !isBanned) {
      const shellCash = world.collectShellAt(playerState.x, playerState.z);
      if (shellCash > 0) {
        profile.money += shellCash;
        SFX.cash();
        saveProfile(true);
        refreshHud();
        if (isOnline) sendNet({ type: 'sync_money', money: profile.money });
        else updateLocalLeaderboards();
        showCenterToast(`🐚 Found Treasure Shell! +$${shellCash}!`, 'Rare', true);
      }
    }

    const zoneLabel = ownerFlying
      ? 'Sky (Flying)'
      : isOnPier(playerState.x, playerState.z)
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

      if (rp.state === 'run') rp.walkPhase += dt * 15;
      else if (rp.state === 'walk') rp.walkPhase += dt * 10;
      animateAvatar(rp.avatar, rp.state, rp.walkPhase, dt, 0);

      if (rp.bubbleTimer > 0) {
        rp.bubbleTimer -= dt;
        if (rp.bubbleTimer <= 0) rp.bubble.visible = false;
      }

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
    updateFrenzy(dt);
    updateLocalPlayer(dt);
    updateWaterAim();
    updateFishing(dt, elapsed);
    updateRemotePlayers(dt);
    updateCamera();

    if (localBubbleTimer > 0) {
      localBubbleTimer -= dt;
      if (localBubbleTimer <= 0) localBubble.visible = false;
    }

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

    if (started && isOnline && !isBanned) {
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
          flying: ownerFlying,
          showOwnerTag,
          ownerTexture: isOwner ? (profile.ownerTexture || 'none') : 'none',
          hatId: profile.equippedHatId,
          accessoryId: profile.equippedAccessoryId,
          rodId: profile.equippedRodId,
          shirtColor: profile.shirtColor,
          hatColor: profile.hatColor,
          pantsColor: profile.pantsColor,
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

  // Restore banned screen immediately if banned on this device
  try {
    const rawBan = localStorage.getItem(BANNED_FLAG_KEY);
    if (rawBan) {
      const info = JSON.parse(rawBan);
      showBannedScreen(info.reason, info.appealStatus);
      connectMultiplayer();
    }
  } catch (_) {}

  refreshHud();
  updateLocalLeaderboards();
  requestAnimationFrame(loop);
})();
