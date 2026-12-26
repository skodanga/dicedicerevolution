(function () {
  'use strict';

  const BD = window.BD;
  const el = BD.el;

  const STORAGE_KEY = 'backyard_beerdie_locker_v6';

  const DEFAULT_DATA = {
    stats: {
      matches: 0,
      wins: 0,
      totalPts: 0,
      sinks: 0,
      cupHits: 0,
      snags: 0,
      fifaSaves: 0,
      diveSaves: 0,
      bestStreak: 0
    },
    equipped: {
      table: 'BIRCH',
      die: 'IVORY',
      cups: 'CLASSIC',
      outfit: 'BEAT_STREET'
    }
  };

  const locker = (BD.locker = {
    stats: Object.assign({}, DEFAULT_DATA.stats),
    equipped: Object.assign({}, DEFAULT_DATA.equipped),

    load: function () {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.stats) Object.assign(this.stats, parsed.stats);
          if (parsed && parsed.equipped) Object.assign(this.equipped, parsed.equipped);
          if (parsed && parsed.hustleMode && BD.HUSTLE_MODES && BD.HUSTLE_MODES[parsed.hustleMode]) {
            BD.state.hustleMode = parsed.hustleMode;
          }
          if (parsed && typeof parsed.arcadeFx === 'boolean') {
            BD.state.arcadeFx = parsed.arcadeFx;
          }
        }
      } catch (e) {}
      if (!BD.TABLE_SKINS[this.equipped.table]) this.equipped.table = 'BIRCH';
      if (!BD.DIE_SKINS[this.equipped.die]) this.equipped.die = 'IVORY';
      if (!BD.CUP_SKINS[this.equipped.cups]) this.equipped.cups = 'CLASSIC';
      if (!BD.OUTFIT_SKINS || !BD.OUTFIT_SKINS[this.equipped.outfit]) this.equipped.outfit = 'BEAT_STREET';
    },

    save: function () {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
          stats: this.stats,
          equipped: this.equipped,
          hustleMode: BD.state.hustleMode,
          arcadeFx: BD.state.arcadeFx
        }));
      } catch (e) {}
    },

    recordStat: function (key, amount) {
      if (BD.state.mode === 'TUTORIAL') return;
      const before = this.getUnlockedSet();
      this.stats[key] = (this.stats[key] || 0) + (amount || 1);
      this.save();
      this.checkNewUnlocks(before);
    },

    recordStreak: function (streakVal) {
      if (BD.state.mode === 'TUTORIAL') return;
      if (streakVal > (this.stats.bestStreak || 0)) {
        const before = this.getUnlockedSet();
        this.stats.bestStreak = streakVal;
        this.save();
        this.checkNewUnlocks(before);
      }
    },

    getUnlockedSet: function () {
      const set = {};
      const s = this.stats;
      Object.keys(BD.TABLE_SKINS).forEach(function (k) { if (BD.TABLE_SKINS[k].check(s)) set['T_' + k] = BD.TABLE_SKINS[k].name + ' Table'; });
      Object.keys(BD.DIE_SKINS).forEach(function (k) { if (BD.DIE_SKINS[k].check(s)) set['D_' + k] = BD.DIE_SKINS[k].name + ' Die'; });
      Object.keys(BD.CUP_SKINS).forEach(function (k) { if (BD.CUP_SKINS[k].check(s)) set['C_' + k] = BD.CUP_SKINS[k].name + ' Cups'; });
      if (BD.OUTFIT_SKINS) Object.keys(BD.OUTFIT_SKINS).forEach(function (k) { if (BD.OUTFIT_SKINS[k].check(s)) set['O_' + k] = BD.OUTFIT_SKINS[k].name + ' Outfit'; });
      return set;
    },

    checkNewUnlocks: function (before) {
      const after = this.getUnlockedSet();
      const newly = [];
      Object.keys(after).forEach(function (k) {
        if (!before[k]) newly.push(after[k]);
      });
      if (newly.length > 0) {
        setTimeout(function () {
          if (BD.sfx && BD.sfx.itemGet) BD.sfx.itemGet();
          if (BD.toast) BD.toast('🔓 LOCKER UNLOCKED!', newly[0].toUpperCase(), '#fbbf24', 1800);
        }, 700);
      }
    },

    equip: function (cat, id) {
      const s = this.stats;
      const sfx = BD.sfx;
      if (cat === 'table' && BD.TABLE_SKINS[id]) {
        if (!BD.TABLE_SKINS[id].check(s)) {
          if (sfx && sfx.fault) sfx.fault();
          return false;
        }
        this.equipped.table = id;
      } else if (cat === 'die' && BD.DIE_SKINS[id]) {
        if (!BD.DIE_SKINS[id].check(s)) {
          if (sfx && sfx.fault) sfx.fault();
          return false;
        }
        this.equipped.die = id;
      } else if (cat === 'cups' && BD.CUP_SKINS[id]) {
        if (!BD.CUP_SKINS[id].check(s)) {
          if (sfx && sfx.fault) sfx.fault();
          return false;
        }
        this.equipped.cups = id;
      } else if (cat === 'outfit' && BD.OUTFIT_SKINS && BD.OUTFIT_SKINS[id]) {
        if (!BD.OUTFIT_SKINS[id].check(s)) {
          if (sfx && sfx.fault) sfx.fault();
          return false;
        }
        this.equipped.outfit = id;
      }
      this.save();
      if (sfx) sfx.tone(540, 760, 0.07, 'triangle', 0.16, true, 0);
      if (BD.applyCosmetics) BD.applyCosmetics();
      this.renderModal();
      return true;
    },

    unlockAllPreview: function () {
      this.stats.matches = Math.max(this.stats.matches, 5);
      this.stats.wins = Math.max(this.stats.wins, 3);
      this.stats.totalPts = Math.max(this.stats.totalPts, 20);
      this.stats.sinks = Math.max(this.stats.sinks, 2);
      this.stats.cupHits = Math.max(this.stats.cupHits, 5);
      this.stats.snags = Math.max(this.stats.snags, 6);
      this.stats.fifaSaves = Math.max(this.stats.fifaSaves, 3);
      this.stats.bestStreak = Math.max(this.stats.bestStreak, 4);
      this.save();
      if (BD.sfx && BD.sfx.itemGet) BD.sfx.itemGet();
      this.renderModal();
    },

    renderModal: function () {
      const s = this.stats;
      const stGrid = el('lockerStatsGrid');
      if (stGrid) {
        const items = [
          ['🏆 WINS / GP', s.wins + ' / ' + s.matches],
          ['🥤 SINKS (3PT)', s.sinks],
          ['🎯 CUP HITS', s.cupHits],
          ['🖐️ 1H SNAGS', s.snags],
          ['⚽ FIFA / DIVE', (s.fifaSaves || 0) + ' / ' + (s.diveSaves || 0)],
          ['🔥 BEST STREAK', s.bestStreak]
        ];
        stGrid.innerHTML = items.map(function (it) {
          return '<div class="stat-tile"><span class="st-k">' + it[0] + '</span><b class="st-v">' + it[1] + '</b></div>';
        }).join('');
      }

      const self = this;
      function buildRow(containerId, dict, cat) {
        const box = el(containerId);
        if (!box) return;
        box.innerHTML = '';
        Object.keys(dict).forEach(function (k) {
          const item = dict[k];
          const unlocked = item.check(s);
          const active = self.equipped[cat] === k;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'skin-btn' + (active ? ' act' : '') + (!unlocked ? ' locked' : '');
          btn.innerHTML = '<b>' + (unlocked ? (active ? '✓ ' : '') : '🔒 ') + item.name + '</b>' +
            '<span>' + (unlocked ? (active ? 'Equipped' : 'Tap to Equip') : item.unlockLabel) + '</span>';
          btn.addEventListener('click', function () {
            if (BD.sfx) BD.sfx.unlock();
            self.equip(cat, k);
          });
          box.appendChild(btn);
        });
      }

      if (BD.OUTFIT_SKINS) buildRow('lockerOutfitsRow', BD.OUTFIT_SKINS, 'outfit');
      buildRow('lockerTablesRow', BD.TABLE_SKINS, 'table');
      buildRow('lockerDiceRow', BD.DIE_SKINS, 'die');
      buildRow('lockerCupsRow', BD.CUP_SKINS, 'cups');
    }
  });

  locker.load();

  BD.haptic = function (pattern) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (e) {}
  };
})();
