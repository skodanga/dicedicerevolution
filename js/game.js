(function () {
  'use strict';

  const BD = window.BD;
  const C = BD.CONST;
  const DIFFS = BD.DIFFS;
  const GRIPS = BD.GRIPS;
  const CUPS = BD.CUPS;
  const LESSONS = BD.LESSONS;
  const state = BD.state;
  const tut = BD.tut;
  const dieBody = BD.dieBody;
  const hold = BD.hold;
  const input = BD.input;
  const gyro = BD.gyro;
  const net = BD.net;
  const sfx = BD.sfx;
  const world = BD.world;
  const el = BD.el;
  const on = BD.on;
  const later = BD.later;
  const clearTimers = BD.clearTimers;

  // =====================================================================
  // 1. UI HELPERS, DIFFICULTY SYNC & CAMERA CONTROLS
  // =====================================================================
  BD.hideModals = function () {
    ['startModal', 'onlineModal', 'rulesModal', 'gameOverModal', 'tutGradModal', 'lockerModal', 'optionsModal'].forEach(function (id) {
      const n = el(id);
      if (n) n.classList.add('hidden');
    });
  };

  let toastId = null;
  BD.toast = function (t, s, col, ms) {
    if (toastId) clearTimeout(toastId);
    el('calloutTitle').textContent = t;
    el('calloutTitle').style.color = col || '#fbbf24';
    el('calloutSub').textContent = s;
    el('callout').classList.remove('hidden');
    toastId = setTimeout(function () { el('callout').classList.add('hidden'); }, ms || 1650);
  };

  let lastPromptShown = true;
  function syncBottomHud() {
    const firstToss = (state.mode === 'TUTORIAL') || ((state.playerTossesTaken || 0) === 0);
    const isOffReady = (state.phase === 'READY_TOSS') && (state.mode === 'BOTH_SIDES' || state.offense === 'NEAR');

    // 1. Toss Type / Grip Dock vs Compact Grip Pill
    const gDock = el('gripDock');
    const gMini = el('btnGripMini');
    const gLbl = el('gripMiniLabel');
    const curG = GRIPS[state.playerGrip] || GRIPS.FLAT;
    if (gLbl) {
      gLbl.textContent = curG.badge;
      gLbl.style.color = curG.css;
    }
    if (gMini) gMini.style.borderColor = curG.css;

    if (!isOffReady) {
      if (gDock) gDock.classList.add('hidden');
      if (gMini) gMini.classList.add('hidden');
    } else if (firstToss || state.gripExpanded) {
      if (gDock) gDock.classList.remove('hidden');
      if (gMini) gMini.classList.add('hidden');
    } else {
      if (gDock) gDock.classList.add('hidden');
      if (gMini) gMini.classList.remove('hidden');
    }

    // 2. Instructions Card vs Compact '?' Pill
    const pBox = el('promptBox');
    const hMini = el('btnHelpMini');
    const closeHint = el('promptCloseHint');
    if (closeHint) closeHint.classList.toggle('hidden', firstToss);

    if (!lastPromptShown || state.phase === 'MENU' || state.phase === 'GAMEOVER') {
      if (pBox) pBox.classList.add('hidden');
      if (hMini) hMini.classList.add('hidden');
    } else if (firstToss || state.helpExpanded) {
      if (pBox) pBox.classList.remove('hidden');
      if (hMini) hMini.classList.add('hidden');
    } else {
      if (pBox) pBox.classList.add('hidden');
      if (hMini) hMini.classList.remove('hidden');
    }
  }

  BD.promptTxt = function (m, s, show) {
    lastPromptShown = !!show;
    if (m && el('promptMain')) el('promptMain').textContent = m;
    if (typeof s === 'string' && el('promptSub')) el('promptSub').textContent = s;
    syncBottomHud();
  };

  BD.applyDiff = function (key, silent) {
    if (!DIFFS[key]) return;
    state.diff = key;
    state.savedDiff = key;
    const d = DIFFS[key];
    const btn = el('btnDiff');
    if (btn) {
      btn.textContent = d.badge;
      btn.style.color = d.css;
    }
    document.querySelectorAll('.dbtn').forEach(function (b) {
      const k = b.getAttribute('data-diff');
      b.className = 'dbtn' + (k === key ? ' ' + d.cls : '');
    });
    if (!silent && state.mode === 'ONLINE' && net.role === 'HOST') {
      BD.netSend({ type: 'DIFF_SYNC', diff: key });
    }
  };

  const _rq0 = new THREE.Quaternion(), _rq1 = new THREE.Quaternion();
  const replay = {
    history: [],
    playing: false,
    startIdx: 0,
    apexIdx: 0,
    peakY: 2.65,
    cursor: 0,
    idx: 0,
    holdTimer: 0,
    holdDur: 1.70,
    splashed: false,
    elapsed: 0,
    axisX: 0,
    axisZ: -1,
    isBlaze: false,
    cup: null,
    onDone: null
  };

  function recordReplayFrame() {
    if (!dieBody.active || replay.playing) return;
    replay.history.push({
      x: dieBody.x, y: dieBody.y, z: dieBody.z,
      qx: dieBody.qx, qy: dieBody.qy, qz: dieBody.qz, qw: dieBody.qw
    });
    // 420 frames at 120Hz = 3.5 full sim-seconds (captures 100% of throw from hand launch -> apex -> cup!)
    if (replay.history.length > 420) replay.history.shift();
  }

  function startSinkReplay(cup, isBlaze, doneCb) {
    if (state.mode === 'TUTORIAL' || replay.history.length < 24) {
      doneCb();
      return;
    }
    // Append smooth rim-entry & inner-cup settle frames so the final drop into the liquid is seamless
    const lastRec = replay.history[replay.history.length - 1];
    replay.history.push({
      x: (lastRec.x + cup.x) * 0.5,
      y: C.TABLE_Y + C.CUP_H * 0.92,
      z: (lastRec.z + cup.z) * 0.5,
      qx: dieBody.qx, qy: dieBody.qy, qz: dieBody.qz, qw: dieBody.qw
    });
    replay.history.push({
      x: cup.x,
      y: C.TABLE_Y + C.CUP_H * 0.64,
      z: cup.z,
      qx: dieBody.qx, qy: dieBody.qy, qz: dieBody.qz, qw: dieBody.qw
    });

    // Start from the very beginning of the throw (climb -> apex -> descent -> rim drop!)
    replay.playing = true;
    state.replayActive = true;
    replay.cup = cup;
    replay.isBlaze = !!isBlaze;
    replay.startIdx = 0;
    replay.cursor = 0;
    replay.idx = 0;
    replay.holdDur = 1.70;
    replay.holdTimer = 1.70;
    replay.splashed = false;
    replay.elapsed = 0;
    replay.onDone = doneCb;

    // Locate exact highest point (apex) of the recorded flight
    let bestY = -99, bestI = Math.floor(replay.history.length * 0.45);
    for (let i = 0; i < replay.history.length; i++) {
      if (replay.history[i].y > bestY) {
        bestY = replay.history[i].y;
        bestI = i;
      }
    }
    replay.apexIdx = bestI;
    replay.peakY = Math.max(state.maxY || 2.65, bestY);

    // Compute steady horizontal flight axis from launch -> Solo cup so camera never whips or wobbles
    const f0 = replay.history[0];
    let ax = cup.x - f0.x;
    let az = cup.z - f0.z;
    const aLen = Math.hypot(ax, az) || 1;
    replay.axisX = ax / aLen;
    replay.axisZ = az / aLen;

    world.ribbonPts.length = 0;
    if (BD.clearCometRibbon) BD.clearCometRibbon();
    if (sfx.replaySting) sfx.replaySting();

    if (el('hud')) el('hud').classList.add('hidden');
    if (el('callout')) el('callout').classList.add('hidden');
    if (el('itemDock')) el('itemDock').classList.add('hidden');
    if (el('qBlockTag')) el('qBlockTag').classList.add('hidden');
    const ro = el('replayOverlay');
    if (ro) ro.classList.remove('hidden');
    if (el('replayScoreLabel')) {
      el('replayScoreLabel').textContent = isBlaze ? '🔥 BLAZING CUP SINK • +3 PTS' : '🥤 SOLO CUP SINK • +3 PTS';
      el('replayScoreLabel').style.color = isBlaze ? '#fb923c' : '#34d399';
    }
    if (el('replayApexLabel')) {
      el('replayApexLabel').textContent = 'SKY PEAK ' + replay.peakY.toFixed(2) + 'm';
    }
    if (el('replayCamLabel')) el('replayCamLabel').textContent = '🎥 LAUNCH ARC • 0.48x';
    if (el('replayStageLabel')) el('replayStageLabel').textContent = 'CLIMBING TO SKY APEX';
    if (el('replayProgFill')) el('replayProgFill').style.width = '0%';

    // Snap camera immediately to spacious wide chase view (~1.26m behind & 0.36m above launch)
    if (world.camRig && world.camRig.pos && f0) {
      const sideInX = -Math.sign(cup.x || 1) * 0.24;
      world.camRig.pos.set(
        f0.x - replay.axisX * 1.26 + sideInX,
        Math.max(C.TABLE_Y + 0.65, f0.y + 0.36),
        f0.z - replay.axisZ * 1.26
      );
      world.camRig.look.set(
        THREE.MathUtils.lerp(f0.x, cup.x, 0.22),
        f0.y + 0.08,
        THREE.MathUtils.lerp(f0.z, cup.z, 0.22)
      );
    }
  }

  function stopSinkReplay() {
    if (!replay.playing) return;
    replay.playing = false;
    state.replayActive = false;
    const ro = el('replayOverlay');
    if (ro) ro.classList.add('hidden');
    if (el('hud')) el('hud').classList.remove('hidden');
    if (world.cpuDefGroup) world.cpuDefGroup.visible = shouldShowOpponentRig();
    if (BD.powerups) BD.powerups.syncUI();
    const cb = replay.onDone;
    replay.onDone = null;
    if (cb) cb();
  }

  BD.shakeScreen = function (mag, dur) {
    state.shakeMag = Math.max(state.shakeMag || 0, mag || 0.035);
    state.shakeTime = Math.max(state.shakeTime || 0, dur || 0.14);
  };

  BD.syncWindUI = function () {
    const wc = el('windChip');
    if (!wc) return;
    const ar = BD.ARENAS[state.arena] || BD.ARENAS.BACKYARD;
    if (state.mode === 'TUTORIAL' || ar.windMax <= 0.01) {
      wc.classList.add('hidden');
      return;
    }
    wc.classList.remove('hidden');
    const w = state.windX || 0;
    if (Math.abs(w) < 0.12) {
      wc.textContent = '💨 CALM';
      wc.style.color = '#cbd5e1';
    } else {
      const dirArrow = w > 0 ? '→' : '←';
      const mph = Math.round(Math.abs(w) * 7.5);
      wc.textContent = '💨 ' + dirArrow + ' ' + mph + 'mph';
      wc.style.color = Math.abs(w) > 0.9 ? '#fbbf24' : '#7dd3fc';
    }
  };

  BD.applyArena = function (arenaKey, silent) {
    if (!BD.ARENAS[arenaKey]) return;
    state.arena = arenaKey;
    const ar = BD.ARENAS[arenaKey];
    const hBtn = el('btnArenaHud');
    if (hBtn) hBtn.textContent = ar.badge;
    document.querySelectorAll('.abtn').forEach(function (b) {
      b.className = 'abtn' + (b.getAttribute('data-arena') === arenaKey ? ' act' : '');
    });
    if (BD.applyArenaVisuals) BD.applyArenaVisuals(arenaKey);
    BD.syncWindUI();
    if (!silent && state.mode === 'ONLINE' && net.role === 'HOST') {
      BD.netSend({ type: 'ARENA_SYNC', arena: arenaKey });
    }
  };

  const BARRIER_X = 0.88, BARRIER_Z = 1.40;
  const LANE_X = 0.98, LANE_Z = 1.50;
  const PERIM_CORNERS = [
    { x: -LANE_X, z: -LANE_Z }, // 0: Far-Left
    { x:  LANE_X, z: -LANE_Z }, // 1: Far-Right
    { x:  LANE_X, z:  LANE_Z }, // 2: Near-Right
    { x: -LANE_X, z:  LANE_Z }  // 3: Near-Left
  ];
  const CORNER_CHAINS = (function () {
    const list = [[0], [1], [2], [3]];
    for (let i = 0; i < 4; i++) {
      list.push([i, (i + 1) % 4]);
      list.push([i, (i + 3) % 4]);
      list.push([i, (i + 1) % 4, (i + 2) % 4]);
      list.push([i, (i + 3) % 4, (i + 2) % 4]);
    }
    return list;
  })();

  const cpuDef = { x: 0, z: -1.78, homeZ: -1.78, flank: 0, reactLeft: 0.25, diving: false, diveDir: 1, stride: 0 };
  const humanDef = { x: 0, z: 1.78, homeZ: 1.78, flank: 0, sprinting: false, whiffCd: 0, diveAge: 0, diveRecoverSounded: false };
  BD.onCpuDiveRecovered = function () { cpuDef.diving = false; cpuDef.diveSlide = 0; };

  function clampOutsideBox(px, pz, hx, hz) {
    if (Math.abs(px) < hx && Math.abs(pz) < hz) {
      const dx = hx - Math.abs(px);
      const dz = hz - Math.abs(pz);
      if (dx <= dz) px = (px >= 0 ? hx : -hx);
      else pz = (pz >= 0 ? hz : -hz);
    }
    return { x: px, z: pz };
  }

  function segmentHitsBox(ax, az, bx, bz, hx, hz) {
    for (let i = 1; i < 24; i++) {
      const t = i / 24;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      if (Math.abs(px) < hx && Math.abs(pz) < hz) return true;
    }
    return false;
  }

  function findPerimeterRoute(ax, az, bx, bz, prefFlank) {
    const s = clampOutsideBox(ax, az, LANE_X, LANE_Z);
    const g = clampOutsideBox(bx, bz, LANE_X, LANE_Z);
    if (!segmentHitsBox(s.x, s.z, g.x, g.z, BARRIER_X, BARRIER_Z)) {
      return { pts: [g], dist: Math.hypot(g.x - s.x, g.z - s.z), corners: 0, flank: prefFlank || 0 };
    }
    let bestPts = [g], bestDist = 999, bestScore = 999, bestCorners = 1, bestFlank = prefFlank || 0;
    for (let idx = 0; idx < CORNER_CHAINS.length; idx++) {
      const ch = CORNER_CHAINS[idx];
      const c0 = PERIM_CORNERS[ch[0]];
      if (segmentHitsBox(s.x, s.z, c0.x, c0.z, BARRIER_X, BARRIER_Z)) continue;
      const cLast = PERIM_CORNERS[ch[ch.length - 1]];
      if (segmentHitsBox(cLast.x, cLast.z, g.x, g.z, BARRIER_X, BARRIER_Z)) continue;

      let d = Math.hypot(c0.x - s.x, c0.z - s.z);
      for (let k = 0; k < ch.length - 1; k++) {
        const ca = PERIM_CORNERS[ch[k]], cb = PERIM_CORNERS[ch[k + 1]];
        d += Math.hypot(cb.x - ca.x, cb.z - ca.z);
      }
      d += Math.hypot(g.x - cLast.x, g.z - cLast.z);

      const fl = c0.x >= 0 ? 1 : -1;
      // Add corner-turning distance cost + hysteresis to prevent zig-zagging across the endline
      const score = d + ch.length * 0.24 - ((prefFlank && fl === prefFlank) ? 0.60 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestDist = d;
        bestCorners = ch.length;
        bestFlank = fl;
        bestPts = [];
        for (let k = 0; k < ch.length; k++) bestPts.push(PERIM_CORNERS[ch[k]]);
        bestPts.push(g);
      }
    }
    return { pts: bestPts, dist: bestDist, corners: bestCorners, flank: bestFlank };
  }

  function calcAroundTableDist(ax, az, bx, bz) {
    const r = findPerimeterRoute(ax, az, bx, bz, 0);
    // Include +0.26m effective path cost per 90-degree corner turn so going around the table is realistically slower
    return r.dist + r.corners * 0.26;
  }

  function stepDefenderAroundTable(actor, tx, tz, rawStepM) {
    if (rawStepM <= 0) return 0;
    const r = findPerimeterRoute(actor.x, actor.z, tx, tz, actor.flank || 0);
    if (r.flank) actor.flank = r.flank;

    // Decelerate slightly when rounding 90-degree table corners (0.76x) or sprinting deep onto the opposite half (0.82x)
    const homeSign = (actor.homeZ || -1.78) >= 0 ? 1 : -1;
    let speedFactor = 1.0;
    if (r.corners >= 1) speedFactor *= 0.76;
    if (actor.z * homeSign < 0.20) speedFactor *= 0.84;

    let rem = rawStepM * speedFactor;
    let moved = 0;
    for (let i = 0; i < r.pts.length && rem > 0.0005; i++) {
      const wp = r.pts[i];
      const dx = wp.x - actor.x, dz = wp.z - actor.z;
      const segD = Math.hypot(dx, dz);
      if (segD < 0.005) continue;
      const mv = Math.min(segD, rem);
      actor.x += (dx / segD) * mv;
      actor.z += (dz / segD) * mv;
      rem -= mv;
      moved += mv;
    }
    // Hard physical keep-out clamp so defender never touches or clips through the table
    const pushed = clampOutsideBox(actor.x, actor.z, 0.92, 1.44);
    actor.x = pushed.x;
    actor.z = pushed.z;
    return moved;
  }

  function activeHustleMode() {
    if (state.mode === 'TUTORIAL') return 'CLASSIC';
    return state.hustleMode || 'TAP_DASH';
  }

  BD.applyHustle = function (modeKey, silent) {
    if (!BD.HUSTLE_MODES || !BD.HUSTLE_MODES[modeKey]) return;
    state.hustleMode = modeKey;
    const hm = BD.HUSTLE_MODES[modeKey];
    const hBtn = el('btnHustle');
    if (hBtn) {
      hBtn.textContent = hm.badge;
      hBtn.style.color = hm.css;
    }
    document.querySelectorAll('.hbtn').forEach(function (b) {
      b.className = 'hbtn' + (b.getAttribute('data-hustle') === modeKey ? ' ' + hm.cls : '');
    });
    document.querySelectorAll('.hustle-desc-txt').forEach(function (n) {
      n.textContent = hm.desc;
    });
    if (BD.locker) BD.locker.save();
    if (!silent && state.mode === 'ONLINE' && net.role === 'HOST') {
      BD.netSend({ type: 'HUSTLE_SYNC', hustle: modeKey });
    }
  };

  function cycleHustle() {
    if (state.mode === 'ONLINE' && net.role === 'GUEST') {
      BD.toast('HOST CONTROLS HUSTLE', BD.HUSTLE_MODES[state.hustleMode].fullBadge, '#38bdf8', 1050);
      return;
    }
    if (state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE' || replay.playing) return;
    const idx = (BD.HUSTLE_ORDER.indexOf(state.hustleMode) + 1) % BD.HUSTLE_ORDER.length;
    const next = BD.HUSTLE_ORDER[idx];
    sfx.unlock();
    sfx.tone(440 + idx * 95, 580 + idx * 95, 0.06, 'triangle', 0.13, true, 0);
    BD.applyHustle(next, false);
    BD.toast(BD.HUSTLE_MODES[next].fullBadge, BD.HUSTLE_MODES[next].short.toUpperCase(), BD.HUSTLE_MODES[next].css, 1150);
  }

  function cycleArena() {
    if (state.mode === 'ONLINE' && net.role === 'GUEST') {
      BD.toast('HOST CONTROLS ARENA', BD.ARENAS[state.arena].name, '#38bdf8', 1000);
      return;
    }
    if (state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE' || replay.playing) return;
    const idx = (BD.ARENA_ORDER.indexOf(state.arena) + 1) % BD.ARENA_ORDER.length;
    const next = BD.ARENA_ORDER[idx];
    sfx.unlock();
    sfx.tone(460 + idx * 90, 580 + idx * 90, 0.06, 'triangle', 0.14, true, 0);
    BD.applyArena(next, false);
    BD.toast(BD.ARENAS[next].icon + ' ' + BD.ARENAS[next].name.toUpperCase(), BD.ARENAS[next].sub.toUpperCase(), '#38bdf8', 1100);
  }

  function cycleDiff() {
    if (state.mode === 'ONLINE' && net.role === 'GUEST') {
      BD.toast('HOST CONTROLS SPEED', DIFFS[state.diff].badge, '#38bdf8', 1000);
      return;
    }
    if (state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE') return;
    const idx = (BD.DIFF_ORDER.indexOf(state.diff) + 1) % BD.DIFF_ORDER.length;
    const next = BD.DIFF_ORDER[idx];
    sfx.unlock();
    sfx.tone(480 + idx * 110, 560 + idx * 110, 0.055, 'sine', 0.12, true, 0);
    BD.applyDiff(next, false);
    BD.toast(DIFFS[next].badge + ' SPEED', 'SIM PACE ' + DIFFS[next].sim.toFixed(2) + 'x', DIFFS[next].css, 950);
  }

  function syncCamBtn() {
    const b = el('btnGyro');
    if (b) {
      if (gyro.enabled) {
        b.textContent = '📱 Cam: 360° Gyro';
        b.className = 'items-toggle-btn items-on';
        b.style.color = 'var(--emerald)';
      } else {
        b.textContent = '🎥 Cam: Auto-Track';
        b.className = 'items-toggle-btn items-off';
        b.style.color = 'var(--sky)';
      }
    }
    const cBtn = el('btnCenter');
    if (cBtn) {
      const hasDrag = Math.abs(gyro.dragYaw || 0) > 0.04 || Math.abs(gyro.dragPitch || 0) > 0.04;
      cBtn.classList.toggle('hidden', !gyro.enabled && !hasDrag);
    }
  }

  const _zee = new THREE.Vector3(0, 0, 1);
  const _gEuler = new THREE.Euler();
  const _q0 = new THREE.Quaternion();
  const _q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));

  function getScreenAngleRad() {
    const deg = (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number')
      ? window.screen.orientation.angle : (window.orientation || 0);
    return THREE.MathUtils.degToRad(deg);
  }

  function onOrient(ev) {
    if (!gyro.enabled || ev.alpha === null || ev.beta === null || ev.gamma === null) return;
    const alpha = THREE.MathUtils.degToRad(ev.alpha);
    const beta = THREE.MathUtils.degToRad(ev.beta);
    const gamma = THREE.MathUtils.degToRad(ev.gamma);
    const orient = getScreenAngleRad();

    _gEuler.set(beta, alpha, -gamma, 'YXZ');
    gyro.rawQ.setFromEuler(_gEuler);
    gyro.rawQ.multiply(_q1);
    gyro.rawQ.multiply(_q0.setFromAxisAngle(_zee, -orient));

    if (gyro.needsRef) {
      gyro.refInvQ.copy(gyro.rawQ).invert();
      gyro.needsRef = false;
    }
    gyro.deltaQ.multiplyQuaternions(gyro.refInvQ, gyro.rawQ);
  }

  function toggleGyro() {
    try {
      if (gyro.enabled) {
        gyro.enabled = false;
        if (gyro.deltaQ) gyro.deltaQ.identity();
        syncCamBtn();
        BD.toast('🎥 AUTO-TRACK ON', 'CAMERA TURNS TO FOLLOW BOUNCES', '#38bdf8', 1050);
        return;
      }
      if (typeof window.DeviceOrientationEvent === 'undefined') {
        BD.toast('NO GYRO SENSOR', 'USING SMART AUTO-TRACK CAMERA', '#38bdf8', 1100);
        return;
      }
      const enable = function () {
        if (!gyro.bound) { window.addEventListener('deviceorientation', onOrient, true); gyro.bound = true; }
        gyro.enabled = true;
        gyro.needsRef = true;
        syncCamBtn();
        BD.toast('📱 360° GYRO ON', 'MOVE PHONE TO TRACK WIDE KICKS', '#34d399', 1050);
      };
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted') enable(); }).catch(function () {});
      } else enable();
    } catch (e) {}
  }

  function centerCam(show) {
    gyro.dragYaw = 0;
    gyro.dragPitch = 0;
    syncCamBtn();
    if (gyro.deltaQ) gyro.deltaQ.identity();
    gyro.needsRef = true;
    if (show) BD.toast('VIEW CENTERED 🎯', 'CALIBRATED TO TABLE', '#34d399', 950);
  }

  function setCamPose(side, role) {
    if (!world.camRig.tPos) return;
    const asp = window.innerWidth / Math.max(1, window.innerHeight);
    const pull = asp < 0.75 ? 0.52 : (asp < 1 ? 0.25 : 0);
    const dir = side === 'NEAR' ? 1 : -1;
    world.camRig.role = role;
    if (role === 'OFFENSE') {
      world.camRig.tPos.set(0, 1.86 + pull * 0.42, dir * (2.55 + pull * 0.94));
      world.camRig.tLook.set(0, C.TABLE_Y + 0.33 + pull * 0.14, -dir * 0.45);
      world.camRig.speed = 5.4;
    } else {
      world.camRig.tPos.set(0, 1.88 + pull * 0.42, dir * (3.54 + pull * 1.16));
      world.camRig.tLook.set(0, C.TABLE_Y + 0.15, dir * 0.16);
      world.camRig.speed = 8.8;
    }
  }

  function pickGrip(k) {
    if (!GRIPS[k]) return;
    state.playerGrip = k;
    if (state.phase === 'READY_TOSS') state.activeGrip = k;
    sfx.unlock();
    sfx.tone(540, 660, 0.05, 'sine', 0.11, true, 0);
    if ((state.playerTossesTaken || 0) >= 1 && state.mode !== 'TUTORIAL') {
      state.gripExpanded = false;
    }
    BD.syncGripUI(k, '');
    syncBottomHud();
  }

  BD.syncGripUI = function (k, pre) {
    const g = GRIPS[k] || GRIPS.FLAT;
    const oppEl = el('oppGripChip');
    if (oppEl) {
      if (pre) {
        oppEl.textContent = pre + ' ' + g.badge;
        oppEl.style.color = g.css;
        oppEl.classList.remove('hidden');
      } else {
        oppEl.classList.add('hidden');
      }
    }
    if (el('btnGripRoll')) el('btnGripRoll').className = 'gbtn' + (state.playerGrip === 'ROLL' ? ' act-roll' : '');
    if (el('btnGripFlat')) el('btnGripFlat').className = 'gbtn' + (state.playerGrip === 'FLAT' ? ' act-flat' : '');
    if (el('btnGripPinch')) el('btnGripPinch').className = 'gbtn' + (state.playerGrip === 'PINCH' ? ' act-pinch' : '');
    syncBottomHud();
  };

  BD.syncScoreUI = function () {
    el('p1Score').textContent = String(state.p1);
    el('p2Score').textContent = String(state.p2);
    const onl = state.mode === 'ONLINE', ai = state.mode === 'VS_AI', isTut = state.mode === 'TUTORIAL';
    el('p1Name').textContent = (ai || onl || isTut) ? 'YOU' : 'SOUTH';
    el('p2Name').textContent = isTut ? 'COACH' : (onl ? 'FRIEND' : (ai ? 'CPU' : 'NORTH'));
    if (onl && net.code) {
      el('roomChip').textContent = (net.brokerLive ? '🌐 ' : '⏳ ') + net.code;
      el('roomChip').classList.remove('hidden');
      el('emoteBar').classList.remove('hidden');
    } else {
      el('roomChip').classList.add('hidden');
      el('emoteBar').classList.add('hidden');
    }
    const near = state.offense === 'NEAR';
    el('p1Dot').className = near ? 'dot active' : 'dot';
    el('p2Dot').className = !near ? 'dot active' : 'dot';
    el('turnLabel').textContent = isTut
      ? ('DRILL ' + (tut.step + 1) + '/6')
      : ((ai || onl) ? (near ? 'YOUR TOSS' : 'DEFEND!') : (near ? 'SOUTH TOSS' : 'NORTH TOSS'));

    const sbCard = document.querySelector('.score-board');
    if (sbCard) sbCard.classList.toggle('on-fire-hud', !isTut && (state.onFireNear || state.onFireFar));
    const sb1 = el('p1StreakBadge'), sb2 = el('p2StreakBadge');
    if (sb1) {
      if (!isTut && state.streakNear >= 2) {
        sb1.textContent = (state.onFireNear ? '🔥' : '⚡') + state.streakNear;
        sb1.classList.remove('hidden');
      } else sb1.classList.add('hidden');
    }
    if (sb2) {
      if (!isTut && state.streakFar >= 2) {
        sb2.textContent = (state.onFireFar ? '🔥' : '⚡') + state.streakFar;
        sb2.classList.remove('hidden');
      } else sb2.classList.add('hidden');
    }
    const ot = el('otBanner');
    if (ot) {
      if (!isTut && state.isOvertime && state.phase !== 'MENU' && state.phase !== 'GAMEOVER') ot.classList.remove('hidden');
      else ot.classList.add('hidden');
    }
  };

  function syncHalo() {
    if (!state.isCatchable || state.phase !== 'LIVE_DEFENSE') {
      if (world.planeBorderMat) world.planeBorderMat.opacity = 0;
      return;
    }
    if (state.inFifa) {
      el('liveRing').className = 'ring fifa';
      el('planeBadge').style.background = '#f97316';
      el('planeBadge').style.color = '#0f172a';
      el('planeBadge').textContent = '⚽ FIFA ZONE — FLICK UP!';
      el('fifaBadge').classList.remove('hidden');
      if (world.planeBorderMat) { world.planeBorderMat.color.setHex(0xf97316); world.planeBorderMat.opacity = 0.24; }
    } else if (state.isOverTablePlane) {
      el('liveRing').className = 'ring over';
      el('planeBadge').style.background = '#ef4444';
      el('planeBadge').style.color = '#fff';
      el('planeBadge').textContent = '⚠️ WAIT — OVER TABLE!';
      el('fifaBadge').classList.add('hidden');
      if (world.planeBorderMat) { world.planeBorderMat.color.setHex(0xef4444); world.planeBorderMat.opacity = 0.34; }
    } else {
      el('fifaBadge').classList.add('hidden');
      const hMode = activeHustleMode();
      let zone = 'ARM';
      let distM = 1.0;
      if (isHumanDef() && hMode !== 'CLASSIC') {
        if (hMode === 'TAP_DASH') {
          distM = calcAroundTableDist(humanDef.x, humanDef.z, dieBody.x, dieBody.z);
          if (distM > 2.18) zone = 'SPRINT';
          else if (distM > 1.44) zone = 'DIVE';
        } else if (hMode === 'DIVE_SWIPE') {
          distM = calcAroundTableDist(0, humanDef.homeZ, dieBody.x, dieBody.z);
          if (distM > 2.18) zone = 'LONG_DIVE';
          else if (distM > 1.46) zone = 'STRETCH';
        }
      }
      if (zone === 'SPRINT') {
        el('liveRing').className = 'ring dive';
        el('planeBadge').style.background = '#0284c7';
        el('planeBadge').style.color = '#f0f9ff';
        el('planeBadge').textContent = '🏃 TAP FOR DASH BOOST! (' + distM.toFixed(1) + 'm)';
        if (world.planeBorderMat) { world.planeBorderMat.color.setHex(0x38bdf8); world.planeBorderMat.opacity = 0.26; }
      } else if (zone === 'DIVE') {
        el('liveRing').className = 'ring stretch';
        el('planeBadge').style.background = '#f59e0b';
        el('planeBadge').style.color = '#0f172a';
        el('planeBadge').textContent = '⚡ DIVE RANGE! SWIPE!';
        if (world.planeBorderMat) { world.planeBorderMat.color.setHex(0xfbbf24); world.planeBorderMat.opacity = 0.24; }
      } else if (zone === 'LONG_DIVE') {
        el('liveRing').className = 'ring dive';
        el('planeBadge').style.background = '#9333ea';
        el('planeBadge').style.color = '#faf5ff';
        el('planeBadge').textContent = '⚡ LONG DIVE SWIPE! (' + distM.toFixed(1) + 'm)';
        if (world.planeBorderMat) { world.planeBorderMat.color.setHex(0xc084fc); world.planeBorderMat.opacity = 0.26; }
      } else if (zone === 'STRETCH') {
        el('liveRing').className = 'ring stretch';
        el('planeBadge').style.background = '#f59e0b';
        el('planeBadge').style.color = '#0f172a';
        el('planeBadge').textContent = '🏃 STRETCH / TIP IT!';
        if (world.planeBorderMat) { world.planeBorderMat.color.setHex(0xfbbf24); world.planeBorderMat.opacity = 0.22; }
      } else {
        el('liveRing').className = 'ring legal';
        el('planeBadge').style.background = '#10b981';
        el('planeBadge').style.color = '#022c22';
        el('planeBadge').textContent = '🟢 LEGAL CATCH! SWIPE!';
        if (world.planeBorderMat) { world.planeBorderMat.color.setHex(0x34d399); world.planeBorderMat.opacity = 0.22; }
      }
    }
  }

  // =====================================================================
  // 2. TUTORIAL COACH ENGINE
  // =====================================================================
  function setTutFeedback(txt, col) {
    const fb = el('tutFeedback');
    fb.textContent = txt;
    fb.style.color = col || 'var(--emerald)';
    fb.style.borderColor = col || 'rgba(52,211,153,0.4)';
  }

  function syncTutUI() {
    if (state.mode !== 'TUTORIAL') { el('tutCard').classList.add('hidden'); return; }
    const L = LESSONS[tut.step] || LESSONS[0];
    el('tutCard').classList.remove('hidden');
    el('tutStepPill').textContent = '🎓 LESSON ' + (tut.step + 1) + ' OF ' + LESSONS.length;
    el('tutBarFill').style.width = (((tut.step + 1) / LESSONS.length) * 100).toFixed(1) + '%';
    el('tutTitle').textContent = L.title;
    el('tutBody').textContent = L.body;
    const gTxt = (tut.step === 5 && tut.hits6 > 0) ? '🎯 Nice bounce (1/2)! Land 1 more bounce, Cup Hit, or Sink!' : L.goal;
    setTutFeedback(gTxt, '#34d399');
  }

  function startTutorial() {
    sfx.unlock();
    state.savedDiff = state.diff;
    tut.step = 0;
    tut.hits6 = 0;
    tut.fifaSlowed = false;
    pickGrip('FLAT');
    startMatch('TUTORIAL');
  }

  function advanceTutStep(msg) {
    clearTimers();
    BD.stopHold();
    BD.freezeDie();
    sfx.killGameplay();
    el('btnCallSky').classList.remove('pulse-btn');
    if (tut.step >= LESSONS.length - 1) {
      state.phase = 'GAMEOVER';
      state.gameOverTriggered = true;
      el('tutCard').classList.add('hidden');
      sfx.triad(true);
      el('tutGradModal').classList.remove('hidden');
      return;
    }
    sfx.chime(2);
    setTutFeedback('✅ ' + (msg || 'Lesson complete! Next drill...'), '#34d399');
    BD.toast('LESSON ' + (tut.step + 1) + ' PASSED! ✅', msg || 'MOVING TO NEXT DRILL', '#34d399', 1200);
    sfx.restore();
    later(function () {
      if (state.mode !== 'TUTORIAL') return;
      tut.step++;
      if (tut.step === 1 && state.playerGrip === 'FLAT') pickGrip('PINCH');
      if (tut.step === 5) { tut.hits6 = 0; pickGrip('FLAT'); }
      BD.setupTurn();
    }, 1250);
  }

  function retryTutDrill(why, sub) {
    clearTimers();
    BD.stopHold();
    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    state.timeScale = 1.0;
    el('vignette').className = '';
    el('btnCallSky').classList.add('hidden');
    el('btnCallSky').classList.remove('pulse-btn');
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    setTutFeedback('💡 ' + why, '#fbbf24');
    BD.toast('TRY AGAIN! 🔄', sub || why, '#fbbf24', 1100);
    sfx.restore();
    later(function () { if (state.mode === 'TUTORIAL') BD.setupTurn(); }, 1150);
  }

  function coachTutThrow() {
    if (state.mode !== 'TUTORIAL' || state.phase !== 'AI_WAIT') return;
    const grav = Math.abs(C.GRAVITY);
    if (tut.step === 2) {
      const peakY = C.SKY_Y - 0.36;
      const vy = Math.sqrt(2 * grav * (peakY - dieBody.y));
      const t = (vy / grav) + Math.sqrt(2 * (peakY - C.TABLE_Y) / grav);
      BD.launchDie((0 - dieBody.x) / t, vy, (0.72 - dieBody.z) / t, 5, 0, 0, false, 'FLAT', 0.6);
      el('btnCallSky').classList.remove('hidden');
      el('btnCallSky').classList.add('pulse-btn');
      setTutFeedback('🚨 FLAT THROW! Tap "CALL LOW! (SKY)" before it hits the table!', '#fbbf24');
    } else if (tut.step === 3) {
      const peakY = C.SKY_Y + 0.42;
      const vy = Math.sqrt(2 * grav * (peakY - dieBody.y));
      const t = (vy / grav) + Math.sqrt(2 * (peakY - C.TABLE_Y) / grav);
      const tx = (Math.random() - 0.5) * 0.28;
      BD.launchDie((tx - dieBody.x) / t, vy, (0.78 - dieBody.z) / t, 1.2, 2, 0, false, 'FLAT', 0.64);
    } else if (tut.step === 4) {
      tut.fifaSlowed = false;
      const peakY = C.SKY_Y + 0.35;
      const vy = Math.sqrt(2 * grav * (peakY - dieBody.y));
      const t = (vy / grav) + Math.sqrt(2 * (peakY - C.TABLE_Y) / grav);
      BD.launchDie((0.06 - dieBody.x) / t, vy, (1.06 - dieBody.z) / t, -14, 1, 0, true, 'PINCH', 0.85);
    }
  }

  // =====================================================================
  // 3. MATCH LIFECYCLE, THROWS & HOUSE RULES
  // =====================================================================
  function startMatch(mode) {
    el('startModal').classList.add('hidden');
    BD.hideModals();
    if (mode !== 'ONLINE') BD.teardownNet();
    if (state.mode === 'TUTORIAL' && mode !== 'TUTORIAL') BD.applyDiff(state.savedDiff || 'VARSITY', true);
    clearTimers();
    BD.stopHold();
    state.mode = mode || 'VS_AI';
    state.p1 = 0;
    state.p2 = 0;
    state.turnId = 1;
    state.playerTossesTaken = 0;
    state.gripExpanded = true;
    state.helpExpanded = true;
    state.streakNear = 0; state.streakFar = 0;
    state.onFireNear = false; state.onFireFar = false;
    state.isOvertime = false; state.windX = 0;
    stopSinkReplay();
    if (BD.powerups) BD.powerups.resetMatch();
    state.offense = 'NEAR';
    state.gameOverTriggered = false;
    if (state.mode !== 'TUTORIAL') el('tutCard').classList.add('hidden');
    el('rematchStatus').classList.add('hidden');
    el('btnRematchLabel').textContent = 'RUN IT BACK (REMATCH)';
    sfx.restore();
    syncCamBtn();
    BD.setupTurn();
  }

  function goMenu() {
    clearTimers();
    BD.stopHold();
    BD.teardownNet();
    if (state.mode === 'TUTORIAL') BD.applyDiff(state.savedDiff || 'VARSITY', true);
    stopSinkReplay();
    state.phase = 'MENU';
    state.mode = 'VS_AI';
    if (world.cpuDefGroup) world.cpuDefGroup.visible = false;
    if (world.humanStanceRing) world.humanStanceRing.visible = false;
    state.onFireNear = false; state.onFireFar = false; state.isOvertime = false;
    if (BD.powerups) BD.powerups.resetMatch();
    BD.freezeDie();
    sfx.killGameplay();
    el('tutCard').classList.add('hidden');
    el('btnCallSky').classList.remove('pulse-btn');
    el('roomChip').classList.add('hidden');
    el('emoteBar').classList.add('hidden');
    BD.hideModals();
    el('startModal').classList.remove('hidden');
  }

  BD.stopHold = function () {
    hold.active = false;
    hold.locked = false;
    hold.step = -1;
    if (world.reticleMat) world.reticleMat.opacity = 0;
    if (world.bandMat) world.bandMat.opacity = 0;
    el('powerHud').classList.add('hidden');
  };

  BD.freezeDie = function () {
    dieBody.active = false;
    dieBody.frozen = true;
    dieBody.vx = 0; dieBody.vy = 0; dieBody.vz = 0;
    dieBody.wx = 0; dieBody.wy = 0; dieBody.wz = 0;
  };

  function shouldShowOpponentRig() {
    if (state.phase === 'MENU' || state.phase === 'GAMEOVER') return false;
    // Show opponent at the opposite end of the active camera:
    // - VS_AI / ONLINE / TUTORIAL: human camera is always on NEAR (+Z), opponent stands at FAR (-Z = -1.78m) on BOTH offense & defense!
    // - BOTH_SIDES (Pass & Play): show opponent at opposite end of whichever player the camera is currently behind!
    return true;
  }

  function getOpponentHomeZ() {
    if (state.mode === 'BOTH_SIDES') {
      // Camera is on state.offense during READY_TOSS, and on defending side during LIVE_DEFENSE
      const camSide = (state.phase === 'LIVE_DEFENSE' || (state.phase === 'IN_FLIGHT' && state.flippedCam))
        ? (state.offense === 'NEAR' ? 'FAR' : 'NEAR')
        : state.offense;
      return camSide === 'NEAR' ? -1.78 : 1.78;
    }
    return -1.78;
  }

  function isHumanDef() {
    if (state.mode === 'BOTH_SIDES') return true;
    if (state.mode === 'TUTORIAL') return state.offense === 'FAR';
    return (state.mode === 'VS_AI' || state.mode === 'ONLINE') && state.offense === 'FAR';
  }

  BD.setupTurn = function () {
    if (state.gameOverTriggered) return;
    clearTimers();
    BD.stopHold();
    if (state.mode === 'TUTORIAL') {
      const L = LESSONS[tut.step] || LESSONS[0];
      state.offense = L.role === 'DEF' ? 'FAR' : 'NEAR';
      tut.fifaSlowed = false;
    }
    if (BD.powerups) BD.powerups.resetTurn();
    replay.history.length = 0;
    replay.playing = false;
    state.replayActive = false;
    state.actionCamCup = null;
    if (el('replayOverlay')) el('replayOverlay').classList.add('hidden');
    if (el('hud')) el('hud').classList.remove('hidden');
    world.ribbonPts.length = 0;
    if (world.ribbonGeo) world.ribbonGeo.setDrawRange(0, 0);
    if (BD.clearCometRibbon) BD.clearCometRibbon();
    if (BD.clearTurnDecals) BD.clearTurnDecals();
    if (world.skyTickMesh) world.skyTickMesh.visible = false;

    // Update Deuce / Overtime state (6-6 or higher!)
    const wasOT = state.isOvertime;
    state.isOvertime = (state.mode !== 'TUTORIAL' && state.p1 >= 6 && state.p2 >= 6);
    if (state.isOvertime && !wasOT) {
      if (sfx.heartbeat) sfx.heartbeat();
      BD.toast('⚡ DEUCE OVERTIME! ⚡', 'SUDDEN TENSION • WIN BY 2!', '#ef4444', 1550);
    } else if (!state.isOvertime && BD.applyArenaVisuals) {
      BD.applyArenaVisuals(state.arena);
    }

    // Roll turn crosswind based on active Arena (Tutorial stays calm; Online remote thrower syncs exact windX on THROW)
    const arCfg = BD.ARENAS[state.arena] || BD.ARENAS.BACKYARD;
    if (state.mode === 'TUTORIAL' || arCfg.windMax <= 0.01) {
      state.windX = 0;
    } else if (!(state.mode === 'ONLINE' && state.offense === 'FAR')) {
      const sign = Math.random() < 0.5 ? -1 : 1;
      state.windX = sign * (0.28 + Math.random() * 0.72) * arCfg.windMax;
    }
    BD.syncWindUI();

    state.phase = 'READY_TOSS';
    state.physAcc = 0;
    state.remoteFloorTimer = 0;
    state.timeScale = 1.0;
    state.slowTimer = 0;
    state.reachedSky = false;
    state.maxY = 0;
    state.lowDetected = false;
    state.isDrop = false;
    state.bouncedTarget = false;
    state.bouncedOwn = false;
    state.hitCup = false;
    state.isCatchable = false;
    state.isOverTablePlane = false;
    state.clearedOnce = false;
    state.inFifa = false;
    state.fifaUsed = false;
    state.fifaPopped = false;
    state.bobbles = 0;
    state.bounces = 0;
    state.stallTime = 0;
    state.restTime = 0;
    state.flippedCam = false;
    state.aiCatch = false;
    state.aiFault = false;
    state.aiSky = false;
    state.defSimElapsed = 0;
    state.defDiveSave = false;
    state.camRoll = 0;
    state.fovBoost = 0;
    state.diveSlowUsed = false;
    state.dashBurstCd = 0;

    const dCfgTurn = BD.curDiff();
    const oppHomeZ = getOpponentHomeZ();
    cpuDef.x = 0;
    cpuDef.z = oppHomeZ;
    cpuDef.homeZ = oppHomeZ;
    cpuDef.flank = 0;
    cpuDef.reactLeft = dCfgTurn.reactSim || 0.25;
    cpuDef.diving = false;
    cpuDef.diveSlide = 0;
    cpuDef.diveDir = 1;
    cpuDef.stride = 0;
    if (world.cpuDefGroup) {
      world.cpuDefGroup.position.set(0, 0, oppHomeZ);
      if (world.cpuDefBody) { world.cpuDefBody.rotation.set(0, oppHomeZ < 0 ? 0 : Math.PI, 0); world.cpuDefBody.position.y = 0; }
      if (BD.resetStreetDefenderPose) BD.resetStreetDefenderPose(0, oppHomeZ);
      if (BD.animateStreetDefender) BD.animateStreetDefender(false, 0, false, 1, false);
      world.cpuDefGroup.visible = shouldShowOpponentRig();
    }

    const defSideNow = state.offense === 'NEAR' ? 'FAR' : 'NEAR';
    humanDef.homeZ = (defSideNow === 'NEAR' ? 1 : -1) * 1.78;
    humanDef.x = 0;
    humanDef.z = humanDef.homeZ;
    humanDef.flank = 0;
    humanDef.sprinting = false;
    humanDef.whiffCd = 0;
    humanDef.diveAge = 0;
    humanDef.diveRecoverSounded = false;
    if (world.humanStanceRing) {
      world.humanStanceRing.position.set(0, 0.014, humanDef.homeZ);
      world.humanStanceRing.visible = false;
    }

    centerCam(false);
    el('vignette').className = '';
    el('liveTag').classList.add('hidden');
    el('cupBadge').classList.add('hidden');
    el('fifaBadge').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    el('btnCallSky').classList.add('hidden');
    el('btnCallSky').classList.remove('pulse-btn');
    if (world.planeBorderMat) world.planeBorderMat.opacity = 0;
    if (state.turnId === 1 && state.p1 === 0 && state.p2 === 0 && state.playerTossesTaken === 0) {
      state.gripExpanded = true;
      state.helpExpanded = true;
    }
    if (el('skyChip')) {
      el('skyChip').classList.add('hidden');
      el('skyChip').textContent = 'SKY: 2.65m';
      el('skyChip').style.color = '#cbd5e1';
    }
    if (el('oppGripChip')) el('oppGripChip').classList.add('hidden');
    if (world.skyDashMat) world.skyDashMat.color.setHex(0xfbbf24);
    BD.syncScoreUI();
    syncTutUI();

    const dir = state.offense === 'NEAR' ? 1 : -1;
    dieBody.active = false;
    dieBody.frozen = false;
    dieBody.x = 0;
    dieBody.y = C.TABLE_Y + 0.36;
    dieBody.z = dir * (C.TABLE_HALF_L + 0.22);
    dieBody.vx = 0; dieBody.vy = 0; dieBody.vz = 0;
    dieBody.qx = 0; dieBody.qy = 0; dieBody.qz = 0; dieBody.qw = 1;
    dieBody.wx = 0.2; dieBody.wy = 0.7; dieBody.wz = 0.1;

    if (state.mode === 'TUTORIAL' && state.offense === 'FAR') {
      state.phase = 'AI_WAIT';
      el('gripDock').classList.add('hidden');
      setCamPose('NEAR', 'DEFENSE');
      const dHint = tut.step === 2
        ? "Tap 🚨 CALL LOW! before Coach's flat throw hits!"
        : (tut.step === 4 ? 'Wait for ORANGE FIFA ring near grass, flick UP, then snag!' : 'Wait for GREEN RING past table edge, then swipe!');
      BD.promptTxt('🎓 COACH TOSSING DRILL...', dHint, true);
      later(coachTutThrow, 750);
    } else if (state.mode === 'ONLINE' && state.offense === 'FAR') {
      state.phase = 'REMOTE_WAIT';
      el('gripDock').classList.add('hidden');
      setCamPose('NEAR', 'DEFENSE');
      BD.promptTxt('WAITING FOR FRIEND TO TOSS...', 'Wait for GREEN RING past table edge to catch!', true);
    } else if (state.mode === 'VS_AI' && state.offense === 'FAR') {
      state.phase = 'AI_WAIT';
      el('gripDock').classList.add('hidden');
      setCamPose('NEAR', 'DEFENSE');
      if (BD.powerups) BD.powerups.setupTurnGatesAndCrates();
      const hasDefItem = BD.powerups && BD.powerups.slots.NEAR && BD.ITEMS[BD.powerups.slots.NEAR] && BD.ITEMS[BD.powerups.slots.NEAR].role === 'DEF';
      const cpuRolling = BD.powerups && BD.powerups.roulette.FAR.active;
      BD.promptTxt(
        hasDefItem ? '🍄 TAP RIGHT ITEM BOX TO DEPLOY DEFENSE POWER-UP!' : 'INCOMING CPU TOSS...',
        'Wait for GREEN RING past table edge to catch!',
        true
      );
      later(function () {
        if (state.phase === 'AI_WAIT') {
          if (BD.powerups) BD.powerups.maybeAIUsePreTurnItem();
          aiToss();
        }
      }, (hasDefItem || cpuRolling) ? 1450 : 920);
    } else {
      state.activeGrip = state.playerGrip;
      BD.syncGripUI(state.playerGrip, '');
      el('gripDock').classList.remove('hidden');
      setCamPose(state.offense, 'OFFENSE');
      if (BD.powerups) BD.powerups.setupTurnGatesAndCrates();
      if (state.mode === 'VS_AI' && BD.powerups) {
        later(function () { if (state.phase === 'READY_TOSS' && BD.powerups) BD.powerups.maybeAIUsePreTurnItem(); }, 320);
      }
      const gateUp = BD.powerups && BD.powerups.gate.active;
      BD.promptTxt(
        'HOLD POWER • SWIPE UP FOR ARC (' + GRIPS[state.playerGrip].sub + ')',
        gateUp ? '🎲 Aim thru ? Crate • 60–82% = Deep Cups (85%+ sails LONG!)' : 'Sweet Spot = 60–82% Deep Cups • 85%+ Sails LONG!',
        true
      );
      syncBottomHud();
    }
    if (state.mode === 'ONLINE' && state.offense === 'FAR' && BD.powerups) {
      BD.powerups.setupTurnGatesAndCrates();
    }
    if (BD.powerups) BD.powerups.syncUI();
  };

  function pwrToZ(p, side) {
    // 0.08..0.82 = Table Half (0.18m..1.23m; Solo Cups sit at 1.12m around ~73% power!)
    // 0.83+ = Red Overpower Zone -> Sails past the 1.24m back edge up to 1.88m into the lawn!
    let dist;
    if (p <= 0.82) {
      dist = 0.14 + (p / 0.82) * 1.09;
    } else {
      dist = 1.23 + ((p - 0.82) / 0.18) * 0.65;
    }
    return (side === 'NEAR' ? -1 : 1) * dist;
  }

  BD.launchDie = function (vx, vy, vz, wx, wy, wz, drop, gKey, pwr) {
    BD.stopHold();
    if (el('gripDock')) el('gripDock').classList.add('hidden');
    if (el('btnGripMini')) el('btnGripMini').classList.add('hidden');
    state.activeGrip = gKey || 'FLAT';
    state.lastPower = pwr || 0.5;
    state.isDrop = !!drop;
    state.physAcc = 0;
    const g = GRIPS[state.activeGrip] || GRIPS.FLAT;
    const oIt = BD.powerups && BD.powerups.activeOffItem && BD.ITEMS[BD.powerups.activeOffItem];
    const trailHex = oIt ? oIt.hex : g.hex;
    if (world.ribbonMat) world.ribbonMat.color.setHex(trailHex);
    if (BD.setCometColor) BD.setCometColor(trailHex);
    if (BD.setCometOpacity) BD.setCometOpacity(1.0);
    if ((state.offense === 'NEAR' || state.mode === 'BOTH_SIDES') && BD.triggerThrowFlick) {
      BD.triggerThrowFlick();
    }
    if (state.offense === 'FAR' && BD.triggerOpponentThrowAnim) {
      BD.triggerOpponentThrowAnim();
    }
    sfx.whoosh();
    dieBody.active = true;
    dieBody.frozen = false;
    dieBody.vx = vx; dieBody.vy = vy; dieBody.vz = vz;
    replay.history.length = 0;
    dieBody.wx = wx; dieBody.wy = wy; dieBody.wz = wz;
    state.phase = 'IN_FLIGHT';
    state.maxY = dieBody.y;
    state.isOverTablePlane = BD.checkOverTable(dieBody.x, dieBody.z);
    BD.promptTxt(isHumanDef() ? 'WAIT FOR DIE TO CLEAR TABLE!' : g.badge + ' IN FLIGHT...', 'Red Ring = Over Table Fault • Green Ring = Legal Catch!', true);
  };

  function aiToss() {
    if (state.phase !== 'AI_WAIT' || state.gameOverTriggered) return;
    const dCfg = BD.curDiff();
    const r = Math.random();
    const gKey = r < 0.34 ? 'PINCH' : (r < 0.68 ? 'ROLL' : 'FLAT');
    const g = GRIPS[gKey];
    const drop = gKey === 'PINCH' && Math.random() < 0.55;
    const overP = dCfg.id === 'PRO' ? 0.03 : (dCfg.id === 'VARSITY' ? 0.07 : 0.12);
    const p = drop ? (0.16 + Math.random() * 0.16) : (Math.random() < overP ? (0.85 + Math.random() * 0.11) : (gKey === 'FLAT' ? 0.68 + Math.random() * 0.11 : 0.44 + Math.random() * 0.34));
    const low = Math.random() < (state.diff === 'PRO' ? 0.10 : 0.16);
    BD.syncGripUI(gKey, 'CPU:');
    BD.toast('CPU: ' + g.badge, g.sub + ' INCOMING!', g.css, 950);

    const peakY = low ? (C.SKY_Y - 0.24) : (C.SKY_Y + (dCfg.id === 'PRO' ? 0.55 : 0.38) + Math.random() * (dCfg.id === 'PRO' ? 0.95 : 0.72));
    const grav = Math.abs(C.GRAVITY);
    const vy = Math.sqrt(Math.max(2, 2 * grav * (peakY - dieBody.y)));
    const t = (vy / grav) + Math.sqrt(Math.max(0.05, 2 * (peakY - C.TABLE_Y) / grav));
    const tz = pwrToZ(p, 'FAR');
    let tx = (Math.random() - 0.5) * (C.TABLE_W * 0.72);
    if (BD.powerups && BD.powerups.gate.active && BD.powerups.gate.ownerSide === 'FAR' && !drop && p >= 0.36 && Math.random() < 0.52) {
      const vzEst = (tz - dieBody.z) / t;
      const tGate = vzEst > 0.05 ? ((0.52 - dieBody.z) / vzEst) : (t * 0.72);
      const predX = BD.powerups.getPredictedGateX(tGate);
      if (typeof predX === 'number') {
        const fracAtGate = THREE.MathUtils.clamp(tGate / t, 0.5, 0.92);
        tx = THREE.MathUtils.clamp((predX / fracAtGate) + (Math.random() - 0.5) * 0.09, -0.52, 0.52);
      }
    } else if (gKey === 'FLAT' && p > 0.64 && p <= 0.82) {
      const spread = dCfg.id === 'PRO' ? 0.05 : 0.085;
      tx = (Math.random() < 0.5 ? -C.CUP_X : C.CUP_X) + (Math.random() - 0.5) * spread;
    }
    BD.launchDie((tx - dieBody.x) / t, vy, (tz - dieBody.z) / t, g.pitch, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, drop, gKey, p);
  }

  function shapeRicochet(tSide, fromCup) {
    const defDir = tSide === 'NEAR' ? 1 : -1;
    const arCfg = BD.ARENAS[state.arena] || BD.ARENAS.BACKYARD;
    const iceActive = (BD.powerups && BD.powerups.activeOffItem === 'ICE_COAT');
    const k = BD.curDiff().kick * (state.mode === 'TUTORIAL' ? 1.0 : arCfg.skidMult) * (iceActive ? 1.30 : 1.0);
    if (state.mode === 'TUTORIAL' && tSide === 'NEAR') {
      if (tut.step === 3) {
        dieBody.vy = 3.25; dieBody.vz = 1.48; dieBody.vx = THREE.MathUtils.clamp(dieBody.vx, -0.75, 0.75);
        return;
      }
      if (tut.step === 4) {
        dieBody.vy = 1.55; dieBody.vz = 0.92; dieBody.vx = THREE.MathUtils.clamp(dieBody.vx, -0.45, 0.45);
        return;
      }
    }

    // Drop-height kinetic energy factor: 2.65m Sky toss hits at ~6.1 m/s; 3.9m moonball hits at ~7.8+ m/s
    const imp = state.lastImpactSpd || 6.4;
    const eScale = THREE.MathUtils.clamp(imp / 6.1, 0.85, 1.45);
    const tilt = state.lastCornerTilt || 0.5; // 0 = flat face, 1 = sharp corner strike

    if (fromCup) {
      // Violent plastic-rim ricochet proportional to incoming drop velocity
      dieBody.vy = THREE.MathUtils.clamp(dieBody.vy * 0.82 * eScale, 2.1, 3.8);
      const cupSpd = (2.4 + imp * 0.30) * k;
      dieBody.vx = THREE.MathUtils.clamp(dieBody.vx * 1.45 * k * eScale, -cupSpd, cupSpd);
      dieBody.vz = THREE.MathUtils.clamp(dieBody.vz * 1.35 * k * eScale, -cupSpd * 0.8, cupSpd);
      if (Math.hypot(dieBody.vx, dieBody.vz) < 2.2 * k) {
        dieBody.vz = defDir * 2.4 * k;
      }
      return;
    }

    // Redirect downward impact energy into horizontal forward/lateral speed (flatter & faster off the wood)
    const inFwd = Math.max(0.6, dieBody.vz * defDir);
    if (state.activeGrip === 'ROLL') {
      // Topspin converts vertical drop energy into a scorching low liner off the back edge
      dieBody.vy = THREE.MathUtils.clamp(imp * (0.31 - tilt * 0.05), 1.65, 2.75);
      const skidVz = (inFwd * 1.34 + imp * (0.34 + tilt * 0.10)) * k * Math.sqrt(eScale);
      dieBody.vz = defDir * THREE.MathUtils.clamp(skidVz, 2.65 * k, 5.65 * k);
    } else if (state.activeGrip === 'PINCH') {
      if (state.isDrop && state.lastPower < 0.25) {
        // Intentional ultra-short backspin check/wash attempt
        dieBody.vy = THREE.MathUtils.clamp(imp * 0.36, 1.85, 2.95);
        dieBody.vz = defDir * THREE.MathUtils.clamp(inFwd * 0.32, -0.10, 0.65);
      } else {
        // High-spin backspin bite: pops crisply or darts laterally off a corner
        dieBody.vy = THREE.MathUtils.clamp(imp * (0.48 - tilt * 0.06), 2.55, 4.05);
        const checkVz = (inFwd * 0.68 + imp * 0.14 * tilt) * k;
        dieBody.vz = defDir * THREE.MathUtils.clamp(checkVz, 0.85 * k, 2.65 * k);
      }
    } else {
      // FLAT grip: clean energy transfer — high moonballs kick hard & fast off the plywood
      dieBody.vy = THREE.MathUtils.clamp(imp * (0.40 - tilt * 0.06), 2.05, 3.45);
      const flatVz = (inFwd * 1.12 + imp * (0.24 + tilt * 0.09)) * k * Math.sqrt(eScale);
      dieBody.vz = defDir * THREE.MathUtils.clamp(flatVz, 2.05 * k, 4.65 * k);
    }

    const maxLat = (2.6 + imp * 0.24) * k;
    dieBody.vx = THREE.MathUtils.clamp(dieBody.vx * k * eScale, -maxLat, maxLat);

    if (iceActive && !fromCup) {
      if (sfx.iceSkid) sfx.iceSkid();
      // Zero-friction frozen plywood: ultra-low hockey-puck laser!
      dieBody.vy = Math.min(dieBody.vy * 0.66, 1.95);
      dieBody.vz = defDir * Math.max(Math.abs(dieBody.vz) * 1.18, 3.85);
      BD.spawnBurst(dieBody.x, C.TABLE_Y + 0.03, dieBody.z, 0x67e8f9, 18);
    }

    if (BD.powerups && BD.powerups.activeOffItem === 'CHAOS_PEEL') {
      if (sfx.peel) sfx.peel();
      const jukeSign = (BD.rand() < 0.5 ? -1 : 1);
      dieBody.vx = jukeSign * THREE.MathUtils.clamp(Math.abs(dieBody.vx) * 1.35 + 1.85 * k, 1.9 * k, 3.85 * k);
      dieBody.wy = jukeSign * 30;
      BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, 0xfacc15, 14);
    }
  }

  function activateDef(tSide) {
    const dCfg = BD.curDiff();
    el('btnCallSky').classList.add('hidden');
    state.aiSky = false;
    state.phase = 'LIVE_DEFENSE';
    state.isCatchable = true;
    state.isOverTablePlane = BD.checkOverTable(dieBody.x, dieBody.z);
    if (isHumanDef()) {
      if (dCfg.slowDur > 0) {
        state.timeScale = dCfg.slowScale;
        state.slowTimer = dCfg.slowDur;
        el('vignette').className = 'slowmo';
      }
      if (state.mode === 'BOTH_SIDES') setCamPose(tSide, 'DEFENSE');
      if (state.hitCup) el('cupBadge').classList.remove('hidden');
    } else if (state.mode === 'VS_AI' && !state.aiCatch) {
      state.aiCatch = true;
      state.aiTimer = 0.14 + Math.random() * 0.19;
      if (state.isOverTablePlane && state.activeGrip === 'PINCH' && Math.random() < (dCfg.id === 'PRO' ? 0.05 : 0.11)) {
        state.aiFault = true;
        state.aiFaultTimer = 0.14;
      }
    }
    if (BD.powerups) BD.powerups.syncUI();
    syncHalo();
  }

  function sendOutcome(pts, reason, title, sub) {
    if (BD.isLocalDef()) BD.netSend({ type: 'ROUND_OUTCOME', pts: pts, reason: reason, title: title, sub: sub });
  }

  function faultOverTable(byAI) {
    if (state.phase === 'RESOLVING' || state.gameOverTriggered) return;
    if (BD.powerups) BD.powerups.hideBubble();
    if (state.mode === 'TUTORIAL') {
      sfx.fault();
      retryTutDrill('Over the Table! Wait until the ring turns GREEN past the edge (catching over wood awards Offense +1/+2 pts).', 'SWIPED WHILE RED (OVER TABLE)');
      return;
    }
    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    state.timeScale = 1.0;
    el('vignette').className = 'fault';
    later(function () { el('vignette').className = ''; }, 360);
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    if (!state.reachedSky) {
      sfx.whistle();
      BD.toast('LOW THROW! 0 PTS', 'NEVER CLEARED SKY LINE', '#fbbf24', 1700);
      sendOutcome(0, 'SKY', 'LOW SKY! 0 PTS', 'NEVER CLEARED SKY LINE');
      BD.finishTurn(0);
      return;
    }
    const pts = state.hitCup ? 2 : 1;
    sfx.fault();
    later(function () { sfx.chime(pts); }, 110);
    BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, 0xef4444, 18);
    const sub = state.hitCup ? 'CAUGHT CUP HIT OVER TABLE!' : 'CAUGHT BEFORE CLEARING TABLE PLANE!';
    BD.toast((byAI ? 'CPU EARLY CATCH! +' : '⚠️ OVER THE TABLE! +') + pts + (pts > 1 ? ' PTS' : ' PT'), sub, '#ef4444', 2000);
    sendOutcome(pts, 'FAULT', 'FRIEND EARLY CATCH! +' + pts + ' PT', sub);
    BD.finishTurn(pts);
  }

  function washOnTable() {
    if (state.phase === 'RESOLVING' || state.gameOverTriggered) return;
    if (BD.powerups) BD.powerups.hideBubble();
    if (state.mode === 'TUTORIAL') {
      sfx.tone(350, 220, 0.2, 'triangle', 0.16, true, 0);
      if (tut.step === 1 && (state.activeGrip === 'ROLL' || state.activeGrip === 'PINCH')) {
        advanceTutStep('Pinch backspin stalled for a 0-pt Table Wash — spin mastered!');
      } else {
        retryTutDrill('Died on the table (0-pt Wash)! Hold slightly longer so your bounce kicks off the far edge.', 'TABLE WASH (0 PTS)');
      }
      return;
    }
    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    state.timeScale = 1.0;
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    sfx.tone(350, 220, 0.2, 'triangle', 0.16, true, 0);
    BD.toast('🫤 DIED ON TABLE! WASH • 0 PTS', 'NO POINTS AWARDED', '#cbd5e1', 1850);
    sendOutcome(0, 'WASH', '🫤 DIED ON TABLE! WASH • 0 PTS', 'TURN IS A WASH');
    BD.finishTurn(0);
  }

  BD.callSkyLow = function (byAI, fromRemote) {
    if ((state.phase !== 'IN_FLIGHT' && state.phase !== 'LIVE_DEFENSE') || state.reachedSky) return;
    if (BD.powerups) BD.powerups.hideBubble();
    if (state.mode === 'TUTORIAL') {
      sfx.whistle();
      if (tut.step === 2 && !state.bouncedTarget && !state.hitCup) {
        advanceTutStep('Great eye! Calling "SKY!" before table impact wipes out low throws!');
      } else {
        retryTutDrill('Too late — call "SKY / LOW" while the die is still in the air before it bounces!', 'CALL BEFORE BOUNCE');
      }
      return;
    }
    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    el('btnCallSky').classList.add('hidden');
    el('liveTag').classList.add('hidden');
    sfx.whistle();
    const t = fromRemote ? '🚨 FRIEND CALLED LOW!' : (byAI ? '🚨 CPU CALLED LOW!' : '🚨 SKY CALLED!');
    BD.toast(t, 'LOW THROW WHISTLED DEAD • 0 PTS', '#fbbf24', 1700);
    if (!fromRemote && BD.isLocalDef()) BD.netSend({ type: 'CALL_SKY' });
    BD.finishTurn(0);
  };

  function scoreFireCupSink(cup) {
    if (state.phase === 'RESOLVING' || state.gameOverTriggered) return;
    if (BD.powerups) { BD.powerups.hideBubble(); BD.powerups.igniteCup(cup); }
    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    state.timeScale = 1.0;
    el('vignette').className = '';
    el('btnCallSky').classList.add('hidden');
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    dieBody.x = cup.x;
    dieBody.y = C.TABLE_Y + C.CUP_H * 0.55;
    dieBody.z = cup.z;
    if (!state.reachedSky) {
      sfx.whistle();
      BD.toast('LOW FIRE THROW! 0 PTS', 'DID NOT CLEAR SKY LINE', '#fb7185', 1800);
      sendOutcome(0, 'SKY', 'LOW FIRE THROW! 0 PTS', 'BELOW SKY LINE');
      BD.finishTurn(0);
      return;
    }
    if (BD.powerups) BD.powerups.confirmPendingGateClaim();
    if (BD.triggerCupSplash) BD.triggerCupSplash(cup);
    if (BD.spawnImpactShockwave) BD.spawnImpactShockwave(cup.x, C.TABLE_Y + C.CUP_H, cup.z, 0xff4500, 'FIRE');
    if (BD.spawnComicPop) BD.spawnComicPop(cup.x, C.TABLE_Y + C.CUP_H + 0.12, cup.z, 'BLAZE! +3', '#fb923c', 'CUP ON FIRE!');
    BD.shakeScreen(0.065, 0.24);
    if (BD.haptic) BD.haptic([30, 40, 55]);
    if (state.offense === 'NEAR' && BD.locker) BD.locker.recordStat('sinks', 1);
    if (sfx.fireSink) sfx.fireSink(); else sfx.sink();
    BD.toast('🔥 BLAZING SINK! +3 PTS', 'CUP CAUGHT FIRE • COUNTS AS A SINK! 🔥', '#f97316', 2250);
    sendOutcome(3, 'SINK', '🔥 BLAZING SINK! +3 PTS', 'CUP CAUGHT FIRE • AUTOMATIC SINK!');
    if (state.mode !== 'ONLINE') {
      startSinkReplay(cup, true, function () { BD.finishTurn(3); });
    } else {
      BD.finishTurn(3);
    }
  }

  function resolveStickyTrap() {
    if (state.phase === 'RESOLVING' || state.gameOverTriggered) return;
    if (BD.powerups) BD.powerups.hideBubble();
    BD.freezeDie();
    dieBody.y = C.TABLE_Y + C.DIE_HALF + 0.004;
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    state.timeScale = 1.0;
    el('vignette').className = '';
    el('btnCallSky').classList.add('hidden');
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    if (sfx.stickySplat) sfx.stickySplat();
    if (BD.spawnImpactShockwave) BD.spawnImpactShockwave(dieBody.x, C.TABLE_Y, dieBody.z, 0xeab308, null);
    if (BD.spawnComicPop) BD.spawnComicPop(dieBody.x, C.TABLE_Y + 0.10, dieBody.z, 'GLUED!', '#facc15', 'ZERO BOUNCE!');
    BD.spawnBurst(dieBody.x, C.TABLE_Y + 0.04, dieBody.z, 0xf59e0b, 20);
    BD.toast('🍯 STUCK IN TRAP! 0 PTS', 'GLUED DEAD ON IMPACT • ZERO BOUNCE!', '#eab308', 2000);
    sendOutcome(0, 'WASH', '🍯 STUCK IN STICKY TRAP! 0 PTS', 'GLUED DEAD • ZERO BOUNCE!');
    BD.finishTurn(0);
  }

  function scoreSink(cup) {
    if (state.phase === 'RESOLVING' || state.gameOverTriggered) return;
    if (BD.powerups) BD.powerups.hideBubble();
    if (state.mode === 'TUTORIAL') {
      dieBody.x = cup.x; dieBody.y = C.TABLE_Y + C.CUP_H * 0.5; dieBody.z = cup.z;
      sfx.sink();
      BD.spawnBurst(cup.x, C.TABLE_Y + C.CUP_H, cup.z, 0xf59e0b, 26);
      if (!state.reachedSky) {
        retryTutDrill('Right in the cup, but too flat! Swipe taller upward to clear the Sky Line.', 'LOW SINK (0 PTS)');
      } else {
        state.p1 += 3; BD.syncScoreUI();
        advanceTutStep('3-POINT SOLO CUP SINK!! Splash down!');
      }
      return;
    }
    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    dieBody.x = cup.x; dieBody.y = C.TABLE_Y + C.CUP_H * 0.5; dieBody.z = cup.z;
    sfx.sink();
    BD.spawnBurst(cup.x, C.TABLE_Y + C.CUP_H, cup.z, 0xf59e0b, 26);
    if (!state.reachedSky) {
      BD.toast('LOW SINK! 0 PTS', 'DID NOT CLEAR SKY LINE', '#fb7185', 1800);
      sendOutcome(0, 'SKY', 'LOW SINK! 0 PTS', 'BELOW SKY LINE');
      BD.finishTurn(0);
    } else {
      if (BD.powerups) BD.powerups.confirmPendingGateClaim();
      if (BD.triggerCupSplash) BD.triggerCupSplash(cup);
      if (BD.spawnImpactShockwave) BD.spawnImpactShockwave(cup.x, C.TABLE_Y + C.CUP_H, cup.z, 0xfbbf24, null);
      if (BD.spawnComicPop) BD.spawnComicPop(cup.x, C.TABLE_Y + C.CUP_H + 0.12, cup.z, 'SPLASH! +3', '#fde047', 'SOLO CUP SINK!');
      BD.shakeScreen(0.055, 0.22);
      if (BD.haptic) BD.haptic([25, 35, 50]);
      if (state.offense === 'NEAR' && BD.locker) BD.locker.recordStat('sinks', 1);
      sfx.chime(3);
      BD.toast('🥤 SINK! +3 PTS', 'SPLASH DOWN IN THE SOLO CUP! 🍻', '#fbbf24', 2100);
      sendOutcome(3, 'SINK', '🥤 SINK! +3 PTS', 'SPLASH DOWN IN THE SOLO CUP!');
      if (state.mode !== 'ONLINE') {
        startSinkReplay(cup, false, function () { BD.finishTurn(3); });
      } else {
        BD.finishTurn(3);
      }
    }
  }

  function resolveFloor() {
    if (state.phase === 'RESOLVING' || state.gameOverTriggered) return;
    if (BD.powerups) BD.powerups.hideBubble();
    if (state.mode === 'TUTORIAL') {
      if (tut.step === 2) { retryTutDrill('It bounced first! Tap 🚨 CALL LOW! while the flat throw is still airborne.', 'TAP CALL LOW FASTER'); return; }
      if (tut.step === 3) { retryTutDrill('Uncaught bounce (+1 pt to Offense)! Wait for GREEN RING and swipe across the die.', 'MISSED CATCH — TRY AGAIN'); return; }
      if (tut.step === 4) {
        const msg = state.fifaPopped
          ? 'Great FIFA kick! Now swipe across the popped-up die to finish the save!'
          : 'Dropped to grass! Wait for the ORANGE ring below table height and flick UPWARD!';
        retryTutDrill(msg, state.fifaPopped ? 'SNAG AFTER FIFA KICK' : 'FLICK UP IN ORANGE ZONE');
        return;
      }
      if (!state.reachedSky && !state.bouncedOwn) {
        retryTutDrill('Too flat! Swipe taller & faster UPWARD so your arc clears the 2.65m Sky Line.', 'BELOW SKY LINE');
        return;
      }
      if (state.bouncedOwn) {
        retryTutDrill('Hit your own half short! Hold down a moment longer to charge more power.', 'SHORT ON OWN HALF');
        return;
      }
      if (!state.bouncedTarget && !state.hitCup) {
        const longMiss = Math.abs(dieBody.z) > C.TABLE_HALF_L;
        retryTutDrill(longMiss ? 'Missed the table long — hold slightly shorter before swiping up!' : 'Missed wide — swipe straighter up toward the red cups!', longMiss ? 'OVERTHROWN LONG' : 'MISSED WIDE');
        return;
      }
      if (tut.step === 0) {
        state.p1 += 1; BD.syncScoreUI();
        advanceTutStep('Clean Sky-legal bounce on the far table (+1 pt)!');
      } else if (tut.step === 1) {
        if (state.activeGrip !== 'ROLL' && state.activeGrip !== 'PINCH') {
          retryTutDrill('Nice bounce, now tap 🌀 Roll or 🤏 Pinch at the bottom first to feel spin physics!', 'SELECT ROLL OR PINCH GRIP');
        } else {
          state.p1 += 1; BD.syncScoreUI();
          advanceTutStep(GRIPS[state.activeGrip].badge + ' spin kick landed cleanly!');
        }
      } else if (tut.step === 5) {
        if (state.hitCup) {
          state.p1 += 2; BD.syncScoreUI();
          advanceTutStep('2-Point Solo Cup Hit! Ready for real matches!');
        } else {
          tut.hits6++;
          state.p1 += 1; BD.syncScoreUI();
          if (tut.hits6 >= 2) advanceTutStep('2 clean points scored — you graduated Beer Die 101!');
          else retryTutDrill('Clean 1-pt bounce (1/2)! Land 1 more bounce — or aim at the red Solo cups for 2 or 3 pts!', '1/2 POINTS — ONE MORE!');
        }
      }
      return;
    }

    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    state.timeScale = 1.0;
    el('vignette').className = '';
    el('btnCallSky').classList.add('hidden');
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    if (state.reachedSky && (state.bouncedTarget || state.hitCup) && !state.bouncedOwn) {
      const pts = state.hitCup ? 2 : 1;
      if (pts === 2 && state.offense === 'NEAR' && BD.locker) BD.locker.recordStat('cupHits', 1);
      sfx.chime(pts);
      const t = pts === 2 ? '🥤 CUP HIT! +2 PTS' : 'TABLE BOUNCE! +1 PT';
      const s = pts === 2 ? 'UNCAUGHT CUP DEFLECTION!' : 'UNCAUGHT ON THE LAWN!';
      BD.toast(t, s, pts === 2 ? '#e879f9' : '#34d399', 1850);
      BD.spawnBurst(dieBody.x, 0.05, dieBody.z, pts === 2 ? 0xe879f9 : 0x34d399, 16);
      sendOutcome(pts, 'SCORE', t, s);
      BD.finishTurn(pts);
    } else {
      const tDirMiss = state.offense === 'NEAR' ? -1 : 1;
      const sailedLong = !state.bouncedOwn && !state.bouncedTarget && !state.hitCup && (dieBody.z * tDirMiss > C.TABLE_HALF_L + 0.03);
      const t = (!state.reachedSky && !state.bouncedOwn)
        ? 'LOW SKY! 0 PTS'
        : (sailedLong ? '🚀 SAILED LONG! 0 PTS' : 'MISS! 0 PTS');
      const s = sailedLong ? 'OVERPOWERED PAST THE TABLE!' : 'NO SCORE ON PLAY';
      if (sailedLong && BD.spawnComicPop) {
        BD.spawnComicPop(dieBody.x, 0.22, dieBody.z, 'AIRBALL!', '#fb7185', 'TOO MUCH POWER!');
      }
      BD.toast(t, s, '#fb7185', 1650);
      sendOutcome(0, 'MISS', t, s);
      BD.finishTurn(0);
    }
  }

  function doSnag(byAI) {
    if (state.phase === 'RESOLVING' || state.gameOverTriggered) return;
    if (BD.powerups) BD.powerups.hideBubble();
    if (BD.checkOverTable(dieBody.x, dieBody.z)) { faultOverTable(byAI); return; }
    if (state.mode === 'TUTORIAL') {
      sfx.snag();
      BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, 0x34d399, 18);
      if (tut.step === 4 && !state.fifaPopped) {
        retryTutDrill('Nice snag! For Lesson 5, let it drop below table height into the ORANGE ring first, then flick UP to FIFA kick!', 'LET IT DROP TO FIFA ZONE');
        return;
      }
      advanceTutStep(state.fifaPopped ? 'LEGENDARY FIFA KICK + ONE-HAND SAVE!! 🔥' : 'Clean one-handed snag past the table plane (0 pts)!');
      return;
    }
    BD.freezeDie();
    state.phase = 'RESOLVING';
    state.isCatchable = false;
    state.timeScale = 1.0;
    el('vignette').className = '';
    el('liveTag').classList.add('hidden');
    el('radarPill').classList.add('hidden');
    const isDive = !!state.defDiveSave;
    if (isDive && sfx.dive) sfx.dive();
    sfx.snag();
    const isMega = (BD.powerups && BD.powerups.activeDefItem === 'MEGA_GLOVE');
    if (BD.triggerCatchHand) BD.triggerCatchHand(dieBody.x, dieBody.y, dieBody.z, isMega ? 'MEGA' : (isDive ? 'DIVE' : 'SNAG'));
    if (BD.spawnComicPop) BD.spawnComicPop(dieBody.x, dieBody.y + 0.06, dieBody.z, isDive ? 'LAYOUT!' : 'SNAG!', isDive ? '#38bdf8' : '#34d399', '0 PTS!');
    if (isDive) {
      BD.shakeScreen(0.048, 0.20);
      if (!byAI) {
        state.camRoll = (dieBody.x >= humanDef.x ? -0.14 : 0.14);
        humanDef.diveAge = 0.001;
        humanDef.diveRecoverSounded = false;
        if (sfx.turfSkid) sfx.turfSkid();
        if (BD.spawnTurfSkidTrail) {
          BD.spawnTurfSkidTrail(dieBody.x * 0.75 + humanDef.x * 0.25, dieBody.z * 0.65 + humanDef.z * 0.35, dieBody.vx * 0.5, dieBody.vz * 0.5, 1.6);
        }
        if (BD.spawnTurfSkidStreak) {
          BD.spawnTurfSkidStreak(humanDef.x, humanDef.z, Math.atan2(dieBody.x - humanDef.x, dieBody.z - humanDef.z));
        }
      }
    }
    if (BD.haptic && !byAI) BD.haptic(isDive ? [22, 30, 25] : 18);
    if (!byAI && state.offense === 'FAR' && BD.locker) {
      BD.locker.recordStat('snags', 1);
      if (state.fifaPopped) BD.locker.recordStat('fifaSaves', 1);
      if (isDive) BD.locker.recordStat('diveSaves', 1);
    }
    BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, isDive ? 0x38bdf8 : 0x34d399, isDive ? 24 : 18);
    const cooledOff = (state.offense === 'NEAR' && state.onFireNear) || (state.offense === 'FAR' && state.onFireFar);
    if (cooledOff && sfx.coolOff) sfx.coolOff();
    const t = byAI
      ? (isDive ? '⚡ CPU DIVING SAVE!!' : (cooledOff ? '🧊 CPU COOLED YOU OFF!' : 'CPU SNAGGED!'))
      : (isDive ? '⚡ FULL-LAYOUT DIVE SAVE!!' : (cooledOff ? '🧊 HEATER SHUT DOWN!' : (state.fifaPopped ? 'FIFA SAVE!! 🔥' : (state.bobbles > 0 ? 'TIP-DRILL SAVE!' : 'ONE-HAND SNAG!'))));
    const subTxt = isDive ? 'FULL-EXTENSION SIDELINE LAYOUT • 0 PTS' : 'CLEAN OFF-TABLE CATCH • 0 PTS';
    BD.toast(t, subTxt, isDive ? '#38bdf8' : '#34d399', 1900);
    sendOutcome(0, isDive ? 'DIVE_SNAG' : 'SNAG', isDive ? '⚡ FRIEND DIVING SAVE! (0 PTS)' : 'FRIEND SNAGGED! (0 PTS)', subTxt);
    BD.finishTurn(0);
  }

  function doBobble(byAI) {
    if (BD.checkOverTable(dieBody.x, dieBody.z)) { faultOverTable(byAI); return; }
    state.bobbles++;
    sfx.bobble();
    if (BD.triggerCatchHand) BD.triggerCatchHand(dieBody.x, dieBody.y, dieBody.z, 'BOBBLE');
    if (BD.spawnComicPop) BD.spawnComicPop(dieBody.x, dieBody.y + 0.06, dieBody.z, 'BOINK!', '#fbbf24', 'TIP DRILL!');
    if (!byAI && BD.haptic) BD.haptic(12);
    dieBody.vx *= 0.36;
    dieBody.vz *= 0.38;
    dieBody.vy = 3.18;
    BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, 0xfbbf24, 10);
    if (BD.isLocalDef()) BD.netSend({ type: 'BOBBLE', x: dieBody.x, y: dieBody.y, z: dieBody.z, vx: dieBody.vx, vy: dieBody.vy, vz: dieBody.vz });
    if (!byAI) {
      el('vignette').className = 'bobble';
      later(function () { el('vignette').className = ''; }, 240);
      BD.toast('BOBBLE! TIP DRILL!', 'SWIPE AGAIN TO SNAG IT!', '#fbbf24', 1000);
    }
  }

  function doFifa(byAI) {
    if (state.fifaUsed || state.phase !== 'LIVE_DEFENSE' || BD.checkOverTable(dieBody.x, dieBody.z)) return;
    state.fifaUsed = true;
    state.fifaPopped = true;
    state.inFifa = false;
    el('fifaBadge').classList.add('hidden');
    el('vignette').className = '';
    sfx.fifa();
    BD.shakeScreen(0.038, 0.14);
    if (!byAI && BD.haptic) BD.haptic([18, 25]);
    BD.triggerFifaVisual(dieBody.x, dieBody.y, dieBody.z);
    if (BD.spawnComicPop) BD.spawnComicPop(dieBody.x, dieBody.y + 0.08, dieBody.z, 'BOOT!', '#fb923c', 'FIFA SAVE!');
    BD.spawnBurst(dieBody.x, dieBody.y, dieBody.z, 0xf97316, 18);
    dieBody.y = Math.max(dieBody.y, 0.18);
    dieBody.vx *= 0.25;
    dieBody.vz *= 0.25;
    dieBody.vy = 4.35;
    syncHalo();
    if (BD.isLocalDef()) BD.netSend({ type: 'FIFA_KICK', x: dieBody.x, y: dieBody.y, z: dieBody.z, vx: dieBody.vx, vy: dieBody.vy, vz: dieBody.vz });
    BD.toast(byAI ? 'CPU FIFA KICK!' : '⚽ FIFA KICK SAVE!', 'BOOTED UP — SNAG IT!', '#fb923c', 1100);
  }

  BD.finishTurn = function (pts) {
    if (state.gameOverTriggered) return;
    BD.stopHold();
    el('gripDock').classList.add('hidden');
    BD.freezeDie();
    sfx.killGameplay();
    if (BD.powerups) BD.powerups.cancelPendingGateClaim();
    let ignitedSide = null;
    if (pts > 0) {
      if (state.offense === 'NEAR') {
        state.p1 += pts;
        state.streakNear++;
        if (BD.locker) {
          BD.locker.recordStat('totalPts', pts);
          BD.locker.recordStreak(state.streakNear);
        }
        if (state.streakNear >= 3 && !state.onFireNear) {
          state.onFireNear = true;
          ignitedSide = 'NEAR';
        }
      } else {
        state.p2 += pts;
        state.streakFar++;
        if (state.streakFar >= 3 && !state.onFireFar) {
          state.onFireFar = true;
          ignitedSide = 'FAR';
        }
      }
      if (pts >= 2) {
        state.lastDunkedSide = state.offense === 'NEAR' ? 'FAR' : 'NEAR';
      }
    } else {
      if (state.offense === 'NEAR') { state.streakNear = 0; state.onFireNear = false; }
      else { state.streakFar = 0; state.onFireFar = false; }
    }
    BD.syncScoreUI();
    if (ignitedSide && state.mode !== 'TUTORIAL') {
      if (sfx.heater) sfx.heater();
      setTimeout(function () {
        if (!state.gameOverTriggered) {
          const who = ignitedSide === 'NEAR' ? '🔥 YOU ARE ON FIRE!!' : (state.mode === 'ONLINE' ? '🔥 FRIEND IS ON FIRE!' : '🔥 CPU IS ON FIRE!');
          BD.toast(who, '3-SCORE HEATER • TIGHTER AIM RETICLE!', '#f97316', 1450);
        }
      }, 650);
    }
    if ((state.p1 >= 7 || state.p2 >= 7) && Math.abs(state.p1 - state.p2) >= 2) {
      state.gameOverTriggered = true;
      if (BD.locker && state.mode !== 'TUTORIAL') {
        BD.locker.recordStat('matches', 1);
        if (state.p1 > state.p2) BD.locker.recordStat('wins', 1);
      }
      clearTimers();
      state.phase = 'GAMEOVER';
      BD.freezeDie();
      sfx.killGameplay();
      const won = state.p1 > state.p2;
      sfx.triad(state.mode === 'BOTH_SIDES' ? true : won);
      el('overEmoji').textContent = (state.mode !== 'BOTH_SIDES' && !won) ? '🍺' : '🏆';
      el('overTitle').textContent = state.mode === 'BOTH_SIDES'
        ? (won ? 'SOUTH WINS!' : 'NORTH WINS!')
        : (won ? 'YOU WIN!' : (state.mode === 'ONLINE' ? 'FRIEND WINS!' : 'CPU WINS!'));
      el('overSub').textContent = 'Final Score: ' + state.p1 + ' — ' + state.p2;
      el('gameOverModal').classList.remove('hidden');
      return;
    }
    sfx.restore();
    later(function () {
      if (state.phase === 'MENU' || state.gameOverTriggered) return;
      state.turnId++;
      state.offense = state.offense === 'NEAR' ? 'FAR' : 'NEAR';
      BD.setupTurn();
    }, 1750);
  };

  // =====================================================================
  // 4. 120Hz CAPPED RIGID-BODY PHYSICS ENGINE
  // =====================================================================
  const _q = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _ax = new THREE.Vector3(), _c = new THREE.Vector3();

  function stepPhysics(dt) {
    if (state.remoteFloorTimer > 0 && BD.isRemoteDef() && state.phase !== 'RESOLVING') {
      state.remoteFloorTimer -= dt;
      if (state.remoteFloorTimer <= 0) resolveFloor();
      return;
    }
    if (!dieBody.active || dieBody.frozen || state.phase === 'MENU' || state.phase === 'GAMEOVER' || state.gameOverTriggered) return;

    const dCfg = BD.curDiff();
    const remoteDef = BD.isRemoteDef();
    const sdt = dt * state.timeScale * dCfg.sim;
    state.physAcc += sdt;
    const tSide = state.offense === 'NEAR' ? 'FAR' : 'NEAR';
    const tDir = tSide === 'NEAR' ? 1 : -1;

    let sub = 0;
    while (state.physAcc >= C.FIXED_DT && sub < 8) {
      state.physAcc -= C.FIXED_DT;
      sub++;
      dieBody.vy += C.GRAVITY * C.FIXED_DT;
      dieBody.vx *= (1 - 0.05 * C.FIXED_DT);
      dieBody.vy *= (1 - 0.05 * C.FIXED_DT);
      dieBody.vz *= (1 - 0.05 * C.FIXED_DT);
      if (state.bounces === 0 && Math.abs(state.windX) > 0.01) {
        const spinHold = (state.activeGrip === 'ROLL' || state.activeGrip === 'PINCH') ? 0.68 : 1.0;
        dieBody.vx += state.windX * spinHold * C.FIXED_DT;
      }
      if (BD.powerups) BD.powerups.applySubstepForces(C.FIXED_DT, tSide, tDir);
      dieBody.x += dieBody.vx * C.FIXED_DT;
      dieBody.y += dieBody.vy * C.FIXED_DT;
      dieBody.z += dieBody.vz * C.FIXED_DT;

      const wL = Math.hypot(dieBody.wx, dieBody.wy, dieBody.wz);
      if (wL > 0.001) {
        _q.set(dieBody.qx, dieBody.qy, dieBody.qz, dieBody.qw);
        _ax.set(dieBody.wx / wL, dieBody.wy / wL, dieBody.wz / wL);
        _dq.setFromAxisAngle(_ax, wL * C.FIXED_DT);
        _q.multiplyQuaternions(_dq, _q).normalize();
        dieBody.qx = _q.x; dieBody.qy = _q.y; dieBody.qz = _q.z; dieBody.qw = _q.w;
      }
      const damp = 1 - (state.bounces === 0 ? 0.05 : 0.18) * C.FIXED_DT;
      dieBody.wx *= damp; dieBody.wy *= damp; dieBody.wz *= damp;
      recordReplayFrame();

      // Sky Height Gate + Peak Tick
      if (state.bounces === 0 && !state.hitCup) {
        if (dieBody.y > state.maxY) {
          state.maxY = dieBody.y;
          if (world.skyTickMesh) {
            world.skyTickMesh.visible = true;
            world.skyTickMesh.position.set(THREE.MathUtils.clamp(dieBody.x, -0.8, 0.8), state.maxY, 0);
          }
        }
        if (!state.reachedSky && state.maxY >= C.SKY_Y) {
          state.reachedSky = true;
          el('skyChip').classList.remove('hidden');
          el('skyChip').textContent = 'SKY OK ✓';
          el('skyChip').style.color = '#34d399';
          if (world.skyDashMat) world.skyDashMat.color.setHex(0x34d399);
        }
        if (!state.flippedCam && dieBody.vy <= 0.1) {
          state.flippedCam = true;
          if (state.mode === 'BOTH_SIDES') {
            setCamPose(tSide, 'DEFENSE');
            const oppZ = getOpponentHomeZ();
            cpuDef.x = 0; cpuDef.z = oppZ; cpuDef.homeZ = oppZ;
            if (world.cpuDefGroup) world.cpuDefGroup.position.set(0, 0, oppZ);
            if (BD.resetStreetDefenderPose) BD.resetStreetDefenderPose(0, oppZ);
          }
          if (!state.reachedSky && !state.lowDetected) {
            state.lowDetected = true;
            el('skyChip').classList.remove('hidden');
            el('skyChip').textContent = 'LOW SKY!';
            el('skyChip').style.color = '#fb7185';
            if (isHumanDef()) el('btnCallSky').classList.remove('hidden');
            else if (state.mode === 'VS_AI' && Math.random() < dCfg.aiSkyP) {
              state.aiSky = true;
              state.aiSkyTimer = dCfg.id === 'PRO' ? 0.13 : 0.21;
            }
          }
        }
      }

      // 4 Solo Cups
      for (let i = 0; i < CUPS.length; i++) {
        const c = CUPS[i], dx = dieBody.x - c.x, dz = dieBody.z - c.z, dXZ = Math.hypot(dx, dz), topY = C.TABLE_Y + C.CUP_H;
        if (c.side === tSide && !state.bouncedOwn && dXZ < C.CUP_R_TOP * 0.72 && dieBody.y <= topY - 0.004 && dieBody.y >= C.TABLE_Y + 0.035 && dieBody.vy < 0) {
          c.wobble = 0.26; c.phase = 0;
          if (remoteDef) { BD.freezeDie(); state.remoteFloorTimer = 2.5; return; }
          if (BD.powerups && BD.powerups.activeOffItem === 'FIRE_DIE') scoreFireCupSink(c);
          else scoreSink(c);
          return;
        }
        const rimD = Math.hypot(dXZ - C.CUP_R_TOP, dieBody.y - topY);
        if (rimD < C.DIE_HALF * 0.95 && dieBody.vy < 1.3) {
          const nx = dXZ > 0.001 ? dx / dXZ : 0.6, nz = dXZ > 0.001 ? dz / dXZ : 0.6, imp = Math.hypot(dieBody.vx, dieBody.vy, dieBody.vz);
          state.lastImpactSpd = imp;
          dieBody.y += 0.012;
          dieBody.vx = nx * (1.55 + imp * 0.22);
          dieBody.vz = nz * (1.55 + imp * 0.22);
          dieBody.vy = Math.abs(dieBody.vy) * 0.52 + 1.25;
          c.wobble = 0.24;
          sfx.cup(imp);
          if (c.side === tSide && !state.bouncedOwn) {
            if (BD.powerups && BD.powerups.activeOffItem === 'FIRE_DIE') {
              c.wobble = 0.30;
              if (remoteDef) { BD.freezeDie(); state.remoteFloorTimer = 2.5; return; }
              scoreFireCupSink(c);
              return;
            }
            if (!state.hitCup) {
              BD.toast('🥤 CUP HIT!', '2 PTS AT STAKE — WAIT FOR EDGE!', '#e879f9', 1050);
              if (BD.spawnImpactShockwave) BD.spawnImpactShockwave(c.x, topY - 0.02, c.z, 0xe879f9, null);
              if (BD.spawnComicPop) BD.spawnComicPop(c.x, topY + 0.08, c.z, 'CLANK!', '#f472b6', '+2 CUP HIT!');
              state.fovBoost = Math.max(state.fovBoost || 0, 4.8);
            }
            state.hitCup = true;
            if (state.reachedSky && BD.powerups) BD.powerups.confirmPendingGateClaim();
            shapeRicochet(tSide, true);
            activateDef(tSide);
          }
        } else if (dieBody.y >= C.TABLE_Y && dieBody.y < topY && dXZ < C.CUP_R_TOP + C.DIE_HALF * 0.8) {
          const nx = dXZ > 0.001 ? dx / dXZ : 1, nz = dXZ > 0.001 ? dz / dXZ : 0, imp = Math.hypot(dieBody.vx, dieBody.vy, dieBody.vz);
          state.lastImpactSpd = imp;
          dieBody.x = c.x + nx * (C.CUP_R_TOP + C.DIE_HALF * 0.82);
          dieBody.z = c.z + nz * (C.CUP_R_TOP + C.DIE_HALF * 0.82);
          dieBody.vx = nx * (1.5 + imp * 0.20);
          dieBody.vz = nz * (1.5 + imp * 0.20);
          dieBody.vy = Math.max(dieBody.vy, 1.85);
          c.wobble = 0.22;
          sfx.cup(imp);
          if (c.side === tSide && !state.bouncedOwn) {
            if (BD.powerups && BD.powerups.activeOffItem === 'FIRE_DIE') {
              c.wobble = 0.30;
              if (remoteDef) { BD.freezeDie(); state.remoteFloorTimer = 2.5; return; }
              scoreFireCupSink(c);
              return;
            }
            if (!state.hitCup) {
              BD.toast('🥤 CUP HIT!', '2 PTS AT STAKE — WAIT FOR EDGE!', '#e879f9', 1050);
              if (BD.spawnImpactShockwave) BD.spawnImpactShockwave(c.x, topY - 0.02, c.z, 0xe879f9, null);
              if (BD.spawnComicPop) BD.spawnComicPop(c.x, topY + 0.08, c.z, 'CLANK!', '#f472b6', '+2 CUP HIT!');
              state.fovBoost = Math.max(state.fovBoost || 0, 4.8);
            }
            state.hitCup = true;
            if (state.reachedSky && BD.powerups) BD.powerups.confirmPendingGateClaim();
            shapeRicochet(tSide, true);
            activateDef(tSide);
          }
        }
      }

      // 8-Corner Table Bounce (Height-Driven Corner Torque & Horizontal Kick)
      if (Math.abs(dieBody.x) <= C.TABLE_HALF_W + C.DIE_HALF * 0.7 && Math.abs(dieBody.z) <= C.TABLE_HALF_L + C.DIE_HALF * 0.7 &&
          dieBody.y - C.DIE_HALF * 1.3 <= C.TABLE_Y && dieBody.y >= C.TABLE_Y - 0.055 && dieBody.vy < 0) {
        let pen = C.TABLE_Y - (dieBody.y - C.DIE_HALF);
        let lowCx = 0, lowCz = 0;
        if (world.LOCAL_CORNERS.length) {
          _q.set(dieBody.qx, dieBody.qy, dieBody.qz, dieBody.qw);
          for (let i = 0; i < 8; i++) {
            _c.copy(world.LOCAL_CORNERS[i]).applyQuaternion(_q);
            const p = C.TABLE_Y - (dieBody.y + _c.y);
            if (p > pen) {
              pen = p;
              lowCx = _c.x;
              lowCz = _c.z;
            }
          }
        }
        if (pen > 0) {
          dieBody.y += pen;
          const edge = Math.abs(dieBody.x) > C.TABLE_HALF_W - 0.048 || Math.abs(dieBody.z) > C.TABLE_HALF_L - 0.048;
          const spd = Math.abs(dieBody.vy);
          const cornerLever = THREE.MathUtils.clamp(Math.hypot(lowCx, lowCz) / (C.DIE_HALF * 1.15), 0, 1);
          state.lastImpactSpd = spd;
          state.lastCornerTilt = cornerLever;

          const arRest = (BD.ARENAS[state.arena] && state.mode !== 'TUTORIAL') ? BD.ARENAS[state.arena].bounceRest : 1.0;
          dieBody.vy = spd * (edge ? 0.56 : 0.68) * arRest;
          if (state.bounces === 0 && spd > 6.3) {
            BD.shakeScreen(Math.min(0.036, (spd - 5.8) * 0.014), 0.11);
            if (BD.haptic) BD.haptic(8);
          }
          dieBody.vz += -dieBody.wx * 0.052 - (lowCz / C.DIE_HALF) * spd * 0.14;
          const latChaos = (state.activeGrip === 'FLAT' ? 0.55 : 1.25) * (0.65 + cornerLever * 0.75) * THREE.MathUtils.clamp(spd / 6.0, 0.8, 1.45);
          dieBody.vx += -lowCx / C.DIE_HALF * spd * 0.18 + (BD.rand() - 0.5) * latChaos + (edge ? Math.sign(dieBody.x || (BD.rand() - 0.5)) * (0.85 + spd * 0.12) : 0);
          dieBody.wx = (BD.rand() - 0.5) * 24;
          dieBody.wy = (BD.rand() - 0.5) * 24;
          dieBody.wz = (BD.rand() - 0.5) * 18;
          sfx.wood(spd, edge);
          state.bounces++;
          if (!state.bouncedOwn && dieBody.z * tDir > 0.01 && BD.powerups && BD.powerups.checkStickyTrapCatch(tSide)) {
            if (state.reachedSky && BD.powerups) BD.powerups.confirmPendingGateClaim();
            if (remoteDef) { BD.freezeDie(); state.remoteFloorTimer = 2.5; return; }
            resolveStickyTrap();
            return;
          }
          if (state.bounces === 1 && !state.hitCup) {
            if (dieBody.z * tDir <= 0.01) {
              state.bouncedOwn = true;
              BD.toast('SHORT!', 'HIT OWN HALF • 0 PTS', '#fb7185', 1300);
            } else {
              state.bouncedTarget = true;
              if (state.reachedSky && BD.powerups) BD.powerups.confirmPendingGateClaim();
              shapeRicochet(tSide, false);
              const actOff = BD.powerups && BD.powerups.activeOffItem;
              const decType = actOff === 'FIRE_DIE' ? 'FIRE' : (actOff === 'ICE_COAT' ? 'ICE' : ((state.activeGrip === 'ROLL' || spd > 6.4) ? 'SKID' : null));
              const swHex = actOff === 'FIRE_DIE' ? 0xff4500 : (actOff === 'ICE_COAT' ? 0x67e8f9 : (GRIPS[state.activeGrip] ? GRIPS[state.activeGrip].hex : 0xfbbf24));
              if (BD.spawnImpactShockwave) BD.spawnImpactShockwave(dieBody.x, C.TABLE_Y, dieBody.z, swHex, decType);
              if (BD.spawnComicPop) {
                if (actOff === 'ICE_COAT') BD.spawnComicPop(dieBody.x, C.TABLE_Y + 0.08, dieBody.z, 'FROZEN!', '#67e8f9', 'ICE LASER!');
                else if (actOff === 'CHAOS_PEEL') BD.spawnComicPop(dieBody.x, C.TABLE_Y + 0.08, dieBody.z, 'SLIP!', '#facc15', 'TRICK JUKE!');
                else if (state.activeGrip === 'ROLL') BD.spawnComicPop(dieBody.x, C.TABLE_Y + 0.08, dieBody.z, 'SKID!', '#38bdf8', '');
                else if (state.activeGrip === 'PINCH' && state.isDrop) BD.spawnComicPop(dieBody.x, C.TABLE_Y + 0.08, dieBody.z, 'CHECK!', '#c084fc', '');
                else if (spd > 6.45 || edge) BD.spawnComicPop(dieBody.x, C.TABLE_Y + 0.08, dieBody.z, edge ? 'CORNER!' : 'THWACK!', '#fde047', '');
              }
              state.fovBoost = Math.max(state.fovBoost || 0, Math.min(6.2, (spd - 5.1) * 2.1));
              activateDef(tSide);
            }
          } else if (state.bounces >= 2) {
            dieBody.vx *= 0.7;
            dieBody.vz *= 0.7;
          }
        }
      }

      // Lawn Impact
      if (dieBody.y - C.DIE_HALF <= 0) {
        dieBody.y = C.DIE_HALF;
        if (remoteDef) { BD.freezeDie(); state.remoteFloorTimer = 2.5; return; }
        resolveFloor();
        return;
      }
    }
    if (state.physAcc >= C.FIXED_DT) state.physAcc = 0;


    // Dramatic Match-Point / Overtime Action Cam when a Sky-legal throw drops right toward a Solo cup!
    state.actionCamCup = null;
    const offPts = state.offense === 'NEAR' ? state.p1 : state.p2;
    const oppPts = state.offense === 'NEAR' ? state.p2 : state.p1;
    const canWinOnCup = (offPts + 3 >= 7) && ((offPts + 3) - oppPts >= 2);
    if ((state.isOvertime || canWinOnCup) && state.phase === 'IN_FLIGHT' && state.reachedSky && state.bounces === 0 && !state.hitCup && dieBody.vy < -1.2 && dieBody.y < C.TABLE_Y + 0.95 && dieBody.y > C.TABLE_Y + 0.05) {
      for (let i = 0; i < CUPS.length; i++) {
        const cp = CUPS[i];
        if (cp.side !== tSide) continue;
        if (Math.hypot(dieBody.x - cp.x, dieBody.z - cp.z) < 0.24) {
          state.actionCamCup = cp;
          if (state.slowTimer <= 0) {
            state.timeScale = 0.42;
            state.slowTimer = 0.08;
          }
          break;
        }
      }
    }

    // Spin Flight Ribbon Trail (3D Glowing Arcade Comet + Fallback Line)
    if (dieBody.active && world.ribbonGeo) {
      world.ribbonPts.push(dieBody.x, dieBody.y, dieBody.z);
      if (world.ribbonPts.length > C.MAX_RIBBON * 3) world.ribbonPts.splice(0, 3);
      for (let i = 0; i < world.ribbonPts.length; i++) world.ribbonBuf[i] = world.ribbonPts[i];
      world.ribbonGeo.attributes.position.needsUpdate = true;
      world.ribbonGeo.setDrawRange(0, world.ribbonPts.length / 3);
      if (state.arcadeFx && BD.updateCometRibbon) {
        BD.updateCometRibbon(world.ribbonPts);
      }
    }

    // Table-Plane Exit & FIFA Low-Grass Save Zone Detection
    const over = BD.checkOverTable(dieBody.x, dieBody.z);
    const fifaNow = state.phase === 'LIVE_DEFENSE' && state.isCatchable && !over && !state.fifaUsed &&
      dieBody.y < C.TABLE_Y - 0.06 && dieBody.y > 0.07;

    if (over !== state.isOverTablePlane || fifaNow !== state.inFifa) {
      const exitedPlane = state.isOverTablePlane && !over;
      state.isOverTablePlane = over;
      state.inFifa = fifaNow;
      if (exitedPlane && state.phase === 'LIVE_DEFENSE' && state.isCatchable && isHumanDef() && !state.clearedOnce) {
        state.clearedOnce = true;
        sfx.legal();
        // Automatic Adrenaline Dive Reflex Window when a wild bounce exits into your Stretch/Dive Zone!
        const hmExit = activeHustleMode();
        if (hmExit !== 'CLASSIC' && !state.diveSlowUsed) {
          const dExit = hmExit === 'TAP_DASH'
            ? calcAroundTableDist(humanDef.x, humanDef.z, dieBody.x, dieBody.z)
            : calcAroundTableDist(0, humanDef.homeZ, dieBody.x, dieBody.z);
          if (dExit > 1.40 && dExit <= 2.65) {
            state.diveSlowUsed = true;
            state.timeScale = Math.min(state.timeScale, 0.44);
            state.slowTimer = Math.max(state.slowTimer, 0.19);
            el('vignette').className = 'slowmo';
          }
        }
      }
      syncHalo();
      if (fifaNow && isHumanDef()) {
        el('vignette').className = 'fifa';
        if (state.mode === 'TUTORIAL' && tut.step === 4 && !tut.fifaSlowed) {
          tut.fifaSlowed = true;
          state.timeScale = 0.34;
          state.slowTimer = 0.55;
          setTutFeedback('⚽ ORANGE FIFA ZONE! Flick UPWARD through the die now!', '#fb923c');
        }
      } else if (!fifaNow && el('vignette').className === 'fifa') {
        el('vignette').className = '';
      }
    }

    if (state.mode === 'TUTORIAL' && tut.step === 2 && (state.bouncedTarget || state.hitCup)) {
      retryTutDrill('It hit the table! Call "SKY / LOW" while the flat throw is still in the air.', 'CALL BEFORE BOUNCE');
      return;
    }

    // Dies on Table = Wash (0 pts)
    if (state.isOverTablePlane && (state.bounces > 0 || state.hitCup)) {
      state.stallTime += sdt;
      if (dieBody.y <= C.TABLE_Y + C.DIE_HALF * 1.6 && Math.hypot(dieBody.vx, dieBody.vy, dieBody.vz) < 0.25) {
        state.restTime += sdt;
      } else {
        state.restTime = 0;
      }
      if (state.restTime > 0.42 || state.stallTime > 2.3) {
        if (remoteDef) { BD.freezeDie(); state.remoteFloorTimer = 2.5; return; }
        if (state.bouncedOwn) resolveFloor();
        else washOnTable();
        return;
      }
    }

    if (state.phase === 'LIVE_DEFENSE') {
      state.defSimElapsed += sdt;
      if (isHumanDef() && activeHustleMode() !== 'CLASSIC') syncHalo();
    }

    // Physical 3D CPU Sprint-Around-Table & Dive Defense
    if (state.mode === 'VS_AI') {
      if (world.cpuDefGroup) {
        const showCpu = shouldShowOpponentRig();
        world.cpuDefGroup.visible = showCpu;
        if (showCpu && state.offense === 'NEAR' && (state.phase === 'LIVE_DEFENSE' || (state.phase === 'IN_FLIGHT' && dieBody.vy < 0))) {
          let movedNow = false;
          if (cpuDef.reactLeft > 0) {
            cpuDef.reactLeft -= sdt;
          } else if (!cpuDef.diving) {
            const lookT = state.phase === 'LIVE_DEFENSE' ? 0.22 : 0.08;
            const tx = dieBody.x + dieBody.vx * lookT;
            const tz = state.phase === 'LIVE_DEFENSE' ? (dieBody.z + dieBody.vz * lookT) : Math.min(-1.42, dieBody.z);
            const mv = stepDefenderAroundTable(cpuDef, tx, tz, (dCfg.sprintSim || 2.85) * sdt);
            if (mv > 0.0005) {
              cpuDef.stride += mv * 9.8;
              movedNow = true;
            }
          } else if (cpuDef.diveSlide > 0) {
            cpuDef.diveSlide = Math.max(0, cpuDef.diveSlide - sdt);
            stepDefenderAroundTable(cpuDef, dieBody.x, dieBody.z, 1.45 * sdt);
            const safeSlide = clampOutsideBox(cpuDef.x, cpuDef.z, 1.24, 1.72);
            cpuDef.x = safeSlide.x;
            cpuDef.z = safeSlide.z;
          }
          world.cpuDefGroup.position.set(cpuDef.x, 0, cpuDef.z);
          if (BD.animateStreetDefender) {
            BD.animateStreetDefender(movedNow, cpuDef.stride, cpuDef.diving, cpuDef.diveDir, state.phase === 'LIVE_DEFENSE');
          }
        }
      }

      if (state.aiSky) {
        state.aiSkyTimer -= dt;
        if (state.aiSkyTimer <= 0) { state.aiSky = false; BD.callSkyLow(true, false); return; }
      }
      if (state.phase === 'LIVE_DEFENSE' && state.isCatchable) {
        if (state.aiFault && state.isOverTablePlane) {
          state.aiFaultTimer -= dt;
          if (state.aiFaultTimer <= 0) { state.aiFault = false; faultOverTable(true); return; }
        }
        if (state.aiCatch && !state.isOverTablePlane) {
          state.aiTimer -= dt;
          const megaAI = (BD.powerups && BD.powerups.activeDefItem === 'MEGA_GLOVE');
          const armR = (dCfg.armReach || 1.08) * (megaAI ? 1.38 : 1.0);
          const diveR = (dCfg.diveReach || 1.44) * (megaAI ? 1.28 : 1.0);
          const cpuBlockedByWood = segmentHitsBox(cpuDef.x, cpuDef.z, dieBody.x, dieBody.z, 0.58, 1.20);
          const cpuDist = cpuBlockedByWood ? 9.9 : calcAroundTableDist(cpuDef.x, cpuDef.z, dieBody.x, dieBody.z);

          if (!cpuBlockedByWood && cpuDist <= armR) {
            // CPU physically reached standing/running arm's reach!
            if (!state.fifaUsed && dieBody.y < C.TABLE_Y - 0.12 && dieBody.y > 0.14 && Math.random() < 0.32) {
              doFifa(true);
              state.aiTimer = 0.36;
              return;
            }
            if (state.aiTimer <= 0 && dieBody.y > 0.17) {
              state.aiCatch = false;
              const diffMod = (state.activeGrip === 'ROLL' ? 0.15 : 0) + (state.hitCup ? 0.17 : 0) + (state.isDrop ? 0.11 : 0) +
                              (BD.powerups && BD.powerups.activeOffItem === 'CHAOS_PEEL' ? 0.28 : 0) - (megaAI ? 0.24 : 0);
              const r = Math.random();
              if (r < dCfg.aiBase - diffMod * 0.42) doSnag(true);
              else if (r < Math.min(0.95, dCfg.aiBase + 0.17) - diffMod * 0.28 && state.bobbles === 0) {
                doBobble(true);
                state.aiCatch = true;
                state.aiTimer = 0.34;
              }
            }
          } else if (!cpuDef.diving && !cpuBlockedByWood && dieBody.vy < 0 && dieBody.y < 0.68 && dieBody.y > 0.14 && cpuDist <= diveR + 0.95) {
            // Die is dropping outside arm reach with clear exterior line-of-sight — commit to exterior sideline layout dive!
            cpuDef.diving = true;
            cpuDef.diveSlide = 0.38;
            if (BD.spawnTurfSkidTrail) BD.spawnTurfSkidTrail(cpuDef.x, cpuDef.z, dieBody.vx * 0.4, dieBody.vz * 0.4, 1.1);
            stepDefenderAroundTable(cpuDef, dieBody.x, dieBody.z, 0.22);
            const safeDivePos = clampOutsideBox(cpuDef.x, cpuDef.z, 1.24, 1.72);
            cpuDef.x = safeDivePos.x;
            cpuDef.z = safeDivePos.z;
            if (world.cpuDefGroup) world.cpuDefGroup.position.set(cpuDef.x, 0, cpuDef.z);
            cpuDef.diveDir = (dieBody.x >= cpuDef.x ? -1 : 1);
            if (BD.animateStreetDefender) BD.animateStreetDefender(false, cpuDef.stride, true, cpuDef.diveDir, true);
            if (cpuDist <= diveR) {
              state.aiCatch = false;
              const diveChance = Math.max(0.14, dCfg.aiBase * 0.50 - (state.hitCup ? 0.08 : 0));
              if (Math.random() < diveChance) {
                state.defDiveSave = true;
                doSnag(true);
              } else if (Math.random() < 0.26 && state.bobbles === 0) {
                doBobble(true);
              } else if (sfx.diveWhiff) {
                sfx.diveWhiff();
              }
            } else if (cpuDist <= diveR + 0.95) {
              // Visible desperation layout coming up short on fast front-rim ricochets!
              if (sfx.diveWhiff) sfx.diveWhiff();
              BD.spawnBurst(cpuDef.x, 0.06, cpuDef.z, 0x94a3b8, 8);
            }
          }
        }
      }
    }
  }

  // =====================================================================
  // 5. POINTER GESTURES (CANVAS-ISOLATED)
  // =====================================================================
  const _proj = new THREE.Vector3(), _camL = new THREE.Vector3();
  function projectDie() {
    if (!world.camera) return { x: -999, y: -999, front: false, lx: 0, ly: 0, dist: 2 };
    _camL.set(dieBody.x, dieBody.y, dieBody.z).applyMatrix4(world.camera.matrixWorldInverse);
    const front = _camL.z < -0.06;
    _proj.set(dieBody.x, dieBody.y, dieBody.z).project(world.camera);
    return {
      x: (_proj.x * 0.5 + 0.5) * window.innerWidth,
      y: (-_proj.y * 0.5 + 0.5) * window.innerHeight,
      front: front,
      lx: _camL.x,
      ly: _camL.y,
      dist: _camL.length()
    };
  }

  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function checkCatchSwipe(a, b) {
    if (!state.isCatchable || state.phase !== 'LIVE_DEFENSE' || input.caught || !isHumanDef()) return;
    if (Math.hypot(b.x - a.x, b.y - a.y) < 4) return;

    const s = projectDie();
    if (!s.front) return;
    const d = segDist(s.x, s.y, a.x, a.y, b.x, b.y);
    if (state.isOverTablePlane) {
      if (d <= 56) { input.caught = true; faultOverTable(false); }
      return;
    }

    const dCfg = BD.curDiff();
    const mega = (BD.powerups && BD.powerups.activeDefItem === 'MEGA_GLOVE');
    const hMode = activeHustleMode();
    const f0 = input.pts[0] || a;
    let snagR = dCfg.snagR * (mega ? 1.85 : 1.0);
    let bobbleR = dCfg.bobbleR * (mega ? 1.55 : 1.0);
    let isDiveAttempt = false;

    if (hMode === 'TAP_DASH') {
      const hBlocked = segmentHitsBox(humanDef.x, humanDef.z, dieBody.x, dieBody.z, 0.58, 1.20);
      const hDist = calcAroundTableDist(humanDef.x, humanDef.z, dieBody.x, dieBody.z) + (hBlocked ? 0.65 : 0);
      const maxArm = 1.48 * (mega ? 1.25 : 1.0);
      const maxDive = 2.28 * (mega ? 1.22 : 1.0);
      if (hDist > maxDive) {
        if (d <= bobbleR * 1.15 && humanDef.whiffCd <= 0) {
          humanDef.whiffCd = 0.35;
          if (sfx.diveWhiff) sfx.diveWhiff();
          BD.toast('🏃 OUT OF REACH! (' + hDist.toFixed(1) + 'm)', 'TAP ONCE TO DASH-BOOST CLOSER!', '#38bdf8', 950);
        }
        return;
      } else if (hDist > maxArm) {
        const swipeSpan = Math.hypot(b.x - f0.x, b.y - f0.y);
        if (swipeSpan < 26) return;
        isDiveAttempt = true;
        snagR *= 0.92;
        bobbleR *= 0.96;
      }
    } else if (hMode === 'DIVE_SWIPE') {
      const aroundD = calcAroundTableDist(0, humanDef.homeZ, dieBody.x, dieBody.z);
      const maxArm = 1.46 * (mega ? 1.25 : 1.0);
      const maxStretch = 2.18 * (mega ? 1.20 : 1.0);
      if (aroundD > maxStretch) {
        // Zone 3: Requires a LONG fast directional dive swipe AND enough bounce hangtime!
        const minSpan = Math.min(195, Math.min(window.innerWidth, window.innerHeight) * 0.31);
        const fullSpan = Math.hypot(b.x - f0.x, b.y - f0.y);
        const dStroke = segDist(s.x, s.y, f0.x, f0.y, b.x, b.y);
        if (dStroke > bobbleR * 1.15) return;
        if (fullSpan < minSpan) {
          if (d <= bobbleR && humanDef.whiffCd <= 0) {
            humanDef.whiffCd = 0.35;
            BD.toast('⚡ SWIPE LONGER TO DIVE!', 'FAR RICOCHET (' + aroundD.toFixed(1) + 'm)', '#c084fc', 900);
          }
          return;
        }
        const rDive = findPerimeterRoute(0, humanDef.homeZ, dieBody.x, dieBody.z, 0);
        const effSpd = (dCfg.sprintSim || 2.85) * (rDive.corners > 0 ? 0.86 : 1.04);
        const tNeeded = (dCfg.reactSim || 0.25) * 0.78 + rDive.corners * 0.12 + Math.max(0, aroundD - ((dCfg.diveReach || 1.44) + (mega ? 0.45 : 0.14))) / effSpd;
        if (state.defSimElapsed < tNeeded) {
          input.caught = true;
          if (sfx.diveWhiff) sfx.diveWhiff();
          if (BD.triggerCatchHand) BD.triggerCatchHand(dieBody.x * 0.65, Math.max(0.25, dieBody.y), humanDef.homeZ * 0.55 + dieBody.z * 0.45, 'WHIFF');
          state.camRoll = (dieBody.x >= 0 ? -0.11 : 0.11);
          humanDef.diveAge = 0.001;
          humanDef.diveRecoverSounded = false;
          if (BD.spawnTurfSkidTrail) BD.spawnTurfSkidTrail(dieBody.x * 0.55, humanDef.homeZ * 0.65 + dieBody.z * 0.35, 0, 0, 1.25);
          BD.toast('⚡ DIVE SHORT! TOO FAST!', 'NEEDED ' + tNeeded.toFixed(2) + 's HANGTIME (' + aroundD.toFixed(1) + 'm)', '#fb7185', 1200);
          return;
        }
        // Hangtime beat around-table sprint+dive time — execute full diving layout save!
        input.caught = true;
        state.defDiveSave = true;
        humanDef.x = dieBody.x * 0.72;
        humanDef.z = humanDef.homeZ * 0.3 + dieBody.z * 0.7;
        doSnag(false);
        return;
      } else if (aroundD > maxArm) {
        // Zone 2: Sideline stretch — tighter clean snag, outer edge forces Tip-Drill bobble
        snagR *= 0.68;
        bobbleR *= 1.06;
      }
    }

    if (state.inFifa && !state.fifaUsed && ((f0.y - b.y) > 15 || (a.y - b.y) > 5) && d <= (dCfg.fifaR || 92) * (mega ? 1.35 : 1.0)) {
      input.caught = true;
      doFifa(false);
      return;
    }
    if (d <= snagR) {
      input.caught = true;
      if (isDiveAttempt) state.defDiveSave = true;
      doSnag(false);
    } else if (d <= bobbleR && state.bobbles < 2) {
      input.caught = true;
      doBobble(false);
    }
  }

  function releaseToss() {
    const rawP = hold.power, ax = hold.ax, ay = hold.ay, st0 = hold.swipeT0 || hold.t0;
    BD.stopHold();
    if (state.phase !== 'READY_TOSS' || input.pts.length < 2) return;
    const last = input.pts[input.pts.length - 1], dy = ay - last.y, dx = last.x - ax;
    if (dy < 22) {
      BD.promptTxt('SWIPE UPWARD TO LAUNCH!', 'Hold for distance, then swipe UP for Sky Arc!', true);
      return;
    }

    const g = GRIPS[state.playerGrip] || GRIPS.FLAT;
    const onFireNow = (state.offense === 'NEAR' ? state.onFireNear : state.onFireFar);
    const fireTight = onFireNow ? 0.55 : 1.0;
    const pwr = THREE.MathUtils.clamp(rawP + (Math.random() - 0.5) * g.jitter * 2 * fireTight, 0.06, 1.0);
    const dtS = Math.max(0.02, (last.t - st0) / 1000);
    const spd = Math.hypot(dx, dy) / dtS;
    const arc = THREE.MathUtils.clamp((dy / Math.min(window.innerHeight * 0.42, 290)) * 0.86 + Math.min(0.25, spd / 8500), 0.05, 1.15);

    const peakY = (C.SKY_Y - 0.5) + arc * 1.48, grav = Math.abs(C.GRAVITY);
    const vy = Math.sqrt(Math.max(1.9, 2 * grav * Math.max(0.25, peakY - dieBody.y)));
    const fT = (vy / grav) + Math.sqrt(Math.max(0.05, 2 * Math.max(0.1, peakY - C.TABLE_Y) / grav));
    const tz = pwrToZ(pwr, state.offense), vz = (tz - dieBody.z) / fT;
    const rSign = state.offense === 'NEAR' ? 1 : -1;
    const aim = THREE.MathUtils.clamp(dx / (window.innerWidth * 0.36), -0.9, 0.9);
    const tx = aim * (C.TABLE_W * 0.55) * rSign + (Math.random() - 0.5) * g.spread * 2 * fireTight;
    const vx = (tx - dieBody.x) / fT;

    const mid = input.pts[Math.floor(input.pts.length * 0.5)];
    const curve = THREE.MathUtils.clamp(Math.atan2(last.y - mid.y, last.x - mid.x) - Math.atan2(mid.y - ay, mid.x - ax), -1.2, 1.2);
    const fwd = state.offense === 'NEAR' ? -1 : 1;
    const wx = fwd * g.pitch * (0.85 + pwr * 0.3);
    const wy = curve * (g.id === 'FLAT' ? 4 : 20);
    const wz = wy * 0.6;
    const drop = pwr < 0.38 && arc >= 0.42;
    const seed = ((Math.random() * 0x7fffffff) | 0) || 55;
    BD.setSeed(seed);

    if (state.mode === 'ONLINE' && state.offense === 'NEAR') {
      BD.netSend({
        type: 'THROW',
        diff: state.diff,
        arena: state.arena,
        windX: state.windX,
        offItem: BD.powerups ? BD.powerups.activeOffItem : null,
        gatePhase: (BD.powerups && BD.powerups.gate.active) ? BD.powerups.gate.phase : null,
        grip: g.id,
        x: dieBody.x, y: dieBody.y, z: dieBody.z,
        vx: vx, vy: vy, vz: vz,
        wx: wx, wy: wy, wz: wz,
        seed: seed, pwr: pwr, drop: drop
      });
    }
    if (state.mode !== 'TUTORIAL') {
      state.playerTossesTaken = (state.playerTossesTaken || 0) + 1;
      state.gripExpanded = false;
      state.helpExpanded = false;
    }
    BD.launchDie(vx, vy, vz, wx, wy, wz, drop, g.id, pwr);
  }

  world.gameCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  world.gameCanvas.addEventListener('pointerdown', function (e) {
    if (replay.playing) { stopSinkReplay(); return; }
    if (state.phase === 'MENU' || state.phase === 'GAMEOVER') return;
    sfx.unlock();
    try { world.gameCanvas.setPointerCapture(e.pointerId); } catch (err) {}
    input.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.button === 2 || e.shiftKey) { input.rightLook = true; input.lx = e.clientX; input.ly = e.clientY; syncCamBtn(); return; }
    if (input.ptrs.size >= 2) {
      input.twoLook = true; input.down = false; BD.stopHold();
      const a = Array.from(input.ptrs.values());
      input.lx = (a[0].x + a[1].x) * 0.5;
      input.ly = (a[0].y + a[1].y) * 0.5;
      return;
    }
    if (BD.powerups && BD.powerups.tryRepositionStickyTrap(e.clientX, e.clientY)) return;
    input.id = e.pointerId;
    input.down = true;
    input.caught = false;
    const now = performance.now();
    input.pts = [{ x: e.clientX, y: e.clientY, t: now }];
    if (state.phase === 'READY_TOSS') {
      hold.active = true; hold.locked = false; hold.t0 = now; hold.swipeT0 = now;
      hold.ax = e.clientX; hold.ay = e.clientY; hold.cx = e.clientX; hold.cy = e.clientY;
      hold.power = 0.1; hold.arc = 0; hold.step = 0;
      sfx.tick(0.1);
    } else if (isHumanDef() && activeHustleMode() === 'TAP_DASH' &&
               (state.phase === 'LIVE_DEFENSE' || (state.phase === 'IN_FLIGHT' && dieBody.vy < 0))) {
      const curD = calcAroundTableDist(humanDef.x, humanDef.z, dieBody.x, dieBody.z);
      if (state.dashBurstCd <= 0 && curD > 1.32) {
        state.dashBurstCd = 0.26;
        const mv = stepDefenderAroundTable(humanDef, dieBody.x + dieBody.vx * 0.18, dieBody.z + dieBody.vz * 0.18, 0.82);
        if (mv > 0.02) {
          if (sfx.footstep) sfx.footstep();
          state.fovBoost = Math.max(state.fovBoost || 0, 5.2);
          if (state.phase === 'LIVE_DEFENSE' && !state.diveSlowUsed) {
            state.diveSlowUsed = true;
            state.timeScale = Math.min(state.timeScale, 0.38);
            state.slowTimer = Math.max(state.slowTimer, 0.20);
            el('vignette').className = 'sprint';
          }
        }
      }
    }
  });

  world.gameCanvas.addEventListener('pointermove', function (e) {
    if (input.ptrs.has(e.pointerId)) input.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (input.rightLook) {
      gyro.dragYaw -= (e.clientX - input.lx) * 0.0055;
      gyro.dragPitch = THREE.MathUtils.clamp(gyro.dragPitch - (e.clientY - input.ly) * 0.0045, -1.1, 1.1);
      input.lx = e.clientX; input.ly = e.clientY; syncCamBtn(); return;
    }
    if (input.twoLook && input.ptrs.size >= 2) {
      const a = Array.from(input.ptrs.values()), mx = (a[0].x + a[1].x) * 0.5, my = (a[0].y + a[1].y) * 0.5;
      gyro.dragYaw -= (mx - input.lx) * 0.0055;
      gyro.dragPitch = THREE.MathUtils.clamp(gyro.dragPitch - (my - input.ly) * 0.0045, -1.1, 1.1);
      input.lx = mx; input.ly = my; syncCamBtn(); return;
    }
    if (!input.down || e.pointerId !== input.id) return;
    const now = performance.now(), prev = input.pts[input.pts.length - 1], cur = { x: e.clientX, y: e.clientY, t: now };
    if (state.phase === 'READY_TOSS' && hold.active) {
      hold.cx = e.clientX; hold.cy = e.clientY;
      const up = hold.ay - e.clientY;
      if (!hold.locked && (up > 18 || Math.hypot(e.clientX - hold.ax, e.clientY - hold.ay) > 26)) {
        hold.locked = true; hold.swipeT0 = now;
        input.pts = [{ x: hold.ax, y: hold.ay, t: now }, cur];
      } else if (hold.locked) {
        input.pts.push(cur);
        if (input.pts.length > 26) input.pts.shift();
        hold.arc = THREE.MathUtils.clamp(up / 260, 0, 1.1);
        input.trails.push({ x: cur.x, y: cur.y, life: 1, col: GRIPS[state.playerGrip].rgb });
      }
      return;
    }
    input.pts.push(cur);
    if (input.pts.length > 24) input.pts.shift();
    const col = state.isOverTablePlane ? '239,68,68' : (state.inFifa ? '249,115,22' : '52,211,153');
    input.trails.push({ x: cur.x, y: cur.y, life: 1, col: col });
    if (prev && state.phase === 'LIVE_DEFENSE') checkCatchSwipe(prev, cur);
  });

  function endPtr(e) {
    input.ptrs.delete(e.pointerId);
    if (input.ptrs.size < 2) input.twoLook = false;
    if (e.button === 2 || input.ptrs.size === 0) input.rightLook = false;
    if (input.down && e.pointerId === input.id) {
      input.down = false;
      input.id = null;
      if (state.phase === 'READY_TOSS' && hold.active) releaseToss();
    }
  }
  world.gameCanvas.addEventListener('pointerup', endPtr);
  world.gameCanvas.addEventListener('pointercancel', endPtr);

  // =====================================================================
  // 6. BIND BUTTONS & INVITE URL CHECK
  // =====================================================================
  on('btnStartTutorial', 'click', startTutorial);
  on('btnRulesTutorial', 'click', startTutorial);
  on('btnTutSkip', 'click', function () { sfx.unlock(); advanceTutStep('Skipped to next lesson!'); });
  on('btnTutExit', 'click', goMenu);
  on('btnGradAI', 'click', function () { sfx.unlock(); startMatch('VS_AI'); });
  on('btnGradOnline', 'click', function () {
    sfx.unlock(); BD.hideModals();
    el('urlInviteBox').classList.add('hidden'); el('lobbyBox').classList.remove('hidden');
    el('onlineModal').classList.remove('hidden'); BD.setLobbyTab('HOST');
  });
  on('btnGradMenu', 'click', goMenu);

  on('btnStartAI', 'click', function () { sfx.unlock(); startMatch('VS_AI'); });
  on('btnStartPass', 'click', function () { sfx.unlock(); startMatch('BOTH_SIDES'); });
  on('btnOpenOnline', 'click', function () {
    sfx.unlock(); BD.hideModals();
    el('urlInviteBox').classList.add('hidden');
    el('lobbyBox').classList.remove('hidden');
    el('onlineModal').classList.remove('hidden');
    BD.setLobbyTab('HOST');
  });
  on('btnCloseOnline', 'click', goMenu);
  on('btnOnlineBack', 'click', goMenu);
  on('btnBackMenu', 'click', goMenu);
  on('btnMenu', 'click', goMenu);
  on('btnRules', 'click', function () { el('rulesModal').classList.toggle('hidden'); });
  on('btnCloseRules', 'click', function () { el('rulesModal').classList.add('hidden'); });

  on('btnGripRoll', 'click', function () { pickGrip('ROLL'); });
  on('btnGripFlat', 'click', function () { pickGrip('FLAT'); });
  on('btnGripPinch', 'click', function () { pickGrip('PINCH'); });

  function toggleArcadeFxBtn() {
    sfx.unlock();
    const nextFx = !state.arcadeFx;
    sfx.tone(nextFx ? 520 : 380, nextFx ? 780 : 280, 0.07, 'triangle', 0.14, true, 0);
    if (BD.applyArcadeFx) BD.applyArcadeFx(nextFx);
    BD.toast(nextFx ? '✨ ARCADE TOON FX: ON' : '🌿 CLASSIC MATTE 3D', nextFx ? 'CEL OUTLINES • 3D COMET • COMIC POPS' : 'SOFT REALISTIC SHADING', nextFx ? '#f472b6' : '#cbd5e1', 1100);
  }
  on('btnFxHud', 'click', toggleArcadeFxBtn);
  document.querySelectorAll('.fx-toggle-btn').forEach(function (b) {
    b.addEventListener('click', toggleArcadeFxBtn);
  });

  on('btnHustle', 'click', cycleHustle);
  document.querySelectorAll('.hbtn').forEach(function (b) {
    b.addEventListener('click', function () {
      sfx.unlock();
      const k = b.getAttribute('data-hustle');
      sfx.tone(510, 660, 0.05, 'triangle', 0.12, true, 0);
      BD.applyHustle(k, false);
    });
  });

  on('btnArenaHud', 'click', cycleArena);
  document.querySelectorAll('.abtn').forEach(function (b) {
    b.addEventListener('click', function () {
      sfx.unlock();
      const k = b.getAttribute('data-arena');
      sfx.tone(500, 650, 0.05, 'triangle', 0.12, true, 0);
      BD.applyArena(k, false);
    });
  });

  function openOptions() {
    sfx.unlock();
    el('optionsModal').classList.remove('hidden');
  }
  function closeOptions() {
    el('optionsModal').classList.add('hidden');
  }
  on('btnOpenOptionsHud', 'click', openOptions);
  on('btnOptLocker', 'click', function () {
    sfx.unlock();
    closeOptions();
    openLocker();
  });
  on('btnGripMini', 'click', function () {
    sfx.unlock();
    state.gripExpanded = true;
    sfx.tone(480, 620, 0.05, 'triangle', 0.12, true, 0);
    syncBottomHud();
  });
  on('btnHelpMini', 'click', function () {
    sfx.unlock();
    state.helpExpanded = true;
    sfx.tone(480, 620, 0.05, 'triangle', 0.12, true, 0);
    syncBottomHud();
  });
  on('promptBox', 'click', function () {
    if (state.mode === 'TUTORIAL' || (state.playerTossesTaken || 0) === 0) return;
    sfx.unlock();
    state.helpExpanded = false;
    sfx.tone(520, 390, 0.045, 'sine', 0.10, true, 0);
    syncBottomHud();
  });

  on('btnOpenOptions', 'click', openOptions);
  on('btnCloseOptions', 'click', closeOptions);
  on('btnDoneOptions', 'click', closeOptions);
  on('btnOptionsRules', 'click', function () {
    sfx.unlock();
    closeOptions();
    el('rulesModal').classList.remove('hidden');
  });

  function openLocker() {
    sfx.unlock();
    if (BD.locker) BD.locker.renderModal();
    el('lockerModal').classList.remove('hidden');
  }
  function closeLocker() {
    el('lockerModal').classList.add('hidden');
  }
  on('btnOpenLocker', 'click', openLocker);
  on('btnLockerTop', 'click', openLocker);
  on('btnCloseLocker', 'click', closeLocker);
  on('btnDoneLocker', 'click', closeLocker);
  on('btnUnlockAllGear', 'click', function () {
    sfx.unlock();
    if (BD.locker) BD.locker.unlockAllPreview();
    BD.toast('🔓 ALL GEAR UNLOCKED!', 'TAP ANY TABLE, DIE OR CUP SET TO EQUIP', '#34d399', 1500);
  });
  on('replayOverlay', 'click', function () {
    sfx.unlock();
    stopSinkReplay();
  });

  on('btnDiff', 'click', cycleDiff);
  document.querySelectorAll('.dbtn').forEach(function (b) {
    b.addEventListener('click', function () {
      sfx.unlock();
      const k = b.getAttribute('data-diff');
      sfx.tone(520, 640, 0.05, 'sine', 0.11, true, 0);
      BD.applyDiff(k, false);
    });
  });

  on('btnSound', 'click', function () {
    sfx.unlock();
    sfx.muted = !sfx.muted;
    if (sfx.muted) sfx.killGameplay();
    else if (state.phase !== 'MENU' && state.phase !== 'GAMEOVER') sfx.restore();
    if (el('sfxIcon')) el('sfxIcon').textContent = sfx.muted ? '🔇' : '🔊';
    if (el('sfxLbl')) el('sfxLbl').textContent = sfx.muted ? 'MUTE' : 'SFX';
  });
  on('btnGyro', 'click', function () { sfx.unlock(); toggleGyro(); });
  on('btnCenter', 'click', function () { sfx.unlock(); centerCam(true); });
  on('btnCallSky', 'click', function () { sfx.unlock(); BD.callSkyLow(false, false); });

  on('tabHostBtn', 'click', function () { sfx.unlock(); BD.setLobbyTab('HOST'); });
  on('tabJoinBtn', 'click', function () { sfx.unlock(); BD.setLobbyTab('JOIN'); el('joinCodeInput').focus(); });
  on('joinCodeInput', 'input', function () {
    el('joinCodeInput').value = el('joinCodeInput').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });
  on('btnJoinRoom', 'click', function () { sfx.unlock(); BD.joinRoom(el('joinCodeInput').value); });
  on('inviteUrlInput', 'click', function () {
    try { el('inviteUrlInput').focus(); el('inviteUrlInput').select(); } catch (e) {}
  });

  on('btnShareInvite', 'click', function () {
    BD.ensureHostRoomCode();
    const url = BD.buildInviteUrl(net.roomCode);
    const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
    const payload = { title: 'Dice Dice Revolution', text: 'Join my Dice Dice Revolution table! Room: ' + net.roomCode };
    if (isHttp) payload.url = url; else payload.text += ' — ' + url;

    if (navigator.share) {
      try {
        const p = navigator.share(payload);
        if (p && typeof p.then === 'function') {
          p.then(function () {
            BD.showShareFeedback('✅ Invite Shared!');
          }).catch(function (err) {
            if (err && err.name === 'AbortError') return;
            BD.multiTierCopy(url, true, '✅ Invite Link Copied! Paste in iMessage/SMS', el('btnShareInvite'), '📲 SHARE INVITE LINK');
          });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    BD.multiTierCopy(url, true, '✅ Invite Link Copied! Paste in iMessage/SMS', el('btnShareInvite'), '📲 SHARE INVITE LINK');
  });

  on('btnCopyCode', 'click', function () {
    BD.ensureHostRoomCode();
    BD.multiTierCopy(net.roomCode, false, '✅ Code ' + net.roomCode + ' Copied!', el('btnCopyCode'), '📋 COPY CODE');
  });

  on('btnRematch', 'click', function () {
    sfx.unlock();
    if (state.mode === 'ONLINE') {
      if (!net.client) { goMenu(); return; }
      net.myRematch = true;
      BD.netSend({ type: 'REMATCH' });
      if (net.oppRematch && net.role === 'HOST') BD.launchOnlineRematch();
      else {
        el('btnRematchLabel').textContent = '⏳ WAITING FOR FRIEND...';
        el('rematchStatus').textContent = 'Rematch sent!';
        el('rematchStatus').classList.remove('hidden');
      }
    } else startMatch(state.mode);
  });

  document.querySelectorAll('.ebtn').forEach(function (b) {
    b.addEventListener('click', function () { BD.sendEmote(b.getAttribute('data-emote')); });
  });

  try {
    const rc = new URLSearchParams(window.location.search).get('room');
    if (rc && rc.replace(/[^A-Za-z0-9]/g, '').length === 4) {
      const clean = rc.toUpperCase().replace(/[^A-Za-z0-9]/g, '').slice(0, 4);
      BD.hideModals();
      el('onlineModal').classList.remove('hidden');
      el('urlInviteBox').classList.remove('hidden');
      el('lobbyBox').classList.add('hidden');
      el('quickJoinText').textContent = '🎲 TAP TO JOIN ROOM ' + clean;
      on('btnQuickJoinUrl', 'click', function () {
        sfx.unlock();
        el('urlInviteBox').classList.add('hidden');
        el('lobbyBox').classList.remove('hidden');
        BD.setLobbyTab('JOIN');
        BD.joinRoom(clean);
      });
    }
  } catch (e) {}

  // =====================================================================
  // 7. SMART AUTO-TRACK CAMERA, 2D OVERLAY & MAIN RENDER LOOP
  // =====================================================================
  const _lMat = new THREE.Matrix4(), _bQ = new THREE.Quaternion(), _dQ = new THREE.Quaternion(), _eul = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0), _autoTarget = new THREE.Vector3();

  function updateHold(now) {
    if (!hold.active || state.phase !== 'READY_TOSS') return;
    if (!hold.locked) {
      // Snappy triangle oscillation with ZERO dwell at 100% — holding too high sends it into the Red Overthrow Zone!
      const speedSec = state.diff === 'PRO' ? 0.74 : (state.diff === 'VARSITY' ? 0.82 : 0.92);
      const cyc = (((now - hold.t0) / 1000) / speedSec) % 2.0;
      const p = cyc <= 1.0 ? cyc : (2.0 - cyc);
      hold.power = 0.06 + p * 0.94;
      const st = Math.floor(hold.power * 7);
      if (st !== hold.step) {
        hold.step = st;
        if (hold.power > 0.83) sfx.tone(740, 520, 0.045, 'sawtooth', 0.11, false, 0);
        else sfx.tick(hold.power);
      }
      if (state.mode === 'ONLINE' && state.offense === 'NEAR' && now - net.lastWindSent > 320) {
        net.lastWindSent = now;
        BD.netSend({ type: 'WINDUP', diff: state.diff, grip: state.playerGrip, pwr: hold.power, gatePhase: (BD.powerups && BD.powerups.gate.active) ? BD.powerups.gate.phase : null });
      }
    }
    const pct = Math.round(hold.power * 100), g = GRIPS[state.playerGrip];
    const isOver = hold.power > 0.83;
    el('powerHud').classList.remove('hidden');
    el('powerFill').style.height = pct + '%';
    const pLbl = el('powerLabel');
    if (isOver) {
      pLbl.textContent = '⚠️ OVERTHROW ' + pct + '%!';
      pLbl.style.color = '#fb7185';
    } else if (hold.power < 0.34) {
      pLbl.textContent = 'DROP SHOT ' + pct + '%';
      pLbl.style.color = 'var(--emerald)';
    } else if (hold.power < 0.62) {
      pLbl.textContent = 'MID TABLE ' + pct + '%';
      pLbl.style.color = 'var(--sky)';
    } else {
      pLbl.textContent = '🎯 DEEP CUPS ' + pct + '%';
      pLbl.style.color = 'var(--amber)';
    }
    el('arcLabel').textContent = hold.locked ? (hold.arc < 0.36 ? 'FLAT LASER ⚠️' : 'SKY ARC ✓') : g.badge;

    if (world.reticleMesh && world.bandMesh) {
      const tz = pwrToZ(hold.power, state.offense);
      const aim = hold.locked ? THREE.MathUtils.clamp((hold.cx - hold.ax) / (window.innerWidth * 0.36), -0.88, 0.88) : 0;
      const offBackEdge = Math.abs(tz) > C.TABLE_HALF_L;
      world.bandMesh.position.z = THREE.MathUtils.clamp(tz, -C.TABLE_HALF_L + 0.04, C.TABLE_HALF_L - 0.04);
      world.bandMat.color.setHex(isOver ? 0xef4444 : 0x34d399);
      world.bandMat.opacity = isOver ? 0.34 : 0.22;
      world.reticleMesh.position.set(
        aim * (C.TABLE_W * 0.54) * (state.offense === 'NEAR' ? 1 : -1),
        offBackEdge ? 0.025 : (C.TABLE_Y + 0.005),
        tz
      );
      world.reticleMat.color.setHex(isOver ? 0xef4444 : g.hex);
      world.reticleMat.opacity = 0.94;
      const fireBonus = (state.offense === 'NEAR' ? state.onFireNear : state.onFireFar) ? 0.78 : 1.0;
      world.reticleMesh.scale.setScalar(g.rScale * fireBonus * (isOver ? 1.15 : 1.0));
    }
  }

  function renderFrame(dt) {
    if (BD.powerups) BD.powerups.update(dt);
    if (BD.updateSceneJuice) BD.updateSceneJuice(dt);
    if (world.cpuDefGroup) {
      world.cpuDefGroup.visible = shouldShowOpponentRig() && !replay.playing;
      if (world.cpuDefGroup.visible && (state.offense === 'FAR' || state.phase === 'READY_TOSS' || (state.phase === 'IN_FLIGHT' && dieBody.vy >= 0)) && BD.animateStreetDefender) {
        BD.animateStreetDefender(false, 0, false, 1, false);
      } else if (world.cpuDefGroup.visible && state.phase === 'RESOLVING' && cpuDef.diving && BD.animateStreetDefender) {
        BD.animateStreetDefender(false, cpuDef.stride, true, cpuDef.diveDir, false);
      }
    }

    // Subtle Overtime Heartbeat Bass between tosses
    if (state.isOvertime && (state.phase === 'READY_TOSS' || state.phase === 'AI_WAIT' || state.phase === 'REMOTE_WAIT')) {
      state.otPulseAcc = (state.otPulseAcc || 0) + dt;
      if (state.otPulseAcc >= 1.35) {
        state.otPulseAcc = 0;
        if (sfx.heartbeat) sfx.heartbeat();
      }
    }

    // Advance Full-Arc Sub-Frame Interpolated Sink Replay (Climb -> Apex Hang -> Descent -> 0.14x Rim Drop -> 1.7s Splash Hold)
    if (replay.playing && replay.history.length > 1) {
      replay.elapsed += dt;
      const lastIdx = replay.history.length - 1;
      const totalSpan = Math.max(1, lastIdx - replay.startIdx);

      if (replay.cursor < lastIdx) {
        const prog = THREE.MathUtils.clamp((replay.cursor - replay.startIdx) / totalSpan, 0, 1);
        const apexFrac = THREE.MathUtils.clamp((replay.apexIdx - replay.startIdx) / totalSpan, 0.30, 0.65);

        // Smooth continuous slow-mo speed curve (120 sim-frames/sec = 1.0x real-time):
        // - Climb (0 -> apex): 0.48x (58 fps) easing down to 0.30x (36 fps) right over the Sky Apex!
        // - Mid Descent (apex -> 0.80): 0.32x -> 0.23x (38 -> 28 fps)
        // - Final Rim Drop (0.80 -> 1.00): 0.15x Ultra-Slow-Mo (18 fps) watching every pip enter the Solo cup!
        let simMult;
        if (Math.abs(prog - apexFrac) < 0.10) {
          simMult = 0.30;
          if (el('replayCamLabel')) el('replayCamLabel').textContent = '🎥 SKY APEX HANG • 0.30x';
          if (el('replayStageLabel')) el('replayStageLabel').textContent = 'CRESTING HIGHEST POINT';
        } else if (prog < apexFrac) {
          simMult = THREE.MathUtils.lerp(0.48, 0.34, prog / Math.max(0.1, apexFrac));
          if (el('replayCamLabel')) el('replayCamLabel').textContent = '🎥 LAUNCH CLIMB • 0.45x';
          if (el('replayStageLabel')) el('replayStageLabel').textContent = 'CLIMBING TO SKY APEX';
        } else if (prog < 0.80) {
          const dFrac = (prog - apexFrac) / Math.max(0.1, 0.80 - apexFrac);
          simMult = THREE.MathUtils.lerp(0.32, 0.22, dFrac);
          if (el('replayCamLabel')) el('replayCamLabel').textContent = '🎥 DIE CHASE CAM • 0.28x';
          if (el('replayStageLabel')) el('replayStageLabel').textContent = 'DROPPING ONTO SOLO CUP';
        } else {
          const rFrac = (prog - 0.80) / 0.20;
          simMult = THREE.MathUtils.lerp(0.21, 0.14, rFrac);
          if (el('replayCamLabel')) el('replayCamLabel').textContent = '🎥 ULTRA SLOW-MO • 0.15x';
          if (el('replayStageLabel')) el('replayStageLabel').textContent = 'SOLO CUP RIM ENTRY!';
        }

        replay.cursor = Math.min(lastIdx, replay.cursor + dt * (120 * simMult));
        const i0 = Math.min(lastIdx, Math.floor(replay.cursor));
        const i1 = Math.min(lastIdx, i0 + 1);
        const alpha = replay.cursor - i0;
        replay.idx = i0;

        const f0 = replay.history[i0];
        const f1 = replay.history[i1];
        dieBody.x = f0.x + (f1.x - f0.x) * alpha;
        dieBody.y = f0.y + (f1.y - f0.y) * alpha;
        dieBody.z = f0.z + (f1.z - f0.z) * alpha;

        _rq0.set(f0.qx, f0.qy, f0.qz, f0.qw);
        _rq1.set(f1.qx, f1.qy, f1.qz, f1.qw);
        _rq0.slerp(_rq1, alpha);
        dieBody.qx = _rq0.x; dieBody.qy = _rq0.y; dieBody.qz = _rq0.z; dieBody.qw = _rq0.w;

        if (el('replayProgFill')) {
          el('replayProgFill').style.width = (prog * 82).toFixed(1) + '%';
        }

        // Rebuild smooth 3D comet ribbon ending precisely at the sub-frame interpolated die position!
        world.ribbonPts.length = 0;
        const trailStart = Math.max(replay.startIdx, i0 - C.MAX_RIBBON + 2);
        for (let ti = trailStart; ti <= i0; ti++) {
          const rf = replay.history[ti];
          world.ribbonPts.push(rf.x, rf.y, rf.z);
        }
        world.ribbonPts.push(dieBody.x, dieBody.y, dieBody.z);
        for (let bi = 0; bi < world.ribbonPts.length && bi < world.ribbonBuf.length; bi++) {
          world.ribbonBuf[bi] = world.ribbonPts[bi];
        }
        if (world.ribbonGeo) {
          world.ribbonGeo.attributes.position.needsUpdate = true;
          world.ribbonGeo.setDrawRange(0, Math.min(C.MAX_RIBBON, world.ribbonPts.length / 3));
        }
        if (state.arcadeFx && BD.updateCometRibbon) BD.updateCometRibbon(world.ribbonPts);
      } else {
        // Rim Entry Climax -> Trigger Splash / Fire Plume & Hold for 1.70s!
        if (!replay.splashed && replay.cup) {
          replay.splashed = true;
          if (el('replayCamLabel')) el('replayCamLabel').textContent = '🎥 SPLASH DOWN! • +3 PTS';
          if (el('replayStageLabel')) el('replayStageLabel').textContent = 'NOTHING BUT SOLO CUP!';
          if (BD.triggerCupSplash) BD.triggerCupSplash(replay.cup);
          if (replay.isBlaze && BD.powerups && BD.powerups.igniteCup) BD.powerups.igniteCup(replay.cup);
          if (sfx.replaySplash) sfx.replaySplash();
          BD.shakeScreen(0.032, 0.16);
        }
        replay.holdTimer -= dt;
        if (el('replayProgFill')) {
          const holdProg = 1 - Math.max(0, replay.holdTimer / (replay.holdDur || 1.70));
          el('replayProgFill').style.width = (82 + holdProg * 18).toFixed(1) + '%';
        }
        if (replay.holdTimer <= 0) {
          stopSinkReplay();
        }
      }
    }
    if (state.slowTimer > 0) {
      state.slowTimer -= dt;
      if (state.slowTimer <= 0 && el('vignette').className === 'slowmo') el('vignette').className = '';
    } else if (state.timeScale < 1) {
      state.timeScale = Math.min(1, state.timeScale + dt * 2.8);
    }

    if (world.kickRingTimer > 0 && world.kickRingMesh) {
      world.kickRingTimer -= dt;
      const s = 1 + (0.36 - world.kickRingTimer) * 4.5;
      world.kickRingMesh.scale.set(s, s, 1);
      world.kickRingMat.opacity = Math.max(0, world.kickRingTimer / 0.36);
      if (world.kickBootGroup) {
        world.kickBootGroup.position.y += dt * 0.55;
      }
      if (world.kickRingTimer <= 0) {
        world.kickRingMesh.visible = false;
        if (world.kickBootGroup) world.kickBootGroup.visible = false;
      }
    }

    if (!dieBody.active && !dieBody.frozen) {
      _q.set(dieBody.qx, dieBody.qy, dieBody.qz, dieBody.qw);
      _dq.setFromEuler(_eul.set(0.4 * dt, 1.4 * dt, 0.2 * dt));
      _q.multiplyQuaternions(_dq, _q).normalize();
      dieBody.qx = _q.x; dieBody.qy = _q.y; dieBody.qz = _q.z; dieBody.qw = _q.w;
    }

    CUPS.forEach(function (c) {
      if (!c.group) return;
      if (c.wobble > 0.003) {
        c.phase += dt * 25;
        c.wobble *= Math.exp(-dt * 5);
        c.group.rotation.z = Math.sin(c.phase) * c.wobble;
      } else {
        c.group.rotation.z = 0;
      }
    });

    for (let i = world.particles.length - 1; i >= 0; i--) {
      const p = world.particles[i];
      p.vy += C.GRAVITY * 0.8 * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      p.m.position.z += p.vz * dt;
      p.life -= dt * 2.1;
      if (p.life <= 0) {
        world.scene.remove(p.m);
        p.m.material.dispose();
        world.particles.splice(i, 1);
      } else {
        p.m.material.opacity = p.life;
      }
    }

    if (world.dieMesh) {
      world.dieMesh.position.set(dieBody.x, dieBody.y, dieBody.z);
      world.dieMesh.quaternion.set(dieBody.qx, dieBody.qy, dieBody.qz, dieBody.qw);
      const overW = BD.checkOverTable(dieBody.x, dieBody.z) && dieBody.y >= C.TABLE_Y - 0.02;
      world.shadowMesh.position.set(dieBody.x, overW ? C.TABLE_Y + 0.004 : 0.02, dieBody.z);
      world.shadowMat.color.setHex((state.phase === 'LIVE_DEFENSE' && state.isCatchable)
        ? (state.isOverTablePlane ? 0xef4444 : (state.inFifa ? 0xf97316 : 0x10b981))
        : 0x020617);
    }

    // Smart Auto-Track Defensive Camera (when Gyro is OFF) + 360° Gyro Quaternion Mode
    if (world.camera && world.camRig.pos) {
      const dCfg = BD.curDiff();
      let desiredLook = world.camRig.tLook;
      let trackSpd = world.camRig.speed;

      if (!gyro.enabled && world.camRig.role === 'DEFENSE' && dieBody.active && (state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE')) {
        const leadX = dieBody.x + dieBody.vx * 0.062;
        const leadY = Math.max(0.14, dieBody.y + dieBody.vy * 0.042);
        const leadZ = dieBody.z + dieBody.vz * 0.062;
        const wide = Math.abs(leadX) > C.TABLE_HALF_W * 0.80 || Math.abs(leadZ) > C.TABLE_HALF_L * 0.92;
        const blend = (state.phase === 'LIVE_DEFENSE' || wide) ? (wide ? 0.98 : 0.88) : 0.48;
        _autoTarget.set(leadX, leadY, leadZ).lerp(world.camRig.tLook, 1 - blend);
        desiredLook = _autoTarget;
        trackSpd = 10.6 * dCfg.sim;
      }

      if (humanDef.whiffCd > 0) humanDef.whiffCd = Math.max(0, humanDef.whiffCd - dt);
      if (Math.abs(state.camRoll) > 0.001) state.camRoll *= Math.exp(-dt * 5.2);
      else state.camRoll = 0;

      if (state.dashBurstCd > 0) state.dashBurstCd = Math.max(0, state.dashBurstCd - dt);

      // Automatic Defensive Footwork around the table in AUTO-DASH (no clumsy hold required!)
      const hModeNow = activeHustleMode();
      if (isHumanDef() && hModeNow === 'TAP_DASH' && !replay.playing &&
          (state.phase === 'LIVE_DEFENSE' || (state.phase === 'IN_FLIGHT' && dieBody.vy < -0.2))) {
        const leadT = state.phase === 'LIVE_DEFENSE' ? 0.20 : 0.12;
        const tx = dieBody.x + dieBody.vx * leadT;
        const tz = state.phase === 'LIVE_DEFENSE'
          ? (dieBody.z + dieBody.vz * leadT)
          : (humanDef.homeZ > 0 ? Math.max(1.40, dieBody.z) : Math.min(-1.40, dieBody.z));
        const distToGoal = Math.hypot(tx - humanDef.x, tz - humanDef.z);
        const autoSpd = state.phase === 'LIVE_DEFENSE' ? 3.55 : 2.35;
        const mv = distToGoal > 0.42 ? stepDefenderAroundTable(humanDef, tx, tz, autoSpd * dt) : 0;
        humanDef.sprinting = mv > 0.004;
        if (humanDef.sprinting && state.phase === 'LIVE_DEFENSE' && distToGoal > 1.35 && sfx.footstep) {
          sfx.footstep();
        }
      } else {
        if (humanDef.sprinting && el('vignette').className === 'sprint') el('vignette').className = '';
        humanDef.sprinting = false;
      }

      if (world.humanStanceRing) {
        const showStance = isHumanDef() && hModeNow !== 'CLASSIC' && (state.phase === 'LIVE_DEFENSE' || state.phase === 'IN_FLIGHT');
        world.humanStanceRing.visible = showStance;
        if (showStance) {
          world.humanStanceRing.position.set(humanDef.x, 0.014, humanDef.z);
        }
      }

      let humanDiveDropY = 0;
      if (humanDef.diveAge > 0) {
        humanDef.diveAge += dt;
        if (humanDef.diveAge < 0.50) {
          // Drop low onto the turf & emit secondary skid puff at 0.16s
          const dIn = Math.min(1, humanDef.diveAge / 0.16);
          humanDiveDropY = 0.36 * dIn;
        } else if (humanDef.diveAge < 1.06) {
          // Quick athletic push-up recovery back to standing eye height (with slight +0.03m pop-up!)
          const rP = (humanDef.diveAge - 0.50) / 0.56;
          if (!humanDef.diveRecoverSounded && rP >= 0.15) {
            humanDef.diveRecoverSounded = true;
            if (sfx.standUp) sfx.standUp();
          }
          const easeOut = 1 - Math.pow(1 - rP, 2.2);
          const hop = rP > 0.55 ? Math.sin(((rP - 0.55) / 0.45) * Math.PI) * 0.035 : 0;
          humanDiveDropY = 0.36 * (1 - easeOut) - hop;
        } else {
          humanDef.diveAge = 0;
          humanDiveDropY = 0;
        }
      }

      let desiredPos = world.camRig.tPos;
      if (replay.playing && replay.cup) {
        const cp = replay.cup;
        const lastIdx = Math.max(1, replay.history.length - 1);
        const totalFrames = Math.max(1, lastIdx - replay.startIdx);
        const prog = THREE.MathUtils.clamp((replay.cursor - replay.startIdx) / totalFrames, 0, 1);

        // Steady horizontal throw axis (launch -> cup) so the camera glides on rails with zero jitter
        const fx = replay.axisX || 0;
        const fz = replay.axisZ || -1;
        const sideSign = -Math.sign(cp.x || 1);
        const sideInX = sideSign * THREE.MathUtils.lerp(0.24, 0.16, prog);

        if (!replay.splashed) {
          // Spacious 3rd-Person Die Chase Cam: 1.26m behind on climb/apex, gliding to 0.78m behind on rim drop!
          const smoothP = prog * prog * (3 - 2 * prog);
          const trailBack = THREE.MathUtils.lerp(1.26, 0.78, smoothP);
          const liftUp = THREE.MathUtils.lerp(0.36, 0.50, smoothP);
          _c.set(
            dieBody.x - fx * trailBack + sideInX,
            Math.max(C.TABLE_Y + 0.64, dieBody.y + liftUp),
            dieBody.z - fz * trailBack
          );
          // During climb/apex keep the die centered with the far table visible ahead; on descent frame die + Solo cup rim together
          const cupWeight = THREE.MathUtils.lerp(0.18, 0.66, Math.pow(prog, 1.8));
          _autoTarget.set(
            THREE.MathUtils.lerp(dieBody.x, cp.x, cupWeight),
            THREE.MathUtils.lerp(dieBody.y - 0.04, C.TABLE_Y + C.CUP_H * 0.85, cupWeight),
            THREE.MathUtils.lerp(dieBody.z, cp.z, cupWeight)
          );
        } else {
          // Unrushed 1.70s Post-Splash Celebration: gentle cinematic sweep at 0.76m distance watching the foaming cup wobble!
          const holdElapsed = (replay.holdDur || 1.70) - replay.holdTimer;
          const sweepX = sideSign * (0.16 + holdElapsed * 0.14);
          _c.set(
            cp.x - fx * 0.76 + sweepX,
            C.TABLE_Y + 0.58,
            cp.z - fz * 0.76
          );
          _autoTarget.set(cp.x, C.TABLE_Y + C.CUP_H * 0.78, cp.z);
        }
        desiredPos = _c;
        desiredLook = _autoTarget;
        trackSpd = 12.0;
      } else if (state.actionCamCup && !gyro.enabled) {
        const cp = state.actionCamCup;
        _autoTarget.set(cp.x, C.TABLE_Y + C.CUP_H * 0.85, cp.z);
        desiredLook = _autoTarget;
        trackSpd = 12.0;
      } else if (world.camRig.role === 'DEFENSE' && (humanDiveDropY !== 0 || Math.abs(humanDef.x) > 0.02 || Math.abs(humanDef.z - humanDef.homeZ) > 0.02)) {
        // Swing first-person camera WIDE around the outside sideline (never cutting across the wooden table!)
        const homeSign = humanDef.homeZ >= 0 ? 1 : -1;
        const flankFrac = THREE.MathUtils.clamp(Math.abs(humanDef.x) / LANE_X, 0, 1);
        const baseBack = Math.abs(world.camRig.tPos.z) - Math.abs(humanDef.homeZ);
        const backOffset = THREE.MathUtils.lerp(baseBack, 0.72, flankFrac);
        _c.set(
          humanDef.x * 1.34,
          world.camRig.tPos.y - humanDiveDropY - (humanDef.sprinting ? 0.06 : 0),
          humanDef.z + homeSign * backOffset
        );
        const safeGoal = clampOutsideBox(_c.x, _c.z, 1.18, 1.56);
        _c.x = safeGoal.x;
        _c.z = safeGoal.z;
        desiredPos = _c;
      }

      const posSpd = replay.playing ? 9.2 : world.camRig.speed;
      const aPos = 1 - Math.exp(-posSpd * dt);
      const aLook = 1 - Math.exp(-trackSpd * dt);
      world.camRig.pos.lerp(desiredPos, aPos);
      // Enforce exterior table keep-out on live defensive camera interpolation so it never lerps over the wood!
      if (!replay.playing && world.camRig.role === 'DEFENSE') {
        const safeCam = clampOutsideBox(world.camRig.pos.x, world.camRig.pos.z, 1.14, 1.52);
        world.camRig.pos.x = safeCam.x;
        world.camRig.pos.z = safeCam.z;
      }
      world.camRig.look.lerp(desiredLook, aLook);

      world.camera.position.copy(world.camRig.pos);
      if (state.shakeTime > 0) {
        state.shakeTime -= dt;
        const sm = state.shakeMag * Math.max(0, state.shakeTime / 0.18);
        world.camera.position.x += (Math.random() - 0.5) * sm;
        world.camera.position.y += (Math.random() - 0.5) * sm;
      }
      _lMat.lookAt(world.camera.position, world.camRig.look, _up);
      _bQ.setFromRotationMatrix(_lMat);
      _dQ.setFromEuler(_eul.set(gyro.dragPitch, gyro.dragYaw, state.camRoll || 0, 'YXZ'));
      _bQ.multiply(_dQ);
      if (gyro.enabled && gyro.deltaQ) _bQ.multiply(gyro.deltaQ);
      world.camera.quaternion.copy(_bQ);
      if (state.fovBoost > 0.02) state.fovBoost *= Math.exp(-dt * 4.2);
      else state.fovBoost = 0;
      const targetFov = replay.playing ? 52 : (56 + (state.arcadeFx ? state.fovBoost : 0));
      if (Math.abs(world.camera.fov - targetFov) > 0.05) {
        world.camera.fov += (targetFov - world.camera.fov) * Math.min(1, dt * 10);
        world.camera.updateProjectionMatrix();
      }
      world.camera.updateMatrixWorld();
    }

    // Live Catch Halo & Off-Screen Edge Radar
    if (dieBody.active && (state.phase === 'IN_FLIGHT' || state.phase === 'LIVE_DEFENSE')) {
      const s = projectDie(), w = window.innerWidth, h = window.innerHeight;
      const onScr = s.front && s.x >= 18 && s.x <= w - 18 && s.y >= 18 && s.y <= h - 18;
      if (onScr && state.isCatchable && state.phase === 'LIVE_DEFENSE') {
        el('liveTag').classList.remove('hidden');
        el('liveTag').style.left = s.x + 'px';
        el('liveTag').style.top = s.y + 'px';
      } else {
        el('liveTag').classList.add('hidden');
      }

      if (!onScr) {
        const ang = Math.atan2(-s.ly, s.lx || 0.01), cx = w * 0.5, cy = h * 0.5;
        const rx = Math.max(40, cx - 68), ry = Math.max(40, cy - 105);
        const ca = Math.cos(ang), sa = Math.sin(ang), sc = 1 / Math.max(Math.abs(ca) / rx, Math.abs(sa) / ry, 0.001);
        el('radarPill').classList.remove('hidden');
        el('radarPill').style.left = (cx + ca * sc) + 'px';
        el('radarPill').style.top = (cy + sa * sc) + 'px';
        el('radarArrow').style.transform = 'rotate(' + (ang * 180 / Math.PI).toFixed(0) + 'deg)';
        el('radarText').textContent = (state.isOverTablePlane ? '⚠️ OVER ' : 'LIVE DIE ') + s.dist.toFixed(1) + 'm';
      } else {
        el('radarPill').classList.add('hidden');
      }
    } else {
      el('liveTag').classList.add('hidden');
      el('radarPill').classList.add('hidden');
    }

    // 2D FX Canvas (Arcade Speed Lines, Comic Pop-Ups, Hold Ring & Swipe Trails)
    world.fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (BD.drawArcade2DFX) BD.drawArcade2DFX(world.fxCtx, dt);
    if (hold.active && state.phase === 'READY_TOSS') {
      world.fxCtx.beginPath();
      world.fxCtx.arc(hold.ax, hold.ay, 40, -Math.PI * 0.5, -Math.PI * 0.5 + hold.power * Math.PI * 2);
      world.fxCtx.lineWidth = 6;
      world.fxCtx.strokeStyle = hold.power > 0.83 ? '#ef4444' : GRIPS[state.playerGrip].css;
      world.fxCtx.stroke();
    }
    for (let i = 1; i < input.trails.length; i++) {
      const p0 = input.trails[i - 1], p1 = input.trails[i];
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 160) continue;
      world.fxCtx.beginPath();
      world.fxCtx.moveTo(p0.x, p0.y);
      world.fxCtx.lineTo(p1.x, p1.y);
      world.fxCtx.lineWidth = Math.max(2, p1.life * 9);
      world.fxCtx.lineCap = 'round';
      world.fxCtx.strokeStyle = 'rgba(' + p1.col + ',' + (p1.life * 0.88) + ')';
      world.fxCtx.stroke();
    }
    for (let i = input.trails.length - 1; i >= 0; i--) {
      input.trails[i].life -= dt * 4.2;
      if (input.trails[i].life <= 0) input.trails.splice(i, 1);
    }

    if (world.renderer && world.scene && world.camera) {
      world.renderer.render(world.scene, world.camera);
    }
  }

  function onResize() {
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    if (world.renderer && world.camera) {
      world.renderer.setSize(w, h);
      world.camera.aspect = w / h;
      world.camera.updateProjectionMatrix();
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    world.fxCanvas.width = w * dpr;
    world.fxCanvas.height = h * dpr;
    world.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', onResize);
  onResize();
  BD.applyDiff('VARSITY', true);
  BD.applyArena('BACKYARD', true);
  BD.applyHustle(state.hustleMode || 'TAP_DASH', true);
  if (BD.applyArcadeFx) BD.applyArcadeFx(state.arcadeFx !== false);
  if (BD.applyCosmetics) BD.applyCosmetics();
  syncCamBtn();
  setCamPose('NEAR', 'OFFENSE');

  let lastTime = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    updateHold(now);
    stepPhysics(dt);
    renderFrame(dt);
  }
  requestAnimationFrame(loop);
})();
