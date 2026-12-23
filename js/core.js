/* ==========================================================================
   NEON ARCADE · NÚCLEO
   Almacenamiento local, monedas/nivel, logros, sonido y registro de juegos.
   Ningún juego conoce a la interfaz: solo habla con `ctx`.
   ========================================================================== */

(function (global) {
  'use strict';

  var STORAGE_KEY = 'neon_arcade_v1';

  /* ---------------------------------------------------------------- STORE */
  var Store = {
    data: null,
    _subs: [],

    _defaults: function () {
      return {
        coins: 0,
        plays: 0,
        favorites: [],
        played: [],
        scores: {},
        recent: [],
        achievements: [],
        flags: {},
        muted: false
      };
    },

    load: function () {
      if (this.data) return this.data;
      var raw = null;
      try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { raw = null; }
      this.data = Object.assign(this._defaults(), raw || {});
      return this.data;
    },

    save: function () {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch (e) {}
      for (var i = 0; i < this._subs.length; i++) {
        try { this._subs[i](this.data); } catch (e) { console.error(e); }
      }
    },

    subscribe: function (fn) { this._subs.push(fn); },

    /* --- monedas y nivel --------------------------------------------- */
    get coins() { return this.load().coins; },

    addCoins: function (n) {
      var d = this.load();
      d.coins = Math.max(0, d.coins + Math.floor(n));
      this.save();
      return d.coins;
    },

    /* Nivel = raíz de las monedas: 0→N1, 50→N2, 200→N3, 450→N4 ... */
    get level() {
      return Math.floor(Math.sqrt(this.load().coins / 50)) + 1;
    },

    levelProgress: function () {
      var lvl = this.level;
      var cur = 50 * Math.pow(lvl - 1, 2);
      var next = 50 * Math.pow(lvl, 2);
      var pct = (this.load().coins - cur) / (next - cur);
      if (!isFinite(pct)) pct = 0;
      return { lvl: lvl, cur: cur, next: next, pct: Math.max(0, Math.min(1, pct)) };
    },

    /* --- puntuaciones -------------------------------------------------- */
    getBest: function (id) { return this.load().scores[id] || 0; },
    setBest: function (id, v) {
      var d = this.load();
      if ((d.scores[id] || 0) < v) { d.scores[id] = v; this.save(); return true; }
      return false;
    },

    /* --- favoritos ----------------------------------------------------- */
    isFav: function (id) { return this.load().favorites.indexOf(id) >= 0; },
    toggleFav: function (id) {
      var d = this.load();
      var i = d.favorites.indexOf(id);
      if (i >= 0) d.favorites.splice(i, 1); else d.favorites.push(id);
      this.save();
      return i < 0; // true = ahora es favorito
    },

    /* --- recientes ----------------------------------------------------- */
    pushRecent: function (id) {
      var d = this.load();
      var i = d.recent.indexOf(id);
      if (i >= 0) d.recent.splice(i, 1);
      d.recent.unshift(id);
      d.recent = d.recent.slice(0, 8);
      this.save();
    },
    get recent() { return this.load().recent; },

    /* --- banderas para logros especiales ------------------------------- */
    setFlag: function (f) {
      var d = this.load();
      if (!d.flags[f]) { d.flags[f] = true; this.save(); }
    },
    getFlag: function (f) { return !!this.load().flags[f]; },

    /* --- partidas ------------------------------------------------------ */
    addPlay: function () { var d = this.load(); d.plays++; this.save(); },
    get plays() { return this.load().plays; },

    /* --- sonido -------------------------------------------------------- */
    get muted() { return this.load().muted; },
    toggleMute: function () {
      var d = this.load();
      d.muted = !d.muted;
      this.save();
      return d.muted;
    }
  };

  /* ---------------------------------------------------------------- LOGROS */
  var Achievements = [
    { id: 'first_play',  icon: '🎮', title: 'Primera partida',   desc: 'Juega tu primer juego',
      check: function (d) { return d.plays >= 1; } },
    { id: 'regular',     icon: '🕹️', title: 'Habitué',           desc: 'Juega 10 partidas',
      check: function (d) { return d.plays >= 10; } },
    { id: 'coin50',      icon: '🪙', title: 'Alcancía',          desc: 'Acumula 50 monedas',
      check: function (d) { return d.coins >= 50; } },
    { id: 'coin200',     icon: '💰', title: 'Cofre lleno',       desc: 'Acumula 200 monedas',
      check: function (d) { return d.coins >= 200; } },
    { id: 'fav3',        icon: '⭐', title: 'Fanático',          desc: 'Marca 3 juegos como favoritos',
      check: function (d) { return d.favorites.length >= 3; } },
    { id: 'suika250',    icon: '🍉', title: 'Frutero',           desc: 'Consigue 250 puntos en Suika',
      check: function (d) { return (d.scores.suika || 0) >= 250; } },
    { id: 'suika_melon', icon: '🍈', title: 'Sandía gigante',    desc: 'Crea una sandía en Suika',
      check: function (d) { return !!d.flags.suika_melon; } },
    { id: 'runner400',   icon: '🏃', title: 'Sprint',            desc: 'Consigue 400 puntos en Runner',
      check: function (d) { return (d.scores.runner || 0) >= 400; } },
    { id: 'runner1000',  icon: '⚡', title: 'Imparable',         desc: 'Consigue 1000 puntos en Runner',
      check: function (d) { return (d.scores.runner || 0) >= 1000; } },
    { id: 'runner_500m', icon: '📍', title: 'Maratón',           desc: 'Recorre 500 m en una sola carrera',
      check: function (d) { return !!d.flags.runner_500m; } },
    { id: 'td_wave10',   icon: '🏰', title: 'Bastión',           desc: 'Llega a la oleada 10 en Neon Defense',
      check: function (d) { return !!d.flags.td_wave10; } },
    { id: 'td_win',      icon: '👑', title: 'Estratega',         desc: 'Completa las 20 oleadas de Neon Defense',
      check: function (d) { return !!d.flags.td_win; } },
    { id: 'obby_beat',   icon: '🧗', title: 'Curso completo',    desc: 'Supera los 8 niveles de Neon Obby',
      check: function (d) { return !!d.flags.obby_beat; } },
    { id: 'survivor_beat', icon: '⚔️', title: 'Último en pie',   desc: 'Sobrevive los 4 minutos de Neon Survivor',
      check: function (d) { return !!d.flags.survivor_beat; } },
    { id: 'breakout_beat', icon: '🧱', title: 'Rompe-muros',     desc: 'Supera el nivel 8 de Neon Breakout',
      check: function (d) { return !!d.flags.breakout_beat; } },
    { id: 'explorer',    icon: '🏆', title: 'Explorador',        desc: 'Juega todos los juegos del catálogo',
      check: function (d) {
        var g = GameRegistry.all();
        return g.length > 0 && g.every(function (x) { return d.played.indexOf(x.id) >= 0; });
      } }
  ];

  var _achListeners = [];
  function onAchievement(fn) { _achListeners.push(fn); }

  function evaluateAchievements() {
    var d = Store.load();
    var fresh = [];
    for (var i = 0; i < Achievements.length; i++) {
      var a = Achievements[i];
      if (d.achievements.indexOf(a.id) >= 0) continue;
      var ok = false;
      try { ok = !!a.check(d); } catch (e) { ok = false; }
      if (ok) { d.achievements.push(a.id); fresh.push(a); }
    }
    if (fresh.length) {
      Store.save();
      for (var j = 0; j < fresh.length; j++) {
        for (var k = 0; k < _achListeners.length; k++) {
          try { _achListeners[k](fresh[j]); } catch (e) { console.error(e); }
        }
      }
    }
    return fresh;
  }

  /* ------------------------------------------------ REGISTRO DE JUEGOS */
  var GameRegistry = {
    _games: [],

    register: function (game) {
      if (!game || !game.id || typeof game.mount !== 'function') {
        console.error('[GameRegistry] Juego inválido (falta id o mount):', game);
        return null;
      }
      if (this._games.some(function (g) { return g.id === game.id; })) {
        console.error('[GameRegistry] id duplicado:', game.id);
        return null;
      }
      this._games.push(game);
      return game;
    },

    all: function () { return this._games.slice(); },
    get: function (id) {
      for (var i = 0; i < this._games.length; i++) {
        if (this._games[i].id === id) return this._games[i];
      }
      return null;
    },
    random: function () {
      var a = this.all();
      return a.length ? a[Math.floor(Math.random() * a.length)] : null;
    },
    categories: function () {
      var seen = {}, out = [];
      this._games.forEach(function (g) {
        if (!seen[g.category]) { seen[g.category] = 1; out.push(g.category); }
      });
      return out;
    }
  };

  /* ----------------------------------------------------------------- SONIDO */
  var Sfx = {
    ac: null,

    _ensure: function () {
      if (!this.ac) {
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ac = new AC();
        } catch (e) { return null; }
      }
      if (this.ac.state === 'suspended') { try { this.ac.resume(); } catch (e) {} }
      return this.ac;
    },

    tone: function (freq, dur, type, vol, slideTo) {
      if (Store.muted) return;
      var ac = this._ensure();
      if (!ac) return;
      var t0 = ac.currentTime;
      var osc = ac.createOscillator();
      var g = ac.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    },

    play: function (name) {
      var self = this;
      switch (name) {
        case 'click':  this.tone(680, 0.07, 'square', 0.04); break;
        case 'jump':   this.tone(400, 0.12, 'square', 0.05, 760); break;
        case 'double': this.tone(560, 0.12, 'square', 0.05, 920); break;
        case 'coin':
          this.tone(900, 0.06, 'square', 0.045);
          setTimeout(function () { self.tone(1350, 0.09, 'square', 0.045); }, 55);
          break;
        case 'merge':  this.tone(300, 0.18, 'sine', 0.08, 660); break;
        case 'drop':   this.tone(210, 0.07, 'triangle', 0.05, 130); break;
        case 'hit':    this.tone(170, 0.28, 'sawtooth', 0.07, 55); break;
        case 'over':   this.tone(380, 0.5, 'sawtooth', 0.07, 70); break;
        case 'win':
          this.tone(523, 0.12, 'square', 0.06);
          setTimeout(function () { self.tone(659, 0.12, 'square', 0.06); }, 110);
          setTimeout(function () { self.tone(784, 0.22, 'square', 0.06); }, 220);
          break;
        case 'ach':
          this.tone(740, 0.1, 'sine', 0.07);
          setTimeout(function () { self.tone(988, 0.24, 'sine', 0.07); }, 100);
          break;
      }
    }
  };

  /* --------------------------------------- CONTEXTO QUE RECIBE EL JUEGO */
  function createGameContext(game) {
    return {
      get best() { return Store.getBest(game.id); },
      get muted() { return Store.muted; },
      sfx: function (n) { Sfx.play(n); },
      setFlag: function (f) { Store.setFlag(f); },
      close: function () {}, // app.js lo reemplaza por cerrar el modal

      submitScore: function (score) {
        score = Math.max(0, Math.floor(Number(score) || 0));

        var prev = Store.getBest(game.id);
        var isRecord = score > prev && score > 0;
        if (isRecord) Store.setBest(game.id, score);

        var d = Store.load();
        if (d.played.indexOf(game.id) < 0) d.played.push(game.id);
        Store.save();
        Store.addPlay();

        var coins = 0;
        if (score > 0) {
          coins = Math.max(1, Math.floor(score / 10));
          Store.addCoins(coins);
        }

        var fresh = evaluateAchievements();

        return {
          score: score,
          isRecord: isRecord,
          coins: coins,
          best: Store.getBest(game.id),
          achievements: fresh
        };
      }
    };
  }

  /* ------------------------------------------------------------- EXPONER */
  global.Store = Store;
  global.GameRegistry = GameRegistry;
  global.Achievements = Achievements;
  global.Sfx = Sfx;
  global.onAchievement = onAchievement;
  global.evaluateAchievements = evaluateAchievements;
  global.createGameContext = createGameContext;

})(window);
