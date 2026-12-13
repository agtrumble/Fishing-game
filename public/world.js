(function (root) {
  function createSignSprite(text, bgColor, textColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 140;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgColor || 'rgba(15, 23, 42, 0.88)';
    roundRect(ctx, 8, 8, 496, 124, 24);
    ctx.fill();

    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    roundRect(ctx, 8, 8, 496, 124, 24);
    ctx.stroke();

    ctx.fillStyle = textColor || '#ffffff';
    ctx.font = 'bold 46px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 72);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(5.4, 1.48, 1);
    return sprite;
  }

  function createNameSprite(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRect(ctx, 10, 10, 300, 52, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 160, 37);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.8, 0.63, 1);
    return sprite;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function getSandHeight(x, z) {
    if (z >= 7) {
      const base = 0.25 + (z - 7) * 0.042;
      const dune = Math.sin(x * 0.075) * 0.22 * Math.max(0, Math.min(1, (z - 14) / 14));
      return base + dune;
    }
    return Math.max(-2.2, 0.25 - (7 - z) * 0.14);
  }

  function isOnPier(x, z) {
    const onMain = Math.abs(x) <= 2.65 && z >= -26 && z <= 10.2;
    const onEnd = Math.abs(x) <= 6.6 && z >= -33.1 && z <= -26;
    return onMain || onEnd;
  }

  function getGroundHeight(x, z) {
    const sandY = getSandHeight(x, z);
    if (isOnPier(x, z)) {
      return 1.68;
    }
    if (Math.abs(x) <= 2.65 && z > 10.2 && z <= 13.6) {
      const t = (13.6 - z) / (13.6 - 10.2);
      return sandY + (1.68 - sandY) * t;
    }
    return sandY;
  }

  function getFishingZone(z) {
    if (z < -34) return 'deep';
    if (z <= -12) return 'pier';
    return 'shore';
  }

  // Stylized Fish 3D Model for catch celebration
  function createFishMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.1 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyeBlack = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), bodyMat);
    body.scale.set(0.52, 0.72, 1.55);
    group.add(body);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 4), accentMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.62;
    tail.scale.set(0.45, 1, 1);
    group.add(tail);

    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 4), accentMat);
    dorsal.position.set(0, 0.28, -0.05);
    dorsal.rotation.x = -0.35;
    dorsal.scale.set(0.4, 1, 1.2);
    group.add(dorsal);

    for (const sx of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), eyeWhite);
      ew.position.set(sx * 0.14, 0.08, 0.32);
      const eb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeBlack);
      eb.position.set(sx * 0.17, 0.08, 0.35);
      group.add(ew, eb);
    }

    return {
      group,
      setColors(bodyColor, accentColor) {
        bodyMat.color.set(bodyColor);
        accentMat.color.set(accentColor);
      }
    };
  }

  // How-to-Fish inspired chunky goofy low-poly fisherman character
  function createFishermanModel(opts) {
    const shirtColor = opts?.shirtColor || '#f59e0b';
    const hatColor = opts?.hatColor || '#fde047';
    const pantsColor = opts?.pantsColor || '#1e3a8a';

    const rootGroup = new THREE.Group();

    const matSkin = new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.75 });
    const matShirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
    const matPants = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.8 });
    const matBoot = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const matHat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.75 });
    const matEye = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
    const matWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });

    const body = new THREE.Group();
    rootGroup.add(body);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.22, 0.78, 0);
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.28), matPants);
    leftLeg.position.y = -0.28;
    leftLeg.castShadow = true;
    const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.38), matBoot);
    leftBoot.position.set(0, -0.64, 0.04);
    leftBoot.castShadow = true;
    leftLegPivot.add(leftLeg, leftBoot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.22, 0.78, 0);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.28), matPants);
    rightLeg.position.y = -0.28;
    rightLeg.castShadow = true;
    const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.38), matBoot);
    rightBoot.position.set(0, -0.64, 0.04);
    rightBoot.castShadow = true;
    rightLegPivot.add(rightLeg, rightBoot);

    body.add(leftLegPivot, rightLegPivot);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.88, 0.54), matShirt);
    torso.position.y = 1.22;
    torso.castShadow = true;
    torso.receiveShadow = true;
    body.add(torso);

    const packMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.24), packMat);
    pack.position.set(0, 1.24, -0.36);
    pack.castShadow = true;
    body.add(pack);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.98, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.62, 0.62), matSkin);
    head.castShadow = true;
    headGroup.add(head);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), matWhite);
    eyeL.position.set(-0.15, 0.05, 0.31);
    const pupilL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.07), matEye);
    pupilL.position.set(-0.14, 0.05, 0.32);

    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), matWhite);
    eyeR.position.set(0.15, 0.05, 0.31);
    const pupilR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.07), matEye);
    pupilR.position.set(0.14, 0.05, 0.32);

    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.05), matEye);
    mouth.position.set(0, -0.15, 0.31);

    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.41, 0.28, 10), matHat);
    hatCrown.position.y = 0.42;
    hatCrown.castShadow = true;
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.07, 12), matHat);
    hatBrim.position.y = 0.29;
    hatBrim.castShadow = true;

    headGroup.add(eyeL, pupilL, eyeR, pupilR, mouth, hatCrown, hatBrim);
    body.add(headGroup);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.56, 1.54, 0);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.24), matShirt);
    leftArm.position.y = -0.28;
    leftArm.castShadow = true;
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), matSkin);
    leftHand.position.y = -0.62;
    leftArmPivot.add(leftArm, leftHand);
    body.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.56, 1.54, 0);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.24), matShirt);
    rightArm.position.y = -0.28;
    rightArm.castShadow = true;
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), matSkin);
    rightHand.position.y = -0.62;
    rightArmPivot.add(rightArm, rightHand);

    const rodGroup = new THREE.Group();
    rodGroup.position.set(0, -0.60, 0.08);
    rodGroup.rotation.x = Math.PI * 0.24;

    const rodMat = new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.55 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xd7ccc8, roughness: 0.4 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.15;

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 2.2, 8), rodMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 1.45;
    shaft.castShadow = true;

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.65, 8), tipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 2.85;

    const rodTipMarker = new THREE.Object3D();
    rodTipMarker.position.set(0, 0, 3.18);

    rodGroup.add(handle, shaft, tip, rodTipMarker);
    rightArmPivot.add(rodGroup);
    body.add(rightArmPivot);

    return {
      root: rootGroup,
      body,
      headGroup,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      rodGroup,
      rodTipMarker,
      materials: {
        shirt: matShirt,
        hat: matHat,
        pants: matPants,
        rod: rodMat,
        tip: tipMat
      },
      setRodStyle(rodData) {
        rodMat.color.set(rodData.color || '#8d6e63');
        tipMat.color.set(rodData.tipColor || '#d7ccc8');
      },
      setOutfit(shirt, hat) {
        if (shirt) matShirt.color.set(shirt);
        if (hat) matHat.color.set(hat);
      }
    };
  }

  function createBeachWorld(scene) {
    scene.background = new THREE.Color(0x7dd3fc);
    scene.fog = new THREE.FogExp2(0x93c5fd, 0.0052);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0xfde68a, 0.88);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
    sunLight.position.set(35, 55, 25);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 160;
    const d = 55;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    sunDisc.position.set(70, 75, -90);
    scene.add(sunDisc);

    // Beach & Seabed Terrain
    const terrainGeo = new THREE.PlaneGeometry(170, 140, 72, 60);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    const colors = [];
    const cSand = new THREE.Color(0xfde68a);
    const cWetSand = new THREE.Color(0xd9b36c);
    const cSeabed = new THREE.Color(0x0ea5e9);
    const cGrass = new THREE.Color(0x4ade80);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i) - 10;
      pos.setZ(i, vz);
      const vy = getSandHeight(vx, vz);
      pos.setY(i, vy);

      let col = cSand;
      if (vz < 5.5) col = cSeabed;
      else if (vz < 9.5) col = cWetSand;
      else if (vz > 32) col = cGrass;
      colors.push(col.r, col.g, col.b);
    }
    terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      flatShading: true
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Animated Ocean Water
    const oceanGeo = new THREE.PlaneGeometry(240, 140, 56, 38);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanPos = oceanGeo.attributes.position;
    for (let i = 0; i < oceanPos.count; i++) {
      oceanPos.setZ(i, oceanPos.getZ(i) - 62);
    }
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0284c7,
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.84,
      flatShading: true
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    // Shore foam strip
    const foamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 2.2, 24, 1),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65 })
    );
    foamMesh.rotation.x = -Math.PI / 2;
    foamMesh.position.set(0, 0.12, 7.2);
    scene.add(foamMesh);

    // Wooden Fishing Pier
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });

    const pierGroup = new THREE.Group();
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 36), woodMat);
    mainDeck.position.set(0, 1.53, -8);
    mainDeck.castShadow = true;
    mainDeck.receiveShadow = true;
    pierGroup.add(mainDeck);

    const endDeck = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.3, 7.2), woodMat);
    endDeck.position.set(0, 1.53, -29.5);
    endDeck.castShadow = true;
    endDeck.receiveShadow = true;
    pierGroup.add(endDeck);

    const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 3.8), woodMat);
    ramp.position.set(0, 1.05, 11.7);
    ramp.rotation.x = 0.32;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    pierGroup.add(ramp);

    for (let z = 8; z >= -24; z -= 6.4) {
      for (const sx of [-2.3, 2.3]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.4, 8), darkWoodMat);
        post.position.set(sx, 0.2, z);
        post.castShadow = true;
        pierGroup.add(post);
      }
    }
    for (const sx of [-6.0, 6.0]) {
      for (const sz of [-26.5, -32.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 4.8, 8), darkWoodMat);
        post.position.set(sx, 0.4, sz);
        post.castShadow = true;
        pierGroup.add(post);
      }
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      lamp.position.set(sx, 2.95, -32.5);
      pierGroup.add(lamp);
    }
    scene.add(pierGroup);

    // Selling Area & Rod Shop Stalls
    const sellPos = new THREE.Vector3(-13, getSandHeight(-13, 15.5), 15.5);
    const sellBooth = createStall({
      pos: sellPos,
      awningColorA: 0x22c55e,
      awningColorB: 0xffffff,
      signText: '💰 SELL FISH [F]',
      signBg: 'rgba(21, 128, 61, 0.92)',
      ringColor: 0x4ade80,
      shirtColor: 0x16a34a
    });
    scene.add(sellBooth.group);

    const shopPos = new THREE.Vector3(13, getSandHeight(13, 15.5), 15.5);
    const shopBooth = createStall({
      pos: shopPos,
      awningColorA: 0xf59e0b,
      awningColorB: 0x0ea5e9,
      signText: '🎣 ROD SHOP [F]',
      signBg: 'rgba(217, 119, 6, 0.92)',
      ringColor: 0xfbbf24,
      shirtColor: 0x0284c7
    });
    scene.add(shopBooth.group);

    // Palm Trees, Umbrellas, Lighthouse, Clouds
    const palms = [];
    const palmCoords = [
      [-26, 17], [-32, 24], [-19, 27], [-7, 25],
      [9, 26], [23, 22], [30, 17], [36, 26], [-42, 22]
    ];
    for (const [px, pz] of palmCoords) {
      const palm = createPalmTree(px, getSandHeight(px, pz), pz);
      palms.push(palm);
      scene.add(palm.group);
    }

    createUmbrella(scene, -21, 14, 0xef4444);
    createUmbrella(scene, 22, 13.5, 0x3b82f6);
    createUmbrella(scene, 7, 18, 0xfbbf24);
    createLighthouse(scene, -40, 7.5);
    createCampfire(scene, -6.5, 19.5);

    const clouds = [];
    for (let i = 0; i < 10; i++) {
      const c = createCloud();
      c.position.set(-70 + i * 16, 28 + (i % 3) * 4, -40 - (i % 4) * 14);
      clouds.push(c);
      scene.add(c);
    }

    // ==============================================
    // FORTNITE-STYLE BOOSTED FISHING SPOTS (Water Ripples!)
    // ==============================================
    const SPOT_CANDIDATES = [
      { x: -12, z: -3, zone: 'shore' },
      { x: 14, z: -5, zone: 'shore' },
      { x: -10, z: -18, zone: 'pier' },
      { x: 11, z: -22, zone: 'pier' },
      { x: -12, z: -39, zone: 'deep' },
      { x: 10, z: -42, zone: 'deep' },
      { x: 0, z: -45, zone: 'deep' },
      { x: -24, z: -12, zone: 'pier' },
      { x: 24, z: -15, zone: 'pier' }
    ];

    const boostSpots = [];
    for (let i = 0; i < 4; i++) {
      const spotGroup = new THREE.Group();
      const rings = [];
      for (let r = 0; r < 3; r++) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.9, 1.15, 24),
          new THREE.MeshBasicMaterial({
            color: r === 0 ? 0xfef08a : 0xe0f2fe,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.75
          })
        );
        ring.rotation.x = -Math.PI / 2;
        spotGroup.add(ring);
        rings.push(ring);
      }

      // Circling fish shadows / fins inside ripple pool
      const fins = [];
      for (let f = 0; f < 3; f++) {
        const fin = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.45, 4),
          new THREE.MeshBasicMaterial({ color: 0x0c4a6e })
        );
        fin.position.y = 0.06;
        spotGroup.add(fin);
        fins.push(fin);
      }

      // Subtle splash glow orb
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.8, 2.4, 0.3, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide
        })
      );
      beacon.position.y = 0.25;
      spotGroup.add(beacon);

      const cand = SPOT_CANDIDATES[i * 2];
      spotGroup.position.set(cand.x, 0.14, cand.z);
      scene.add(spotGroup);

      boostSpots.push({
        group: spotGroup,
        rings,
        fins,
        x: cand.x,
        z: cand.z,
        timer: 45 + i * 12
      });
    }

    function relocateSpot(spot) {
      const pick = SPOT_CANDIDATES[Math.floor(Math.random() * SPOT_CANDIDATES.length)];
      spot.x = pick.x + (Math.random() * 4 - 2);
      spot.z = pick.z + (Math.random() * 4 - 2);
      spot.group.position.set(spot.x, 0.14, spot.z);
      spot.timer = 45 + Math.random() * 25;
    }

    // ==============================================
    // WATER AIM RETICLE + BOBBER SPLASH RINGS
    // ==============================================
    const aimReticle = new THREE.Group();
    const aimOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    aimOuter.rotation.x = -Math.PI / 2;
    const aimInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 16),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    aimInner.rotation.x = -Math.PI / 2;
    aimReticle.add(aimOuter, aimInner);
    aimReticle.visible = false;
    scene.add(aimReticle);

    // ==============================================
    // POOLED SAND FOOTPRINTS
    // ==============================================
    const footprintPool = [];
    const MAX_FOOTPRINTS = 84;
    let fpCursor = 0;
    const fpGeo = new THREE.CircleGeometry(0.17, 8);
    fpGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_FOOTPRINTS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xa67c37,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(fpGeo, mat);
      mesh.scale.set(0.85, 1, 1.45);
      mesh.visible = false;
      scene.add(mesh);
      footprintPool.push({ mesh, mat, age: 99 });
    }

    function addFootprint(x, z, rotY, isLeft) {
      if (z < 6.8 || isOnPier(x, z)) return;
      const slot = footprintPool[fpCursor];
      fpCursor = (fpCursor + 1) % MAX_FOOTPRINTS;
      const sideOffset = isLeft ? -0.20 : 0.20;
      const fx = x + Math.cos(rotY) * sideOffset;
      const fz = z - Math.sin(rotY) * sideOffset;
      slot.mesh.position.set(fx, getSandHeight(fx, fz) + 0.035, fz);
      slot.mesh.rotation.y = rotY;
      slot.mesh.visible = true;
      slot.age = 0;
      slot.mat.opacity = 0.52;
    }

    // ==============================================
    // GLOWING CATCH CELEBRATION AURA & SPARKLES
    // ==============================================
    const glowGroup = new THREE.Group();
    const glowBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 7.5, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    glowBeam.position.y = 3.75;
    const glowHalo = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.55, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    glowHalo.rotation.x = -Math.PI / 2;
    glowHalo.position.y = 0.12;
    glowGroup.add(glowBeam, glowHalo);

    const sparkles = [];
    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
      );
      glowGroup.add(sp);
      sparkles.push(sp);
    }
    glowGroup.visible = false;
    scene.add(glowGroup);
    let glowTimer = 0;

    function triggerCatchGlow(x, y, z, colorHex) {
      glowGroup.position.set(x, y, z);
      glowBeam.material.color.set(colorHex || '#facc15');
      glowHalo.material.color.set(colorHex || '#fef08a');
      sparkles.forEach((s) => s.material.color.set(colorHex || '#fef08a'));
      glowGroup.visible = true;
      glowTimer = 2.8;
    }

    return {
      sellPos,
      shopPos,
      aimReticle,
      aimInner,
      addFootprint,
      triggerCatchGlow,
      getBoostAt(x, z) {
        for (let i = 0; i < boostSpots.length; i++) {
          const s = boostSpots[i];
          if (Math.hypot(x - s.x, z - s.z) <= 3.5) {
            return { spotIndex: i, luckMult: 2.1, speedMult: 1.45 };
          }
        }
        return null;
      },
      consumeBoostSpot(idx) {
        if (boostSpots[idx]) relocateSpot(boostSpots[idx]);
      },
      update(time, dt, playerPos) {
        // Animate ocean waves
        const arr = oceanGeo.attributes.position;
        for (let i = 0; i < arr.count; i++) {
          const vx = arr.getX(i);
          const vz = arr.getZ(i);
          const wave = Math.sin(vx * 0.14 + time * 1.9) * 0.18 + Math.cos(vz * 0.18 + time * 1.5) * 0.15;
          arr.setY(i, wave);
        }
        arr.needsUpdate = true;

        foamMesh.position.z = 7.1 + Math.sin(time * 1.6) * 0.65;
        foamMesh.material.opacity = 0.45 + Math.sin(time * 1.6) * 0.2;

        for (let i = 0; i < palms.length; i++) {
          palms[i].crown.rotation.z = Math.sin(time * 1.2 + i) * 0.06;
          palms[i].crown.rotation.x = Math.cos(time * 0.9 + i) * 0.04;
        }

        sellBooth.ring.rotation.z = time * 0.7;
        shopBooth.ring.rotation.z = -time * 0.7;

        for (const c of clouds) {
          c.position.x += 0.015;
          if (c.position.x > 85) c.position.x = -85;
        }

        // Animate Fortnite-style water ripple spots
        for (let i = 0; i < boostSpots.length; i++) {
          const s = boostSpots[i];
          s.timer -= dt;
          if (s.timer <= 0) relocateSpot(s);

          for (let r = 0; r < s.rings.length; r++) {
            const phase = (time * 0.75 + r * 0.33 + i * 0.2) % 1;
            const scale = 0.55 + phase * 2.4;
            s.rings[r].scale.setScalar(scale);
            s.rings[r].material.opacity = (1 - phase) * 0.78;
          }
          for (let f = 0; f < s.fins.length; f++) {
            const ang = time * 2.3 + (f / 3) * Math.PI * 2;
            const rad = 1.15 + Math.sin(time * 3 + f) * 0.25;
            s.fins[f].position.x = Math.cos(ang) * rad;
            s.fins[f].position.z = Math.sin(ang) * rad;
            s.fins[f].rotation.y = -ang;
          }
        }

        // Fade footprints
        for (const fp of footprintPool) {
          if (!fp.mesh.visible) continue;
          fp.age += dt;
          if (fp.age >= 9.0) {
            fp.mesh.visible = false;
          } else {
            fp.mat.opacity = 0.52 * (1 - fp.age / 9.0);
          }
        }

        // Animate Catch Glow Aura
        if (glowTimer > 0) {
          glowTimer -= dt;
          if (playerPos) glowGroup.position.set(playerPos.x, playerPos.y, playerPos.z);
          const fade = Math.min(1, glowTimer / 0.8);
          glowBeam.material.opacity = 0.32 * fade;
          glowBeam.rotation.y = time * 2.5;
          glowHalo.material.opacity = 0.75 * fade;
          glowHalo.scale.setScalar(1 + Math.sin(time * 8) * 0.14);
          for (let i = 0; i < sparkles.length; i++) {
            const a = time * 3.5 + (i / sparkles.length) * Math.PI * 2;
            const h = ((time * 1.8 + i * 0.22) % 1) * 4.5;
            sparkles[i].position.set(Math.cos(a) * 1.25, h, Math.sin(a) * 1.25);
            sparkles[i].rotation.y = time * 5;
            sparkles[i].material.opacity = (1 - h / 4.5) * fade;
          }
          if (glowTimer <= 0) glowGroup.visible = false;
        }
      },
      getWaveHeightAt(x, z, time) {
        return Math.sin(x * 0.14 + time * 1.9) * 0.18 + Math.cos(z * 0.18 + time * 1.5) * 0.15;
      }
    };
  }

  function createStall({ pos, awningColorA, awningColorB, signText, signBg, ringColor, shirtColor }) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 1.8), woodMat);
    counter.position.y = 0.55;
    counter.castShadow = true;
    counter.receiveShadow = true;
    group.add(counter);

    for (const px of [-2.0, 2.0]) {
      for (const pz of [-0.75, 0.75]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 6), woodMat);
        post.position.set(px, 1.45, pz);
        post.castShadow = true;
        group.add(post);
      }
    }

    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.14, 2.3),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? awningColorA : awningColorB, roughness: 0.7 })
      );
      stripe.position.set(-1.9 + i * 0.76, 2.95, 0);
      stripe.rotation.x = 0.18;
      stripe.castShadow = true;
      group.add(stripe);
    }

    const npc = createFishermanModel({
      shirtColor: '#' + shirtColor.toString(16).padStart(6, '0'),
      hatColor: '#ffffff',
      pantsColor: '#0f172a'
    });
    npc.root.position.set(0, 0, -1.4);
    group.add(npc.root);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.4, 3.85, 24),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.08, 1.2);
    group.add(ring);

    const sign = createSignSprite(signText, signBg, '#ffffff');
    sign.position.set(0, 4.15, 0);
    group.add(sign);

    return { group, ring };
  }

  function createPalmTree(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75, flatShading: true });

    let curY = 0;
    let curX = 0;
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.24 - i * 0.025, 0.30 - i * 0.025, 1.35, 7), trunkMat);
      seg.position.set(curX, curY + 0.65, 0);
      seg.rotation.z = -0.06 * i;
      seg.castShadow = true;
      group.add(seg);
      curY += 1.22;
      curX += 0.12 * i;
    }

    const crown = new THREE.Group();
    crown.position.set(curX, curY, 0);
    for (let a = 0; a < 6; a++) {
      const angle = (a / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.2, 5), leafMat);
      frond.rotation.z = Math.PI / 2.3;
      frond.rotation.y = angle;
      frond.position.set(Math.cos(angle) * 1.3, -0.15, -Math.sin(angle) * 1.3);
      frond.castShadow = true;
      crown.add(frond);
    }
    group.add(crown);
    return { group, crown };
  }

  function createUmbrella(scene, x, z, color) {
    const y = getSandHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
    );
    pole.position.y = 1.35;
    pole.castShadow = true;
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.9, 0.75, 8),
      new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true })
    );
    canopy.position.y = 2.65;
    canopy.castShadow = true;
    group.add(pole, canopy);
    scene.add(group);
  }

  function createLighthouse(scene, x, z) {
    const y = getSandHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(4.5, 0),
      new THREE.MeshStandardMaterial({ color: 0x64748b, flatShading: true })
    );
    rock.scale.set(1.4, 0.65, 1.2);
    rock.position.y = 0.8;
    group.add(rock);

    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4 - i * 0.16, 1.56 - i * 0.16, 2.8, 10),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf8fafc : 0xef4444 })
      );
      seg.position.y = 3.0 + i * 2.8;
      seg.castShadow = true;
      group.add(seg);
    }

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 1.2, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    beacon.position.y = 13.4;
    group.add(beacon);

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 1.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    cap.position.y = 14.5;
    group.add(cap);

    scene.add(group);
  }

  function createCampfire(scene, x, z) {
    const y = getSandHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({ color: 0x64748b, flatShading: true })
      );
      stone.position.set(Math.cos(a) * 0.72, 0.12, Math.sin(a) * 0.72);
      group.add(stone);
    }
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.85, 6),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    flame.position.y = 0.48;
    group.add(flame);
    scene.add(group);
  }

  function createCloud() {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8 + (i === 1 ? 0.8 : 0), 1), mat);
      puff.position.set((i - 1) * 1.9, i === 1 ? 0.5 : 0, 0);
      group.add(puff);
    }
    return group;
  }

  root.BeachWorld = {
    createBeachWorld,
    createFishermanModel,
    createFishMesh,
    createNameSprite,
    createSignSprite,
    getGroundHeight,
    getSandHeight,
    getFishingZone,
    isOnPier
  };
})(window);
