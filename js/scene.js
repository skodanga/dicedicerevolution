(function () {
  'use strict';

  const BD = window.BD;
  const C = BD.CONST;
  const CUPS = BD.CUPS;
  const gyro = BD.gyro;
  const state = BD.state;

  const world = (BD.world = {
    gameCanvas: BD.el('gameCanvas'),
    fxCanvas: BD.el('fxCanvas'),
    fxCtx: BD.el('fxCanvas').getContext('2d'),
    renderer: null,
    scene: null,
    camera: null,
    hemiLight: null,
    sunLight: null,
    warmGlow: null,
    skyDomeMat: null,
    lawnMat: null,
    patioMat: null,
    tableMesh: null,
    tableTopMat: null,
    tableEdgeMat: null,
    nearOuterCupMat: null,
    farOuterCupMat: null,
    bulbMat: null,
    haloMat: null,
    arenaGroups: {},
    pennantCloth: null,
    pennantGroup: null,
    heaterNearMesh: null,
    heaterFarMesh: null,
    heaterNearMat: null,
    heaterFarMat: null,
    catchHandGroup: null,
    catchHandFingers: null,
    catchHandTimer: 0,
    catchHandMode: 'SNAG',
    toonGradTex: null,
    cpuDefGroup: null,
    cpuDefBody: null,
    cpuDefArm: null,
    cpuRig: null,
    cpuDefRingMat: null,
    handGloveMats: [],
    handAccentMats: [],
    humanStanceRing: null,
    humanStanceMat: null,
    dieMesh: null,
    dieMats: [],
    shadowMesh: null,
    shadowMat: null,
    reticleMesh: null,
    reticleMat: null,
    bandMesh: null,
    bandMat: null,
    skyDashMat: null,
    skyTickMesh: null,
    planeBorderMat: null,
    ribbonGeo: null,
    ribbonMat: null,
    ribbonPts: [],
    ribbonBuf: new Float32Array(C.MAX_RIBBON * 3),
    kickRingMesh: null,
    kickRingMat: null,
    kickBootGroup: null,
    kickRingTimer: 0,
    particles: [],
    outlineMeshes: [],
    dieOutlineMesh: null,
    cometOuterGeo: null,
    cometOuterMat: null,
    cometOuterMesh: null,
    cometCoreGeo: null,
    cometCoreMat: null,
    cometCoreMesh: null,
    cometHex: 0xfbbf24,
    cometOpacity: 1.0,
    lineRibbonMesh: null,
    throwHandGroup: null,
    throwHandFingers: null,
    throwHandThumb: null,
    throwFlickTimer: 0,
    impactRings: [],
    turnDecals: [],
    skidPuffs: [],
    comicPops: [],
    beachWaveMesh: null,
    beachFronds: [],
    roofBeams: [],
    yardFireflies: [],
    tailgateStrobes: [],
    LOCAL_CORNERS: [],
    camRig: { pos: null, look: null, tPos: null, tLook: null, role: 'OFFENSE', speed: 5.5 }
  });

  function makeStylizedFaceTexture(skinHex, browHex) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 256;
    const ctx = cv.getContext('2d');

    const c = new THREE.Color(skinHex || 0xf4b183);
    ctx.fillStyle = '#' + c.getHexString();
    ctx.fillRect(0, 0, 512, 256);

    // Subtle warm cheek blush
    ctx.fillStyle = 'rgba(239, 108, 92, 0.20)';
    ctx.beginPath(); ctx.ellipse(212, 138, 15, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(300, 138, 15, 8, 0, 0, Math.PI * 2); ctx.fill();

    // Expressive cel-shaded eyebrows (centered around u=0.5 -> x=256, y=100)
    const bc = new THREE.Color(browHex || 0x29180d);
    ctx.strokeStyle = '#' + bc.getHexString();
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(212, 101); ctx.quadraticCurveTo(226, 95, 241, 100); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(271, 100); ctx.quadraticCurveTo(286, 95, 300, 101); ctx.stroke();

    // Crisp cel-shaded eyes: white sclera, dark outline, iris, pupil & specular catchlight
    [[226, 118], [286, 118]].forEach(function (ep) {
      const ex = ep[0], ey = ep[1];
      // Sclera
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex, ey, 14, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      // Upper lash thick cel line
      ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.arc(ex, ey + 1, 13.5, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();

      // Iris & pupil
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.ellipse(ex, ey + 1, 7.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#020617';
      ctx.beginPath(); ctx.arc(ex, ey + 1, 4.2, 0, Math.PI * 2); ctx.fill();

      // Catchlight sparkle
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 3, ey - 2.5, 2.8, 0, Math.PI * 2); ctx.fill();
    });

    // Subtle cel nose shadow line
    ctx.strokeStyle = 'rgba(138, 75, 42, 0.55)';
    ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.moveTo(256, 121); ctx.lineTo(253, 138); ctx.lineTo(259, 141); ctx.stroke();

    // Confident athletic smirk / grin
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(239, 155);
    ctx.quadraticCurveTo(257, 165, 276, 152);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    return tex;
  }

  function makeSmoothCapsule(rTop, rBot, len, segs, mat, outlineScale) {
    const grp = new THREE.Group();
    const s = segs || 16;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, s), mat);
    cyl.castShadow = true;
    if (outlineScale) BD.addCelOutline(cyl, outlineScale, 0x090d16);
    grp.add(cyl);

    const topCap = new THREE.Mesh(new THREE.SphereGeometry(rTop, s, 10), mat);
    topCap.position.y = len * 0.5;
    if (outlineScale) BD.addCelOutline(topCap, outlineScale, 0x090d16);
    grp.add(topCap);

    const botCap = new THREE.Mesh(new THREE.SphereGeometry(rBot, s, 10), mat);
    botCap.position.y = -len * 0.5;
    if (outlineScale) BD.addCelOutline(botCap, outlineScale, 0x090d16);
    grp.add(botCap);
    return grp;
  }

  function getJSRToonGradient() {
    if (world.toonGradTex) return world.toonGradTex;
    // Crisp 3-step Dreamcast / Jet Set Radio cel-shading ramp with NearestFilter!
    const data = new Uint8Array([
      142, 146, 158, 255,
      212, 214, 220, 255,
      255, 255, 255, 255
    ]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    world.toonGradTex = tex;
    return tex;
  }

  BD.makeCelMat = function (hexColor, opts) {
    const o = opts || {};
    if (THREE.MeshToonMaterial) {
      return new THREE.MeshToonMaterial({
        color: hexColor,
        gradientMap: getJSRToonGradient(),
        transparent: !!o.transparent,
        opacity: typeof o.opacity === 'number' ? o.opacity : 1.0,
        side: o.side || THREE.FrontSide
      });
    }
    return new THREE.MeshLambertMaterial({ color: hexColor });
  };

  BD.addCelOutline = function (targetMesh, scaleMult, hexColor) {
    if (!targetMesh || !targetMesh.geometry) return null;
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor || 0x060a14,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.90,
      depthWrite: false
    });
    const out = new THREE.Mesh(targetMesh.geometry, mat);
    out.scale.setScalar(scaleMult || 1.07);
    out.visible = !!state.arcadeFx;
    targetMesh.add(out);
    world.outlineMeshes.push(out);
    return out;
  };

  function makeTableSkinTexture(skinId) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 1024;
    const ctx = cv.getContext('2d');

    if (skinId === 'NEON') {
      ctx.fillStyle = '#090d1a';
      ctx.fillRect(0, 0, 512, 1024);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.20)';
      ctx.lineWidth = 2;
      for (let x = 32; x < 512; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke(); }
      for (let y = 32; y < 1024; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 12;
      ctx.strokeRect(20, 20, 472, 984);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(26, 506, 460, 12);
    } else {
      const isWalnut = (skinId === 'WALNUT' || skinId === 'CREST');
      const bg = ctx.createLinearGradient(0, 0, 512, 1024);
      if (isWalnut) {
        bg.addColorStop(0, '#5c3a21');
        bg.addColorStop(0.5, '#4a2e19');
        bg.addColorStop(1, '#58371f');
      } else {
        bg.addColorStop(0, '#dfb37a');
        bg.addColorStop(0.5, '#d5a366');
        bg.addColorStop(1, '#dca96e');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 1024);

      if (skinId === 'SURF') {
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(206, 20, 26, 984);
        ctx.fillRect(280, 20, 26, 984);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(236, 20, 40, 984);
      }

      for (let i = 0; i < 200; i++) {
        const x = (i / 200) * 512;
        const alpha = 0.025 + (i % 7) * 0.006;
        ctx.strokeStyle = i % 2 === 0
          ? (isWalnut ? 'rgba(22, 10, 4, ' + (alpha * 1.4) + ')' : 'rgba(130, 78, 32, ' + alpha + ')')
          : 'rgba(255, 232, 195, ' + (alpha * (isWalnut ? 0.45 : 0.9)) + ')';
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        for (let y = 0; y <= 1024; y += 32) {
          const wave = Math.sin(y * 0.009 + i * 0.35) * 9 + Math.cos(y * 0.024 - i * 0.12) * 4;
          if (y === 0) ctx.moveTo(x + wave, y);
          else ctx.lineTo(x + wave, y);
        }
        ctx.stroke();
      }

      if (skinId === 'CREST') {
        ctx.save();
        ctx.translate(256, 512);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, -135); ctx.lineTo(115, 0); ctx.lineTo(0, 135); ctx.lineTo(-115, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'italic 900 56px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('DDR', 0, 4);
        ctx.restore();
      }

      ctx.strokeStyle = isWalnut ? 'rgba(251, 191, 36, 0.9)' : 'rgba(248, 250, 252, 0.92)';
      ctx.lineWidth = 12;
      ctx.strokeRect(20, 20, 472, 984);
      ctx.fillStyle = skinId === 'SURF' ? 'rgba(249, 115, 22, 0.9)' : 'rgba(220, 38, 38, 0.88)';
      ctx.fillRect(26, 506, 460, 12);
    }

    const cupUVs = [
      [256 - (C.CUP_X / C.TABLE_W) * 512, 512 - (C.CUP_Z / C.TABLE_L) * 1024, 'rgba(239,68,68,0.55)'],
      [256 + (C.CUP_X / C.TABLE_W) * 512, 512 - (C.CUP_Z / C.TABLE_L) * 1024, 'rgba(239,68,68,0.55)'],
      [256 - (C.CUP_X / C.TABLE_W) * 512, 512 + (C.CUP_Z / C.TABLE_L) * 1024, 'rgba(56,189,248,0.55)'],
      [256 + (C.CUP_X / C.TABLE_W) * 512, 512 + (C.CUP_Z / C.TABLE_L) * 1024, 'rgba(56,189,248,0.55)']
    ];
    cupUVs.forEach(function (u) {
      ctx.strokeStyle = u[2];
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(u[0], u[1], 24, 0, Math.PI * 2);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    return tex;
  }

  function makeDieFaceMaterial(n, dieSkin) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const x = c.getContext('2d');
    const skin = dieSkin || 'IVORY';

    const rg = x.createRadialGradient(128, 128, 24, 128, 128, 176);
    if (skin === 'CASINO') {
      rg.addColorStop(0, '#ef4444');
      rg.addColorStop(0.75, '#dc2626');
      rg.addColorStop(1, '#7f1d1d');
    } else if (skin === 'GOLD') {
      rg.addColorStop(0, '#1e293b');
      rg.addColorStop(0.78, '#0f172a');
      rg.addColorStop(1, '#020617');
    } else if (skin === 'NEON') {
      rg.addColorStop(0, '#0f172a');
      rg.addColorStop(0.8, '#090d1a');
      rg.addColorStop(1, '#020617');
    } else {
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.78, '#f5f5f0');
      rg.addColorStop(1, '#d6d3c9');
    }
    x.fillStyle = rg;
    x.fillRect(0, 0, 256, 256);

    x.strokeStyle = skin === 'GOLD' ? '#fbbf24' : (skin === 'NEON' ? '#38bdf8' : (skin === 'CASINO' ? 'rgba(255,255,255,0.45)' : 'rgba(148, 163, 184, 0.55)'));
    x.lineWidth = 12;
    x.strokeRect(6, 6, 244, 244);

    const isRed = (n === 1 || n === 4);
    const P = { TL: [68, 68], TR: [188, 68], ML: [68, 128], MC: [128, 128], MR: [188, 128], BL: [68, 188], BR: [188, 188] };
    const M = { 1: ['MC'], 2: ['TL', 'BR'], 3: ['TL', 'MC', 'BR'], 4: ['TL', 'TR', 'BL', 'BR'], 5: ['TL', 'TR', 'MC', 'BL', 'BR'], 6: ['TL', 'TR', 'ML', 'MR', 'BL', 'BR'] };
    const r = n === 1 ? 33 : 26;
    M[n].forEach(function (k) {
      const px = P[k][0], py = P[k][1];
      x.fillStyle = 'rgba(0,0,0,0.22)';
      x.beginPath(); x.arc(px + 2, py + 2, r + 2, 0, Math.PI * 2); x.fill();

      const pg = x.createRadialGradient(px - 4, py - 4, 2, px, py, r);
      if (skin === 'CASINO') {
        pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#e2e8f0');
      } else if (skin === 'GOLD') {
        pg.addColorStop(0, '#fef08a'); pg.addColorStop(1, '#d97706');
      } else if (skin === 'NEON') {
        pg.addColorStop(0, isRed ? '#f472b6' : '#38bdf8');
        pg.addColorStop(1, isRed ? '#db2777' : '#0284c7');
      } else if (isRed) {
        pg.addColorStop(0, '#ef4444'); pg.addColorStop(1, '#991b1b');
      } else {
        pg.addColorStop(0, '#334155'); pg.addColorStop(1, '#090d16');
      }
      x.fillStyle = pg;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    if (THREE.MeshToonMaterial) {
      return new THREE.MeshToonMaterial({
        map: tex,
        gradientMap: getJSRToonGradient(),
        transparent: true,
        opacity: 1.0
      });
    }
    return new THREE.MeshPhongMaterial({
      map: tex,
      shininess: 60,
      transparent: true,
      opacity: 1.0
    });
  }

  function makeGroundTexture(arenaId) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');

    if (arenaId === 'BEACH') {
      const g = ctx.createLinearGradient(0, 0, 512, 512);
      g.addColorStop(0, '#d6b482'); g.addColorStop(0.5, '#cca672'); g.addColorStop(1, '#d8b786');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 4000; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,244,214,0.22)' : 'rgba(138,98,54,0.16)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
      }
    } else if (arenaId === 'ROOFTOP') {
      ctx.fillStyle = '#141c2b'; ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(56,189,248,0.12)'; ctx.lineWidth = 3;
      for (let k = 0; k <= 512; k += 64) {
        ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, 512); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(512, k); ctx.stroke();
      }
    } else if (arenaId === 'TAILGATE') {
      ctx.fillStyle = '#262f3d'; ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 3600; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(148,163,184,0.13)' : 'rgba(15,23,42,0.22)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
      }
      ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.fillRect(24, 0, 10, 512);
      ctx.fillRect(478, 0, 10, 512);
    } else {
      for (let s = 0; s < 8; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#1f532e' : '#1a4727';
        ctx.fillRect(s * 64, 0, 64, 512);
      }
      for (let i = 0; i < 4000; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(62, 138, 75, 0.22)' : 'rgba(12, 38, 20, 0.22)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 3);
      }
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(7, 7);
    return tex;
  }

  function makePatioTexture(arenaId) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    if (arenaId === 'BEACH') {
      ctx.fillStyle = '#5c4632'; ctx.fillRect(0, 0, 512, 512);
      const planks = ['#8b6c4e', '#7d5f43', '#947456', '#836548'];
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = planks[i % planks.length];
        ctx.fillRect(0, i * 64 + 3, 512, 58);
      }
    } else if (arenaId === 'ROOFTOP') {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.35)'; ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 496, 496);
    } else {
      ctx.fillStyle = '#334155'; ctx.fillRect(0, 0, 512, 512);
      const rows = 8, cols = 4, bh = 64, bw = 128;
      const tones = ['#525e6e', '#4b5563', '#5b6675', '#475569'];
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * 64;
        for (let c = -1; c <= cols; c++) {
          ctx.fillStyle = tones[(r * 3 + c + 4) % tones.length];
          ctx.fillRect(c * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
        }
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 4);
    return tex;
  }

  function makeSkyDomeTexture(arenaId) {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 512;
    const ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    if (arenaId === 'BEACH') {
      g.addColorStop(0.0, '#0c4a6e');
      g.addColorStop(0.42, '#0284c7');
      g.addColorStop(0.64, '#38bdf8');
      g.addColorStop(0.75, '#fde68a');
      g.addColorStop(0.84, '#0369a1');
      g.addColorStop(1.0, '#85653d');
    } else if (arenaId === 'ROOFTOP') {
      g.addColorStop(0.0, '#020617');
      g.addColorStop(0.45, '#0f172a');
      g.addColorStop(0.68, '#311042');
      g.addColorStop(0.78, '#701a75');
      g.addColorStop(1.0, '#090d1a');
    } else if (arenaId === 'TAILGATE') {
      g.addColorStop(0.0, '#0f172a');
      g.addColorStop(0.48, '#1e293b');
      g.addColorStop(0.70, '#475569');
      g.addColorStop(0.78, '#94a3b8');
      g.addColorStop(1.0, '#1e293b');
    } else {
      g.addColorStop(0.0, '#091224');
      g.addColorStop(0.38, '#172b4d');
      g.addColorStop(0.54, '#3b3c63');
      g.addColorStop(0.66, '#8a504b');
      g.addColorStop(0.74, '#c27849');
      g.addColorStop(0.82, '#1a3a2a');
      g.addColorStop(1.0, '#0d2318');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 512);
    return new THREE.CanvasTexture(cv);
  }

  function makeFenceTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#2d1c12'; ctx.fillRect(0, 0, 256, 256);
    const cedar = ['#5a3925', '#513320', '#633f29', '#4c2f1d'];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = cedar[i % 4];
      ctx.fillRect(i * 32 + 2, 0, 29, 256);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(12, 1);
    return tex;
  }

  function addBackyardChair(parent, x, z, rotY, fabricHex) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rotY;
    const frameM = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const clothM = new THREE.MeshLambertMaterial({ color: fabricHex });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.52), clothM);
    seat.position.set(0, 0.42, 0); seat.castShadow = true; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.04), clothM);
    back.position.set(0, 0.68, -0.23); back.rotation.x = -0.15; back.castShadow = true; g.add(back);
    [-0.27, 0.27].forEach(function (sx) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.54), frameM);
      arm.position.set(sx, 0.58, -0.02); g.add(arm);
      [-0.22, 0.22].forEach(function (sz) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 6), frameM);
        leg.position.set(sx, 0.22, sz); g.add(leg);
      });
    });
    parent.add(g);
  }

  function addCooler(parent, x, z, rotY, hex) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.42, 0.40), BD.makeCelMat(hex || 0xdc2626));
    BD.addCelOutline(body, 1.05, 0x060a14);
    body.position.y = 0.21; body.castShadow = true; g.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.67, 0.07, 0.43), BD.makeCelMat(0xf8fafc));
    BD.addCelOutline(lid, 1.05, 0x060a14);
    lid.position.y = 0.445; g.add(lid);
    parent.add(g);
  }

  try {
    gyro.rawQ = new THREE.Quaternion();
    gyro.refInvQ = new THREE.Quaternion();
    gyro.deltaQ = new THREE.Quaternion();

    world.LOCAL_CORNERS = [
      new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, -1, -1),
      new THREE.Vector3(-1,  1, -1), new THREE.Vector3(1,  1, -1),
      new THREE.Vector3(-1, -1,  1), new THREE.Vector3(1, -1,  1),
      new THREE.Vector3(-1,  1,  1), new THREE.Vector3(1,  1,  1)
    ].map(function (v) { return v.multiplyScalar(C.DIE_HALF * 0.88); });

    world.camRig.pos = new THREE.Vector3(0, 1.88, 2.55);
    world.camRig.look = new THREE.Vector3(0, C.TABLE_Y + 0.2, -0.4);
    world.camRig.tPos = world.camRig.pos.clone();
    world.camRig.tLook = world.camRig.look.clone();

    const renderer = (world.renderer = new THREE.WebGLRenderer({ canvas: world.gameCanvas, antialias: true }));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (THREE.ACESFilmicToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = state.arcadeFx ? 1.15 : 1.06;
    }

    const scene = (world.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x162844);
    scene.fog = new THREE.FogExp2(0x1a273d, 0.021);

    world.skyDomeMat = new THREE.MeshBasicMaterial({ map: makeSkyDomeTexture('BACKYARD'), side: THREE.BackSide, fog: false });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(36, 24, 16), world.skyDomeMat));

    world.camera = new THREE.PerspectiveCamera(56, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 85);

    world.hemiLight = new THREE.HemisphereLight(0xffdfb8, 0x1c3d28, 0.78);
    scene.add(world.hemiLight);

    const sun = (world.sunLight = new THREE.DirectionalLight(0xffe6bd, 1.05));
    sun.position.set(4.2, 7.6, 3.4);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024; sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 1.0; sun.shadow.camera.far = 20.0;
    sun.shadow.camera.left = -4.5; sun.shadow.camera.right = 4.5;
    sun.shadow.camera.top = 4.5; sun.shadow.camera.bottom = -4.5;
    sun.shadow.bias = -0.0008;
    scene.add(sun);

    world.warmGlow = new THREE.PointLight(0xffcf87, 0.52, 12);
    world.warmGlow.position.set(0, 3.7, 0);
    scene.add(world.warmGlow);

    world.lawnMat = new THREE.MeshLambertMaterial({ map: makeGroundTexture('BACKYARD') });
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), world.lawnMat);
    lawn.rotation.x = -Math.PI / 2; lawn.receiveShadow = true;
    scene.add(lawn);

    world.patioMat = new THREE.MeshLambertMaterial({ map: makePatioTexture('BACKYARD') });
    const patio = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.018, 4.15), world.patioMat);
    patio.position.set(0, 0.009, 0); patio.receiveShadow = true;
    scene.add(patio);

    const chalkMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.12, side: THREE.DoubleSide });
    [2.7, 4.5].forEach(function (r) {
      const rg = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r, 48), chalkMat);
      rg.rotation.x = -Math.PI / 2; rg.position.y = 0.006; scene.add(rg);
    });

    // ARENA 1: BACKYARD
    const gYard = (world.arenaGroups.BACKYARD = new THREE.Group());
    const fenceMat = new THREE.MeshLambertMaterial({ map: makeFenceTexture() });
    const postMat = new THREE.MeshLambertMaterial({ color: 0x3b2416 });
    [-8.8, 8.8].forEach(function (z) { const f = new THREE.Mesh(new THREE.BoxGeometry(17.6, 1.55, 0.09), fenceMat); f.position.set(0, 0.775, z); gYard.add(f); });
    [-8.8, 8.8].forEach(function (x) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.55, 17.6), fenceMat); f.position.set(x, 0.775, 0); gYard.add(f); });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a3222 });
    const leafDark = new THREE.MeshLambertMaterial({ color: 0x163d22 });
    const leafMid = new THREE.MeshLambertMaterial({ color: 0x215432 });
    [[-6.6, -6.4], [6.7, -6.3], [-6.7, 6.4], [6.6, 6.4], [-8.0, 0.2], [8.1, -0.4]].forEach(function (p, idx) {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, 2.3, 9), trunkMat);
      tr.position.set(p[0], 1.15, p[1]); gYard.add(tr);
      const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.28, 12, 10), leafDark); c1.position.set(p[0], 2.7, p[1]); gYard.add(c1);
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), leafMid); c2.position.set(p[0] + (idx % 2 ? 0.45 : -0.45), 3.25, p[1] + 0.3); gYard.add(c2);
    });
    addCooler(gYard, -1.85, 0.15, 0.25, 0xdc2626);
    addBackyardChair(gYard, -2.35, -1.35, 0.65, 0x1d4ed8);
    addBackyardChair(gYard,  2.35,  1.25, -2.35, 0x0f766e);
    const ffGeo = new THREE.SphereGeometry(0.032, 6, 6);
    const ffMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const rad = 3.2 + (i % 3) * 1.35;
      const ff = new THREE.Mesh(ffGeo, ffMat);
      ff.position.set(Math.cos(ang) * rad, 0.9 + (i % 4) * 0.45, Math.sin(ang) * rad);
      gYard.add(ff);
      world.yardFireflies.push({ m: ff, bx: ff.position.x, by: ff.position.y, bz: ff.position.z, ph: i * 1.1 });
    }
    scene.add(gYard);

    // ARENA 2: BEACH BOARDWALK
    const gBeach = (world.arenaGroups.BEACH = new THREE.Group());
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(60, 22), new THREE.MeshPhongMaterial({ color: 0x0284c7, shininess: 95 }));
    ocean.rotation.x = -Math.PI / 2; ocean.position.set(0, 0.015, -18); gBeach.add(ocean);
    const surfFoam = (world.beachWaveMesh = new THREE.Mesh(new THREE.PlaneGeometry(54, 0.65), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 })));
    surfFoam.rotation.x = -Math.PI / 2; surfFoam.position.set(0, 0.024, -7.8); gBeach.add(surfFoam);
    const palmTrunkM = new THREE.MeshLambertMaterial({ color: 0x78553a });
    const palmFrondM = new THREE.MeshLambertMaterial({ color: 0x2e7d32, side: THREE.DoubleSide });
    [[-5.5, -5.8], [5.8, -5.5], [-6.2, 5.5], [6.0, 5.8]].forEach(function (p) {
      const pt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 3.4, 8), palmTrunkM);
      pt.position.set(p[0], 1.7, p[1]); pt.rotation.z = p[0] < 0 ? -0.12 : 0.12; gBeach.add(pt);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.45, 5), palmFrondM);
        frond.position.set(p[0] + (p[0] < 0 ? 0.2 : -0.2), 3.35, p[1]);
        frond.rotation.y = (f / 6) * Math.PI * 2;
        frond.rotation.x = 1.15;
        gBeach.add(frond);
        world.beachFronds.push({ m: frond, baseX: 1.15, ph: f * 1.05 + p[0] });
      }
    });
    const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.35, 8), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    uPole.position.set(3.2, 1.17, -2.6); gBeach.add(uPole);
    const uTop = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.48, 12), new THREE.MeshLambertMaterial({ color: 0xf97316 }));
    uTop.position.set(3.2, 2.38, -2.6); gBeach.add(uTop);
    addCooler(gBeach, -1.9, 0.2, 0.3, 0x0ea5e9);
    gBeach.visible = false;
    scene.add(gBeach);

    // ARENA 3: ROOFTOP NIGHT PARTY
    const gRoof = (world.arenaGroups.ROOFTOP = new THREE.Group());
    const parapetM = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    [-7.5, 7.5].forEach(function (z) { const w = new THREE.Mesh(new THREE.BoxGeometry(15, 1.05, 0.28), parapetM); w.position.set(0, 0.525, z); gRoof.add(w); });
    [-7.5, 7.5].forEach(function (x) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 15), parapetM); w.position.set(x, 0.525, 0); gRoof.add(w); });
    const neonCols = [0x38bdf8, 0xec4899, 0xa855f7, 0x34d399];
    [[-12, -14, 3.4, 14], [-6.5, -16, 2.8, 19], [0.5, -17, 3.8, 22], [7.2, -15, 3.0, 17], [13, -13, 3.2, 13], [-13, 12, 3.2, 15], [12.5, 13, 3.4, 16]].forEach(function (b, i) {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(b[2], b[3], b[2]), new THREE.MeshLambertMaterial({ color: 0x0b1120 }));
      bldg.position.set(b[0], b[3] * 0.5 - 3, b[1]); gRoof.add(bldg);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(b[2] + 0.08, 0.18, b[2] + 0.08), new THREE.MeshBasicMaterial({ color: neonCols[i % 4] }));
      trim.position.set(b[0], b[3] - 3.1, b[1]); gRoof.add(trim);
    });
    [[-8.5, -11.5, 0x38bdf8], [8.5, -11.5, 0xec4899]].forEach(function (sb, idx) {
      const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(1.65, 16, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: sb[2], transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false })
      );
      beamCone.position.set(sb[0], 6.5, sb[1]);
      gRoof.add(beamCone);
      world.roofBeams.push({ m: beamCone, ph: idx * 2.2 });
    });
    gRoof.visible = false;
    scene.add(gRoof);

    // ARENA 4: STADIUM TAILGATE LOT
    const gTail = (world.arenaGroups.TAILGATE = new THREE.Group());
    const truckM = new THREE.MeshPhongMaterial({ color: 0x1d4ed8, shininess: 65 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.35, 1.7), truckM); cab.position.set(-4.3, 0.95, -4.4); gTail.add(cab);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 1.9), truckM); bed.position.set(-4.3, 0.64, -2.65); gTail.add(bed);
    [[-10, -14], [10, -14]].forEach(function (p) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 13, 8), new THREE.MeshLambertMaterial({ color: 0x475569 }));
      mast.position.set(p[0], 6.5, p[1]); gTail.add(mast);
      const bankMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      const bank = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 0.25), bankMat);
      bank.position.set(p[0], 13.0, p[1]); gTail.add(bank);
      world.tailgateStrobes.push(bankMat);
    });
    addCooler(gTail, 1.95, -0.3, -0.4, 0xf59e0b);
    addBackyardChair(gTail, -2.2, 0.9, 0.5, 0xdc2626);
    gTail.visible = false;
    scene.add(gTail);

    // 3D WIND PENNANT POLE
    const penGrp = (world.pennantGroup = new THREE.Group());
    penGrp.position.set(C.TABLE_HALF_W + 0.24, 0, -0.30);
    const pMast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.020, 1.52, 8), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
    pMast.position.y = 0.76; penGrp.add(pMast);
    const flagHolder = new THREE.Group();
    flagHolder.position.y = 1.48;
    const flagCloth = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 4), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    flagCloth.rotation.z = -Math.PI / 2;
    flagCloth.position.x = 0.24;
    flagHolder.add(flagCloth);
    world.pennantCloth = flagHolder;
    penGrp.add(flagHolder);
    penGrp.visible = false;
    scene.add(penGrp);

    // Overhead String Lights
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.055, 4.35, 8);
    [[-6.0, -2.4], [6.0, -2.4], [-6.0, 2.4], [6.0, 2.4]].forEach(function (p) {
      const pole = new THREE.Mesh(poleGeo, postMat);
      pole.position.set(p[0], 2.175, p[1]); scene.add(pole);
    });
    const wireMat = new THREE.LineBasicMaterial({ color: 0x1e293b });
    const bulbGeo = new THREE.SphereGeometry(0.052, 8, 8);
    world.bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const haloGeo = new THREE.SphereGeometry(0.115, 8, 8);
    world.haloMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.22 });

    [-2.4, 2.4].forEach(function (zPos) {
      const wirePts = [];
      for (let s = 0; s <= 24; s++) {
        const t = (s / 24) * 2 - 1;
        wirePts.push(new THREE.Vector3(t * 6.0, 4.25 - (1 - t * t) * 0.52, zPos));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wirePts), wireMat));
      for (let i = -4; i <= 4; i++) {
        const t = i / 4, x = i * 1.45, y = 4.25 - (1 - t * t) * 0.52;
        const b = new THREE.Mesh(bulbGeo, world.bulbMat); b.position.set(x, y - 0.065, zPos); scene.add(b);
        const h = new THREE.Mesh(haloGeo, world.haloMat); h.position.set(x, y - 0.065, zPos); scene.add(h);
      }
    });

    // Table + Heater Half-Table Neon Trims
    world.tableTopMat = new THREE.MeshPhongMaterial({ map: makeTableSkinTexture('BIRCH'), shininess: 46, specular: 0x3b2f20 });
    world.tableEdgeMat = new THREE.MeshLambertMaterial({ color: 0x9c6b3b });
    world.tableMesh = new THREE.Mesh(
      new THREE.BoxGeometry(C.TABLE_W, C.TABLE_THICK, C.TABLE_L),
      [world.tableEdgeMat, world.tableEdgeMat, world.tableTopMat, world.tableEdgeMat, world.tableEdgeMat, world.tableEdgeMat]
    );
    world.tableMesh.position.y = C.TABLE_Y - C.TABLE_THICK * 0.5;
    world.tableMesh.castShadow = true; world.tableMesh.receiveShadow = true;
    BD.addCelOutline(world.tableMesh, 1.022, 0x060a14);
    scene.add(world.tableMesh);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(C.TABLE_W - 0.08, 0.055, C.TABLE_L - 0.08), new THREE.MeshLambertMaterial({ color: 0x5c3a1e }));
    apron.position.y = C.TABLE_Y - C.TABLE_THICK - 0.026; apron.castShadow = true; scene.add(apron);

    world.heaterNearMat = new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0, side: THREE.DoubleSide });
    world.heaterNearMesh = new THREE.Mesh(new THREE.PlaneGeometry(C.TABLE_W + 0.09, C.TABLE_HALF_L + 0.05), world.heaterNearMat);
    world.heaterNearMesh.rotation.x = -Math.PI / 2;
    world.heaterNearMesh.position.set(0, C.TABLE_Y + 0.001, C.TABLE_HALF_L * 0.5);
    scene.add(world.heaterNearMesh);

    world.heaterFarMat = new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0, side: THREE.DoubleSide });
    world.heaterFarMesh = new THREE.Mesh(new THREE.PlaneGeometry(C.TABLE_W + 0.09, C.TABLE_HALF_L + 0.05), world.heaterFarMat);
    world.heaterFarMesh.rotation.x = -Math.PI / 2;
    world.heaterFarMesh.position.set(0, C.TABLE_Y + 0.001, -C.TABLE_HALF_L * 0.5);
    scene.add(world.heaterFarMesh);

    world.planeBorderMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const bRing = new THREE.Mesh(new THREE.PlaneGeometry(C.TABLE_W + 0.05, C.TABLE_L + 0.05), world.planeBorderMat);
    bRing.rotation.x = -Math.PI / 2; bRing.position.y = C.TABLE_Y - 0.002; scene.add(bRing);

    const legH = C.TABLE_Y - C.TABLE_THICK;
    const legGeo = new THREE.CylinderGeometry(0.022, 0.022, legH, 10);
    const legMat = new THREE.MeshPhongMaterial({ color: 0x334155, shininess: 50 });
    [[-0.48, -0.96], [0.48, -0.96], [-0.48, 0.96], [0.48, 0.96]].forEach(function (p) {
      const l = new THREE.Mesh(legGeo, legMat); l.position.set(p[0], legH * 0.5, p[1]); l.castShadow = true; scene.add(l);
    });
    [-0.96, 0.96].forEach(function (z) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.96, 8), legMat);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.28, z); scene.add(bar);
    });

    world.reticleMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0, side: THREE.DoubleSide });
    world.reticleMesh = new THREE.Mesh(new THREE.RingGeometry(0.078, 0.125, 28), world.reticleMat);
    world.reticleMesh.rotation.x = -Math.PI / 2; world.reticleMesh.position.y = C.TABLE_Y + 0.005; scene.add(world.reticleMesh);

    world.bandMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0, side: THREE.DoubleSide });
    world.bandMesh = new THREE.Mesh(new THREE.PlaneGeometry(C.TABLE_W - 0.08, 0.12), world.bandMat);
    world.bandMesh.rotation.x = -Math.PI / 2; world.bandMesh.position.y = C.TABLE_Y + 0.003; scene.add(world.bandMesh);

    // Dual-Wall Ribbed Solo Cups
    world.farOuterCupMat = BD.makeCelMat(0xdc2626, { side: THREE.FrontSide });
    world.nearOuterCupMat = BD.makeCelMat(0x2563eb, { side: THREE.FrontSide });
    const whiteInnerM = new THREE.MeshLambertMaterial({ color: 0xf8fafc, side: THREE.BackSide });
    const rimTorusM = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 50 });
    const beerM = new THREE.MeshPhongMaterial({ color: 0xd97706, emissive: 0x451a03, shininess: 90, transparent: true, opacity: 0.92 });

    CUPS.forEach(function (c) {
      const g = new THREE.Group();
      g.position.set(c.x, C.TABLE_Y, c.z);
      const outerM = c.side === 'NEAR' ? world.nearOuterCupMat : world.farOuterCupMat;

      const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(C.CUP_R_TOP, C.CUP_R_BOT, C.CUP_H, 22, 1, true), outerM);
      outerWall.position.y = C.CUP_H * 0.5; outerWall.castShadow = true; g.add(outerWall);
      const cupOutline = new THREE.Mesh(
        new THREE.CylinderGeometry(C.CUP_R_TOP + 0.0048, C.CUP_R_BOT + 0.0048, C.CUP_H + 0.004, 22, 1, false),
        new THREE.MeshBasicMaterial({ color: 0x060a14, side: THREE.BackSide, transparent: true, opacity: 0.90 })
      );
      cupOutline.position.y = C.CUP_H * 0.5;
      cupOutline.visible = !!state.arcadeFx;
      world.outlineMeshes.push(cupOutline);
      g.add(cupOutline);

      const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(C.CUP_R_TOP * 0.985, C.CUP_R_BOT * 0.985, C.CUP_H, 22, 1, true), whiteInnerM);
      innerWall.position.y = C.CUP_H * 0.5; g.add(innerWall);

      [0.36, 0.56, 0.74].forEach(function (frac) {
        const rr = C.CUP_R_BOT + (C.CUP_R_TOP - C.CUP_R_BOT) * frac;
        const ridge = new THREE.Mesh(new THREE.TorusGeometry(rr + 0.0012, 0.0022, 6, 22), outerM);
        ridge.rotation.x = Math.PI / 2; ridge.position.y = C.CUP_H * frac; g.add(ridge);
      });

      const lip = new THREE.Mesh(new THREE.TorusGeometry(C.CUP_R_TOP, 0.0042, 8, 24), rimTorusM);
      lip.rotation.x = Math.PI / 2; lip.position.y = C.CUP_H; g.add(lip);

      const liqY = C.CUP_H * 0.68;
      const liqR = (C.CUP_R_BOT + (C.CUP_R_TOP - C.CUP_R_BOT) * 0.68) * 0.96;
      const beer = new THREE.Mesh(new THREE.CylinderGeometry(liqR, C.CUP_R_BOT * 0.92, 0.012, 18), beerM);
      beer.position.y = liqY; g.add(beer);

      const foamMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const foam = new THREE.Mesh(new THREE.RingGeometry(liqR * 0.45, liqR * 0.98, 20), foamMat);
      foam.rotation.x = -Math.PI / 2; foam.position.y = liqY + 0.007; g.add(foam);

      c.beerMesh = beer;
      c.foamMesh = foam;
      c.baseLiqY = liqY;
      c.splashTimer = 0;
      c.group = g;
      scene.add(g);
    });

    world.skyDashMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.82 });
    for (let i = -4; i <= 4; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.016), world.skyDashMat);
      d.position.set(i * 0.2, C.SKY_Y, 0); scene.add(d);
    }
    world.skyTickMesh = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    world.skyTickMesh.visible = false; scene.add(world.skyTickMesh);

    world.dieMats = [1, 6, 2, 5, 3, 4].map(function (n) { return makeDieFaceMaterial(n, 'IVORY'); });
    world.dieMesh = new THREE.Mesh(new THREE.BoxGeometry(C.DIE_HALF * 2, C.DIE_HALF * 2, C.DIE_HALF * 2), world.dieMats);
    world.dieMesh.castShadow = true; world.dieMesh.receiveShadow = true;
    world.dieOutlineMesh = BD.addCelOutline(world.dieMesh, 1.11, 0x060a14);
    scene.add(world.dieMesh);

    world.shadowMat = new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    world.shadowMesh = new THREE.Mesh(new THREE.CircleGeometry(C.DIE_HALF * 1.42, 20), world.shadowMat);
    world.shadowMesh.rotation.x = -Math.PI / 2; scene.add(world.shadowMesh);

    // Classic fallback 1px line ribbon (shown only if Arcade FX is toggled off)
    world.ribbonGeo = new THREE.BufferGeometry();
    world.ribbonGeo.setAttribute('position', new THREE.BufferAttribute(world.ribbonBuf, 3));
    world.ribbonGeo.setDrawRange(0, 0);
    world.ribbonMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.82 });
    world.lineRibbonMesh = new THREE.Line(world.ribbonGeo, world.ribbonMat);
    world.lineRibbonMesh.visible = !state.arcadeFx;
    scene.add(world.lineRibbonMesh);

    // Thick Glowing 3D Arcade Comet Trail (Outer Glow Ribbon + Hot Inner Core Ribbon)
    function buildCometStrip(isCore) {
      const maxPts = C.MAX_RIBBON;
      const vCount = maxPts * 2;
      const posArr = new Float32Array(vCount * 3);
      const colArr = new Float32Array(vCount * 3);
      const indices = [];
      for (let i = 0; i < maxPts - 1; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      geo.setIndex(indices);
      geo.setDrawRange(0, 0);
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isCore ? 0.94 : 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = !!state.arcadeFx;
      scene.add(mesh);
      return { geo: geo, mat: mat, mesh: mesh };
    }
    const outerStrip = buildCometStrip(false);
    world.cometOuterGeo = outerStrip.geo;
    world.cometOuterMat = outerStrip.mat;
    world.cometOuterMesh = outerStrip.mesh;

    const coreStrip = buildCometStrip(true);
    world.cometCoreGeo = coreStrip.geo;
    world.cometCoreMat = coreStrip.mat;
    world.cometCoreMesh = coreStrip.mesh;

    world.kickRingMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    world.kickRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.145, 24), world.kickRingMat);
    world.kickRingMesh.rotation.x = -Math.PI / 2; world.kickRingMesh.visible = false; scene.add(world.kickRingMesh);

    const bootGrp = (world.kickBootGroup = new THREE.Group());
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.24), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    shoeUpper.position.set(0, 0.04, 0); bootGrp.add(shoeUpper);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.025, 0.25), new THREE.MeshLambertMaterial({ color: 0xf97316 }));
    shoeSole.position.set(0, 0.005, 0); bootGrp.add(shoeSole);
    bootGrp.visible = false; scene.add(bootGrp);

    // -------------------------------------------------------------------
    // SMOOTH SCULPTED CEL-SHADED 1ST-PERSON CATCH HAND (Rounded Palm, Capsule Fingers & Athletic Wristband)
    // -------------------------------------------------------------------
    const handGrp = (world.catchHandGroup = new THREE.Group());
    const cSkinMat = BD.makeCelMat(0xf4b183);
    const cGloveMat = BD.makeCelMat(0x1e293b);
    const cAccentMat = BD.makeCelMat(0x38bdf8);
    world.handGloveMats.push(cGloveMat);
    world.handAccentMats.push(cAccentMat);

    const forearm = makeSmoothCapsule(0.039, 0.043, 0.11, 16, cSkinMat, 1.07);
    forearm.position.set(0, -0.11, 0);
    handGrp.add(forearm);

    const sweatband = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.046, 0.042, 18), cGloveMat);
    BD.addCelOutline(sweatband, 1.07, 0x090d16);
    sweatband.position.set(0, -0.064, 0);
    handGrp.add(sweatband);

    const bandStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0465, 0.0465, 0.012, 18), cAccentMat);
    bandStripe.position.set(0, -0.064, 0);
    handGrp.add(bandStripe);

    // Sculpted rounded palm (ellipsoid sphere instead of flat Lego box!)
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 14), cSkinMat);
    palm.scale.set(0.95, 1.02, 0.42);
    BD.addCelOutline(palm, 1.07, 0x090d16);
    palm.position.set(0, 0.004, 0);
    handGrp.add(palm);

    const thumbGrp = new THREE.Group();
    thumbGrp.position.set(-0.052, -0.012, 0.010);
    thumbGrp.rotation.z = 0.52;
    const thumbCap = makeSmoothCapsule(0.013, 0.015, 0.052, 14, cSkinMat, 1.09);
    thumbCap.position.y = 0.026;
    thumbGrp.add(thumbCap);
    handGrp.add(thumbGrp);

    const fingersPivot = (world.catchHandFingers = new THREE.Group());
    fingersPivot.position.set(0, 0.052, 0);
    [[-0.038, 0.064, 0.08], [-0.013, 0.078, 0.02], [0.013, 0.075, -0.02], [0.037, 0.058, -0.08]].forEach(function (fd) {
      const fCap = makeSmoothCapsule(0.0105, 0.0125, fd[1], 14, cSkinMat, 1.10);
      fCap.position.set(fd[0], fd[1] * 0.5, 0);
      fCap.rotation.z = fd[2];
      fingersPivot.add(fCap);
    });
    handGrp.add(fingersPivot);
    handGrp.visible = false;
    scene.add(handGrp);

    // -------------------------------------------------------------------
    // SMOOTH CEL-SHADED ATHLETE DEFENDER (Lathe Torso, Rounded Capsule Limbs, Fluid Joint Rig — ZERO Headphones!)
    // -------------------------------------------------------------------
    const cpuGrp = (world.cpuDefGroup = new THREE.Group());
    cpuGrp.position.set(0, 0, -1.78);

    world.cpuDefRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38, side: THREE.DoubleSide });
    const cpuRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 32), world.cpuDefRingMat);
    cpuRing.rotation.x = -Math.PI / 2;
    cpuRing.position.y = 0.014;
    cpuGrp.add(cpuRing);

    const cpuBody = (world.cpuDefBody = new THREE.Group());

    const mSkin   = BD.makeCelMat(0xf4b183);
    const mTee    = BD.makeCelMat(0x2563eb);
    const mAccent = BD.makeCelMat(0x38bdf8);
    const mPants  = BD.makeCelMat(0x1e293b);
    const mShoe   = BD.makeCelMat(0xf8fafc);
    const mGlove  = BD.makeCelMat(0x1e293b);
    const mHair   = BD.makeCelMat(0x29180d);
    const mDark   = BD.makeCelMat(0x0f172a);
    const mCupRed = BD.makeCelMat(0xdc2626);

    const rig = (world.cpuRig = {
      mats: { tee: mTee, accent: mAccent, pants: mPants, shoe: mShoe, glove: mGlove, hair: mHair },
      hips: new THREE.Group(),
      spinePivot: new THREE.Group(),
      headPivot: new THREE.Group(),
      legL: new THREE.Group(),
      kneeL: new THREE.Group(),
      ankleL: new THREE.Group(),
      legR: new THREE.Group(),
      kneeR: new THREE.Group(),
      ankleR: new THREE.Group(),
      armLPivot: new THREE.Group(),
      elbowLPivot: new THREE.Group(),
      armRPivot: null,
      elbowRPivot: new THREE.Group(),
      headgearGroups: {},
      // Continuous smoothed animation state (eliminates robotic state snapping!)
      anim: {
        vx: 0, vz: 0, prevX: 0, prevZ: -1.78, initPos: false,
        speedBlend: 0, stride: 0, yaw: 0, bankZ: 0, diveBlend: 0, diveElapsed: 0, diveDir: 1, skidAcc: 0, skidMarked: false, standSounded: false, standFinished: false,
        reachBlend: 0, throwTimer: 0, windupBlend: 0, idleTime: 0
      }
    });

    rig.hips.position.set(0, 0.80, 0);
    cpuBody.add(rig.hips);

    // Smooth Lathe-turned Pelvis / Athletic Shorts Hip Block
    const hipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 14), mPants);
    hipMesh.scale.set(1.06, 0.68, 0.82);
    BD.addCelOutline(hipMesh, 1.055, 0x090d16);
    hipMesh.castShadow = true;
    rig.hips.add(hipMesh);

    // Smooth Tapered Capsule Legs + Sculpted Running Sneakers
    function buildSmoothLeg(hipX, hipPivot, kneePivot, anklePivot) {
      hipPivot.position.set(hipX, -0.03, 0);
      rig.hips.add(hipPivot);

      // Athletic shorts leg + exposed lower thigh
      const shortLeg = makeSmoothCapsule(0.076, 0.068, 0.19, 16, mPants, 1.06);
      shortLeg.position.y = -0.10;
      hipPivot.add(shortLeg);

      const lowerThigh = makeSmoothCapsule(0.060, 0.052, 0.16, 16, mSkin, 1.065);
      lowerThigh.position.y = -0.24;
      hipPivot.add(lowerThigh);

      kneePivot.position.set(0, -0.35, 0);
      hipPivot.add(kneePivot);

      // Tapered athletic calf + crew sock
      const calf = makeSmoothCapsule(0.051, 0.039, 0.24, 16, mSkin, 1.07);
      calf.position.y = -0.13;
      kneePivot.add(calf);

      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.041, 0.11, 16), mShoe);
      BD.addCelOutline(sock, 1.07, 0x090d16);
      sock.position.y = -0.28;
      kneePivot.add(sock);

      const sockStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.018, 16), mAccent);
      sockStripe.position.y = -0.245;
      kneePivot.add(sockStripe);

      anklePivot.position.set(0, -0.35, 0);
      kneePivot.add(anklePivot);

      // Rounded Sculpted Running Sneaker (Ellipsoid upper + arched rubber outsole)
      const shoeUpper = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), mShoe);
      shoeUpper.scale.set(0.76, 0.62, 1.55);
      shoeUpper.position.set(0, -0.015, 0.035);
      BD.addCelOutline(shoeUpper, 1.07, 0x090d16);
      shoeUpper.castShadow = true;
      anklePivot.add(shoeUpper);

      const shoeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.026, 0.12), mAccent);
      shoeAccent.position.set(0, -0.01, 0.02);
      anklePivot.add(shoeAccent);

      const shoeSole = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.22, 14), mDark);
      shoeSole.rotation.x = Math.PI / 2;
      shoeSole.scale.set(1.0, 1.0, 0.18);
      shoeSole.position.set(0, -0.046, 0.035);
      BD.addCelOutline(shoeSole, 1.06, 0x090d16);
      anklePivot.add(shoeSole);
    }

    buildSmoothLeg(-0.095, rig.legL, rig.kneeL, rig.ankleL);
    buildSmoothLeg( 0.095, rig.legR, rig.kneeR, rig.ankleR);

    // Smooth Lathe-Sculpted Athletic Torso (Natural Waist -> Chest -> Rounded Shoulders, ZERO blocky edges!)
    rig.spinePivot.position.set(0, 0.04, 0);
    rig.hips.add(rig.spinePivot);

    const torsoProfile = [
      new THREE.Vector2(0.01, 0.00),
      new THREE.Vector2(0.132, 0.03),
      new THREE.Vector2(0.126, 0.14),
      new THREE.Vector2(0.156, 0.30),
      new THREE.Vector2(0.174, 0.42),
      new THREE.Vector2(0.135, 0.48),
      new THREE.Vector2(0.062, 0.50)
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoProfile, 20);
    torsoGeo.scale(1.06, 1.0, 0.74); // Natural oval human ribcage cross-section!
    const chestMesh = new THREE.Mesh(torsoGeo, mTee);
    BD.addCelOutline(chestMesh, 1.05, 0x090d16);
    chestMesh.castShadow = true;
    rig.spinePivot.add(chestMesh);

    // Subtle athletic chest trim ring (smooth cylinder band, not a protruding rectangular brick!)
    const chestStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.152, 0.065, 20), mAccent);
    chestStripe.scale.set(1.07, 1.0, 0.75);
    chestStripe.position.y = 0.33;
    rig.spinePivot.add(chestStripe);

    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.014, 8, 18), mDark);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.scale.set(1.05, 0.85, 1.0);
    collarRing.position.y = 0.495;
    rig.spinePivot.add(collarRing);

    // Smooth Rounded Deltoid Sleeves + Tapered Capsule Arms (No blocky shoulder pads!)
    function buildSmoothArm(sideSign, shoulderPivot, elbowPivot, withSoloCup) {
      shoulderPivot.position.set(sideSign * 0.188, 0.435, 0);
      rig.spinePivot.add(shoulderPivot);

      // Rounded deltoid shoulder cap + smooth short sleeve
      const sleeveCap = makeSmoothCapsule(0.056, 0.050, 0.13, 16, mTee, 1.07);
      sleeveCap.position.y = -0.055;
      shoulderPivot.add(sleeveCap);

      const upperArm = makeSmoothCapsule(0.039, 0.035, 0.14, 14, mSkin, 1.07);
      upperArm.position.y = -0.165;
      shoulderPivot.add(upperArm);

      elbowPivot.position.set(0, -0.245, 0);
      shoulderPivot.add(elbowPivot);

      const foreArm = makeSmoothCapsule(0.034, 0.028, 0.20, 14, mSkin, 1.07);
      foreArm.position.y = -0.105;
      elbowPivot.add(foreArm);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.030, 14), mGlove);
      band.position.y = -0.19;
      elbowPivot.add(band);

      const handBall = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), mSkin);
      handBall.scale.set(0.88, 1.12, 0.65);
      BD.addCelOutline(handBall, 1.08, 0x090d16);
      handBall.position.set(0, -0.23, 0.008);
      elbowPivot.add(handBall);

      if (withSoloCup) {
        const heldCup = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.031, 0.105, 16), mCupRed);
        BD.addCelOutline(heldCup, 1.08, 0x090d16);
        heldCup.position.set(0.012, -0.235, 0.048);
        heldCup.rotation.x = 0.92;
        elbowPivot.add(heldCup);

        const cupLip = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0035, 6, 16), BD.makeCelMat(0xffffff));
        cupLip.position.set(0.012, -0.202, 0.090);
        cupLip.rotation.x = 0.92 + Math.PI / 2;
        elbowPivot.add(cupLip);
      }
    }

    buildSmoothArm(-1, rig.armLPivot, rig.elbowLPivot, true);
    const catchArmPivot = (world.cpuDefArm = rig.armRPivot = new THREE.Group());
    buildSmoothArm( 1, catchArmPivot, rig.elbowRPivot, false);

    // Smooth Stylized Sculpted Head + Crisp Cel Facial Features + High Forehead Hairline!
    rig.headPivot.position.set(0, 0.505, 0.005);
    rig.spinePivot.add(rig.headPivot);

    const neck = makeSmoothCapsule(0.044, 0.048, 0.07, 14, mSkin, 1.06);
    neck.position.y = 0.025;
    rig.headPivot.add(neck);

    const mFace = THREE.MeshToonMaterial
      ? new THREE.MeshToonMaterial({ map: makeStylizedFaceTexture(0xf4b183, 0x29180d), gradientMap: getJSRToonGradient() })
      : new THREE.MeshLambertMaterial({ map: makeStylizedFaceTexture(0xf4b183, 0x29180d) });
    rig.mats.face = mFace;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 24, 20), mFace);
    head.scale.set(0.94, 1.06, 0.97);
    // Rotate sphere by -PI/2 around Y so texture center (u=0.5) faces dead-ahead along +Z!
    head.rotation.y = -Math.PI * 0.5;
    BD.addCelOutline(head, 1.065, 0x090d16);
    head.position.y = 0.145;
    head.castShadow = true;
    rig.headPivot.add(head);

    // Sculpted 3D Nose Bridge & Rounded Ears (so face reads great from 3/4 angles too!)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.032, 8), mSkin);
    nose.position.set(0, 0.142, 0.118);
    nose.rotation.x = Math.PI * 0.44;
    rig.headPivot.add(nose);

    [-0.110, 0.110].forEach(function (earX) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mSkin);
      ear.scale.set(0.55, 1.15, 0.8);
      ear.position.set(earX, 0.144, -0.005);
      BD.addCelOutline(ear, 1.08, 0x090d16);
      rig.headPivot.add(ear);
    });

    // High-Forehead Sculpted Hair Crown (tilted BACK +0.34 rad so back of skull is covered while forehead, brows & eyes are 100% open!)
    const hairCrown = new THREE.Group();
    hairCrown.position.y = 0.156;
    const baseHair = new THREE.Mesh(new THREE.SphereGeometry(0.123, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.50), mHair);
    baseHair.scale.set(0.98, 1.04, 1.03);
    baseHair.rotation.x = -0.44; // Positive forehead lift (-X tilts cap toward -Z back of head!)
    BD.addCelOutline(baseHair, 1.06, 0x090d16);
    hairCrown.add(baseHair);

    // High swept quiff / crown tufts (all positioned high at y >= +0.085 so hairline stays well above eyebrows!)
    [[-0.042, 0.105, 0.048, 0.042], [0.004, 0.116, 0.056, 0.046], [0.046, 0.102, 0.044, 0.040],
     [-0.078, 0.072, -0.032, 0.044], [0.078, 0.072, -0.032, 0.044], [0, 0.052, -0.092, 0.052]].forEach(function (ht) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(ht[3], 12, 10), mHair);
      tuft.scale.set(1.08, 0.82, 1.20);
      tuft.position.set(ht[0], ht[1], ht[2]);
      BD.addCelOutline(tuft, 1.07, 0x090d16);
      hairCrown.add(tuft);
    });
    rig.headPivot.add(hairCrown);

    // Optional Clean Headgear Variants for Locker Outfits (ZERO Headphones!)
    const hgNone = (rig.headgearGroups.NONE = new THREE.Group());
    rig.headPivot.add(hgNone);

    // Variant 2: Clean Backward Snapback Cap
    const hgCap = (rig.headgearGroups.BACKWARD_CAP = new THREE.Group());
    hgCap.position.y = 0.152;
    const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.126, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mTee);
    BD.addCelOutline(capDome, 1.06, 0x090d16);
    capDome.position.y = 0.02;
    hgCap.add(capDome);
    const capBill = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.014, 16), mDark);
    capBill.scale.set(0.95, 1.0, 1.35);
    BD.addCelOutline(capBill, 1.08, 0x090d16);
    capBill.position.set(0, 0.022, -0.135);
    capBill.rotation.x = -0.12;
    hgCap.add(capBill);
    hgCap.visible = false;
    rig.headPivot.add(hgCap);

    // Variant 3: Clean Athletic Sun Visor + Sport Sunglasses
    const hgVisor = (rig.headgearGroups.SUN_VISOR = new THREE.Group());
    hgVisor.position.y = 0.150;
    const visorBand = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.124, 0.034, 20, 1, true), mTee);
    BD.addCelOutline(visorBand, 1.06, 0x090d16);
    visorBand.position.y = 0.042;
    hgVisor.add(visorBand);
    const visorBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.012, 16), mAccent);
    visorBrim.scale.set(1.05, 1.0, 1.15);
    visorBrim.position.set(0, 0.036, 0.105);
    visorBrim.rotation.x = 0.14;
    hgVisor.add(visorBrim);
    hgVisor.visible = false;
    rig.headPivot.add(hgVisor);

    // Variant 4: Sleek Athletic Headband + Clean Sport Shades (No Headphones!)
    const hgBand = (rig.headgearGroups.HEADBAND_SHADES = new THREE.Group());
    hgBand.position.y = 0.150;
    const sweatHead = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.124, 0.030, 20), mAccent);
    BD.addCelOutline(sweatHead, 1.06, 0x090d16);
    sweatHead.position.y = 0.042;
    hgBand.add(sweatHead);
    const sportGlass = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 10), mDark);
    sportGlass.scale.set(1.38, 0.36, 0.48);
    sportGlass.position.set(0, 0.002, 0.095);
    hgBand.add(sportGlass);
    hgBand.visible = false;
    rig.headPivot.add(hgBand);

    cpuGrp.add(cpuBody);
    cpuGrp.visible = false;
    scene.add(cpuGrp);

    world.humanStanceMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
    world.humanStanceRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.39, 28), world.humanStanceMat);
    world.humanStanceRing.rotation.x = -Math.PI / 2;
    world.humanStanceRing.position.set(0, 0.014, 1.78);
    world.humanStanceRing.visible = false;
    scene.add(world.humanStanceRing);

    // -------------------------------------------------------------------
    // SMOOTH SCULPTED 1ST-PERSON THROWER HAND (Rounded Palm, Capsule Fingers & Athletic Wristband — No Blocky Pad!)
    // -------------------------------------------------------------------
    const tHand = (world.throwHandGroup = new THREE.Group());
    const tSkinM = BD.makeCelMat(0xf4b183);
    const tGloveM = BD.makeCelMat(0x1e293b);
    const tAccentM = BD.makeCelMat(0x38bdf8);
    world.handGloveMats.push(tGloveM);
    world.handAccentMats.push(tAccentM);

    // Smooth rounded palm cushion
    const tPalm = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 14), tSkinM);
    tPalm.scale.set(0.96, 0.36, 1.04);
    BD.addCelOutline(tPalm, 1.07, 0x090d16);
    tHand.add(tPalm);

    const tWristArm = makeSmoothCapsule(0.036, 0.040, 0.09, 16, tSkinM, 1.07);
    tWristArm.rotation.x = Math.PI / 2;
    tWristArm.position.set(0, -0.008, 0.098);
    tHand.add(tWristArm);

    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.043, 0.036, 18), tGloveM);
    BD.addCelOutline(tBand, 1.07, 0x090d16);
    tBand.rotation.x = Math.PI / 2;
    tBand.position.set(0, -0.006, 0.068);
    tHand.add(tBand);

    const tBandLine = new THREE.Mesh(new THREE.CylinderGeometry(0.0435, 0.0435, 0.010, 18), tAccentM);
    tBandLine.rotation.x = Math.PI / 2;
    tBandLine.position.set(0, -0.006, 0.068);
    tHand.add(tBandLine);

    const tThumb = (world.throwHandThumb = makeSmoothCapsule(0.011, 0.013, 0.052, 14, tSkinM, 1.09));
    tThumb.rotation.x = Math.PI / 2;
    tThumb.rotation.z = 0.38;
    tThumb.position.set(-0.054, 0.006, -0.014);
    tHand.add(tThumb);

    const tFingers = (world.throwHandFingers = new THREE.Group());
    tFingers.position.set(0, 0.003, -0.048);
    [[-0.033, 0.056], [-0.011, 0.068], [0.011, 0.065], [0.033, 0.052]].forEach(function (fd) {
      const fm = makeSmoothCapsule(0.0095, 0.011, fd[1], 14, tSkinM, 1.10);
      fm.rotation.x = Math.PI / 2;
      fm.position.set(fd[0], 0, -fd[1] * 0.5);
      tFingers.add(fm);
    });
    tHand.add(tFingers);
    tHand.visible = false;
    scene.add(tHand);
  } catch (err) {}

  BD.applyArenaVisuals = function (arenaKey) {
    const ar = BD.ARENAS[arenaKey] || BD.ARENAS.BACKYARD;
    if (!world.scene) return;
    world.scene.background.setHex(ar.bgHex);
    world.scene.fog.color.setHex(ar.fogHex);
    if (world.hemiLight) {
      world.hemiLight.color.setHex(ar.hemiSky);
      world.hemiLight.groundColor.setHex(ar.hemiGround);
    }
    if (world.sunLight) {
      world.sunLight.color.setHex(ar.sunHex);
      world.sunLight.intensity = ar.sunInt;
    }
    if (world.skyDomeMat) {
      world.skyDomeMat.map = makeSkyDomeTexture(ar.id);
      world.skyDomeMat.needsUpdate = true;
    }
    if (world.lawnMat) {
      world.lawnMat.map = makeGroundTexture(ar.id);
      world.lawnMat.needsUpdate = true;
    }
    if (world.patioMat) {
      world.patioMat.map = makePatioTexture(ar.id);
      world.patioMat.needsUpdate = true;
    }
    if (world.bulbMat) world.bulbMat.color.setHex(ar.bulbHex);
    if (world.haloMat) { world.haloMat.color.setHex(ar.haloHex); world.haloMat.opacity = 0.22; }

    Object.keys(world.arenaGroups).forEach(function (k) {
      if (world.arenaGroups[k]) world.arenaGroups[k].visible = (k === ar.id);
    });
    if (world.pennantGroup) {
      world.pennantGroup.visible = ar.windMax > 0.01;
    }
  };

  BD.applyCosmetics = function () {
    if (!BD.locker || !world.tableTopMat) return;
    const eq = BD.locker.equipped;

    world.tableTopMat.map = makeTableSkinTexture(eq.table);
    world.tableTopMat.shininess = eq.table === 'NEON' ? 88 : (eq.table === 'WALNUT' ? 68 : 46);
    world.tableTopMat.needsUpdate = true;
    if (world.tableEdgeMat) {
      world.tableEdgeMat.color.setHex(eq.table === 'NEON' ? 0x0f172a : (eq.table === 'WALNUT' || eq.table === 'CREST' ? 0x452712 : 0x9c6b3b));
    }

    if (world.dieMesh) {
      world.dieMats = [1, 6, 2, 5, 3, 4].map(function (n) { return makeDieFaceMaterial(n, eq.die); });
      world.dieMesh.material = world.dieMats;
    }

    const cSkin = BD.CUP_SKINS[eq.cups] || BD.CUP_SKINS.CLASSIC;
    if (world.nearOuterCupMat) world.nearOuterCupMat.color.setHex(cSkin.nearHex);
    if (world.farOuterCupMat) world.farOuterCupMat.color.setHex(cSkin.farHex);

    // 4. Street Player Outfit (applies to 1st-Person Hands & Street Defender!)
    if (BD.OUTFIT_SKINS) {
      const oSkin = BD.OUTFIT_SKINS[eq.outfit] || BD.OUTFIT_SKINS.BEAT_STREET;
      world.handGloveMats.forEach(function (m) { m.color.setHex(oSkin.gloveHex); });
      world.handAccentMats.forEach(function (m) { m.color.setHex(oSkin.accentHex); });
      if (world.cpuRig) {
        const rm = world.cpuRig.mats;
        rm.tee.color.setHex(oSkin.teeHex);
        rm.accent.color.setHex(oSkin.accentHex);
        rm.pants.color.setHex(oSkin.pantsHex);
        rm.shoe.color.setHex(oSkin.shoeHex);
        rm.glove.color.setHex(oSkin.gloveHex);
        rm.hair.color.setHex(oSkin.hairHex);
        if (rm.face) { rm.face.map = makeStylizedFaceTexture(0xf4b183, oSkin.hairHex); rm.face.needsUpdate = true; }
        Object.keys(world.cpuRig.headgearGroups).forEach(function (hk) {
          world.cpuRig.headgearGroups[hk].visible = (hk === oSkin.headgear);
        });
      }
    }
  };

  function dampAngle(cur, target, lambda, dt) {
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * (1 - Math.exp(-lambda * dt));
  }

  function dampVal(cur, target, lambda, dt) {
    return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
  }

  BD.triggerOpponentThrowAnim = function () {
    if (world.cpuRig && world.cpuRig.anim) {
      world.cpuRig.anim.throwTimer = 0.46;
    }
  };

  BD.resetStreetDefenderPose = function (x, z) {
    const rig = world.cpuRig;
    if (!rig) return;
    const a = rig.anim;
    a.prevX = typeof x === 'number' ? x : 0;
    a.prevZ = typeof z === 'number' ? z : -1.78;
    a.vx = 0; a.vz = 0;
    a.speedBlend = 0;
    a.diveBlend = 0;
    a.diveElapsed = 0;
    a.skidAcc = 0;
    a.skidMarked = false;
    a.standSounded = false;
    a.standFinished = false;
    a.wantDive = false;
    a.reachBlend = 0;
    rig.hips.position.set(0, 0.80, 0);
    rig.hips.rotation.set(0, 0, 0);
    a.throwTimer = 0;
    a.windupBlend = 0;
    a.bankZ = 0;
    a.yaw = 0;
    a.initPos = true;
  };

  // Kept for any legacy callers in game.js; actual 60Hz smooth rig update runs every renderFrame!
  BD.animateStreetDefender = function (isMoving, stridePhase, isDiving, diveDir, isLiveDef) {
    const rig = world.cpuRig;
    if (!rig) return;
    if (isDiving && !rig.anim.wantDive && !rig.anim.standFinished) {
      rig.anim.diveElapsed = 0;
      rig.anim.skidAcc = 0;
      rig.anim.skidMarked = false;
      rig.anim.standSounded = false;
    }
    if (!isDiving) {
      rig.anim.standFinished = false;
    }
    rig.anim.wantDive = !!isDiving && !rig.anim.standFinished;
    rig.anim.diveDir = diveDir || 1;
    rig.anim.wantReach = !!isLiveDef;
  };

  BD.updateFluidDefenderRig = function (dt) {
    const rig = world.cpuRig;
    if (!rig || !world.cpuDefGroup || !world.cpuDefGroup.visible || !world.cpuDefBody) return;
    const a = rig.anim;
    const gx = world.cpuDefGroup.position.x;
    const gz = world.cpuDefGroup.position.z;
    const safeDt = Math.max(0.001, Math.min(0.05, dt));

    if (!a.initPos) {
      a.prevX = gx; a.prevZ = gz; a.initPos = true;
    }

    // 1. Measure true world velocity & smooth it with exponential damping (no binary start/stop!)
    const instVx = (gx - a.prevX) / safeDt;
    const instVz = (gz - a.prevZ) / safeDt;
    a.prevX = gx;
    a.prevZ = gz;
    a.vx = dampVal(a.vx, instVx, 14, safeDt);
    a.vz = dampVal(a.vz, instVz, 14, safeDt);

    const speed = Math.hypot(a.vx, a.vz);
    const normSpd = THREE.MathUtils.clamp(speed / 2.65, 0, 1.25);
    a.speedBlend = dampVal(a.speedBlend, Math.min(1, normSpd), 12, safeDt);
    a.idleTime += safeDt;

    // 2. Smooth Facing Yaw + Natural Corner-Turn Banking Lean!
    const die = BD.dieBody;
    const lookYaw = Math.atan2(die.x - gx, die.z - gz);
    const moveYaw = speed > 0.22 ? Math.atan2(a.vx, a.vz) : lookYaw;
    // Blend smoothly between looking at the die and facing the sprint path
    const targetYaw = speed > 0.55 ? moveYaw : lookYaw;
    const prevYaw = a.yaw;
    a.yaw = dampAngle(a.yaw, targetYaw, 11, safeDt);
    const yawRate = (a.yaw - prevYaw) / safeDt;
    world.cpuDefBody.rotation.y = a.yaw;

    // Smooth head counter-rotation so head tracks the flying die naturally even while sprinting down the sideline!
    let headRelYaw = lookYaw - a.yaw;
    while (headRelYaw > Math.PI) headRelYaw -= Math.PI * 2;
    while (headRelYaw < -Math.PI) headRelYaw += Math.PI * 2;
    headRelYaw = THREE.MathUtils.clamp(headRelYaw, -0.78, 0.78);
    rig.headPivot.rotation.y = dampVal(rig.headPivot.rotation.y, headRelYaw, 12, safeDt);

    const headPitch = THREE.MathUtils.clamp(-(die.y - 1.35) * 0.22, -0.52, 0.25);
    rig.headPivot.rotation.x = dampVal(rig.headPivot.rotation.x, headPitch, 10, safeDt);

    // 3. Airborne Dive Leap -> Grass-Skid Dust Trail -> Quick Athletic Push-Up & Stand-Up Recovery!
    const inDiveLifecycle = (state.phase === 'LIVE_DEFENSE' || state.phase === 'RESOLVING') && !!a.wantDive && !a.standFinished;
    let recP = 0;       // 0 = horizontal dive/skid, 0..1 = athletic push-up & pop-up recovery!
    let crouchBell = 0; // sin(recP * PI): peaks at 1.0 mid-recovery when planting hand & tucking knees underneath!

    if (inDiveLifecycle) {
      a.diveElapsed = (a.diveElapsed || 0) + safeDt;

      // Emit billowing grass-skid dust & flying turf blades during touchdown & slide (0.16s .. 0.62s)
      if (a.diveElapsed >= 0.16 && a.diveElapsed <= 0.62) {
        if (!a.skidMarked && a.diveElapsed >= 0.24) {
          a.skidMarked = true;
          if (BD.sfx && BD.sfx.turfSkid) BD.sfx.turfSkid();
          const slideYaw = speed > 0.15 ? Math.atan2(a.vx, a.vz) : a.yaw;
          BD.spawnTurfSkidStreak(gx, gz, slideYaw);
          BD.spawnTurfSkidTrail(gx, gz, a.vx, a.vz, 1.5);
        }
        a.skidAcc = (a.skidAcc || 0) + safeDt;
        if (a.skidAcc >= 0.042) {
          a.skidAcc = 0;
          BD.spawnTurfSkidTrail(gx, gz, a.vx, a.vz, 0.9);
        }
      }

      // Quick Athletic Stand-Up Recovery Window (0.64s .. 1.22s -> 0.58s crisp pop-up!)
      if (a.diveElapsed > 0.64) {
        recP = THREE.MathUtils.clamp((a.diveElapsed - 0.64) / 0.58, 0, 1);
        crouchBell = Math.sin(recP * Math.PI);
        if (!a.standSounded && recP >= 0.12) {
          a.standSounded = true;
          if (BD.sfx && BD.sfx.standUp) BD.sfx.standUp();
          // Small sneaker-plant dust puff as they push back onto their feet!
          BD.spawnTurfSkidTrail(gx, gz, 0, 0, 0.65);
        }
        if (recP >= 1.0) {
          a.standFinished = true;
          a.wantDive = false;
          if (BD.onCpuDiveRecovered) BD.onCpuDiveRecovered();
        }
      }
    } else {
      a.diveElapsed = 0;
    }

    // Smoothly ramp diveBlend down during recovery (1 -> 0 across recP)
    const targetDiveWeight = inDiveLifecycle ? (1 - recP * recP * (3 - 2 * recP)) : 0;
    a.diveBlend = dampVal(a.diveBlend, targetDiveWeight, 15, safeDt);
    a.reachBlend = dampVal(a.reachBlend, (state.phase === 'LIVE_DEFENSE' && !inDiveLifecycle) ? 1 : 0, 10, safeDt);

    a.stride += speed * safeDt * 3.55;
    const s = Math.sin(a.stride);
    const c = Math.cos(a.stride);
    const sb = a.speedBlend;
    const db = a.diveBlend;

    // Keep foot-origin cpuDefBody ABOVE ground (never negative!) and pivot around rig.hips
    world.cpuDefBody.position.y = 0;
    const runLeanZ = THREE.MathUtils.clamp(-yawRate * 0.08 * sb, -0.20, 0.20) + s * 0.04 * sb;
    world.cpuDefBody.rotation.z = dampVal(world.cpuDefBody.rotation.z, runLeanZ * (1 - db), 13, safeDt);

    const headTiltSign = a.diveDir || 1;
    const worldTiltX = gx + (-Math.cos(a.yaw)) * headTiltSign * 0.85;
    const worldTiltZ = gz + ( Math.sin(a.yaw)) * headTiltSign * 0.85;
    const safeDiveSign = (Math.abs(worldTiltX) < 0.78 && Math.abs(worldTiltZ) < 1.38) ? -headTiltSign : headTiltSign;

    // Parabolic airborne leap (0 -> 0.36s peaks +0.20m) + recovery pop-up hop (+0.04m energetic spring when hitting feet!)
    const jumpArc = (inDiveLifecycle && a.diveElapsed < 0.38) ? Math.sin((a.diveElapsed / 0.38) * Math.PI) * 0.20 : 0;
    const popHop = (recP > 0.52) ? Math.sin(((recP - 0.52) / 0.48) * Math.PI) * 0.042 : 0;
    const idleBob = Math.sin(a.idleTime * 2.8) * 0.016 * (1 - sb);
    const runBounce = Math.abs(c) * 0.068 * sb;
    const standHipsY = 0.80 + idleBob + runBounce + popHop;
    const diveHipsY = 0.46 + jumpArc;
    // Dip slightly through a compact knee-tuck crouch (-0.06m * crouchBell) before springing tall!
    const desiredHipsY = THREE.MathUtils.lerp(standHipsY, diveHipsY, db) - crouchBell * 0.055;
    rig.hips.position.y = dampVal(rig.hips.position.y, desiredHipsY, 17, safeDt);

    // Roll from horizontal layout (±1.15 rad) onto hands/knees and upright (0 rad)
    const targetDiveRollZ = safeDiveSign * 1.15 * db;
    a.bankZ = dampVal(a.bankZ, targetDiveRollZ, 15, safeDt);
    rig.hips.rotation.z = a.bankZ;
    rig.hips.rotation.x = THREE.MathUtils.lerp(0, 0.22, db) + crouchBell * 0.24;
    rig.hips.rotation.y = THREE.MathUtils.lerp(s * 0.14 * sb, 0, db);

    // Offense Wind-Up & High Sky-Toss Follow-Through
    const isOppShootingWait = (state.offense === 'FAR') && (state.phase === 'AI_WAIT' || state.phase === 'REMOTE_WAIT' || state.phase === 'READY_TOSS');
    a.windupBlend = dampVal(a.windupBlend, isOppShootingWait ? 1 : 0, 10, safeDt);
    if (a.throwTimer > 0) a.throwTimer = Math.max(0, a.throwTimer - safeDt);
    const throwProg = a.throwTimer > 0 ? (1 - a.throwTimer / 0.46) : 0;
    const throwArc = a.throwTimer > 0 ? Math.sin(throwProg * Math.PI) : 0;

    // Spine pitches forward (+0.38 rad * crouchBell) during the sprinter push-up recovery, then rises tall!
    const baseSpineX = 0.06 + sb * 0.22 + a.reachBlend * 0.08 - a.windupBlend * 0.10 - throwArc * 0.18;
    rig.spinePivot.rotation.x = THREE.MathUtils.lerp(baseSpineX, -0.14, db) + crouchBell * 0.40;
    rig.spinePivot.rotation.y = THREE.MathUtils.lerp(-s * 0.18 * sb - a.windupBlend * 0.22 + throwArc * 0.28 + Math.sin(a.idleTime * 1.5) * 0.04 * (1 - sb), 0, db);
    rig.spinePivot.rotation.z = THREE.MathUtils.lerp(-s * 0.04 * sb, -safeDiveSign * 0.12, db);

    // Legs: During recovery push-up (`crouchBell`), drive lead knee forward (-0.75 rad) & tuck calves (+0.85 rad) like an athlete popping off the turf!
    const swingL = s * 0.86 * sb - 0.06 * (1 - sb);
    const swingR = -s * 0.86 * sb + 0.05 * (1 - sb);
    const kneeBendL = (Math.max(0, -c) * 1.15 + 0.14) * sb + 0.14 * (1 - sb);
    const kneeBendR = (Math.max(0,  c) * 1.15 + 0.14) * sb + 0.12 * (1 - sb);
    const ankleFlexL = (-c * 0.32) * sb;
    const ankleFlexR = ( c * 0.32) * sb;

    rig.legL.rotation.x = THREE.MathUtils.lerp(swingL, 0.24, db) - crouchBell * 0.62;
    rig.kneeL.rotation.x = THREE.MathUtils.lerp(kneeBendL, 0.58, db) + crouchBell * 0.72;
    rig.ankleL.rotation.x = THREE.MathUtils.lerp(ankleFlexL, 0.28, db) - crouchBell * 0.22;

    rig.legR.rotation.x = THREE.MathUtils.lerp(swingR, -0.16, db) - crouchBell * 0.28;
    rig.kneeR.rotation.x = THREE.MathUtils.lerp(kneeBendR, 0.68, db) + crouchBell * 0.54;
    rig.ankleR.rotation.x = THREE.MathUtils.lerp(ankleFlexR, 0.28, db) - crouchBell * 0.18;

    // Right Arm: Extended overhead (-2.48 rad) during layout dive, then plants downward (-0.85 rad shoulder, -0.65 elbow) during crouchBell to push off the turf!
    let baseArmRX = THREE.MathUtils.lerp(-0.14 - s * 0.68 * sb, -1.12 - s * 0.35 * sb, a.reachBlend);
    let baseElbowRX = -0.26 - sb * 0.48 - a.reachBlend * 0.18;
    if (a.windupBlend > 0.02 || throwArc > 0.01) {
      const tossShoulder = THREE.MathUtils.lerp(-0.78, -2.35, throwArc);
      const tossElbow = THREE.MathUtils.lerp(-1.05, -0.12, throwArc);
      const tossWeight = Math.max(a.windupBlend, throwArc);
      baseArmRX = THREE.MathUtils.lerp(baseArmRX, tossShoulder, tossWeight);
      baseElbowRX = THREE.MathUtils.lerp(baseElbowRX, tossElbow, tossWeight);
    }
    const pushPlantShoulder = THREE.MathUtils.lerp(baseArmRX, -2.48, db) + crouchBell * 0.85;
    rig.armRPivot.rotation.x = pushPlantShoulder;
    rig.armRPivot.rotation.z = THREE.MathUtils.lerp(-0.10 - sb * 0.08, -safeDiveSign * 0.32, db);
    rig.elbowRPivot.rotation.x = THREE.MathUtils.lerp(baseElbowRX, -0.12, db) - crouchBell * 0.52;

    // Left Off-Arm keeps the Solo cup level and upright throughout both the dive and the stand-up!
    rig.armLPivot.rotation.x = THREE.MathUtils.lerp(-0.22 + s * 0.26 * sb, -1.28, db) - crouchBell * 0.25;
    rig.armLPivot.rotation.z = THREE.MathUtils.lerp(0.10, 0.35, db);
    rig.elbowLPivot.rotation.x = THREE.MathUtils.lerp(-0.94 + Math.cos(a.stride) * 0.06 * sb, -1.10, db);
  };

  BD.setDieOpacity = function (alpha) {
    if (!world.dieMats) return;
    for (let i = 0; i < world.dieMats.length; i++) {
      world.dieMats[i].opacity = alpha;
    }
    if (world.dieOutlineMesh && world.dieOutlineMesh.material) {
      world.dieOutlineMesh.material.opacity = alpha < 0.5 ? 0.05 : 0.90;
    }
  };

  BD.applyArcadeFx = function (enabled) {
    state.arcadeFx = !!enabled;
    world.outlineMeshes.forEach(function (m) {
      if (m) m.visible = state.arcadeFx;
    });
    if (world.renderer && THREE.ACESFilmicToneMapping) {
      world.renderer.toneMappingExposure = state.arcadeFx ? 1.15 : 1.06;
    }
    if (world.cometOuterMesh) world.cometOuterMesh.visible = state.arcadeFx;
    if (world.cometCoreMesh) world.cometCoreMesh.visible = state.arcadeFx;
    if (world.lineRibbonMesh) world.lineRibbonMesh.visible = !state.arcadeFx;
    const fxBtn = BD.el('btnFxHud');
    if (fxBtn) {
      fxBtn.textContent = state.arcadeFx ? '✨ TOON' : '🌿 MATTE';
      fxBtn.style.color = state.arcadeFx ? '#f472b6' : '#cbd5e1';
    }
    document.querySelectorAll('.fx-toggle-btn').forEach(function (b) {
      b.textContent = state.arcadeFx ? '✨ Toon FX: ON' : '🌿 Matte 3D';
      b.className = 'items-toggle-btn fx-toggle-btn ' + (state.arcadeFx ? 'items-on' : 'items-off');
    });
    if (BD.locker) BD.locker.save();
  };

  const _cCol = new THREE.Color(), _sideV = new THREE.Vector3(), _dirV = new THREE.Vector3(), _camDir = new THREE.Vector3();
  BD.setCometColor = function (hex) {
    world.cometHex = hex || 0xfbbf24;
  };
  BD.setCometOpacity = function (alpha) {
    world.cometOpacity = alpha;
    if (world.cometOuterMat) world.cometOuterMat.opacity = 0.64 * alpha;
    if (world.cometCoreMat) world.cometCoreMat.opacity = 0.94 * alpha;
  };
  BD.clearCometRibbon = function () {
    if (world.cometOuterGeo) world.cometOuterGeo.setDrawRange(0, 0);
    if (world.cometCoreGeo) world.cometCoreGeo.setDrawRange(0, 0);
  };

  BD.updateCometRibbon = function (ptsFlat) {
    const nPts = Math.floor(ptsFlat.length / 3);
    if (nPts < 2 || !world.cometOuterGeo || !world.cometCoreGeo || !world.camera) {
      BD.clearCometRibbon();
      return;
    }
    _cCol.setHex(world.cometHex || 0xfbbf24);
    const rBase = _cCol.r, gBase = _cCol.g, bBase = _cCol.b;
    const camPos = world.camera.position;

    function fillStrip(geo, maxHalfW, isCore) {
      const posAttr = geo.attributes.position;
      const colAttr = geo.attributes.color;
      const pArr = posAttr.array;
      const cArr = colAttr.array;
      const spinSwirl = (state.activeGrip === 'ROLL' || state.activeGrip === 'PINCH') ? 0.014 : 0.003;
      const tPhase = performance.now() * 0.018;

      for (let i = 0; i < nPts; i++) {
        const idx3 = i * 3;
        const px = ptsFlat[idx3], py = ptsFlat[idx3 + 1], pz = ptsFlat[idx3 + 2];
        const frac = i / Math.max(1, nPts - 1); // 0 = tail, 1 = die head

        if (i < nPts - 1) {
          _dirV.set(ptsFlat[idx3 + 3] - px, ptsFlat[idx3 + 4] - py, ptsFlat[idx3 + 5] - pz);
        } else {
          _dirV.set(px - ptsFlat[idx3 - 3], py - ptsFlat[idx3 - 2], pz - ptsFlat[idx3 - 1]);
        }
        if (_dirV.lengthSq() < 1e-7) _dirV.set(0, 0, -1); else _dirV.normalize();

        _camDir.set(camPos.x - px, camPos.y - py, camPos.z - pz).normalize();
        _sideV.crossVectors(_dirV, _camDir);
        if (_sideV.lengthSq() < 1e-6) _sideV.set(1, 0, 0); else _sideV.normalize();

        const taper = Math.pow(frac, 1.25);
        const hw = maxHalfW * taper;
        const swirl = Math.sin(tPhase + i * 0.7) * spinSwirl * (1 - frac * 0.5);
        const ox = _sideV.x * hw, oy = _sideV.y * hw + swirl, oz = _sideV.z * hw;

        const vL = i * 6, vR = vL + 3;
        pArr[vL]     = px - ox; pArr[vL + 1] = py - oy; pArr[vL + 2] = pz - oz;
        pArr[vR]     = px + ox; pArr[vR + 1] = py + oy; pArr[vR + 2] = pz + oz;

        const glow = Math.pow(frac, 1.45);
        const cr = isCore ? Math.min(1, (rBase * 0.45 + 0.55) * glow) : rBase * glow;
        const cg = isCore ? Math.min(1, (gBase * 0.45 + 0.55) * glow) : gBase * glow;
        const cb = isCore ? Math.min(1, (bBase * 0.45 + 0.55) * glow) : bBase * glow;
        cArr[vL] = cr; cArr[vL + 1] = cg; cArr[vL + 2] = cb;
        cArr[vR] = cr; cArr[vR + 1] = cg; cArr[vR + 2] = cb;
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      geo.setDrawRange(0, (nPts - 1) * 6);
    }

    fillStrip(world.cometOuterGeo, 0.039, false);
    fillStrip(world.cometCoreGeo, 0.016, true);
  };

  BD.triggerThrowFlick = function () {
    world.throwFlickTimer = 0.28;
  };

  let _puffGeo = null, _bladeGeo = null;
  function getArenaSkidPalette() {
    if (state.arena === 'BEACH') {
      return { dust: [0xfde68a, 0xd6b482, 0xfef3c7], blades: [0xfef08a, 0xeab308], streak: 0xb48a52, hasBlades: false };
    }
    if (state.arena === 'ROOFTOP') {
      return { dust: [0xcbd5e1, 0x94a3b8, 0xe2e8f0], blades: [0x38bdf8, 0xf472b6], streak: 0x38bdf8, hasBlades: false };
    }
    if (state.arena === 'TAILGATE') {
      return { dust: [0xcbd5e1, 0x94a3b8, 0xf8fafc], blades: [0xfacc15, 0x94a3b8], streak: 0x64748b, hasBlades: false };
    }
    // BACKYARD: earthy soil dust clouds + bright cel-shaded flying grass blades!
    return { dust: [0xd6c4ac, 0xb69368, 0xe7dccb], blades: [0x22c55e, 0x4ade80, 0x15803d], streak: 0x3f2e1d, hasBlades: true };
  }

  BD.spawnTurfSkidTrail = function (x, z, vx, vz, countScale) {
    if (!world.scene) return;
    if (!_puffGeo) _puffGeo = new THREE.DodecahedronGeometry(0.048, 0);
    if (!_bladeGeo) _bladeGeo = new THREE.BoxGeometry(0.013, 0.046, 0.005);

    const pal = getArenaSkidPalette();
    const mult = countScale || 1.0;
    const nPuffs = Math.max(2, Math.round(3 * mult));
    const backVx = -(vx || 0) * 0.28;
    const backVz = -(vz || 0) * 0.28;

    for (let i = 0; i < nPuffs; i++) {
      const col = pal.dust[i % pal.dust.length];
      const mat = BD.makeCelMat(col, { transparent: true, opacity: 0.82 });
      const m = new THREE.Mesh(_puffGeo, mat);
      const jx = (Math.random() - 0.5) * 0.24;
      const jz = (Math.random() - 0.5) * 0.24;
      m.position.set(x + jx, 0.042 + Math.random() * 0.045, z + jz);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const s0 = 0.55 + Math.random() * 0.45;
      m.scale.setScalar(s0);
      world.scene.add(m);
      world.skidPuffs.push({
        m: m,
        kind: 'PUFF',
        vx: backVx + (Math.random() - 0.5) * 0.85,
        vy: 0.42 + Math.random() * 0.55,
        vz: backVz + (Math.random() - 0.5) * 0.85,
        rx: (Math.random() - 0.5) * 4,
        ry: (Math.random() - 0.5) * 4,
        s0: s0,
        age: 0,
        dur: 0.48 + Math.random() * 0.24
      });
    }

    // Kick up tumbling grass blades (or turf grit sparks) behind the slide!
    const nBlades = Math.max(2, Math.round((pal.hasBlades ? 5 : 3) * mult));
    for (let b = 0; b < nBlades; b++) {
      const bCol = pal.blades[b % pal.blades.length];
      const bMat = new THREE.MeshBasicMaterial({ color: bCol, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
      const bm = new THREE.Mesh(_bladeGeo, bMat);
      bm.position.set(x + (Math.random() - 0.5) * 0.22, 0.05 + Math.random() * 0.05, z + (Math.random() - 0.5) * 0.22);
      bm.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      world.scene.add(bm);
      world.skidPuffs.push({
        m: bm,
        kind: 'BLADE',
        vx: backVx * 1.25 + (Math.random() - 0.5) * 1.45,
        vy: 1.15 + Math.random() * 1.45,
        vz: backVz * 1.25 + (Math.random() - 0.5) * 1.45,
        rx: (Math.random() - 0.5) * 16,
        ry: (Math.random() - 0.5) * 16,
        s0: 1.0,
        age: 0,
        dur: 0.45 + Math.random() * 0.22
      });
    }
  };

  BD.spawnTurfSkidStreak = function (x, z, yaw) {
    if (!world.scene) return;
    // Do not draw turf scuff inside the patio/table center if overlapping table footprint
    if (Math.abs(x) < C.TABLE_HALF_W + 0.15 && Math.abs(z) < C.TABLE_HALF_L + 0.15) return;
    const pal = getArenaSkidPalette();
    const sGrp = new THREE.Group();
    sGrp.position.set(x, 0.011, z);
    sGrp.rotation.y = yaw || 0;

    [-0.07, 0.06].forEach(function (ox, idx) {
      const len = idx === 0 ? 0.56 : 0.42;
      const mat = new THREE.MeshBasicMaterial({
        color: pal.streak,
        transparent: true,
        opacity: state.arena === 'ROOFTOP' ? 0.30 : 0.38,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.085, len), mat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(ox, 0, idx * 0.05);
      sGrp.add(strip);
    });
    world.scene.add(sGrp);
    world.turnDecals.push(sGrp);
  };

  BD.clearTurnDecals = function () {
    if (!world.scene) return;
    while (world.turnDecals.length > 0) {
      const d = world.turnDecals.pop();
      world.scene.remove(d);
      d.traverse(function (node) {
        if (node.material) node.material.dispose();
        if (node.geometry) node.geometry.dispose();
      });
    }
  };

  BD.spawnImpactShockwave = function (x, y, z, hex, decalType) {
    if (!world.scene) return;
    const mat = new THREE.MeshBasicMaterial({ color: hex || 0xfbbf24, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.085, 28), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.006, z);
    world.scene.add(ring);
    world.impactRings.push({ m: ring, life: 1.0 });

    if (state.arcadeFx && decalType && Math.abs(x) <= C.TABLE_HALF_W - 0.06 && Math.abs(z) <= C.TABLE_HALF_L - 0.06) {
      const dCol = decalType === 'FIRE' ? 0xff4500 : (decalType === 'ICE' ? 0x67e8f9 : 0xfef08a);
      const dMat = new THREE.MeshBasicMaterial({ color: dCol, transparent: true, opacity: decalType === 'SKID' ? 0.26 : 0.42, side: THREE.DoubleSide, depthWrite: false });
      const dMesh = new THREE.Mesh(new THREE.RingGeometry(0.015, decalType === 'SKID' ? 0.065 : 0.095, decalType === 'ICE' ? 6 : 20), dMat);
      dMesh.rotation.x = -Math.PI / 2;
      dMesh.position.set(x, C.TABLE_Y + 0.0045, z);
      world.scene.add(dMesh);
      world.turnDecals.push(dMesh);
    }
  };

  BD.spawnComicPop = function (x, y, z, text, fillCol, subText) {
    if (!state.arcadeFx) return;
    world.comicPops.push({
      x: x, y: y + 0.12, z: z,
      text: text,
      sub: subText || '',
      col: fillCol || '#fde047',
      tilt: (Math.random() - 0.5) * 0.26,
      age: 0,
      dur: 0.78
    });
    if (world.comicPops.length > 5) world.comicPops.shift();
  };

  const _popV = new THREE.Vector3();
  BD.drawArcade2DFX = function (ctx, dt) {
    if (!ctx || !state.arcadeFx) return;
    const w = window.innerWidth, h = window.innerHeight;

    // 1. Screen-Space Anime / Arcade Speed Lines during fast post-bounce kicks, Heater throws & Diving saves
    const dieSpd = BD.dieBody.active ? Math.hypot(BD.dieBody.vx, BD.dieBody.vy, BD.dieBody.vz) : 0;
    const onHeater = (state.offense === 'NEAR' && state.onFireNear) || (state.offense === 'FAR' && state.onFireFar);
    let lineAlpha = 0;
    if (state.phase === 'LIVE_DEFENSE' && dieSpd > 3.6) {
      lineAlpha = Math.min(0.42, (dieSpd - 3.6) * 0.09);
    }
    if (state.defDiveSave || (state.slowTimer > 0 && state.phase === 'LIVE_DEFENSE')) {
      lineAlpha = Math.max(lineAlpha, 0.34);
    } else if (onHeater && state.phase === 'IN_FLIGHT') {
      lineAlpha = Math.max(lineAlpha, 0.20);
    }

    if (lineAlpha > 0.02) {
      const cx = w * 0.5, cy = h * 0.46;
      const outerR = Math.hypot(cx, cy) * 1.06;
      const innerR = Math.min(w, h) * 0.38;
      const tTick = Math.floor(performance.now() / 45);
      ctx.save();
      ctx.strokeStyle = onHeater && state.phase === 'IN_FLIGHT'
        ? 'rgba(251, 146, 60, ' + lineAlpha.toFixed(3) + ')'
        : 'rgba(224, 242, 254, ' + lineAlpha.toFixed(3) + ')';
      ctx.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2 + ((tTick * 7 + i * 13) % 11) * 0.018;
        const rIn = innerR * (0.90 + ((i * 17 + tTick) % 5) * 0.05);
        ctx.lineWidth = 1.5 + (i % 3);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
        ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. World-Space Comic Action Pop-Ups ("CLANK!", "SKID!", "SPLASH! +3", "SNAG!")
    if (!world.camera) return;
    for (let i = world.comicPops.length - 1; i >= 0; i--) {
      const p = world.comicPops[i];
      p.age += dt;
      p.y += dt * 0.42;
      if (p.age >= p.dur) {
        world.comicPops.splice(i, 1);
        continue;
      }
      _popV.set(p.x, p.y, p.z).applyMatrix4(world.camera.matrixWorldInverse);
      if (_popV.z >= -0.08) continue;
      _popV.set(p.x, p.y, p.z).project(world.camera);
      const sx = (_popV.x * 0.5 + 0.5) * w;
      const sy = (-_popV.y * 0.5 + 0.5) * h;

      const tNorm = p.age / p.dur;
      // Elastic comic pop-in scale
      const sc = tNorm < 0.16
        ? (0.35 + (tNorm / 0.16) * 0.88)
        : (tNorm < 0.28 ? (1.23 - ((tNorm - 0.16) / 0.12) * 0.23) : 1.0);
      const alpha = tNorm > 0.70 ? Math.max(0, 1 - (tNorm - 0.70) / 0.30) : 1.0;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.tilt);
      ctx.scale(sc, sc);
      ctx.globalAlpha = alpha;

      // Comic starburst spikes behind text
      ctx.strokeStyle = '#060a14';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = p.col;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 14);
        ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 24);
        ctx.stroke();
      }

      ctx.font = 'italic 900 23px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6.5;
      ctx.strokeStyle = '#060a14';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.col;
      ctx.fillText(p.text, 0, 0);

      if (p.sub) {
        ctx.font = '900 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(p.sub, 0, 19);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(p.sub, 0, 19);
      }
      ctx.restore();
    }
  };

  BD.triggerCatchHand = function (x, y, z, mode) {
    if (!world.catchHandGroup) return;
    world.catchHandMode = mode || 'SNAG';
    world.catchHandTimer = mode === 'DIVE' ? 0.54 : 0.42;
    world.catchHandGroup.position.set(x, y, z);
    const yaw = z >= 0 ? 0 : Math.PI;
    const roll = (mode === 'DIVE' || mode === 'WHIFF') ? (x >= 0 ? -0.58 : 0.58) : 0;
    const pitch = mode === 'BOBBLE' ? -0.65 : ((mode === 'DIVE' || mode === 'WHIFF') ? 0.48 : 0.15);
    world.catchHandGroup.rotation.set(pitch, yaw, roll);
    if (world.catchHandFingers) world.catchHandFingers.rotation.x = 0.05;
    world.catchHandGroup.scale.setScalar(mode === 'MEGA' ? 1.45 : (mode === 'DIVE' ? 1.18 : 1.0));
    world.catchHandGroup.visible = true;
  };

  BD.triggerCupSplash = function (cup) {
    if (!cup) return;
    cup.splashTimer = 0.75;
    cup.wobble = 0.30;
    cup.phase = 0;
    BD.spawnBurst(cup.x, C.TABLE_Y + C.CUP_H + 0.02, cup.z, 0xf59e0b, 18);
    BD.spawnBurst(cup.x, C.TABLE_Y + C.CUP_H + 0.04, cup.z, 0xfef9c3, 14);
  };

  BD.triggerFifaVisual = function (x, y, z) {
    if (world.kickRingMesh) {
      world.kickRingMesh.position.set(x, Math.max(0.04, y - 0.02), z);
      world.kickRingMesh.visible = true;
      world.kickRingTimer = 0.36;
    }
    if (world.kickBootGroup) {
      world.kickBootGroup.position.set(x, Math.max(0.05, y - 0.05), z + (z >= 0 ? 0.08 : -0.08));
      world.kickBootGroup.rotation.set(z >= 0 ? 0.42 : -0.42, z >= 0 ? 0 : Math.PI, 0);
      world.kickBootGroup.visible = true;
    }
  };

  BD.spawnBurst = function (x, y, z, hex, cnt) {
    if (!world.scene) return;
    const geo = new THREE.SphereGeometry(0.015, 6, 6);
    for (let i = 0; i < cnt; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 }));
      m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * 1.65;
      world.particles.push({ m: m, vx: Math.cos(a) * s, vy: 1.25 + Math.random() * 2.2, vz: Math.sin(a) * s, life: 1 });
      world.scene.add(m);
    }
  };

  BD.updateSceneJuice = function (dt) {
    if (BD.updateFluidDefenderRig) BD.updateFluidDefenderRig(dt);
    if (world.catchHandTimer > 0 && world.catchHandGroup) {
      world.catchHandTimer -= dt;
      const prog = 1 - Math.max(0, world.catchHandTimer / 0.42);
      if (world.catchHandFingers) {
        if (world.catchHandMode === 'BOBBLE') {
          world.catchHandGroup.position.y += dt * 0.65;
          world.catchHandFingers.rotation.x = -0.35;
        } else if (world.catchHandMode === 'WHIFF') {
          world.catchHandGroup.position.y -= dt * 0.45;
          world.catchHandFingers.rotation.x = -Math.min(0.65, prog * 2.1);
        } else {
          if (world.catchHandMode === 'DIVE') world.catchHandGroup.position.y = Math.max(0.08, world.catchHandGroup.position.y - dt * 0.25);
          world.catchHandFingers.rotation.x = -Math.min(1.42, prog * 3.8);
        }
      }
      if (world.catchHandTimer <= 0) world.catchHandGroup.visible = false;
    }

    CUPS.forEach(function (c) {
      if (c.splashTimer > 0 && c.beerMesh && c.foamMesh) {
        c.splashTimer -= dt;
        const wave = Math.sin(c.splashTimer * 28) * 0.014 * (c.splashTimer / 0.75);
        c.beerMesh.position.y = c.baseLiqY + wave;
        c.foamMesh.position.y = c.baseLiqY + 0.007 + wave;
        const fScale = 1 + Math.sin((0.75 - c.splashTimer) * 9) * 0.16;
        c.foamMesh.scale.set(fScale, fScale, 1);
      } else if (c.foamMesh) {
        c.foamMesh.scale.set(1, 1, 1);
      }
    });

    if (world.pennantGroup && world.pennantGroup.visible && world.pennantCloth) {
      const w = state.windX || 0;
      const mag = Math.abs(w);
      if (mag < 0.05) {
        world.pennantCloth.rotation.y = Math.sin(performance.now() * 0.002) * 0.15;
        world.pennantCloth.rotation.z = -0.55;
      } else {
        const targetY = w >= 0 ? 0 : Math.PI;
        world.pennantCloth.rotation.y = targetY + Math.sin(performance.now() * 0.014) * (0.12 + mag * 0.08);
        world.pennantCloth.rotation.z = -Math.max(0.04, 0.35 - mag * 0.22);
      }
    }

    const tNow = performance.now() * 0.006;
    if (world.heaterNearMat) {
      world.heaterNearMat.opacity = state.onFireNear ? (0.18 + Math.sin(tNow) * 0.08) : 0;
    }
    if (world.heaterFarMat) {
      world.heaterFarMat.opacity = state.onFireFar ? (0.18 + Math.cos(tNow) * 0.08) : 0;
    }

    if (state.isOvertime && state.phase !== 'MENU' && state.phase !== 'GAMEOVER') {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.0055);
      if (world.bulbMat) world.bulbMat.color.setRGB(1.0, 0.35 + pulse * 0.55, 0.25);
      if (world.haloMat) {
        world.haloMat.color.setRGB(0.95, 0.18 + pulse * 0.35, 0.22);
        world.haloMat.opacity = 0.20 + pulse * 0.22;
      }
    }

    // Billowing Turf-Skid Dust Puffs & Tumbling Grass Blades
    for (let i = world.skidPuffs.length - 1; i >= 0; i--) {
      const sp = world.skidPuffs[i];
      sp.age += dt;
      if (sp.age >= sp.dur) {
        world.scene.remove(sp.m);
        if (sp.m.material) sp.m.material.dispose();
        world.skidPuffs.splice(i, 1);
        continue;
      }
      const pNorm = sp.age / sp.dur;
      if (sp.kind === 'PUFF') {
        // Billow upward, decelerate horizontally via air drag, expand 2.2x, and fade cleanly
        const drag = Math.exp(-dt * 5.2);
        sp.vx *= drag;
        sp.vz *= drag;
        sp.vy *= Math.exp(-dt * 2.4);
        sp.m.position.x += sp.vx * dt;
        sp.m.position.y += sp.vy * dt;
        sp.m.position.z += sp.vz * dt;
        sp.m.rotation.x += sp.rx * dt;
        sp.m.rotation.y += sp.ry * dt;
        sp.m.scale.setScalar(sp.s0 * (1 + pNorm * 1.65));
        sp.m.material.opacity = (1 - pNorm * pNorm) * 0.78;
      } else {
        // Tumbling grass blades / turf grit under gravity
        sp.vy += C.GRAVITY * 0.65 * dt;
        sp.m.position.x += sp.vx * dt;
        sp.m.position.y = Math.max(0.015, sp.m.position.y + sp.vy * dt);
        sp.m.position.z += sp.vz * dt;
        sp.m.rotation.x += sp.rx * dt;
        sp.m.rotation.y += sp.ry * dt;
        sp.m.material.opacity = (1 - pNorm) * 0.95;
      }
    }

    // Expanding 3D Table/Cup Impact Shockwaves
    for (let i = world.impactRings.length - 1; i >= 0; i--) {
      const ir = world.impactRings[i];
      ir.life -= dt * 3.1;
      if (ir.life <= 0) {
        world.scene.remove(ir.m);
        ir.m.material.dispose();
        ir.m.geometry.dispose();
        world.impactRings.splice(i, 1);
      } else {
        const sc = 1 + (1 - ir.life) * 3.6;
        ir.m.scale.set(sc, sc, 1);
        ir.m.material.opacity = ir.life * 0.88;
      }
    }

    // 1st-Person Stylized Thrower Grip Hand (Roll / Flat / Pinch pose + Release Flick!)
    if (world.throwHandGroup) {
      const isHumanOff = (state.mode === 'BOTH_SIDES') || (state.offense === 'NEAR');
      const showReady = state.arcadeFx && isHumanOff && state.phase === 'READY_TOSS' && !BD.dieBody.active;
      if (world.throwFlickTimer > 0) {
        world.throwFlickTimer -= dt;
        world.throwHandGroup.visible = state.arcadeFx;
        const p = 1 - Math.max(0, world.throwFlickTimer / 0.28);
        const dir = state.offense === 'NEAR' ? 1 : -1;
        world.throwHandGroup.rotation.x = dir * (0.65 * Math.sin(p * Math.PI));
        world.throwHandGroup.position.y += dt * 0.55;
        if (world.throwHandFingers) world.throwHandFingers.rotation.x = -0.35;
      } else if (showReady) {
        world.throwHandGroup.visible = true;
        const dir = state.offense === 'NEAR' ? 1 : -1;
        const chargePull = BD.hold.active ? BD.hold.power * 0.08 : 0;
        const aimShift = (BD.hold.active && BD.hold.locked)
          ? THREE.MathUtils.clamp((BD.hold.cx - BD.hold.ax) / (window.innerWidth * 0.36), -0.6, 0.6) * 0.12 * dir
          : 0;
        world.throwHandGroup.position.set(
          BD.dieBody.x + aimShift + dir * 0.03,
          BD.dieBody.y - 0.046 - chargePull * 0.35,
          BD.dieBody.z + dir * (0.06 + chargePull)
        );
        world.throwHandGroup.rotation.y = dir === 1 ? 0 : Math.PI;
        if (state.playerGrip === 'ROLL') {
          world.throwHandGroup.rotation.x = -0.25;
          world.throwHandGroup.rotation.z = -0.18;
          if (world.throwHandFingers) world.throwHandFingers.rotation.x = 0.72; // Curled fingers for topspin roll
          if (world.throwHandThumb) world.throwHandThumb.rotation.z = 0.35;
        } else if (state.playerGrip === 'PINCH') {
          world.throwHandGroup.rotation.x = 0.18;
          world.throwHandGroup.rotation.z = 0.28;
          if (world.throwHandFingers) world.throwHandFingers.rotation.x = 0.42; // Thumb+index backspin pinch
          if (world.throwHandThumb) world.throwHandThumb.rotation.z = 0.68;
        } else {
          world.throwHandGroup.rotation.x = -0.05;
          world.throwHandGroup.rotation.z = 0;
          if (world.throwHandFingers) world.throwHandFingers.rotation.x = 0.12; // Flat open sniper palm
          if (world.throwHandThumb) world.throwHandThumb.rotation.z = 0.15;
        }
      } else {
        world.throwHandGroup.visible = false;
      }
    }

    // Lively Arena Background Animations
    const sec = performance.now() * 0.001;
    if (state.arena === 'BACKYARD') {
      for (let i = 0; i < world.yardFireflies.length; i++) {
        const f = world.yardFireflies[i];
        f.m.position.x = f.bx + Math.sin(sec * 1.1 + f.ph) * 0.35;
        f.m.position.y = f.by + Math.cos(sec * 1.6 + f.ph) * 0.22;
      }
    } else if (state.arena === 'BEACH') {
      if (world.beachWaveMesh) {
        const wCycle = (Math.sin(sec * 1.35) + 1) * 0.5;
        world.beachWaveMesh.position.z = -8.6 + wCycle * 1.75;
        world.beachWaveMesh.material.opacity = 0.30 + (1 - Math.abs(wCycle - 0.5) * 2) * 0.52;
      }
      const windSway = (state.windX || 0) * 0.06;
      for (let i = 0; i < world.beachFronds.length; i++) {
        const fr = world.beachFronds[i];
        fr.m.rotation.x = fr.baseX + Math.sin(sec * 2.2 + fr.ph) * 0.07 + windSway;
      }
    } else if (state.arena === 'ROOFTOP') {
      for (let i = 0; i < world.roofBeams.length; i++) {
        const rb = world.roofBeams[i];
        rb.m.rotation.z = Math.sin(sec * 0.85 + rb.ph) * 0.42;
        rb.m.rotation.x = 0.18 + Math.cos(sec * 0.65 + rb.ph) * 0.16;
      }
    } else if (state.arena === 'TAILGATE') {
      for (let i = 0; i < world.tailgateStrobes.length; i++) {
        const flash = Math.sin(sec * 9.0 + i * 3.1) > 0.96 ? 1.0 : 0.86;
        world.tailgateStrobes[i].color.setScalar(flash);
      }
    }
  };

  if (BD.locker) BD.applyCosmetics();
})();
