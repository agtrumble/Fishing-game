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
    // Ramp onto pier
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

    // Body container (for jump squash & lean)
    const body = new THREE.Group();
    rootGroup.add(body);

    // Legs (pivoted at hip y = 0.78)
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

    // Chunky Torso (How-to-Fish hoodie silhouette)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.88, 0.54), matShirt);
    torso.position.y = 1.22;
    torso.castShadow = true;
    torso.receiveShadow = true;
    body.add(torso);

    // Backpack / tackle box on back
    const packMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.24), packMat);
    pack.position.set(0, 1.24, -0.36);
    pack.castShadow = true;
    body.add(pack);

    // Head (slightly oversized goofy stylized proportions)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.98, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.62, 0.62), matSkin);
    head.castShadow = true;
    headGroup.add(head);

    // Big goofy eyes
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), matWhite);
    eyeL.position.set(-0.15, 0.05, 0.31);
    const pupilL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.07), matEye);
    pupilL.position.set(-0.14, 0.05, 0.32);

    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), matWhite);
    eyeR.position.set(0.15, 0.05, 0.31);
    const pupilR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.07), matEye);
    pupilR.position.set(0.14, 0.05, 0.32);

    // Smile
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.05), matEye);
    mouth.position.set(0, -0.15, 0.31);

    // Bucket Hat
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.41, 0.28, 10), matHat);
    hatCrown.position.y = 0.42;
    hatCrown.castShadow = true;
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.07, 12), matHat);
    hatBrim.position.y = 0.29;
    hatBrim.castShadow = true;

    headGroup.add(eyeL, pupilL, eyeR, pupilR, mouth, hatCrown, hatBrim);
    body.add(headGroup);

    // Left Arm
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.56, 1.54, 0);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.24), matShirt);
    leftArm.position.y = -0.28;
    leftArm.castShadow = true;
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), matSkin);
    leftHand.position.y = -0.62;
    leftArmPivot.add(leftArm, leftHand);
    body.add(leftArmPivot);

    // Right Arm + Fishing Rod
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.56, 1.54, 0);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.24), matShirt);
    rightArm.position.y = -0.28;
    rightArm.castShadow = true;
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), matSkin);
    rightHand.position.y = -0.62;
    rightArmPivot.add(rightArm, rightHand);

    // Fishing Rod attached to right hand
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
    // Sunny sky & horizon fog
    scene.background = new THREE.Color(0x7dd3fc);
    scene.fog = new THREE.FogExp2(0x93c5fd, 0.0055);

    // Warm sunlit lighting
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0xfde68a, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
    sunLight.position.set(35, 55, 25);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 160;
    const d = 55;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);

    // Sun disc in sky
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    sunDisc.position.set(70, 75, -90);
    scene.add(sunDisc);

    // Beach & Seabed Terrain Mesh
    const terrainGeo = new THREE.PlaneGeometry(170, 140, 84, 70);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    const colors = [];
    const cSand = new THREE.Color(0xfde68a);
    const cWetSand = new THREE.Color(0xd9b36c);
    const cSeabed = new THREE.Color(0x0ea5e9);
    const cGrass = new THREE.Color(0x4ade80);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i) - 10; // shift center slightly into ocean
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

    // Animated Ocean Water Mesh
    const oceanGeo = new THREE.PlaneGeometry(240, 140, 70, 48);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanPos = oceanGeo.attributes.position;
    const baseOceanY = new Float32Array(oceanPos.count);
    for (let i = 0; i < oceanPos.count; i++) {
      oceanPos.setZ(i, oceanPos.getZ(i) - 62);
      baseOceanY[i] = 0;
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
      new THREE.PlaneGeometry(170, 2.2, 32, 1),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65 })
    );
    foamMesh.rotation.x = -Math.PI / 2;
    foamMesh.position.set(0, 0.12, 7.2);
    scene.add(foamMesh);

    // Wooden Fishing Pier
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });

    const pierGroup = new THREE.Group();
    // Main walkway
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 36), woodMat);
    mainDeck.position.set(0, 1.53, -8);
    mainDeck.castShadow = true;
    mainDeck.receiveShadow = true;
    pierGroup.add(mainDeck);

    // T-End platform
    const endDeck = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.3, 7.2), woodMat);
    endDeck.position.set(0, 1.53, -29.5);
    endDeck.castShadow = true;
    endDeck.receiveShadow = true;
    pierGroup.add(endDeck);

    // Pier Ramp
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 3.8), woodMat);
    ramp.position.set(0, 1.05, 11.7);
    ramp.rotation.x = 0.32;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    pierGroup.add(ramp);

    // Pilings & Lantern posts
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
      // Warm pier lanterns
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      lamp.position.set(sx, 2.95, -32.5);
      pierGroup.add(lamp);
    }
    scene.add(pierGroup);

    // ==============================================
    // SELLING AREA STALL ("FRESH CATCH MARKET")
    // ==============================================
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

    // ==============================================
    // ROD SHOP STALL ("TACKLE & RODS")
    // ==============================================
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

    // Swaying Palm Trees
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

    // Beach Umbrellas
    createUmbrella(scene, -21, 14, 0xef4444);
    createUmbrella(scene, 22, 13.5, 0x3b82f6);
    createUmbrella(scene, 7, 18, 0xfbbf24);

    // Coastal Lighthouse on left rock outcrop
    createLighthouse(scene, -40, 7.5);

    // Drifting Clouds
    const clouds = [];
    for (let i = 0; i < 10; i++) {
      const c = createCloud();
      c.position.set(-70 + i * 16, 28 + (i % 3) * 4, -40 - (i % 4) * 14);
      clouds.push(c);
      scene.add(c);
    }

    return {
      sellPos,
      shopPos,
      update(time) {
        // Animate ocean waves
        const arr = oceanGeo.attributes.position;
        for (let i = 0; i < arr.count; i++) {
          const vx = arr.getX(i);
          const vz = arr.getZ(i);
          const wave = Math.sin(vx * 0.14 + time * 1.9) * 0.18 + Math.cos(vz * 0.18 + time * 1.5) * 0.15;
          arr.setY(i, wave);
        }
        arr.needsUpdate = true;

        // Animate shore foam gently washing in and out
        foamMesh.position.z = 7.1 + Math.sin(time * 1.6) * 0.65;
        foamMesh.material.opacity = 0.45 + Math.sin(time * 1.6) * 0.2;

        // Sway palm crowns
        for (let i = 0; i < palms.length; i++) {
          palms[i].crown.rotation.z = Math.sin(time * 1.2 + i) * 0.06;
          palms[i].crown.rotation.x = Math.cos(time * 0.9 + i) * 0.04;
        }

        // Bob interaction rings
        sellBooth.ring.rotation.z = time * 0.7;
        shopBooth.ring.rotation.z = -time * 0.7;

        // Drift clouds
        for (const c of clouds) {
          c.position.x += 0.015;
          if (c.position.x > 85) c.position.x = -85;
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

    // 4 Corner posts
    for (const px of [-2.0, 2.0]) {
      for (const pz of [-0.75, 0.75]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 6), woodMat);
        post.position.set(px, 1.45, pz);
        post.castShadow = true;
        group.add(post);
      }
    }

    // Striped Awning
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

    // Friendly NPC Fisherman behind counter
    const npc = createFishermanModel({
      shirtColor: '#' + shirtColor.toString(16).padStart(6, '0'),
      hatColor: '#ffffff',
      pantsColor: '#0f172a'
    });
    npc.root.position.set(0, 0, -1.4);
    group.add(npc.root);

    // Glowing Ground Interaction Ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.4, 3.85, 24),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.08, 1.2);
    group.add(ring);

    // Floating 3D Sign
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

    const segs = 5;
    let curY = 0;
    let curX = 0;
    for (let i = 0; i < segs; i++) {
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
    createNameSprite,
    createSignSprite,
    getGroundHeight,
    getSandHeight,
    getFishingZone,
    isOnPier
  };
})(window);
