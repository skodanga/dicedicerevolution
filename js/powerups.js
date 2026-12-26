(function () {
  'use strict';

  const BD = window.BD;
  const C = BD.CONST;
  const CUPS = BD.CUPS;
  const state = BD.state;
  const hold = BD.hold;
  const dieBody = BD.dieBody;
  const sfx = BD.sfx;
  const world = BD.world;
  const el = BD.el;

  // 5 Mario Kart-Style Beer Die Power-Ups (Max 1 held per player at any time)
  const ITEMS = (BD.ITEMS = {
    FIRE_DIE: {
      id: 'FIRE_DIE',
      role: 'OFF',
      icon: '🔥',
      name: 'FIRE DIE',
      short: 'CUP HIT = 3PT SINK!',
      color: '#f97316',
      hex: 0xff4d00,
      desc: 'Ignites your die! Hitting ANY part of an opponent cup sets it ablaze for an automatic 3-PT SINK!'
    },
    STICKY_TRAP: {
      id: 'STICKY_TRAP',
      role: 'DEF',
      icon: '🍯',
      name: 'STICKY TRAP',
      short: 'STOPS BOUNCE DEAD!',
      color: '#eab308',
      hex: 0xf59e0b,
      desc: 'Lays a sticky honey trap on your table half (tap table to aim). Any die hitting it glues dead with 0 bounce!'
    },
    CUP_MAGNET: {
      id: 'CUP_MAGNET',
      role: 'OFF',
      icon: '🧲',
      name: 'CUP MAGNET',
      short: 'HOMES TOWARD CUPS!',
      color: '#e879f9',
      hex: 0xe879f9,
      desc: 'Magnetizes your throw in flight, curving descending Sky tosses toward the nearest Solo cup!'
    },
    CHAOS_PEEL: {
      id: 'CHAOS_PEEL',
      role: 'OFF',
      icon: '🍌',
      name: 'CHAOS PEEL',
      short: 'ZIG-ZAG TRICK KICK!',
      color: '#facc15',
      hex: 0xfacc15,
      desc: 'Unleashes a slippery 1.45x corkscrew juke bounce that curves mid-air past the table edge!'
    },
    MEGA_GLOVE: {
      id: 'MEGA_GLOVE',
      role: 'DEF',
      icon: '🧤',
      name: 'MEGA GLOVE',
      short: '1.85x SNAG + SLOW-MO!',
      color: '#34d399',
      hex: 0x34d399,
      desc: 'Expands clean snag radius by 1.85x and triggers automatic Bullet-Time slow-mo past the table edge!'
    },
    LEAF_BLOWER: {
      id: 'LEAF_BLOWER',
      role: 'DEF',
      icon: '💨',
      name: 'LEAF BLOWER',
      short: 'MID-AIR GUST BLAST!',
      color: '#38bdf8',
      hex: 0x38bdf8,
      desc: 'Tap while an incoming toss is airborne to blast a gust upward & sideways—pushing cup shots or drop shots off-line!'
    },
    GHOST_DIE: {
      id: 'GHOST_DIE',
      role: 'OFF',
      icon: '👻',
      name: 'GHOST DIE',
      short: 'STEALTH CLOAK BOUNCE!',
      color: '#a78bfa',
      hex: 0xa78bfa,
      desc: 'Cloaks your die near-invisible right around table impact, forcing pure-reflex defense as it crosses the edge!'
    },
    ICE_COAT: {
      id: 'ICE_COAT',
      role: 'OFF',
      icon: '🧊',
      name: 'ICE COAT',
      short: 'FROZEN HOCKEY LASER!',
      color: '#67e8f9',
      hex: 0x22d3ee,
      desc: 'Freezes the target table half into zero-friction ice—turning your bounce into a blistering low hockey-puck laser!'
    }
  });

  const ITEM_KEYS = ['FIRE_DIE', 'STICKY_TRAP', 'CUP_MAGNET', 'CHAOS_PEEL', 'MEGA_GLOVE', 'LEAF_BLOWER', 'GHOST_DIE', 'ICE_COAT'];

  const pw = (BD.powerups = {
    slots: { NEAR: null, FAR: null },
    roulette: {
      NEAR: { active: false, timer: 0, tickAcc: 0, idx: 0, finalKey: null, source: 'GATE' },
      FAR:  { active: false, timer: 0, tickAcc: 0, idx: 0, finalKey: null, source: 'GATE' }
    },
    activeOffItem: null,
    activeDefItem: null,
    chaosPhase: 0,
    emberAcc: 0,
    megaSlowTriggered: false,

    // Mechanic #1: Mid-Air ? Item Gate on Offense (hovering above target half, drifting side-to-side)
    gate: {
      active: false,
      smashed: false,
      pendingClaim: false,
      claimedThisTurn: false,
      ownerSide: 'NEAR',
      x: 0,
      y: 1.88,
      z: -0.52,
      baseY: 1.88,
      ampX: 0.41,
      speed: 1.35,
      phase: 0,
      lockedOn: false,
      group: null,
      cubeMesh: null,
      shellMesh: null,
      ringMesh: null,
      beamMesh: null,
      beamMat: null,
      floorRingMesh: null,
      floorRingMat: null
    },

    // Sticky Honey Trap on Defending Half
    trap: {
      active: false,
      side: 'NEAR',
      x: 0,
      z: 0.72,
      radius: 0.40,
      phase: 0,
      group: null,
      puddleMesh: null,
      ringMesh: null
    },

    // Die 3D Auras & Burning Cup Flame Plume
    dieAuraGroup: null,
    fireCoreMesh: null,
    fireOuterMesh: null,
    magnetRing1: null,
    magnetRing2: null,
    chaosStarRing: null,
    cupFireGroup: null,
    cupFireTimer: 0,
    iceSheetMesh: null,
    iceSheetMat: null,
    blowerRingMesh: null,
    blowerRingMat: null,
    blowerTimer: 0,
    ghostCloakTimer: 0
  });

  // -----------------------------------------------------------------------
  // 1. PROCEDURAL 3D MESHES FOR MID-AIR ? GATE, STICKY TRAP, AURAS & FIRE
  // -----------------------------------------------------------------------
  function makeQuestionBlockTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');

    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0.0, '#ff4d6d');
    g.addColorStop(0.28, '#fbbf24');
    g.addColorStop(0.55, '#34d399');
    g.addColorStop(0.80, '#38bdf8');
    g.addColorStop(1.0, '#c084fc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 236, 236);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    [[28, 28], [228, 28], [28, 228], [228, 228]].forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 8, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.font = '900 168px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillText('?', 134, 142);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('?', 128, 136);

    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    return tex;
  }

  function makeStickyPuddleTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    const cx = 128, cy = 128;
    const rg = ctx.createRadialGradient(cx - 14, cy - 14, 10, cx, cy, 118);
    rg.addColorStop(0.0, 'rgba(254, 240, 138, 0.95)');
    rg.addColorStop(0.45, 'rgba(245, 158, 11, 0.90)');
    rg.addColorStop(0.85, 'rgba(180, 83, 9, 0.85)');
    rg.addColorStop(1.0, 'rgba(146, 64, 14, 0.0)');

    ctx.fillStyle = rg;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const ang = (i / 48) * Math.PI * 2;
      const wobble = 96 + Math.sin(ang * 5) * 11 + Math.cos(ang * 3) * 8;
      const px = cx + Math.cos(ang) * wobble;
      const py = cy + Math.sin(ang) * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    [[96, 88, 16, 9], [156, 104, 10, 6], [112, 158, 12, 7]].forEach(function (h) {
      ctx.beginPath();
      ctx.ellipse(h[0], h[1], h[2], h[3], -0.4, 0, Math.PI * 2);
      ctx.fill();
    });

    return new THREE.CanvasTexture(cv);
  }

  function init3DObjects() {
    if (!world || !world.scene) return;
    const scene = world.scene;

    // 1. Mid-Air Floating ? Item Gate + Vertical Table Alignment Guide
    const gGrp = (pw.gate.group = new THREE.Group());
    const qTex = makeQuestionBlockTexture();
    const cubeMat = new THREE.MeshPhongMaterial({
      map: qTex,
      emissive: 0x3b1d5e,
      emissiveIntensity: 0.48,
      shininess: 88
    });
    const cube = (pw.gate.cubeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.19), cubeMat));
    if (BD.addCelOutline) BD.addCelOutline(cube, 1.09, 0x060a14);
    gGrp.add(cube);

    const shellMat = new THREE.MeshPhongMaterial({
      color: 0x7dd3fc,
      emissive: 0xc084fc,
      emissiveIntensity: 0.34,
      shininess: 110,
      transparent: true,
      opacity: 0.32
    });
    const shell = (pw.gate.shellMesh = new THREE.Mesh(new THREE.SphereGeometry(0.185, 20, 16), shellMat));
    gGrp.add(shell);

    const orbitRing = (pw.gate.ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.225, 0.010, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
    ));
    gGrp.add(orbitRing);

    gGrp.visible = false;
    scene.add(gGrp);

    // Vertical laser guide & tabletop lane ring so 3D depth on a 2D screen is effortless
    pw.gate.beamMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.20 });
    const beam = (pw.gate.beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 1.0, 10), pw.gate.beamMat));
    beam.visible = false;
    scene.add(beam);

    pw.gate.floorRingMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const fRing = (pw.gate.floorRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.18, 28), pw.gate.floorRingMat));
    fRing.rotation.x = -Math.PI / 2;
    fRing.position.y = C.TABLE_Y + 0.006;
    fRing.visible = false;
    scene.add(fRing);

    // 2. Sticky Honey Trap Puddle on Defending Table Half
    const tGrp = (pw.trap.group = new THREE.Group());
    const puddleMat = new THREE.MeshPhongMaterial({
      map: makeStickyPuddleTexture(),
      transparent: true,
      opacity: 0.94,
      shininess: 95,
      depthWrite: false
    });
    const puddle = (pw.trap.puddleMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(pw.trap.radius * 2.15, pw.trap.radius * 2.15),
      puddleMat
    ));
    puddle.rotation.x = -Math.PI / 2;
    tGrp.add(puddle);

    const tRing = (pw.trap.ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(pw.trap.radius * 0.92, pw.trap.radius * 1.0, 36),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    ));
    tRing.rotation.x = -Math.PI / 2;
    tRing.position.y = 0.002;
    tGrp.add(tRing);

    tGrp.visible = false;
    scene.add(tGrp);

    // 3. Die Power-Up Auras (Fire, Magnet, Chaos)
    const auraGrp = (pw.dieAuraGroup = new THREE.Group());
    pw.fireCoreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(C.DIE_HALF * 1.48, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.65 })
    );
    pw.fireOuterMesh = new THREE.Mesh(
      new THREE.ConeGeometry(C.DIE_HALF * 1.75, C.DIE_HALF * 3.6, 12),
      new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.52 })
    );
    pw.fireOuterMesh.position.y = C.DIE_HALF * 0.5;
    auraGrp.add(pw.fireCoreMesh);
    auraGrp.add(pw.fireOuterMesh);

    const magMat = new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.85 });
    const magMat2 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    pw.magnetRing1 = new THREE.Mesh(new THREE.TorusGeometry(C.DIE_HALF * 1.85, 0.006, 6, 22), magMat);
    pw.magnetRing2 = new THREE.Mesh(new THREE.TorusGeometry(C.DIE_HALF * 1.85, 0.006, 6, 22), magMat2);
    pw.magnetRing2.rotation.x = Math.PI / 2;
    auraGrp.add(pw.magnetRing1);
    auraGrp.add(pw.magnetRing2);

    pw.chaosStarRing = new THREE.Mesh(
      new THREE.TorusGeometry(C.DIE_HALF * 1.9, 0.008, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 })
    );
    auraGrp.add(pw.chaosStarRing);

    auraGrp.visible = false;
    scene.add(auraGrp);

    // 4. Burning Solo Cup Roaring Flame Plume
    const cfGrp = (pw.cupFireGroup = new THREE.Group());
    const outerCone = new THREE.Mesh(
      new THREE.ConeGeometry(C.CUP_R_TOP * 1.25, 0.30, 14),
      new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.84 })
    );
    outerCone.position.y = 0.13;
    cfGrp.add(outerCone);

    const midCone = new THREE.Mesh(
      new THREE.ConeGeometry(C.CUP_R_TOP * 0.88, 0.24, 12),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 })
    );
    midCone.position.y = 0.10;
    cfGrp.add(midCone);

    const innerCone = new THREE.Mesh(
      new THREE.ConeGeometry(C.CUP_R_TOP * 0.48, 0.15, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.95 })
    );
    innerCone.position.y = 0.07;
    cfGrp.add(innerCone);

    const fireLight = new THREE.PointLight(0xff6b00, 1.3, 2.5);
    fireLight.position.y = 0.18;
    cfGrp.add(fireLight);

    cfGrp.visible = false;
    scene.add(cfGrp);

    pw.iceSheetMat = new THREE.MeshPhongMaterial({
      color: 0x67e8f9,
      emissive: 0x0891b2,
      emissiveIntensity: 0.35,
      shininess: 120,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide
    });
    pw.iceSheetMesh = new THREE.Mesh(new THREE.PlaneGeometry(C.TABLE_W - 0.04, C.TABLE_HALF_L - 0.03), pw.iceSheetMat);
    pw.iceSheetMesh.rotation.x = -Math.PI / 2;
    pw.iceSheetMesh.visible = false;
    scene.add(pw.iceSheetMesh);

    pw.blowerRingMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    pw.blowerRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.20, 24), pw.blowerRingMat);
    pw.blowerRingMesh.visible = false;
    scene.add(pw.blowerRingMesh);
  }

  init3DObjects();

  // -----------------------------------------------------------------------
  // 2. INVENTORY, HUD SYNC & WEIGHTED ITEM ROLLS (NORMAL vs CATCH-UP)
  // -----------------------------------------------------------------------
  function getHumanControlledSide() {
    if (state.mode === 'BOTH_SIDES') {
      if (state.phase === 'LIVE_DEFENSE' || state.phase === 'IN_FLIGHT') {
        return state.offense === 'NEAR' ? 'FAR' : 'NEAR';
      }
      return state.offense;
    }
    return 'NEAR';
  }

  function canUseItemNow(side, itemKey) {
    if (!state.itemsEnabled || state.mode === 'TUTORIAL' || !itemKey || !ITEMS[itemKey]) return false;
    if (state.phase === 'MENU' || state.phase === 'GAMEOVER' || state.phase === 'RESOLVING') return false;
    const item = ITEMS[itemKey];
    const isOff = state.offense === side;
    if (item.role === 'OFF') {
      return isOff && state.phase === 'READY_TOSS' && !pw.activeOffItem;
    }
    if (!isOff && !pw.activeDefItem) {
      if (itemKey === 'STICKY_TRAP') {
        return (state.phase === 'READY_TOSS' || state.phase === 'AI_WAIT' || state.phase === 'REMOTE_WAIT' ||
          (state.phase === 'IN_FLIGHT' && state.bounces === 0 && !state.hitCup));
      }
      if (itemKey === 'MEGA_GLOVE') {
        return (state.phase === 'READY_TOSS' || state.phase === 'AI_WAIT' || state.phase === 'REMOTE_WAIT' ||
          state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE');
      }
      if (itemKey === 'LEAF_BLOWER') {
        return (state.phase === 'IN_FLIGHT' && state.bounces === 0 && !state.hitCup);
      }
    }
    return false;
  }

  pw.syncUI = function () {
    const dock = el('itemDock');
    const p1B = el('p1ItemBadge');
    const p2B = el('p2ItemBadge');
    const tglList = document.querySelectorAll('.pwr-toggle-btn');

    tglList.forEach(function (b) {
      b.textContent = state.itemsEnabled ? '🍄 Items: ON' : '🎲 Items: OFF';
      b.className = 'items-toggle-btn pwr-toggle-btn ' + (state.itemsEnabled ? 'items-on' : 'items-off');
    });

    if (!state.itemsEnabled || state.mode === 'TUTORIAL' || state.phase === 'MENU') {
      if (dock) dock.classList.add('hidden');
      if (p1B) p1B.classList.add('hidden');
      if (p2B) p2B.classList.add('hidden');
      return;
    }

    if (dock) dock.classList.remove('hidden');

    if (p1B) {
      const k1 = pw.slots.NEAR;
      if (k1 && ITEMS[k1]) {
        p1B.textContent = ITEMS[k1].icon;
        p1B.classList.remove('hidden');
      } else if (pw.roulette.NEAR.active) {
        p1B.textContent = '🎲';
        p1B.classList.remove('hidden');
      } else {
        p1B.classList.add('hidden');
      }
    }
    if (p2B) {
      const k2 = pw.slots.FAR;
      if (k2 && ITEMS[k2]) {
        p2B.textContent = ITEMS[k2].icon;
        p2B.classList.remove('hidden');
      } else if (pw.roulette.FAR.active) {
        p2B.textContent = '🎲';
        p2B.classList.remove('hidden');
      } else {
        p2B.classList.add('hidden');
      }
    }

    const side = getHumanControlledSide();
    const r = pw.roulette[side];
    const held = pw.slots[side];
    const btn = el('btnItemSlot');
    const iconEl = el('itemSlotIcon');
    const nameEl = el('itemSlotName');
    const subEl = el('itemSlotSub');
    if (!btn || !iconEl || !nameEl || !subEl) return;

    const activeTurnKey = (state.offense === side) ? pw.activeOffItem : pw.activeDefItem;
    if (activeTurnKey && ITEMS[activeTurnKey] && !held && !r.active) {
      const actIt = ITEMS[activeTurnKey];
      btn.className = 'item-box active-now';
      btn.style.borderColor = actIt.color;
      iconEl.textContent = actIt.icon;
      nameEl.textContent = actIt.name;
      subEl.textContent = 'ACTIVE!';
      subEl.style.color = '#34d399';
      return;
    }

    if (r.active) {
      const cur = ITEMS[ITEM_KEYS[r.idx % ITEM_KEYS.length]];
      btn.className = 'item-box rolling';
      btn.style.borderColor = cur.color;
      iconEl.textContent = cur.icon;
      nameEl.textContent = r.source === 'CATCHUP' ? 'CATCH-UP!' : 'ROLLING...';
      subEl.textContent = cur.name;
      subEl.style.color = '#fde68a';
      return;
    }

    if (pw.gate.pendingClaim && pw.gate.ownerSide === side) {
      btn.className = 'item-box rolling';
      btn.style.borderColor = '#34d399';
      iconEl.textContent = '💥';
      nameEl.textContent = '? HIT!';
      subEl.textContent = 'LAND TABLE!';
      subEl.style.color = '#34d399';
      return;
    }

    if (!held || !ITEMS[held]) {
      btn.className = 'item-box empty';
      btn.style.borderColor = 'rgba(255,255,255,0.18)';
      iconEl.textContent = '?';
      nameEl.textContent = 'NO ITEM';
      subEl.textContent = 'AIM THRU ?';
      subEl.style.color = '#94a3b8';
      return;
    }

    const it = ITEMS[held];
    const ready = canUseItemNow(side, held);
    btn.className = 'item-box ' + (ready ? 'ready pulse-btn' : 'banked');
    btn.style.borderColor = it.color;
    iconEl.textContent = it.icon;
    nameEl.textContent = it.name;
    if (ready) {
      subEl.textContent = 'TAP TO USE!';
      subEl.style.color = '#34d399';
    } else {
      subEl.textContent = it.id === 'LEAF_BLOWER' ? 'TAP MID-AIR!' : (it.role === 'OFF' ? 'USE ON TOSS' : 'USE ON DEF');
      subEl.style.color = '#cbd5e1';
    }
  };

  function rollWeightedItem(side, isCatchUp) {
    // Catch-Up Crates favor immediate offensive comeback weapons!
    const myPts = side === 'NEAR' ? state.p1 : state.p2;
    const oppPts = side === 'NEAR' ? state.p2 : state.p1;
    const behind = isCatchUp || (oppPts - myPts >= 2);
    // Order: [FIRE_DIE, STICKY_TRAP, CUP_MAGNET, CHAOS_PEEL, MEGA_GLOVE, LEAF_BLOWER, GHOST_DIE, ICE_COAT]
    const weights = behind
      ? [0.24, 0.08, 0.18, 0.11, 0.08, 0.07, 0.11, 0.13]
      : [0.13, 0.14, 0.12, 0.12, 0.13, 0.12, 0.12, 0.12];
    let r = Math.random(), acc = 0;
    for (let i = 0; i < ITEM_KEYS.length; i++) {
      acc += weights[i];
      if (r <= acc) return ITEM_KEYS[i];
    }
    return ITEM_KEYS[0];
  }

  pw.startItemRoulette = function (side, forcedKey, sourceReason, fromRemote) {
    if (pw.slots[side] !== null || pw.roulette[side].active) return null;
    const isCatchUp = sourceReason === 'CATCHUP';
    const finalKey = (forcedKey && ITEMS[forcedKey]) ? forcedKey : rollWeightedItem(side, isCatchUp);
    const r = pw.roulette[side];
    r.active = true;
    r.timer = isCatchUp ? 0.85 : 0.96;
    r.tickAcc = 0;
    r.idx = Math.floor(Math.random() * ITEM_KEYS.length);
    r.finalKey = finalKey;
    r.source = sourceReason || 'GATE';

    if (sfx.itemBox && side === getHumanControlledSide()) sfx.itemBox();

    if (!fromRemote && state.mode === 'ONLINE' && side === 'NEAR') {
      BD.netSend({ type: 'ITEM_EARNED', reason: r.source, item: finalKey });
    }
    pw.syncUI();
    return finalKey;
  };

  // -----------------------------------------------------------------------
  // 3. MECHANIC #1 (MID-AIR ? GATE) & MECHANIC #5 (CATCH-UP CRATE)
  // -----------------------------------------------------------------------
  pw.hideGate = function () {
    pw.gate.active = false;
    if (pw.gate.group) pw.gate.group.visible = false;
    if (pw.gate.beamMesh) pw.gate.beamMesh.visible = false;
    if (pw.gate.floorRingMesh) pw.gate.floorRingMesh.visible = false;
    const tag = el('qBlockTag');
    if (tag) tag.classList.add('hidden');
  };

  pw.hideBubble = pw.hideGate; // Compatibility alias

  pw.qualifiesForCatchUp = function (side) {
    if (!state.itemsEnabled || state.mode === 'TUTORIAL') return null;
    if (pw.slots[side] !== null || pw.roulette[side].active) return null;
    const myPts = side === 'NEAR' ? state.p1 : state.p2;
    const oppPts = side === 'NEAR' ? state.p2 : state.p1;
    if (state.lastDunkedSide === side) return 'REVENGE CRATE (OPP CUP SCORE)!';
    if (oppPts - myPts >= 2) return 'DOWN BY ' + (oppPts - myPts) + ' • COMEBACK SPIN!';
    return null;
  };

  pw.setupTurnGatesAndCrates = function () {
    pw.hideGate();
    pw.gate.smashed = false;
    pw.gate.pendingClaim = false;
    pw.gate.claimedThisTurn = false;
    pw.gate.lockedOn = false;

    if (!state.itemsEnabled || state.mode === 'TUTORIAL') return;

    const offSide = state.offense;
    const dunkReason = pw.qualifiesForCatchUp(offSide);
    if (state.lastDunkedSide === offSide) state.lastDunkedSide = null;

    // 1. Check Mechanic #5: Catch-Up Crate for the player stepping up to throw!
    if (dunkReason) {
      if (state.mode === 'ONLINE' && offSide === 'FAR') {
        pw.syncUI();
        return;
      }
      pw.startItemRoulette(offSide, null, 'CATCHUP', false);
      if (offSide === getHumanControlledSide()) {
        BD.toast('🎁 CATCH-UP CRATE!', dunkReason, '#38bdf8', 1350);
      } else if (state.mode === 'VS_AI') {
        BD.toast('🎲 CPU CATCH-UP CRATE!', dunkReason, '#c084fc', 1150);
      }
      return;
    }

    // 2. Otherwise, if the offensive thrower has an empty item slot, spawn Mechanic #1: Drifting Mid-Air ? Gate!
    if (pw.slots[offSide] === null && !pw.roulette[offSide].active) {
      pw.spawnMidAirGate(offSide);
    }
  };

  pw.spawnMidAirGate = function (offSide, initialPhase) {
    pw.hideGate();
    const offDir = offSide === 'NEAR' ? 1 : -1;
    pw.gate.active = true;
    pw.gate.smashed = false;
    pw.gate.pendingClaim = false;
    pw.gate.claimedThisTurn = false;
    pw.gate.ownerSide = offSide;
    pw.gate.z = -offDir * 0.52;
    pw.gate.baseY = 1.88;
    pw.gate.y = 1.88;
    pw.gate.phase = (typeof initialPhase === 'number') ? initialPhase : ((state.turnId * 1.7) % (Math.PI * 2));
    pw.gate.x = Math.sin(pw.gate.phase) * pw.gate.ampX;

    if (pw.gate.group) {
      pw.gate.group.position.set(pw.gate.x, pw.gate.y, pw.gate.z);
      pw.gate.group.visible = true;
    }
    if (pw.gate.beamMesh) {
      const h = pw.gate.y - C.TABLE_Y;
      pw.gate.beamMesh.scale.set(1, h, 1);
      pw.gate.beamMesh.position.set(pw.gate.x, C.TABLE_Y + h * 0.5, pw.gate.z);
      pw.gate.beamMesh.visible = true;
    }
    if (pw.gate.floorRingMesh) {
      pw.gate.floorRingMesh.position.set(pw.gate.x, C.TABLE_Y + 0.006, pw.gate.z);
      pw.gate.floorRingMesh.visible = true;
    }
  };

  pw.shatterMidAirGate = function (fromRemote) {
    if (!pw.gate.active || pw.gate.smashed) return;
    const gx = pw.gate.x, gy = pw.gate.y, gz = pw.gate.z;
    const owner = pw.gate.ownerSide;
    pw.gate.smashed = true;
    pw.gate.pendingClaim = true;
    pw.hideGate();

    const rainbow = [0xff4d6d, 0xfbbf24, 0x34d399, 0x38bdf8, 0xc084fc];
    for (let i = 0; i < rainbow.length; i++) {
      BD.spawnBurst(gx, gy, gz, rainbow[i], 6);
    }
    if (sfx.itemBox) sfx.itemBox();

    if (!fromRemote && state.mode === 'ONLINE' && owner === 'NEAR') {
      BD.netSend({ type: 'GATE_SMASH' });
    }
    if (owner === getHumanControlledSide()) {
      BD.toast('💥 ? CRATE SMASHED!', 'LAND ON FAR TABLE TO CLAIM ITEM!', '#fde047', 1100);
    }
    pw.syncUI();
  };

  pw.confirmPendingGateClaim = function () {
    if (!pw.gate.pendingClaim || pw.gate.claimedThisTurn) return;
    const owner = pw.gate.ownerSide;
    if (!state.reachedSky || state.bouncedOwn) return;
    pw.gate.pendingClaim = false;
    pw.gate.claimedThisTurn = true;
    pw.hideGate();

    if (state.mode === 'ONLINE' && owner === 'FAR') {
      pw.syncUI();
      return;
    }
    pw.startItemRoulette(owner, null, 'GATE', false);
  };

  pw.cancelPendingGateClaim = function () {
    if (!pw.gate.pendingClaim) return;
    pw.gate.pendingClaim = false;
    pw.hideGate();
    pw.syncUI();
  };

  pw.getPredictedGateX = function (flightTimeToGate) {
    if (!pw.gate.active) return null;
    const futurePhase = pw.gate.phase + pw.gate.speed * (flightTimeToGate || 0.72);
    return Math.sin(futurePhase) * pw.gate.ampX;
  };

  const _gProj = new THREE.Vector3(), _gCam = new THREE.Vector3();
  pw.projectGate = function () {
    if (!pw.gate.active || !world.camera) return { onScr: false, x: -999, y: -999 };
    _gCam.set(pw.gate.x, pw.gate.y + 0.26, pw.gate.z).applyMatrix4(world.camera.matrixWorldInverse);
    if (_gCam.z >= -0.06) return { onScr: false, x: -999, y: -999 };
    _gProj.set(pw.gate.x, pw.gate.y + 0.26, pw.gate.z).project(world.camera);
    const sx = (_gProj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_gProj.y * 0.5 + 0.5) * window.innerHeight;
    const onScr = sx >= 14 && sx <= window.innerWidth - 14 && sy >= 14 && sy <= window.innerHeight - 14;
    return { onScr: onScr, x: sx, y: sy };
  };

  // -----------------------------------------------------------------------
  // 4. ACTIVATING POWER-UPS (PLAYER, AI & NETWORK SYNC)
  // -----------------------------------------------------------------------
  pw.activateItem = function (side, forcedKey, fromRemote, trapPos) {
    const key = forcedKey || pw.slots[side];
    if (!key || !ITEMS[key]) return false;
    if (!fromRemote && !canUseItemNow(side, key)) {
      const it = ITEMS[key];
      BD.toast(it.icon + ' ' + it.name, it.role === 'OFF' ? 'SAVE FOR YOUR NEXT THROW!' : 'USE WHEN DEFENDING!', it.color, 1050);
      return false;
    }

    pw.slots[side] = null;
    if (side === state.offense) pw.hideGate();
    const it = ITEMS[key];

    if (it.role === 'OFF') {
      pw.activeOffItem = key;
      pw.chaosPhase = 0;
      pw.ghostCloakTimer = 0;
      if (key === 'ICE_COAT' && pw.iceSheetMesh) {
        const tDir = side === 'NEAR' ? -1 : 1;
        pw.iceSheetMesh.position.set(0, C.TABLE_Y + 0.004, tDir * (C.TABLE_HALF_L * 0.5));
        pw.iceSheetMesh.visible = true;
      }
      if (world.ribbonMat) world.ribbonMat.color.setHex(it.hex);
      if (BD.setCometColor) BD.setCometColor(it.hex);
      if (sfx.powerActivate) sfx.powerActivate(key);
      const who = (side === 'FAR' && state.mode !== 'BOTH_SIDES') ? (state.mode === 'ONLINE' ? 'FRIEND: ' : 'CPU: ') : '';
      BD.toast(who + it.icon + ' ' + it.name + '!', it.short, it.color, 1350);
    } else {
      pw.activeDefItem = key;
      pw.megaSlowTriggered = false;
      if (sfx.powerActivate) sfx.powerActivate(key);
      if (key === 'STICKY_TRAP') {
        const defDir = side === 'NEAR' ? 1 : -1;
        pw.trap.active = true;
        pw.trap.side = side;
        pw.trap.x = (trapPos && typeof trapPos.x === 'number') ? trapPos.x : 0;
        pw.trap.z = (trapPos && typeof trapPos.z === 'number') ? trapPos.z : (defDir * 0.72);
        if (pw.trap.group) {
          pw.trap.group.position.set(pw.trap.x, C.TABLE_Y + 0.006, pw.trap.z);
          pw.trap.group.visible = true;
        }
        BD.spawnBurst(pw.trap.x, C.TABLE_Y + 0.04, pw.trap.z, 0xf59e0b, 14);
      } else if (key === 'MEGA_GLOVE' && state.phase === 'LIVE_DEFENSE' && !state.isOverTablePlane && !pw.megaSlowTriggered) {
        pw.megaSlowTriggered = true;
        state.timeScale = 0.38;
        state.slowTimer = 0.38;
        el('vignette').className = 'slowmo';
      } else if (key === 'LEAF_BLOWER') {
        const defDir = side === 'NEAR' ? 1 : -1;
        const pushX = (trapPos && typeof trapPos.gx === 'number') ? trapPos.gx : ((dieBody.x >= 0 ? 1 : -1) * 1.95);
        dieBody.vx += pushX;
        dieBody.vz += -defDir * 1.55;
        dieBody.vy += 1.05;
        if (pw.blowerRingMesh) {
          pw.blowerRingMesh.position.set(dieBody.x, dieBody.y, dieBody.z);
          pw.blowerRingMesh.lookAt(world.camera ? world.camera.position : new THREE.Vector3(0, 2, 3));
          pw.blowerRingMesh.visible = true;
          pw.blowerTimer = 0.38;
        }
        BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, 0x7dd3fc, 20);
        if (BD.haptic) BD.haptic(20);
      }
      const who = (side === 'FAR' && state.mode !== 'BOTH_SIDES') ? (state.mode === 'ONLINE' ? 'FRIEND: ' : 'CPU: ') : '';
      const sub = (key === 'STICKY_TRAP' && side === 'NEAR' && state.phase !== 'LIVE_DEFENSE')
        ? 'TAP YOUR TABLE HALF TO MOVE TRAP!'
        : it.short;
      BD.toast(who + it.icon + ' ' + it.name + '!', sub, it.color, 1450);
    }

    if (!fromRemote && state.mode === 'ONLINE') {
      BD.netSend({
        type: 'ITEM_USE',
        item: key,
        tx: pw.trap.x,
        tz: pw.trap.z,
        gx: (key === 'LEAF_BLOWER') ? ((dieBody.x >= 0 ? 1 : -1) * 1.95) : 0
      });
    }
    pw.syncUI();
    return true;
  };

  const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -C.TABLE_Y), _hitPt = new THREE.Vector3();
  pw.tryRepositionStickyTrap = function (clientX, clientY) {
    if (!pw.trap.active || !world.camera) return false;
    if (state.phase === 'LIVE_DEFENSE' || state.phase === 'RESOLVING' || state.bounces > 0 || state.hitCup) return false;
    const localControlsTrap = (state.mode === 'BOTH_SIDES')
      ? (pw.trap.side !== state.offense || state.phase !== 'READY_TOSS')
      : (pw.trap.side === 'NEAR');
    if (!localControlsTrap) return false;

    _ndc.x = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    _ndc.y = -(clientY / Math.max(1, window.innerHeight)) * 2 + 1;
    _ray.setFromCamera(_ndc, world.camera);
    if (!_ray.ray.intersectPlane(_plane, _hitPt)) return false;

    const defDir = pw.trap.side === 'NEAR' ? 1 : -1;
    if (Math.abs(_hitPt.x) <= C.TABLE_HALF_W + 0.12 && _hitPt.z * defDir >= 0.05 && _hitPt.z * defDir <= C.TABLE_HALF_L + 0.12) {
      pw.trap.x = THREE.MathUtils.clamp(_hitPt.x, -(C.TABLE_HALF_W - 0.18), C.TABLE_HALF_W - 0.18);
      pw.trap.z = defDir * THREE.MathUtils.clamp(Math.abs(_hitPt.z), 0.28, C.TABLE_HALF_L - 0.22);
      if (pw.trap.group) pw.trap.group.position.set(pw.trap.x, C.TABLE_Y + 0.006, pw.trap.z);
      sfx.tone(420, 560, 0.05, 'sine', 0.13, true, 0);
      if (state.mode === 'ONLINE' && pw.trap.side === 'NEAR') {
        BD.netSend({ type: 'STICKY_MOVE', tx: pw.trap.x, tz: pw.trap.z });
      }
      return true;
    }
    return false;
  };

  // -----------------------------------------------------------------------
  // 5. TURN RESET, PHYSICS FORCES, GATE COLLISION & PER-FRAME ANIMATION
  // -----------------------------------------------------------------------
  pw.resetMatch = function () {
    pw.slots.NEAR = null;
    pw.slots.FAR = null;
    pw.roulette.NEAR.active = false;
    pw.roulette.FAR.active = false;
    state.lastDunkedSide = null;
    pw.resetTurn();
    pw.syncUI();
  };

  pw.resetTurn = function () {
    pw.activeOffItem = null;
    pw.activeDefItem = null;
    pw.megaSlowTriggered = false;
    pw.chaosPhase = 0;
    pw.hideGate();
    pw.gate.smashed = false;
    pw.gate.pendingClaim = false;
    pw.gate.claimedThisTurn = false;
    pw.trap.active = false;
    if (pw.trap.group) pw.trap.group.visible = false;
    if (pw.iceSheetMesh) pw.iceSheetMesh.visible = false;
    if (pw.blowerRingMesh) pw.blowerRingMesh.visible = false;
    pw.blowerTimer = 0;
    pw.ghostCloakTimer = 0;
    if (BD.setDieOpacity) BD.setDieOpacity(1.0);
    if (pw.dieAuraGroup) pw.dieAuraGroup.visible = false;
    if (pw.cupFireGroup && pw.cupFireTimer <= 0) pw.cupFireGroup.visible = false;
    const lr = el('liveRing');
    if (lr) lr.style.transform = '';
    pw.syncUI();
  };

  pw.maybeAIUsePreTurnItem = function () {
    if (!state.itemsEnabled || state.mode !== 'VS_AI') return;
    const aiHeld = pw.slots.FAR;
    if (!aiHeld || !ITEMS[aiHeld]) return;
    const it = ITEMS[aiHeld];
    if (state.offense === 'FAR' && it.role === 'OFF') {
      pw.activateItem('FAR', aiHeld, true);
    } else if (state.offense === 'NEAR' && it.role === 'DEF' && aiHeld !== 'LEAF_BLOWER') {
      const tx = (Math.random() - 0.5) * 0.36;
      const tz = -(0.58 + Math.random() * 0.36);
      pw.activateItem('FAR', aiHeld, true, { x: tx, z: tz });
    }
  };

  pw.igniteCup = function (cup) {
    if (!pw.cupFireGroup || !cup) return;
    pw.cupFireGroup.position.set(cup.x, C.TABLE_Y + C.CUP_H, cup.z);
    pw.cupFireGroup.visible = true;
    pw.cupFireTimer = 1.65;
    BD.spawnBurst(cup.x, C.TABLE_Y + C.CUP_H + 0.05, cup.z, 0xff4500, 22);
    BD.spawnBurst(cup.x, C.TABLE_Y + C.CUP_H + 0.08, cup.z, 0xfef08a, 14);
  };

  pw.applySubstepForces = function (dtStep, tSide, tDir) {
    // 0. Check Mid-Air ? Item Gate 3D Smash (only before first bounce/cup hit)
    if (pw.gate.active && !pw.gate.smashed && state.bounces === 0 && !state.hitCup) {
      const dx = Math.abs(dieBody.x - pw.gate.x);
      const dz = Math.abs(dieBody.z - pw.gate.z);
      const dy = Math.abs(dieBody.y - pw.gate.y);
      if (dx <= 0.23 && dz <= 0.28 && dy <= 0.56) {
        const isRemoteThrow = (state.mode === 'ONLINE' && state.offense === 'FAR');
        pw.shatterMidAirGate(isRemoteThrow);
      }
    }

    // 1. CUP MAGNET
    if (pw.activeOffItem === 'CUP_MAGNET' && state.bounces === 0 && !state.hitCup && !state.bouncedOwn) {
      if (dieBody.vy < 1.15 && dieBody.z * tDir > 0.05 && dieBody.y > C.TABLE_Y + 0.03) {
        let bestCup = null, bestD = 999;
        for (let i = 0; i < CUPS.length; i++) {
          const c = CUPS[i];
          if (c.side !== tSide) continue;
          const d = Math.hypot(dieBody.x - c.x, dieBody.z - c.z);
          if (d < bestD) { bestD = d; bestCup = c; }
        }
        if (bestCup && bestD < 0.68 && bestD > 0.004) {
          const pull = (1 - bestD / 0.68) * 9.2;
          dieBody.vx += ((bestCup.x - dieBody.x) / bestD) * pull * dtStep;
          dieBody.vz += ((bestCup.z - dieBody.z) / bestD) * pull * dtStep;
        }
      }
    }

    // 2. CHAOS PEEL
    if (pw.activeOffItem === 'CHAOS_PEEL' && state.bounces >= 1 && state.phase === 'LIVE_DEFENSE') {
      pw.chaosPhase += dtStep * 21;
      dieBody.vx += Math.cos(pw.chaosPhase) * 9.4 * dtStep;
    }
  };

  pw.checkStickyTrapCatch = function (tSide) {
    if (!pw.trap.active || pw.trap.side !== tSide) return false;
    const d = Math.hypot(dieBody.x - pw.trap.x, dieBody.z - pw.trap.z);
    return d <= pw.trap.radius;
  };

  pw.update = function (dt) {
    // 1. Update Roulette Spinners (NEAR & FAR)
    ['NEAR', 'FAR'].forEach(function (side) {
      const r = pw.roulette[side];
      if (!r.active) return;
      r.timer -= dt;
      r.tickAcc += dt;
      const interval = r.timer > 0.30 ? 0.072 : 0.125;
      if (r.tickAcc >= interval) {
        r.tickAcc = 0;
        r.idx = (r.idx + 1) % ITEM_KEYS.length;
        if (side === getHumanControlledSide() && sfx.rouletteTick) sfx.rouletteTick(r.idx);
        pw.syncUI();
      }
      if (r.timer <= 0) {
        r.active = false;
        pw.slots[side] = r.finalKey;
        const it = ITEMS[r.finalKey];
        if (side === getHumanControlledSide()) {
          if (sfx.itemGet) sfx.itemGet();
          const prefix = r.source === 'CATCHUP' ? '🎁 CATCH-UP: ' : '🎁 GOT ';
          BD.toast(prefix + it.icon + ' ' + it.name + '!', it.short, it.color, 1350);
        } else if (state.mode === 'VS_AI' && side === 'FAR' && state.phase === 'AI_WAIT') {
          pw.maybeAIUsePreTurnItem();
        }
        pw.syncUI();
      }
    });

    // 2. Animate Floating Mid-Air ? Gate + Live Hold-Aim Lock-On Highlight
    if (pw.gate.active && pw.gate.group) {
      if (state.bounces > 0 || state.hitCup || state.phase === 'RESOLVING') {
        pw.hideGate();
      } else {
        pw.gate.phase += dt * pw.gate.speed;
        const mirrorX = (state.mode === 'ONLINE' && pw.gate.ownerSide === 'FAR') ? -1 : 1;
        pw.gate.x = mirrorX * Math.sin(pw.gate.phase) * pw.gate.ampX;
        pw.gate.y = pw.gate.baseY + Math.sin(pw.gate.phase * 2.1) * 0.05;
        pw.gate.group.position.set(pw.gate.x, pw.gate.y, pw.gate.z);

        if (pw.gate.cubeMesh) {
          pw.gate.cubeMesh.rotation.y += dt * 2.2;
          pw.gate.cubeMesh.rotation.x = Math.sin(pw.gate.phase * 0.9) * 0.28;
        }
        if (pw.gate.ringMesh) {
          pw.gate.ringMesh.rotation.z += dt * 2.8;
        }

        let locked = false;
        if (hold.active && state.phase === 'READY_TOSS' && pw.gate.ownerSide === state.offense) {
          const aim = hold.locked ? THREE.MathUtils.clamp((hold.cx - hold.ax) / (window.innerWidth * 0.36), -0.88, 0.88) : 0;
          const retX = aim * (C.TABLE_W * 0.54) * (state.offense === 'NEAR' ? 1 : -1);
          const predGateX = Math.sin(pw.gate.phase + pw.gate.speed * 0.65) * pw.gate.ampX * mirrorX;
          if (hold.power >= 0.30 && (Math.abs(retX * 0.82 - pw.gate.x) <= 0.21 || Math.abs(retX * 0.82 - predGateX) <= 0.21)) {
            locked = true;
          }
        }
        pw.gate.lockedOn = locked;

        const beamCol = locked ? 0x34d399 : 0xfde047;
        if (pw.gate.ringMesh) pw.gate.ringMesh.material.color.setHex(beamCol);
        if (pw.gate.beamMesh && pw.gate.beamMat) {
          const h = pw.gate.y - C.TABLE_Y;
          pw.gate.beamMesh.scale.set(1, h, 1);
          pw.gate.beamMesh.position.set(pw.gate.x, C.TABLE_Y + h * 0.5, pw.gate.z);
          pw.gate.beamMat.color.setHex(beamCol);
          pw.gate.beamMat.opacity = locked ? 0.42 : 0.18;
        }
        if (pw.gate.floorRingMesh && pw.gate.floorRingMat) {
          pw.gate.floorRingMesh.position.set(pw.gate.x, C.TABLE_Y + 0.006, pw.gate.z);
          pw.gate.floorRingMat.color.setHex(beamCol);
          pw.gate.floorRingMat.opacity = locked ? 0.88 : 0.50;
        }

        const tag = el('qBlockTag');
        const pill = el('qBlockPill');
        if (tag) {
          const showTag = (pw.gate.ownerSide === getHumanControlledSide()) && (state.phase === 'READY_TOSS' || state.phase === 'IN_FLIGHT');
          const p = pw.projectGate();
          if (showTag && p.onScr) {
            tag.classList.remove('hidden');
            tag.style.left = p.x + 'px';
            tag.style.top = p.y + 'px';
            if (pill) {
              pill.textContent = locked ? '🟢 LOCKED ON ? CRATE!' : '🎲 THROW THRU ?';
              pill.style.background = locked
                ? '#10b981'
                : 'linear-gradient(90deg, #ec4899, #f59e0b, #38bdf8)';
            }
          } else {
            tag.classList.add('hidden');
          }
        }
      }
    }

    // 3. Animate Sticky Honey Trap Puddle
    if (pw.trap.active && pw.trap.group) {
      pw.trap.phase += dt * 4.2;
      const pulse = 1 + Math.sin(pw.trap.phase) * 0.035;
      pw.trap.group.scale.set(pulse, 1, pulse);
      if (pw.trap.ringMesh) {
        pw.trap.ringMesh.material.opacity = 0.48 + Math.sin(pw.trap.phase * 1.5) * 0.25;
      }
    }

    // 4. Animate Active Offense Die 3D Aura & Fire Embers
    if (pw.dieAuraGroup) {
      const showAura = !!pw.activeOffItem && (state.phase === 'READY_TOSS' || state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE');
      pw.dieAuraGroup.visible = showAura;
      if (showAura) {
        pw.dieAuraGroup.position.set(dieBody.x, dieBody.y, dieBody.z);
        const isFire = pw.activeOffItem === 'FIRE_DIE';
        const isMag = pw.activeOffItem === 'CUP_MAGNET';
        const isChaos = pw.activeOffItem === 'CHAOS_PEEL';
        pw.fireCoreMesh.visible = isFire;
        pw.fireOuterMesh.visible = isFire;
        pw.magnetRing1.visible = isMag;
        pw.magnetRing2.visible = isMag;
        pw.chaosStarRing.visible = isChaos;

        if (isFire) {
          const flick = 0.9 + Math.random() * 0.32;
          pw.fireOuterMesh.scale.set(flick, 0.85 + Math.random() * 0.45, flick);
          pw.emberAcc += dt;
          if (pw.emberAcc > 0.045 && dieBody.active) {
            pw.emberAcc = 0;
            BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, Math.random() < 0.5 ? 0xff4500 : 0xfacc15, 2);
          }
        } else if (isMag) {
          pw.magnetRing1.rotation.y += dt * 7.5;
          pw.magnetRing2.rotation.z += dt * 6.5;
        } else if (isChaos) {
          pw.chaosStarRing.rotation.z += dt * 11.0;
          pw.chaosStarRing.rotation.x += dt * 6.0;
        }
      }
    }

    // 5. Animate Mega Glove expanded catch ring & Bullet-Time trigger when exiting plane
    if (pw.activeDefItem === 'MEGA_GLOVE' && state.phase === 'LIVE_DEFENSE') {
      const lr = el('liveRing');
      if (lr) lr.style.transform = 'scale(1.48)';
      if (!state.isOverTablePlane && !pw.megaSlowTriggered && state.isCatchable) {
        pw.megaSlowTriggered = true;
        state.timeScale = 0.38;
        state.slowTimer = 0.38;
        el('vignette').className = 'slowmo';
      }
    }

    if (pw.activeOffItem === 'GHOST_DIE' && dieBody.active && (state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE')) {
      const nearImpact = (state.bounces === 0 && dieBody.vy < 0 && dieBody.y < C.TABLE_Y + 0.95) || (state.bounces >= 1 && state.isOverTablePlane);
      if (nearImpact) pw.ghostCloakTimer = 0.22;
      if (pw.ghostCloakTimer > 0) {
        pw.ghostCloakTimer -= dt;
        if (BD.setDieOpacity) BD.setDieOpacity(0.09);
        if (world.ribbonMat) world.ribbonMat.opacity = 0.08;
        if (BD.setCometOpacity) BD.setCometOpacity(0.08);
      } else {
        if (BD.setDieOpacity) BD.setDieOpacity(1.0);
        if (world.ribbonMat) world.ribbonMat.opacity = 0.82;
        if (BD.setCometOpacity) BD.setCometOpacity(1.0);
      }
    } else if (world.ribbonMat && world.ribbonMat.opacity < 0.8) {
      world.ribbonMat.opacity = 0.82;
      if (BD.setDieOpacity) BD.setDieOpacity(1.0);
    }

    if (pw.blowerTimer > 0 && pw.blowerRingMesh) {
      pw.blowerTimer -= dt;
      const sc = 1 + (0.38 - pw.blowerTimer) * 6.5;
      pw.blowerRingMesh.scale.set(sc, sc, 1);
      pw.blowerRingMat.opacity = Math.max(0, pw.blowerTimer / 0.38);
      if (pw.blowerTimer <= 0) pw.blowerRingMesh.visible = false;
    }

    if (state.mode === 'VS_AI' && state.offense === 'NEAR' && pw.slots.FAR === 'LEAF_BLOWER' &&
        state.phase === 'IN_FLIGHT' && state.bounces === 0 && !state.hitCup && dieBody.vy < -0.4 && dieBody.z < -0.15) {
      pw.activateItem('FAR', 'LEAF_BLOWER', true);
    }

    // 6. Animate Burning Solo Cup Flame Plume
    if (pw.cupFireTimer > 0 && pw.cupFireGroup) {
      pw.cupFireTimer -= dt;
      const s = 0.88 + Math.random() * 0.28;
      pw.cupFireGroup.scale.set(s, 0.85 + Math.random() * 0.35, s);
      pw.cupFireGroup.rotation.y += dt * 8;
      if (pw.cupFireTimer <= 0) pw.cupFireGroup.visible = false;
    }
  };

  BD.on('btnItemSlot', 'click', function () {
    sfx.unlock();
    const side = getHumanControlledSide();
    if (pw.roulette[side].active) return;
    if (!pw.slots[side]) {
      BD.toast('EMPTY ITEM SLOT', 'THROW THRU MID-AIR ? CRATE (OR CATCH-UP WHEN DOWN 2+)!', '#94a3b8', 1300);
      return;
    }
    pw.activateItem(side, pw.slots[side], false);
  });

  document.querySelectorAll('.pwr-toggle-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      sfx.unlock();
      if (state.mode === 'ONLINE' && BD.net && BD.net.role === 'GUEST') {
        BD.toast('HOST CONTROLS ITEMS', state.itemsEnabled ? 'ARCADE ITEMS ON' : 'CLASSIC MODE', '#38bdf8', 1000);
        return;
      }
      state.itemsEnabled = !state.itemsEnabled;
      sfx.tone(state.itemsEnabled ? 520 : 360, state.itemsEnabled ? 780 : 260, 0.08, 'triangle', 0.16, true, 0);
      if (!state.itemsEnabled) pw.resetMatch();
      else pw.syncUI();
      if (state.mode === 'ONLINE' && BD.net && BD.net.role === 'HOST') {
        BD.netSend({ type: 'ITEMS_SYNC', enabled: state.itemsEnabled });
      }
    });
  });
})();
