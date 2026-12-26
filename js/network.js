(function () {
  'use strict';

  const BD = window.BD;
  const C = BD.CONST;
  const state = BD.state;
  const dieBody = BD.dieBody;
  const sfx = BD.sfx;
  const el = BD.el;

  const net = (BD.net = {
    client: null,
    brokerIdx: 0,
    fallbackTimer: null,
    hbTimer: null,
    senderId: 'p_' + Math.random().toString(36).slice(2, 10),
    role: null,
    code: '',
    roomCode: '',
    topic: '',
    brokerLive: false,
    paired: false,
    matchStarted: false,
    myRematch: false,
    oppRematch: false,
    lastWindSent: 0
  });

  let shareFbTimer = null;
  BD.showShareFeedback = function (msg) {
    const fb = el('shareFeedback');
    if (!fb) return;
    if (shareFbTimer) clearTimeout(shareFbTimer);
    fb.textContent = msg;
    fb.classList.remove('hidden');
    shareFbTimer = setTimeout(function () { fb.classList.add('hidden'); }, 3200);
  };

  BD.buildInviteUrl = function (code) {
    const c = code || net.roomCode || net.code || '';
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return window.location.origin + window.location.pathname + '?room=' + c;
    }
    return 'https://skodanga.github.io/dicedicerevolution/?room=' + c;
  };

  BD.updateInviteUrlUI = function () {
    const inp = el('inviteUrlInput');
    if (inp && net.roomCode) inp.value = BD.buildInviteUrl(net.roomCode);
  };

  BD.ensureHostRoomCode = function () {
    if (!net.roomCode || net.roomCode.length !== 4) {
      BD.hostRoom();
    } else {
      BD.updateInviteUrlUI();
    }
  };

  function execTextareaCopy(txt) {
    let ok = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, txt.length);
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {}
    return ok;
  }

  BD.multiTierCopy = function (txt, selectUrlField, feedbackMsg, btn, origLabel) {
    execTextareaCopy(txt);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(txt).catch(function () {});
      }
    } catch (e) {}

    if (selectUrlField) {
      try {
        const inp = el('inviteUrlInput');
        if (inp) { inp.value = txt; inp.focus(); inp.select(); inp.setSelectionRange(0, txt.length); }
      } catch (e) {}
    }

    BD.showShareFeedback(feedbackMsg);
    if (btn && origLabel) {
      btn.textContent = '✅ COPIED!';
      setTimeout(function () { btn.textContent = origLabel; }, 1600);
    }
  };

  BD.teardownNet = function () {
    net.brokerLive = false;
    net.paired = false;
    net.matchStarted = false;
    net.myRematch = false;
    net.oppRematch = false;
    if (net.fallbackTimer) { clearTimeout(net.fallbackTimer); net.fallbackTimer = null; }
    if (net.hbTimer) { clearInterval(net.hbTimer); net.hbTimer = null; }
    if (net.client) {
      try { net.client.end(true); } catch (e) {}
      net.client = null;
    }
  };

  BD.netSend = function (pkt) {
    if (!net.client || !net.topic) return;
    try {
      pkt.sid = net.senderId;
      pkt.role = net.role;
      net.client.publish(net.topic, JSON.stringify(pkt), { qos: 0 });
    } catch (e) {}
  };

  BD.sendPresence = function () {
    if (!net.client || !net.code) return;
    if (net.matchStarted && state.mode === 'ONLINE') {
      BD.netSend({
        type: 'SYNC_STATE',
        turnId: state.turnId,
        diff: state.diff,
        hustle: state.hustleMode,
        arena: state.arena,
        itemsEnabled: state.itemsEnabled,
        hostPts: net.role === 'HOST' ? state.p1 : state.p2,
        guestPts: net.role === 'HOST' ? state.p2 : state.p1,
        hostOff: net.role === 'HOST' ? (state.offense === 'NEAR') : (state.offense === 'FAR')
      });
    } else {
      BD.netSend({ type: 'HELLO', diff: state.diff });
    }
  };

  function connectMqtt(code, role, bIdx) {
    if (typeof window.mqtt === 'undefined') {
      const st = role === 'HOST' ? el('hostStatusText') : el('joinStatusText');
      if (st) st.textContent = 'Relay library loading — retrying...';
      setTimeout(function () { connectMqtt(code, role, bIdx); }, 700);
      return;
    }
    if (net.fallbackTimer) { clearTimeout(net.fallbackTimer); net.fallbackTimer = null; }
    if (net.hbTimer) { clearInterval(net.hbTimer); net.hbTimer = null; }
    if (net.client) { try { net.client.end(true); } catch (e) {} net.client = null; }

    net.code = code;
    net.roomCode = code;
    net.role = role;
    net.brokerIdx = bIdx % C.BROKERS.length;
    net.topic = 'beerdie/2026/room/' + code;
    net.brokerLive = false;
    if (role === 'HOST') BD.updateInviteUrlUI();

    const url = C.BROKERS[net.brokerIdx];
    const statusEl = role === 'HOST' ? el('hostStatusText') : el('joinStatusText');
    if (statusEl) {
      statusEl.textContent = role === 'HOST'
        ? ('Connecting relay (' + (net.brokerIdx + 1) + ')...')
        : ('Joining room ' + code + '...');
    }

    try {
      const cli = window.mqtt.connect(url, {
        clientId: 'bd_' + net.senderId + '_' + Math.floor(Math.random() * 9999),
        clean: true,
        reconnectPeriod: 1500,
        keepalive: 20,
        connectTimeout: 5000
      });
      net.client = cli;

      net.fallbackTimer = setTimeout(function () {
        if (!net.brokerLive && net.client === cli) {
          connectMqtt(code, role, net.brokerIdx + 1);
        }
      }, 5200);

      cli.on('connect', function () {
        if (net.fallbackTimer) { clearTimeout(net.fallbackTimer); net.fallbackTimer = null; }
        net.brokerLive = true;
        if (BD.syncScoreUI) BD.syncScoreUI();
        cli.subscribe(net.topic, { qos: 0 }, function () {
          if (!net.matchStarted) {
            if (role === 'HOST' && el('hostStatusText')) {
              el('hostStatusText').textContent = 'Room ' + code + ' ready! Text link to friend (safe to switch apps).';
            } else if (el('joinStatusText')) {
              el('joinStatusText').textContent = 'Connected! Pairing with host in ' + code + '...';
            }
          }
          BD.sendPresence();
        });
      });

      cli.on('reconnect', function () {
        net.brokerLive = false;
        if (BD.syncScoreUI) BD.syncScoreUI();
      });

      cli.on('message', function (topic, payload) {
        if (topic !== net.topic) return;
        try {
          const m = JSON.parse(payload.toString());
          if (!m || m.sid === net.senderId) return;
          onNetMsg(m);
        } catch (e) {}
      });

      net.hbTimer = setInterval(function () {
        if (net.brokerLive) BD.sendPresence();
      }, 4000);
    } catch (e) {
      if (statusEl) statusEl.textContent = 'Connection error — tap again.';
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && net.client && net.code) {
      try {
        if (!net.client.connected) net.client.reconnect();
        else { net.client.subscribe(net.topic); BD.sendPresence(); }
      } catch (e) {}
    }
  });

  BD.setLobbyTab = function (tab) {
    const isH = tab === 'HOST';
    el('tabHostBtn').className = isH ? 'tbtn act' : 'tbtn';
    el('tabJoinBtn').className = !isH ? 'tbtn act' : 'tbtn';
    el('hostPanel').classList.toggle('hidden', !isH);
    el('joinPanel').classList.toggle('hidden', isH);
    if (isH && (!net.client || net.role !== 'HOST')) BD.hostRoom();
  };

  BD.hostRoom = function () {
    BD.teardownNet();
    let c = '';
    for (let i = 0; i < 4; i++) c += C.ROOM_CHARS.charAt(Math.floor(Math.random() * C.ROOM_CHARS.length));
    net.code = c;
    net.roomCode = c;
    el('hostCodeDisplay').textContent = c;
    el('shareFeedback').classList.add('hidden');
    BD.updateInviteUrlUI();
    connectMqtt(c, 'HOST', 0);
  };

  BD.joinRoom = function (raw) {
    const c = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    el('joinCodeInput').value = c;
    if (c.length !== 4) { el('joinStatusText').textContent = 'Enter a 4-letter code.'; return; }
    BD.teardownNet();
    connectMqtt(c, 'GUEST', 0);
  };

  BD.isLocalDef = function () { return state.mode === 'ONLINE' && state.offense === 'FAR'; };
  BD.isRemoteDef = function () { return state.mode === 'ONLINE' && state.offense === 'NEAR'; };

  BD.beginOnline = function (localFirst, seed, diffKey) {
    net.paired = true;
    net.matchStarted = true;
    if (diffKey && BD.DIFFS[diffKey] && BD.applyDiff) BD.applyDiff(diffKey, true);
    BD.hideModals();
    BD.clearTimers();
    BD.stopHold();
    state.mode = 'ONLINE';
    state.p1 = 0;
    state.p2 = 0;
    state.turnId = 1;
    state.offense = localFirst ? 'NEAR' : 'FAR';
    state.gameOverTriggered = false;
    net.myRematch = false;
    net.oppRematch = false;
    el('rematchStatus').classList.add('hidden');
    el('btnRematchLabel').textContent = 'RUN IT BACK (REMATCH)';
    BD.setSeed(seed);
    if (BD.powerups) BD.powerups.resetMatch();
    sfx.restore();
    BD.setupTurn();
    BD.toast('🌐 ROOM ' + net.code + ' LIVE!', localFirst ? 'YOUR TOSS FIRST!' : 'DEFEND FIRST!', '#34d399', 1600);
  };

  BD.launchOnlineRematch = function () {
    const seed = ((Math.random() * 0x7fffffff) | 0) || 999;
    const hf = Math.random() < 0.5;
    BD.netSend({ type: 'START', hostFirst: hf, seed: seed, diff: state.diff, hustle: state.hustleMode, arena: state.arena, itemsEnabled: state.itemsEnabled });
    BD.beginOnline(net.role === 'HOST' ? hf : !hf, seed, state.diff);
  };

  let emoteId = null;
  function showEmote(txt) {
    if (emoteId) clearTimeout(emoteId);
    el('emoteToast').textContent = txt;
    el('emoteToast').classList.remove('hidden');
    emoteId = setTimeout(function () { el('emoteToast').classList.add('hidden'); }, 2200);
  }

  BD.sendEmote = function (k) {
    if (state.mode !== 'ONLINE' || !net.client) return;
    const M = { TAP: '✊ You tapped the table!', FILTHY: '🔥 You: "Filthy!"', LOW: '👀 You: "Low?!"', SINK: '🥤 You: "Sink!"' };
    if (k === 'TAP') sfx.knock();
    else sfx.tone(580, 860, 0.07, 'sine', 0.14, true, 0);
    showEmote(M[k] || M.TAP);
    BD.netSend({ type: 'EMOTE', k: k });
  };

  function onNetMsg(m) {
    if (!m || !m.type) return;
    if (m.type === 'HELLO') {
      net.paired = true;
      if (net.role === 'HOST') {
        if (!net.matchStarted) {
          const seed = ((Math.random() * 0x7fffffff) | 0) || 777;
          BD.netSend({ type: 'START', hostFirst: true, seed: seed, diff: state.diff, hustle: state.hustleMode, arena: state.arena, itemsEnabled: state.itemsEnabled });
          BD.beginOnline(true, seed, state.diff);
        } else {
          BD.sendPresence();
        }
      }
      return;
    }
    if (m.type === 'START') {
      if (typeof m.itemsEnabled === 'boolean') state.itemsEnabled = m.itemsEnabled;
      if (m.arena && BD.ARENAS[m.arena] && BD.applyArena) BD.applyArena(m.arena, true);
      if (m.hustle && BD.HUSTLE_MODES && BD.HUSTLE_MODES[m.hustle] && BD.applyHustle) BD.applyHustle(m.hustle, true);
      const localFirst = net.role === 'HOST' ? !!m.hostFirst : !m.hostFirst;
      BD.beginOnline(localFirst, m.seed || 123, m.diff);
      return;
    }
    if (m.type === 'ARENA_SYNC' && BD.ARENAS[m.arena] && BD.applyArena) {
      BD.applyArena(m.arena, true);
      return;
    }
    if (m.type === 'HUSTLE_SYNC' && BD.HUSTLE_MODES && BD.HUSTLE_MODES[m.hustle] && BD.applyHustle) {
      BD.applyHustle(m.hustle, true);
      return;
    }
    if (m.type === 'ITEMS_SYNC') {
      state.itemsEnabled = !!m.enabled;
      if (BD.powerups) { if (!state.itemsEnabled) BD.powerups.resetMatch(); else BD.powerups.syncUI(); }
      return;
    }
    if (m.type === 'DIFF_SYNC' && BD.DIFFS[m.diff] && BD.applyDiff) {
      BD.applyDiff(m.diff, true);
      return;
    }
    if (m.type === 'SYNC_STATE' && state.mode === 'ONLINE' && net.matchStarted) {
      if (m.diff && BD.DIFFS[m.diff] && m.diff !== state.diff && BD.applyDiff) BD.applyDiff(m.diff, true);
      if (m.arena && BD.ARENAS[m.arena] && m.arena !== state.arena && BD.applyArena) BD.applyArena(m.arena, true);
      if (m.hustle && BD.HUSTLE_MODES && BD.HUSTLE_MODES[m.hustle] && m.hustle !== state.hustleMode && BD.applyHustle) BD.applyHustle(m.hustle, true);
      if (typeof m.turnId === 'number' && m.turnId > state.turnId && state.phase !== 'IN_FLIGHT' && state.phase !== 'LIVE_DEFENSE') {
        state.turnId = m.turnId;
        state.p1 = net.role === 'HOST' ? m.hostPts : m.guestPts;
        state.p2 = net.role === 'HOST' ? m.guestPts : m.hostPts;
        const localOff = net.role === 'HOST' ? m.hostOff : !m.hostOff;
        state.offense = localOff ? 'NEAR' : 'FAR';
        BD.setupTurn();
      }
      return;
    }
    if (m.type === 'EMOTE') {
      const M = { TAP: '✊ Friend tapped the table!', FILTHY: '🔥 Friend: "Filthy!"', LOW: '👀 Friend: "Low?!"', SINK: '🥤 Friend: "Sink!"' };
      if (m.k === 'TAP') sfx.knock();
      else sfx.tone(580, 860, 0.07, 'sine', 0.14, true, 0);
      showEmote(M[m.k] || M.TAP);
      return;
    }
    if (m.type === 'REMATCH') {
      net.oppRematch = true;
      if (net.myRematch && net.role === 'HOST') BD.launchOnlineRematch();
      else if (!net.myRematch) {
        el('rematchStatus').textContent = '🎲 Friend wants a rematch!';
        el('rematchStatus').classList.remove('hidden');
      }
      return;
    }
    if (state.mode !== 'ONLINE') return;

    // Symmetric Home-End Transform (-x, y, -z)
    if (m.type === 'WINDUP' && state.offense === 'FAR' && state.phase === 'REMOTE_WAIT') {
      if (m.diff && BD.DIFFS[m.diff] && m.diff !== state.diff && BD.applyDiff) BD.applyDiff(m.diff, true);
      if (m.arena && BD.ARENAS[m.arena] && m.arena !== state.arena && BD.applyArena) BD.applyArena(m.arena, true);
      if (m.hustle && BD.HUSTLE_MODES && BD.HUSTLE_MODES[m.hustle] && m.hustle !== state.hustleMode && BD.applyHustle) BD.applyHustle(m.hustle, true);
      if (typeof m.gatePhase === 'number' && BD.powerups && BD.powerups.gate.active) {
        BD.powerups.gate.phase = m.gatePhase;
      }
      const g = BD.GRIPS[m.grip] ? m.grip : 'FLAT';
      BD.syncGripUI(g, 'OPP:');
      BD.promptTxt('🎲 FRIEND WINDING UP (' + BD.GRIPS[g].badge + ' ' + Math.round((m.pwr || 0.2) * 100) + '%)', 'Get ready to read the bounce!', true);
    } else if (m.type === 'ITEM_EARNED' && BD.powerups) {
      if (m.reason === 'CATCHUP') BD.powerups.hideGate();
      BD.powerups.startItemRoulette('FAR', m.item, m.reason || 'GATE', true);
      if (m.reason === 'CATCHUP') BD.toast('🎲 FRIEND CATCH-UP CRATE!', 'COMEBACK ROULETTE!', '#c084fc', 1150);
    } else if (m.type === 'GATE_SMASH' && BD.powerups) {
      BD.powerups.shatterMidAirGate(true);
    } else if (m.type === 'ITEM_USE' && BD.powerups) {
      const tx = typeof m.tx === 'number' ? -m.tx : 0;
      const tz = typeof m.tz === 'number' ? -m.tz : -0.72;
      const gx = typeof m.gx === 'number' ? -m.gx : 0;
      BD.powerups.activateItem('FAR', m.item, true, { x: tx, z: tz, gx: gx });
    } else if (m.type === 'STICKY_MOVE' && BD.powerups && BD.powerups.trap.active && BD.powerups.trap.side === 'FAR') {
      BD.powerups.trap.x = -m.tx;
      BD.powerups.trap.z = -m.tz;
      if (BD.powerups.trap.group) BD.powerups.trap.group.position.set(BD.powerups.trap.x, C.TABLE_Y + 0.006, BD.powerups.trap.z);
    } else if (m.type === 'THROW' && state.offense === 'FAR') {
      if (m.diff && BD.DIFFS[m.diff] && m.diff !== state.diff && BD.applyDiff) BD.applyDiff(m.diff, true);
      if (m.arena && BD.ARENAS[m.arena] && m.arena !== state.arena && BD.applyArena) BD.applyArena(m.arena, true);
      if (m.hustle && BD.HUSTLE_MODES && BD.HUSTLE_MODES[m.hustle] && m.hustle !== state.hustleMode && BD.applyHustle) BD.applyHustle(m.hustle, true);
      if (typeof m.gatePhase === 'number' && BD.powerups && BD.powerups.gate.active) {
        BD.powerups.gate.phase = m.gatePhase;
      }
      if (m.offItem && BD.powerups && BD.powerups.activeOffItem !== m.offItem) {
        BD.powerups.activateItem('FAR', m.offItem, true);
      }
      if (typeof m.windX === 'number') { state.windX = -m.windX; if (BD.syncWindUI) BD.syncWindUI(); }
      BD.setSeed(m.seed || 1);
      const g = BD.GRIPS[m.grip] ? m.grip : 'FLAT';
      BD.syncGripUI(g, 'OPP:');
      dieBody.x = -m.x; dieBody.y = m.y; dieBody.z = -m.z;
      dieBody.qx = 0; dieBody.qy = 0; dieBody.qz = 0; dieBody.qw = 1;
      BD.launchDie(-m.vx, m.vy, -m.vz, -m.wx, m.wy, -m.wz, !!m.drop, g, m.pwr);
    } else if (m.type === 'BOBBLE' && BD.isRemoteDef()) {
      dieBody.active = true; dieBody.frozen = false;
      dieBody.x = -m.x; dieBody.y = m.y; dieBody.z = -m.z;
      dieBody.vx = -m.vx; dieBody.vy = m.vy; dieBody.vz = -m.vz;
      state.remoteFloorTimer = 0;
      sfx.bobble();
      BD.toast('FRIEND BOBBLED!', 'TIP-DRILL POP-UP!', '#fbbf24', 1000);
    } else if (m.type === 'FIFA_KICK' && BD.isRemoteDef()) {
      dieBody.active = true; dieBody.frozen = false;
      dieBody.x = -m.x; dieBody.y = m.y; dieBody.z = -m.z;
      dieBody.vx = -m.vx; dieBody.vy = m.vy; dieBody.vz = -m.vz;
      state.remoteFloorTimer = 0;
      sfx.fifa();
      BD.triggerFifaVisual(dieBody.x, dieBody.y, dieBody.z);
      BD.toast('⚽ FRIEND FIFA KICK!', 'BOOTED UP!', '#fb923c', 1100);
    } else if (m.type === 'CALL_SKY' && BD.isRemoteDef()) {
      BD.callSkyLow(false, true);
    } else if (m.type === 'ROUND_OUTCOME' && BD.isRemoteDef()) {
      BD.freezeDie();
      state.phase = 'RESOLVING';
      state.isCatchable = false;
      el('liveTag').classList.add('hidden');
      el('radarPill').classList.add('hidden');
      if (m.pts > 0) sfx.chime(m.pts);
      else if (m.reason === 'SNAG' || m.reason === 'DIVE_SNAG') { if (m.reason === 'DIVE_SNAG' && sfx.dive) sfx.dive(); sfx.snag(); }
      else if (m.reason === 'SKY') sfx.whistle();
      BD.toast(m.title || (m.pts > 0 ? '+' + m.pts + ' PTS!' : '0 PTS'), m.sub || '', m.pts > 0 ? '#34d399' : '#38bdf8', 1850);
      BD.finishTurn(m.pts);
    }
  }
})();
