(function (root) {
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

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

  function createNameTexture(name, isOwner) {
    const canvas = document.createElement('canvas');
    canvas.width = 380;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = isOwner ? 'rgba(88, 28, 135, 0.88)' : 'rgba(15, 23, 42, 0.72)';
    roundRect(ctx, 10, 10, 360, 60, 18);
    ctx.fill();
    if (isOwner) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#facc15';
      roundRect(ctx, 10, 10, 360, 60, 18);
      ctx.stroke();
    }
    ctx.fillStyle = isOwner ? '#fde047' : '#ffffff';
    ctx.font = 'bold 29px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = isOwner ? `👑 [OWNER] ${name}` : name;
    ctx.fillText(label, 190, 41);

    return new THREE.CanvasTexture(canvas);
  }

  function createNameSprite(name, isOwner = false) {
    const tex = createNameTexture(name, isOwner);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.2, 0.68, 1);
    sprite.userData = { name, isOwner };
    sprite.updateName = (newName, ownerFlag) => {
      if (sprite.userData.name === newName && sprite.userData.isOwner === ownerFlag) return;
      sprite.userData.name = newName;
      sprite.userData.isOwner = ownerFlag;
      if (mat.map) mat.map.dispose();
      mat.map = createNameTexture(newName, ownerFlag);
      mat.needsUpdate = true;
    };
    return sprite;
  }

  function createChatBubbleSprite() {
    const canvas = document.createElement('canvas');
    canvas.width = 440;
    canvas.height = 130;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1 });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.8, 1.12, 1);
    sprite.visible = false;

    sprite.setBubbleText = (text, isOwner) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = isOwner ? '#fef08a' : '#ffffff';
      roundRect(ctx, 16, 12, 408, 84, 24);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = isOwner ? '#9333ea' : '#0f172a';
      roundRect(ctx, 16, 12, 408, 84, 24);
      ctx.stroke();

      // Pointer triangle
      ctx.beginPath();
      ctx.moveTo(205, 95);
      ctx.lineTo(220, 120);
      ctx.lineTo(235, 95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 28px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const clipped = text.length > 26 ? text.slice(0, 25) + '…' : text;
      ctx.fillText(clipped, 220, 54);
      tex.needsUpdate = true;
      sprite.visible = true;
    };

    return sprite;
  }

  // Curved natural shoreline & sculpted dunes/cliffs
  function getShoreZ(x) {
    const coveBlend = Math.max(0, Math.min(1, (Math.abs(x) - 5) / 14));
    return 7.0 + coveBlend * (Math.sin(x * 0.065) * 2.4 + Math.cos(x * 0.14) * 0.85);
  }

  function getSandHeight(x, z) {
    const shoreZ = getShoreZ(x);
    if (z >= shoreZ) {
      const dist = z - shoreZ;
      let h = 0.22 + dist * 0.048;
      // Gentle rolling coastal dunes
      h += Math.sin(x * 0.08 + z * 0.05) * 0.35 * Math.min(1, dist / 14);
      h += Math.cos(x * 0.17 - z * 0.09) * 0.18 * Math.min(1, dist / 10);
      // Raised rocky headlands on left and right edges
      const edgeFactor = Math.max(0, (Math.abs(x) - 27) / 18);
      h += edgeFactor * edgeFactor * (2.6 + Math.sin(z * 0.18) * 0.6);
      // Grassy hill slope in far back
      if (z > 30) {
        h += Math.pow((z - 30) / 10, 1.45) * 2.2;
      }
      return h;
    }
    const seaDist = shoreZ - z;
    return Math.max(-2.6, 0.22 - seaDist * 0.16);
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

    // Secret Golden Crown mesh (only shown when isOwner is active)
    const crownGroup = new THREE.Group();
    crownGroup.position.y = 0.60;
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.2
    });
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.16, 8), crownMat);
    crownGroup.add(crownBase);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 4), crownMat);
      spike.position.set(Math.cos(a) * 0.20, 0.14, Math.sin(a) * 0.20);
      crownGroup.add(spike);
    }
    crownGroup.visible = false;

    headGroup.add(eyeL, pupilL, eyeR, pupilR, mouth, hatCrown, hatBrim, crownGroup);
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
      crownGroup,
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
      setOutfit(shirt, hat, pants) {
        if (shirt) matShirt.color.set(shirt);
        if (hat) matHat.color.set(hat);
        if (pants) matPants.color.set(pants);
      },
      setOwnerCrown(active) {
        crownGroup.visible = Boolean(active);
      }
    };
  }

  // PEAK GLSL Ocean Shader (used in High Quality mode; falls back to lightweight material on CB Fast mode)
  function createPeakWaterMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.45, 0.65, -0.55).normalize() }
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vWaveH;

        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          float x = worldPos.x;
          float z = worldPos.z;

          float w1 = sin(x * 0.16 + uTime * 1.9) * 0.20;
          float w2 = cos(z * 0.21 + uTime * 1.6) * 0.16;
          float w3 = sin((x * 0.12 - z * 0.15) + uTime * 2.4) * 0.09;
          float h = w1 + w2 + w3;

          worldPos.y += h;
          vWaveH = h;
          vWorldPos = worldPos.xyz;

          float dx = cos(x * 0.16 + uTime * 1.9) * 0.16 * 0.20 + cos((x * 0.12 - z * 0.15) + uTime * 2.4) * 0.12 * 0.09;
          float dz = -sin(z * 0.21 + uTime * 1.6) * 0.21 * 0.16 - cos((x * 0.12 - z * 0.15) + uTime * 2.4) * 0.15 * 0.09;
          vNormal = normalize(vec3(-dx, 1.0, -dz));

          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vWaveH;

        void main() {
          vec3 N = normalize(vNormal);
          // Fine surface ripple perturbation
          float r1 = sin(vWorldPos.x * 1.4 + uTime * 3.1) * cos(vWorldPos.z * 1.5 - uTime * 2.4);
          N = normalize(N + vec3(r1 * 0.08, 0.0, r1 * 0.08));

          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);

          // Depth gradient from shallow turquoise shore (+6) to deep sapphire ocean (-55)
          float depthT = clamp((7.5 - vWorldPos.z) / 48.0, 0.0, 1.0);
          vec3 shallowCol = vec3(0.08, 0.80, 0.84);
          vec3 deepCol    = vec3(0.02, 0.24, 0.56);
          vec3 waterCol = mix(shallowCol, deepCol, depthT);

          // Sunlit crest shimmer & caustic sparkle
          waterCol += vec3(0.05, 0.14, 0.16) * clamp(vWaveH * 2.0, 0.0, 1.0);

          // Sky reflection via Fresnel
          vec3 skyCol = vec3(0.55, 0.84, 0.99);
          waterCol = mix(waterCol, skyCol, clamp(fresnel * 0.65, 0.0, 0.72));

          // Specular sun glints
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(dot(N, H), 0.0), 96.0);
          waterCol += vec3(1.0, 0.97, 0.82) * spec * 1.15;

          // Shore foam near z ~ 5..8
          float foamBand = smoothstep(3.0, 7.2, vWorldPos.z);
          float foamWave = sin(vWorldPos.z * 2.8 - uTime * 3.2 + sin(vWorldPos.x * 0.3)) * 0.5 + 0.5;
          float foam = foamBand * smoothstep(0.45, 0.85, foamWave);
          waterCol = mix(waterCol, vec3(0.95, 0.99, 1.0), foam * 0.65);

          float alpha = mix(0.74, 0.94, depthT);
          gl_FragColor = vec4(waterCol, alpha);
        }
      `
    });
  }

  function createBeachWorld(scene) {
    scene.background = new THREE.Color(0x7dd3fc);
    scene.fog = new THREE.FogExp2(0x93c5fd, 0.0046);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0xfde68a, 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.3);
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

    // Sun Disc + Halo
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    sunDisc.position.set(68, 72, -95);
    scene.add(sunDisc);

    // Realistic Sculpted Beach & Cliffs Terrain
    const terrainGeo = new THREE.PlaneGeometry(180, 150, 90, 75);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    const colors = [];
    const cSand = new THREE.Color(0xf5dc93);
    const cWetSand = new THREE.Color(0xcba35c);
    const cSeabed = new THREE.Color(0x0284c7);
    const cGrass = new THREE.Color(0x34a853);
    const cRock = new THREE.Color(0x64748b);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i) - 10;
      pos.setZ(i, vz);
      const vy = getSandHeight(vx, vz);
      pos.setY(i, vy);

      const shoreZ = getShoreZ(vx);
      let col = cSand;
      if (vz < shoreZ - 1.2) col = cSeabed;
      else if (vz < shoreZ + 2.5) col = cWetSand;
      else if (Math.abs(vx) > 31 && vy > 2.2) col = cRock;
      else if (vz > 28) col = cGrass.clone().lerp(cSand, Math.max(0, 1 - (vz - 28) / 8));
      colors.push(col.r, col.g, col.b);
    }
    terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      flatShading: true
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Ocean Mesh (supports PEAK shader vs Fast Chromebook material)
    const oceanGeo = new THREE.PlaneGeometry(240, 140, 84, 56);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanPos = oceanGeo.attributes.position;
    for (let i = 0; i < oceanPos.count; i++) {
      oceanPos.setZ(i, oceanPos.getZ(i) - 62);
    }
    const peakWaterMat = createPeakWaterMaterial();
    const fastWaterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0284c7,
      emissiveIntensity: 0.18,
      roughness: 0.25,
      transparent: true,
      opacity: 0.85,
      flatShading: true
    });
    let waterQuality = 'high';
    const oceanMesh = new THREE.Mesh(oceanGeo, peakWaterMat);
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    // Wooden Fishing Pier with Railings & Crates
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd6b48c, roughness: 0.9 });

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
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.8, 8), darkWoodMat);
        post.position.set(sx, 0.4, z);
        post.castShadow = true;
        pierGroup.add(post);
      }
    }
    // Rope railings along pier walkway
    for (const sx of [-2.3, 2.3]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 32, 6), ropeMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.set(sx, 2.45, -8);
      pierGroup.add(rope);
    }
    for (const sx of [-6.0, 6.0]) {
      for (const sz of [-26.5, -32.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 4.9, 8), darkWoodMat);
        post.position.set(sx, 0.45, sz);
        post.castShadow = true;
        pierGroup.add(post);
      }
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      lamp.position.set(sx, 3.0, -32.5);
      pierGroup.add(lamp);
    }
    // Wooden bait crates on pier end
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), darkWoodMat);
    crate.position.set(-4.8, 2.08, -28.2);
    crate.castShadow = true;
    pierGroup.add(crate);
    scene.add(pierGroup);

    // Coastal Rocks & Boulders for realistic terrain
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, flatShading: true });
    const rockCoords = [
      [-28, 7.5, 2.2], [-33, 5.2, 3.0], [-25, 11.5, 1.4],
      [27, 6.5, 2.4], [32, 8.8, 3.1], [35, 3.5, 2.0],
      [-18, 2.5, 1.1], [19, 1.5, 1.2], [-44, 15, 3.8], [43, 18, 3.5]
    ];
    for (const [rx, rz, rs] of rockCoords) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      rock.position.set(rx, getSandHeight(rx, rz) + rs * 0.3, rz);
      rock.scale.set(1.3, 0.72, 1.1);
      rock.rotation.y = rx * 0.5;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }

    // Driftwood logs on the beach
    const driftCoords = [[-9, 11.5, 0.4], [17, 11.0, -0.5], [25, 16.5, 0.9]];
    for (const [dx, dz, rot] of driftCoords) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 2.8, 7), darkWoodMat);
      log.position.set(dx, getSandHeight(dx, dz) + 0.16, dz);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rot;
      log.castShadow = true;
      scene.add(log);
    }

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

    // Palm Trees, Umbrellas, Lighthouse, Campfire
    const palms = [];
    const palmCoords = [
      [-26, 17], [-32, 24], [-19, 27], [-7, 25],
      [9, 26], [23, 22], [30, 17], [36, 26], [-42, 22], [41, 23]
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

    // Fortnite-style Boosted Fishing Spots (Water Ripples)
    const SPOT_CANDIDATES = [
      { x: -12, z: -3 },
      { x: 14, z: -5 },
      { x: -10, z: -18 },
      { x: 11, z: -22 },
      { x: -12, z: -39 },
      { x: 10, z: -42 },
      { x: 0, z: -45 },
      { x: -24, z: -12 },
      { x: 24, z: -15 }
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
      spotGroup.position.set(cand.x, 0.16, cand.z);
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
      spot.group.position.set(spot.x, 0.16, spot.z);
      spot.timer = 45 + Math.random() * 25;
    }

    // Aim Reticle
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

    // Pooled Sand Footprints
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
      if (z < getShoreZ(x) + 0.4 || isOnPier(x, z)) return;
      const slot = footprintPool[fpCursor];
      fpCursor = (fpCursor + 1) % MAX_FOOTPRINTS;
      const sideOffset = isLeft ? -0.20 : 0.20;
      const fx = x + Math.cos(rotY) * sideOffset;
      const fz = z - Math.sin(rotY) * sideOffset;
      slot.mesh.position.set(fx, getSandHeight(fx, fz) + 0.04, fz);
      slot.mesh.rotation.y = rotY;
      slot.mesh.visible = true;
      slot.age = 0;
      slot.mat.opacity = 0.52;
    }

    // Glowing Catch Celebration Aura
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
      setWaterQuality(mode) {
        waterQuality = mode;
        oceanMesh.material = mode === 'fast' ? fastWaterMat : peakWaterMat;
      },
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
        if (waterQuality === 'high') {
          peakWaterMat.uniforms.uTime.value = time;
        } else {
          // Fast lightweight wave animation for Chromebook mode
          const arr = oceanGeo.attributes.position;
          for (let i = 0; i < arr.count; i++) {
            const vx = arr.getX(i);
            const vz = arr.getZ(i);
            arr.setY(i, Math.sin(vx * 0.14 + time * 1.9) * 0.16 + Math.cos(vz * 0.18 + time * 1.5) * 0.13);
          }
          arr.needsUpdate = true;
        }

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

        for (const fp of footprintPool) {
          if (!fp.mesh.visible) continue;
          fp.age += dt;
          if (fp.age >= 9.0) fp.mesh.visible = false;
          else fp.mat.opacity = 0.52 * (1 - fp.age / 9.0);
        }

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
        return Math.sin(x * 0.16 + time * 1.9) * 0.20 + Math.cos(z * 0.21 + time * 1.6) * 0.16;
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
    createChatBubbleSprite,
    createSignSprite,
    getGroundHeight,
    getSandHeight,
    getShoreZ,
    getFishingZone,
    isOnPier
  };
})(window);
