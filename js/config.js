(function () {
  'use strict';

  const BD = (window.BD = window.BD || {});

  BD.CONST = {
    TABLE_W: 1.24,
    TABLE_L: 2.48,
    TABLE_HALF_W: 0.62,
    TABLE_HALF_L: 1.24,
    TABLE_Y: 0.78,
    TABLE_THICK: 0.052,
    DIE_HALF: 0.025,
    SKY_Y: 2.65,
    GRAVITY: -9.6,
    FIXED_DT: 1 / 120,
    CUP_R_TOP: 0.068,
    CUP_R_BOT: 0.046,
    CUP_H: 0.135,
    CUP_X: 0.62 - 0.11,
    CUP_Z: 1.24 - 0.12,
    ROOM_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
    BROKERS: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'],
    MAX_RIBBON: 28
  };

  BD.DIFFS = {
    CHILL: {
      id: 'CHILL',
      badge: '🍻 CHILL',
      css: '#34d399',
      cls: 'act-chill',
      sim: 1.08,
      kick: 1.02,
      slowScale: 0.60,
      slowDur: 0.14,
      snagR: 34,
      bobbleR: 64,
      fifaR: 82,
      aiBase: 0.60,
      aiSkyP: 0.82,
      sprintSim: 2.60,
      reactSim: 0.30,
      armReach: 1.05,
      diveReach: 1.40
    },
    VARSITY: {
      id: 'VARSITY',
      badge: '⚡ VARSITY',
      css: '#fbbf24',
      cls: 'act-varsity',
      sim: 1.28,
      kick: 1.24,
      slowScale: 1.0,
      slowDur: 0.0,
      snagR: 25,
      bobbleR: 48,
      fifaR: 68,
      aiBase: 0.78,
      aiSkyP: 0.92,
      sprintSim: 2.85,
      reactSim: 0.25,
      armReach: 1.08,
      diveReach: 1.44
    },
    PRO: {
      id: 'PRO',
      badge: '🔥 PRO',
      css: '#fb7185',
      cls: 'act-pro',
      sim: 1.48,
      kick: 1.42,
      slowScale: 1.0,
      slowDur: 0.0,
      snagR: 19,
      bobbleR: 37,
      fifaR: 58,
      aiBase: 0.90,
      aiSkyP: 0.97,
      sprintSim: 3.12,
      reactSim: 0.20,
      armReach: 1.12,
      diveReach: 1.48
    }
  };

  BD.DIFF_ORDER = ['CHILL', 'VARSITY', 'PRO'];

  BD.HUSTLE_MODES = {
    TAP_DASH: {
      id: 'TAP_DASH',
      badge: '🏃 AUTO',
      fullBadge: '🏃 AUTO-DASH',
      short: 'Auto-Footwork + Dive',
      css: '#38bdf8',
      cls: 'act-tapdash',
      desc: 'Auto-sprints around table; tap once for Dash + Dive!'
    },
    DIVE_SWIPE: {
      id: 'DIVE_SWIPE',
      badge: '⚡ DIVE',
      fullBadge: '⚡ DIVE-SWIPE',
      short: 'Long Lunge Swipe',
      css: '#c084fc',
      cls: 'act-diveswipe',
      desc: 'Swipe long toward far balls (must beat around-table run time).'
    },
    CLASSIC: {
      id: 'CLASSIC',
      badge: '🖐️ REACH',
      fullBadge: '🖐️ CLASSIC',
      short: 'Full Screen Reach',
      css: '#34d399',
      cls: 'act-classic',
      desc: 'Swipe anywhere off-table (CPU still runs around table).'
    }
  };

  BD.HUSTLE_ORDER = ['TAP_DASH', 'DIVE_SWIPE', 'CLASSIC'];



  BD.ARENAS = {
    BACKYARD: {
      id: 'BACKYARD',
      icon: '☀️',
      name: 'Golden Yard',
      badge: '☀️ YARD',
      sub: 'Balanced • No Wind',
      skidMult: 1.0,
      bounceRest: 1.0,
      windMax: 0.0,
      bgHex: 0x162844,
      fogHex: 0x1a273d,
      hemiSky: 0xffdfb8,
      hemiGround: 0x1c3d28,
      sunHex: 0xffe6bd,
      sunInt: 1.05,
      bulbHex: 0xfef08a,
      haloHex: 0xf59e0b,
      woodPitch: 1.0
    },
    BEACH: {
      id: 'BEACH',
      icon: '🏖️',
      name: 'Beach Boardwalk',
      badge: '🏖️ BEACH',
      sub: 'Ocean Crosswind',
      skidMult: 0.96,
      bounceRest: 0.98,
      windMax: 1.45,
      bgHex: 0x1d4e6e,
      fogHex: 0x255b78,
      hemiSky: 0xfff3d1,
      hemiGround: 0x8c6d46,
      sunHex: 0xfff5d6,
      sunInt: 1.18,
      bulbHex: 0xfffbeb,
      haloHex: 0x38bdf8,
      woodPitch: 0.94
    },
    ROOFTOP: {
      id: 'ROOFTOP',
      icon: '🏙️',
      name: 'Rooftop Night',
      badge: '🏙️ ROOFTOP',
      sub: '+15% Slick Skid',
      skidMult: 1.15,
      bounceRest: 1.04,
      windMax: 0.45,
      bgHex: 0x070b19,
      fogHex: 0x0c1329,
      hemiSky: 0xa78bfa,
      hemiGround: 0x0f172a,
      sunHex: 0xc4b5fd,
      sunInt: 0.78,
      bulbHex: 0xf472b6,
      haloHex: 0x38bdf8,
      woodPitch: 1.12
    },
    TAILGATE: {
      id: 'TAILGATE',
      icon: '❄️',
      name: 'Stadium Tailgate',
      badge: '❄️ TAILGATE',
      sub: 'Crisp Cold Pop',
      skidMult: 1.06,
      bounceRest: 1.08,
      windMax: 0.65,
      bgHex: 0x1e293b,
      fogHex: 0x273549,
      hemiSky: 0xe2e8f0,
      hemiGround: 0x1e293b,
      sunHex: 0xf8fafc,
      sunInt: 0.98,
      bulbHex: 0xe0f2fe,
      haloHex: 0x60a5fa,
      woodPitch: 1.18
    }
  };

  BD.ARENA_ORDER = ['BACKYARD', 'BEACH', 'ROOFTOP', 'TAILGATE'];

  BD.TABLE_SKINS = {
    BIRCH:   { id: 'BIRCH',   name: 'Classic Birch',   unlockLabel: 'Starter',          check: function () { return true; } },
    WALNUT:  { id: 'WALNUT',  name: 'Dark Walnut',     unlockLabel: 'Play 2 Matches',   check: function (s) { return s.matches >= 2; } },
    CREST:   { id: 'CREST',   name: 'Varsity Crest',   unlockLabel: 'Score 10 Points',  check: function (s) { return s.totalPts >= 10; } },
    SURF:    { id: 'SURF',    name: 'Boardwalk Surf',  unlockLabel: 'Land 3 Cup Hits',  check: function (s) { return s.cupHits >= 3; } },
    NEON:    { id: 'NEON',    name: 'Cyber Neon Grid', unlockLabel: 'Hit a 3-Streak',   check: function (s) { return s.bestStreak >= 3; } }
  };

  BD.DIE_SKINS = {
    IVORY:   { id: 'IVORY',   name: 'Classic Ivory',   unlockLabel: 'Starter',          check: function () { return true; } },
    CASINO:  { id: 'CASINO',  name: 'Casino Ruby',     unlockLabel: 'Win 1 Match',      check: function (s) { return s.wins >= 1; } },
    GOLD:    { id: 'GOLD',    name: 'Black & Gold',    unlockLabel: 'Hit 1 Cup Sink',   check: function (s) { return s.sinks >= 1; } },
    NEON:    { id: 'NEON',    name: 'Electric Cyan',   unlockLabel: 'Make 5 Snags',     check: function (s) { return s.snags >= 5; } }
  };

  BD.CUP_SKINS = {
    CLASSIC: { id: 'CLASSIC', name: 'Red vs Blue',     nearHex: 0x2563eb, farHex: 0xdc2626, unlockLabel: 'Starter',        check: function () { return true; } },
    GOLD:    { id: 'GOLD',    name: 'Gold vs Crimson', nearHex: 0xd97706, farHex: 0x991b1b, unlockLabel: '2 FIFA Saves',   check: function (s) { return s.fifaSaves >= 2; } },
    NEON:    { id: 'NEON',    name: 'Emerald vs Pink', nearHex: 0x059669, farHex: 0xdb2777, unlockLabel: 'Win 3 Matches',  check: function (s) { return s.wins >= 3; } }
  };

  BD.OUTFIT_SKINS = {
    BEAT_STREET: {
      id: 'BEAT_STREET',
      name: 'Backyard Classic',
      unlockLabel: 'Starter',
      headgear: 'NONE',
      teeHex: 0x2563eb,
      accentHex: 0x38bdf8,
      pantsHex: 0x1e293b,
      shoeHex: 0xf8fafc,
      gloveHex: 0x1e293b,
      hairHex: 0x29180d,
      check: function () { return true; }
    },
    VARSITY_CAP: {
      id: 'VARSITY_CAP',
      name: 'Varsity Snapback',
      unlockLabel: 'Play 2 Matches',
      headgear: 'BACKWARD_CAP',
      teeHex: 0xdc2626,
      accentHex: 0xfef08a,
      pantsHex: 0x0f172a,
      shoeHex: 0xf8fafc,
      gloveHex: 0x1e293b,
      hairHex: 0x3b2314,
      check: function (s) { return s.matches >= 2; }
    },
    BOARDWALK_PRO: {
      id: 'BOARDWALK_PRO',
      name: 'Coastal Runner',
      unlockLabel: '3 Snags or Saves',
      headgear: 'SUN_VISOR',
      teeHex: 0x0d9488,
      accentHex: 0xf97316,
      pantsHex: 0x334155,
      shoeHex: 0x38bdf8,
      gloveHex: 0x0f172a,
      hairHex: 0x92400e,
      check: function (s) { return (s.snags || 0) >= 3; }
    },
    CYBER_JET: {
      id: 'CYBER_JET',
      name: 'Night Electric',
      unlockLabel: 'Hit 1 Sink or 2 Wins',
      headgear: 'HEADBAND_SHADES',
      teeHex: 0x7c3aed,
      accentHex: 0x22d3ee,
      pantsHex: 0x090d1a,
      shoeHex: 0xec4899,
      gloveHex: 0x0f172a,
      hairHex: 0x111827,
      check: function (s) { return (s.sinks || 0) >= 1 || (s.wins || 0) >= 2; }
    }
  };

  BD.GRIPS = {
    ROLL:  { id: 'ROLL',  badge: '🌀 Roll',  sub: 'TOPSPIN SKID', hex: 0x38bdf8, css: '#38bdf8', rgb: '56,189,248',  spread: 0.052, jitter: 0.03,  rScale: 1.18, pitch: 23.0 },
    FLAT:  { id: 'FLAT',  badge: '🎯 Flat',  sub: 'ACCURACY',     hex: 0xfbbf24, css: '#fbbf24', rgb: '251,191,36',  spread: 0.011, jitter: 0.008, rScale: 0.74, pitch: 0.7  },
    PINCH: { id: 'PINCH', badge: '🤏 Pinch', sub: 'BACKSPIN',     hex: 0xc084fc, css: '#c084fc', rgb: '192,132,252', spread: 0.034, jitter: 0.02,  rScale: 1.02, pitch: -24.0 }
  };

  const CX = BD.CONST.CUP_X, CZ = BD.CONST.CUP_Z;
  BD.CUPS = [
    { id: 0, x: -CX, z: -CZ, side: 'FAR',  wobble: 0, phase: 0, group: null },
    { id: 1, x:  CX, z: -CZ, side: 'FAR',  wobble: 0, phase: 0, group: null },
    { id: 2, x: -CX, z:  CZ, side: 'NEAR', wobble: 0, phase: 0, group: null },
    { id: 3, x:  CX, z:  CZ, side: 'NEAR', wobble: 0, phase: 0, group: null }
  ];

  BD.LESSONS = [
    { title: '1. The Sky Toss (Hold + Swipe Up)',
      body: 'Rule: Tosses must clear the Sky Line (2.65m) & bounce on the far table (1 pt). Control: Hold down to slide the ring onto the far half, then Swipe Up tall!',
      goal: '🎯 Goal: Land 1 Sky-legal bounce on the far table half.', role: 'OFF' },
    { title: '2. Spin Grips & Drop Shots (0-Pt Wash)',
      body: 'Rule: Spin shapes the kick; stalling on the table is a 0-pt Wash. Control: Tap 🌀 Roll (topspin) or 🤏 Pinch (backspin) below & land a Sky bounce or short Drop Shot!',
      goal: '🎯 Goal: Select 🌀 Roll or 🤏 Pinch and land a valid far-table bounce.', role: 'OFF' },
    { title: '3. Calling "Sky!" on Low Throws',
      body: 'Rule: If an opponent throws a flat line-drive below the Sky Line, call SKY before it hits the wood (0 pts). Control: Tap 🚨 CALL LOW! while it is in the air!',
      goal: "🎯 Goal: Whistle Coach's flat throw dead BEFORE it hits the table!", role: 'DEF' },
    { title: '4. One-Hand Snag & Table-Plane Rule',
      body: 'Rule: Only catch AFTER the die exits the 2D table plane! Swiping while RED (Over Table) gifts Offense +1/+2 pts. Wait for GREEN & swipe across!',
      goal: '🎯 Goal: Wait for GREEN RING past the edge, then swipe-snag the die!', role: 'DEF' },
    { title: '5. The FIFA Foot-Kick Save (⚽ Flick Up)',
      body: 'Rule: Tough low bounces near the grass can be kicked up once with your foot so you can snag it! Control: Flick UP through the ORANGE ring, then swipe to catch!',
      goal: '🎯 Goal: Flick UP in the orange FIFA Zone, then swipe to complete the save!', role: 'DEF' },
    { title: '6. Cup Hits (2 Pts) & Sinks (3 Pts)',
      body: 'Rule: First to 7 (Win by 2) — Bounce = 1, Cup Hit = 2, Cup Sink = 3! Control: Use 🎯 Flat for sniper accuracy & hit a Sink, Cup Hit, or 2 clean table bounces!',
      goal: '🎯 Goal: Score a Sink (3), Cup Hit (2), or 2 clean bounces (0/2)!', role: 'OFF' }
  ];

  BD.state = {
    mode: 'VS_AI',
    arcadeFx: true,
    hustleMode: 'TAP_DASH',
    arena: 'BACKYARD',
    itemsEnabled: true,
    lastDunkedSide: null,
    windX: 0,
    streakNear: 0,
    streakFar: 0,
    onFireNear: false,
    onFireFar: false,
    isOvertime: false,
    otPulseAcc: 0,
    actionCamCup: null,
    shakeTime: 0,
    shakeMag: 0,
    replayActive: false,
    defSimElapsed: 0,
    defDiveSave: false,
    camRoll: 0,
    fovBoost: 0,
    diveSlowUsed: false,
    dashBurstCd: 0,
    playerTossesTaken: 0,
    gripExpanded: true,
    helpExpanded: true,
    diff: 'VARSITY',
    savedDiff: 'VARSITY',
    phase: 'MENU',
    turnId: 1,
    p1: 0,
    p2: 0,
    offense: 'NEAR',
    playerGrip: 'FLAT',
    activeGrip: 'FLAT',
    lastPower: 0.5,
    lastImpactSpd: 6.5,
    lastCornerTilt: 0.5,
    physAcc: 0,
    remoteFloorTimer: 0,
    timeScale: 1.0,
    slowTimer: 0,
    reachedSky: false,
    maxY: 0,
    lowDetected: false,
    isDrop: false,
    bouncedTarget: false,
    bouncedOwn: false,
    hitCup: false,
    isCatchable: false,
    isOverTablePlane: false,
    clearedOnce: false,
    inFifa: false,
    fifaUsed: false,
    fifaPopped: false,
    bobbles: 0,
    bounces: 0,
    stallTime: 0,
    restTime: 0,
    flippedCam: false,
    aiCatch: false,
    aiTimer: 0,
    aiFault: false,
    aiFaultTimer: 0,
    aiSky: false,
    aiSkyTimer: 0,
    gameOverTriggered: false
  };

  BD.tut = { step: 0, hits6: 0, fifaSlowed: false };

  BD.dieBody = {
    x: 0, y: BD.CONST.TABLE_Y + 0.36, z: 1.46,
    vx: 0, vy: 0, vz: 0,
    wx: 0.2, wy: 0.6, wz: 0.1,
    qx: 0, qy: 0, qz: 0, qw: 1,
    active: false, frozen: true
  };

  BD.hold = { active: false, locked: false, t0: 0, swipeT0: 0, ax: 0, ay: 0, cx: 0, cy: 0, power: 0.15, arc: 0, step: -1 };
  BD.input = { id: null, down: false, pts: [], caught: false, trails: [], ptrs: new Map(), twoLook: false, rightLook: false, lx: 0, ly: 0 };
  BD.gyro = { enabled: false, bound: false, needsRef: true, dragYaw: 0, dragPitch: 0, rawQ: null, refInvQ: null, deltaQ: null };

  BD.el = function (id) { return document.getElementById(id); };
  BD.on = function (id, evt, fn) {
    const node = BD.el(id);
    if (node) node.addEventListener(evt, fn);
  };

  const timers = [];
  BD.later = function (fn, ms) {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  };
  BD.clearTimers = function () {
    while (timers.length) clearTimeout(timers.pop());
  };

  let rngState = 1234567;
  BD.setSeed = function (s) { rngState = (s >>> 0) || 1234567; };
  BD.rand = function () {
    rngState = (Math.imul(1664525, rngState) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  BD.checkOverTable = function (x, z) {
    return Math.abs(x) <= BD.CONST.TABLE_HALF_W && Math.abs(z) <= BD.CONST.TABLE_HALF_L;
  };

  BD.curDiff = function () {
    if (BD.state.mode === 'TUTORIAL') return BD.DIFFS.CHILL;
    return BD.DIFFS[BD.state.diff] || BD.DIFFS.VARSITY;
  };
})();
