(function () {
  'use strict';

  const BD = window.BD;
  const state = BD.state;

  BD.sfx = {
    ctx: null,
    gameplayGain: null,
    uiGain: null,
    muted: false,
    cd: {},
    nodes: new Set(),

    unlock: function () {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          this.gameplayGain = this.ctx.createGain();
          this.uiGain = this.ctx.createGain();
          this.gameplayGain.connect(this.ctx.destination);
          this.uiGain.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
      } catch (e) {}
    },

    restore: function () {
      try {
        this.unlock();
        if (this.ctx && this.gameplayGain && !this.muted) {
          this.gameplayGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
        }
      } catch (e) {}
    },

    killGameplay: function () {
      try {
        if (this.ctx && this.gameplayGain) {
          this.gameplayGain.gain.setValueAtTime(0, this.ctx.currentTime);
        }
        this.nodes.forEach(function (n) {
          try { n.stop(); n.disconnect(); } catch (e) {}
        });
        this.nodes.clear();
      } catch (e) {}
    },

    ok: function (k, ms) {
      if (this.muted || !this.ctx || state.phase === 'MENU' || state.phase === 'GAMEOVER' || state.gameOverTriggered) return false;
      const now = performance.now();
      if (k && now - (this.cd[k] || 0) < (ms || 90)) return false;
      if (k) this.cd[k] = now;
      return true;
    },

    tone: function (f1, f2, dur, type, vol, ui, delay) {
      try {
        if (this.muted || !this.ctx) return;
        const out = ui ? this.uiGain : this.gameplayGain;
        if (!out) return;
        const t0 = this.ctx.currentTime + (delay || 0);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.loop = false;
        o.type = type || 'triangle';
        o.frequency.setValueAtTime(f1, t0);
        if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(25, f2), t0 + dur);
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
        o.connect(g);
        g.connect(out);
        const self = this;
        if (!ui) this.nodes.add(o);
        o.onended = function () {
          self.nodes.delete(o);
          try { o.disconnect(); g.disconnect(); } catch (e) {}
        };
        o.start(t0);
        o.stop(t0 + dur + 0.015);
      } catch (e) {}
    },

    wood: function (s, edge) {
      if (s > 0.65 && this.ok('w', 85)) {
        const ar = (BD.ARENAS && BD.ARENAS[state.arena]) ? BD.ARENAS[state.arena].woodPitch : 1.0;
        this.tone((edge ? 340 : 225) * ar, (edge ? 118 : 82) * ar, 0.078, 'triangle', Math.min(0.52, s / 5.8), false, 0);
      }
    },
    cup: function (s) {
      if (s > 0.65 && this.ok('c', 85)) this.tone(1360, 620, 0.06, 'square', 0.22, false, 0);
    },
    sink: function () {
      if (this.ok('sk', 150)) {
        this.tone(210, 740, 0.16, 'sine', 0.45, false, 0);
        this.tone(480, 980, 0.14, 'triangle', 0.26, false, 0.07);
      }
    },
    tick: function (p) {
      if (this.ok('t', 85)) this.tone(310 + p * 460, 350 + p * 500, 0.035, 'sine', 0.07, false, 0);
    },
    whoosh: function () {
      if (this.ok('wh', 120)) this.tone(260, 120, 0.09, 'sine', 0.14, false, 0);
    },
    legal: function () {
      if (this.ok('lg', 160)) this.tone(580, 820, 0.055, 'sine', 0.12, false, 0);
    },
    snag: function () {
      if (this.ok('sn', 110)) this.tone(160, 50, 0.12, 'sine', 0.55, false, 0);
    },
    bobble: function () {
      if (this.ok('bb', 95)) this.tone(300, 150, 0.06, 'triangle', 0.32, false, 0);
    },
    fifa: function () {
      if (this.ok('ff', 130)) this.tone(190, 55, 0.13, 'sine', 0.62, false, 0);
    },
    whistle: function () {
      this.tone(2650, 2420, 0.2, 'sine', 0.18, true, 0);
    },
    fault: function () {
      this.tone(210, 140, 0.22, 'sawtooth', 0.2, true, 0);
    },
    knock: function () {
      this.unlock();
      this.tone(240, 95, 0.06, 'triangle', 0.34, true, 0);
      this.tone(260, 105, 0.06, 'triangle', 0.36, true, 0.11);
    },
    itemBox: function () {
      this.unlock();
      const notes = [587, 784, 988, 1175];
      for (let i = 0; i < notes.length; i++) {
        this.tone(notes[i], notes[i] * 1.06, 0.075, 'square', 0.15, true, i * 0.042);
      }
    },
    rouletteTick: function (idx) {
      const f = 520 + (idx % 5) * 95;
      this.tone(f, f * 1.04, 0.045, 'square', 0.09, true, 0);
    },
    itemGet: function () {
      const fanfare = [523, 659, 784, 1046];
      for (let i = 0; i < fanfare.length; i++) {
        this.tone(fanfare[i], fanfare[i], 0.14, 'triangle', 0.21, true, i * 0.055);
      }
    },
    powerActivate: function (key) {
      this.unlock();
      if (key === 'FIRE_DIE') {
        this.tone(180, 620, 0.22, 'sawtooth', 0.22, true, 0);
        this.tone(420, 880, 0.18, 'triangle', 0.18, true, 0.06);
      } else if (key === 'STICKY_TRAP') {
        this.tone(320, 145, 0.16, 'sine', 0.26, true, 0);
        this.tone(210, 290, 0.12, 'triangle', 0.18, true, 0.08);
      } else if (key === 'CUP_MAGNET') {
        this.tone(440, 880, 0.18, 'sine', 0.19, true, 0);
        this.tone(660, 1120, 0.14, 'sine', 0.15, true, 0.07);
      } else if (key === 'CHAOS_PEEL') {
        this.tone(360, 940, 0.11, 'square', 0.16, true, 0);
        this.tone(940, 420, 0.11, 'square', 0.16, true, 0.09);
      } else if (key === 'LEAF_BLOWER') {
        this.tone(180, 740, 0.24, 'sawtooth', 0.21, true, 0);
        this.tone(420, 960, 0.19, 'sine', 0.16, true, 0.05);
      } else if (key === 'GHOST_DIE') {
        this.tone(680, 310, 0.22, 'sine', 0.19, true, 0);
        this.tone(510, 820, 0.18, 'sine', 0.13, true, 0.08);
      } else if (key === 'ICE_COAT') {
        this.tone(1120, 1680, 0.12, 'triangle', 0.18, true, 0);
        this.tone(1480, 2080, 0.14, 'sine', 0.16, true, 0.06);
      } else {
        this.tone(392, 784, 0.20, 'triangle', 0.22, true, 0);
      }
    },
    heater: function () {
      this.unlock();
      const notes = [440, 554, 659, 880, 1108];
      for (let i = 0; i < notes.length; i++) {
        this.tone(notes[i], notes[i] * 1.03, 0.16, 'sawtooth', 0.15, true, i * 0.045);
      }
    },
    coolOff: function () {
      this.unlock();
      this.tone(520, 190, 0.18, 'sine', 0.18, true, 0);
    },
    heartbeat: function () {
      if (this.muted || !this.ctx || state.phase === 'MENU' || state.phase === 'GAMEOVER') return;
      this.tone(68, 44, 0.11, 'sine', 0.24, true, 0);
      this.tone(62, 40, 0.13, 'sine', 0.19, true, 0.16);
    },
    iceSkid: function () {
      if (this.ok('ice', 120)) {
        this.tone(1320, 680, 0.11, 'sine', 0.20, false, 0);
        this.tone(1760, 1140, 0.08, 'triangle', 0.14, false, 0.03);
      }
    },
    footstep: function () {
      if (this.ok('step', 135)) {
        this.tone(125, 58, 0.045, 'triangle', 0.16, false, 0);
      }
    },
    dive: function () {
      if (this.ok('dv', 160)) {
        this.tone(240, 62, 0.16, 'sine', 0.48, false, 0);
        this.tone(140, 48, 0.19, 'triangle', 0.34, false, 0.04);
      }
    },
    diveWhiff: function () {
      if (this.ok('dw', 180)) {
        this.tone(320, 110, 0.15, 'sine', 0.22, false, 0);
      }
    },
    turfSkid: function () {
      if (this.muted || !this.ctx || state.phase === 'MENU' || state.phase === 'GAMEOVER' || state.replayActive) return;
      const now = performance.now();
      if (now - (this.cd.tskid || 0) < 150) return;
      this.cd.tskid = now;
      // Soft textured turf/sand brush sweep (routed via ui bus so it remains audible into RESOLVING!)
      this.tone(185, 72, 0.18, 'sawtooth', 0.09, true, 0);
      this.tone(118, 52, 0.21, 'triangle', 0.14, true, 0.03);
    },
    standUp: function () {
      if (this.muted || !this.ctx || state.phase === 'MENU' || state.phase === 'GAMEOVER' || state.replayActive) return;
      const now = performance.now();
      if (now - (this.cd.stup || 0) < 350) return;
      this.cd.stup = now;
      // Quick athletic push-off & sneaker plant
      this.tone(95, 165, 0.09, 'triangle', 0.13, true, 0);
      this.tone(140, 82, 0.06, 'sine', 0.11, true, 0.11);
    },
    replaySting: function () {
      this.unlock();
      this.tone(240, 660, 0.18, 'sawtooth', 0.16, true, 0);
      this.tone(520, 880, 0.16, 'triangle', 0.15, true, 0.08);
    },
    replaySplash: function () {
      this.unlock();
      this.tone(165, 480, 0.24, 'sine', 0.24, true, 0);
      this.tone(392, 784, 0.22, 'triangle', 0.18, true, 0.06);
    },
    fireSink: function () {
      this.unlock();
      this.tone(150, 520, 0.26, 'sawtooth', 0.28, true, 0);
      this.tone(523, 1046, 0.28, 'triangle', 0.24, true, 0.06);
      this.tone(784, 1318, 0.26, 'sine', 0.22, true, 0.13);
    },
    stickySplat: function () {
      this.unlock();
      this.tone(260, 68, 0.19, 'sawtooth', 0.26, true, 0);
      this.tone(140, 55, 0.16, 'sine', 0.34, true, 0.04);
    },
    peel: function () {
      if (this.ok('pl', 120)) {
        this.tone(420, 1180, 0.11, 'sine', 0.22, false, 0);
        this.tone(1180, 340, 0.09, 'triangle', 0.18, false, 0.07);
      }
    },
    chime: function (pts) {
      if (state.gameOverTriggered) return;
      const n = pts >= 3 ? [523, 659, 784, 1046] : (pts === 2 ? [494, 659, 784] : [440, 554, 659]);
      for (let i = 0; i < n.length; i++) this.tone(n[i], n[i], 0.22, 'triangle', 0.19, true, i * 0.055);
    },
    triad: function (won) {
      const n = won ? [523.25, 659.25, 783.99] : [392.0, 311.13, 261.63];
      for (let i = 0; i < n.length; i++) this.tone(n[i], n[i], 0.36, 'triangle', 0.22, true, i * 0.09);
    }
  };
})();
