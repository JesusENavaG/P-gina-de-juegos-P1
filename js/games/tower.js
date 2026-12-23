/* ==========================================================================
   NEON DEFENSE · Tower Defense
   --------------------------------------------------------------------------
   Campo de 16×10 casillas con ruta fija, 4 torres mejorables (3 niveles),
   6 tipos de enemigo, 3 dificultades (20 / 24 / 28 oleadas), control de
   velocidad y pausa.
   La tienda y el HUD son HTML (targets táctiles grandes); el canvas solo
   dibuja el mapa, para que en móvil se vea lo más grande posible.
   ========================================================================== */

(function () {
  'use strict';

  var COLS = 16, ROWS = 10, CELL = 40;
  var W = COLS * CELL, H = ROWS * CELL;      // 640 × 400

  /* -------------------------------------------------------------- ruta */
  var PATH_CELLS = [
    [-1, 5], [3, 5], [3, 1], [7, 1], [7, 7],
    [11, 7], [11, 2], [14, 2], [14, 8], [16, 8]
  ];

  /* ------------------------------------------------------------ torres */
  var TOWERS = {
    cannon: {
      name: 'Cañón', icon: '💥', cost: 55, color: '#ff2d95',
      range: 120, dmg: 16, rate: 0.85, splash: 22, target: 'first',
      desc: 'Daño en área. Equilibrado contra grupos.'
    },
    rapid: {
      name: 'Rápida', icon: '🔫', cost: 80, color: '#22d3ee',
      range: 104, dmg: 7, rate: 3.1, splash: 0, target: 'first',
      desc: 'Muy alta cadencia. Perfecta contra enjambres.'
    },
    frost: {
      name: 'Hielo', icon: '❄️', cost: 65, color: '#60a5fa',
      range: 108, dmg: 5, rate: 1.1, splash: 0, target: 'first',
      slow: 0.45, slowT: 1.7,
      desc: 'Ralentiza a los enemigos un 45 %.'
    },
    sniper: {
      name: 'Francotirador', icon: '🎯', cost: 115, color: '#a3e635',
      range: 270, dmg: 70, rate: 0.5, splash: 0, target: 'strong',
      desc: 'Alcance enorme; apunta al enemigo con más vida.'
    }
  };
  var TOWER_KEYS = ['cannon', 'rapid', 'frost', 'sniper'];

  /* ----------------------------------------------------------- enemigos */
  var ENEMIES = {
    normal: { hp: 62,   speed: 56,  bounty: 14, r: 11, color: '#f472b6', armor: 0 },
    fast:   { hp: 44,   speed: 102, bounty: 16, r: 9,  color: '#facc15', armor: 0 },
    tank:   { hp: 270,  speed: 34,  bounty: 32, r: 15, color: '#a855f7', armor: 0 },
    armor:  { hp: 175,  speed: 48,  bounty: 28, r: 13, color: '#94a3b8', armor: 6 },
    swarm:  { hp: 26,   speed: 78,  bounty: 7,  r: 7,  color: '#34d399', armor: 0 },
    boss:   { hp: 2500, speed: 26,  bounty: 230, r: 23, color: '#ef4444', armor: 7, lives: 5 }
  };

  /* ------------------------------------------------------------ oleadas */
  // [tipo, cantidad, separación (s), retardo (s)]
  var WAVES = [
    [['normal', 6, 1.0, 0]],
    [['normal', 8, 0.85, 0]],
    [['normal', 6, 0.8, 0], ['fast', 4, 0.5, 6]],
    [['fast', 10, 0.45, 0]],
    [['normal', 10, 0.6, 0], ['tank', 1, 0, 7]],
    [['swarm', 14, 0.3, 0]],
    [['tank', 3, 1.4, 0], ['fast', 7, 0.4, 4]],
    [['armor', 5, 1.0, 0]],
    [['normal', 12, 0.45, 0], ['armor', 3, 1.1, 6]],
    [['boss', 1, 0, 0], ['fast', 6, 0.5, 4]],
    [['fast', 15, 0.35, 0], ['swarm', 12, 0.25, 5]],
    [['tank', 5, 1.1, 0], ['armor', 3, 1.0, 6]],
    [['armor', 7, 0.75, 0], ['fast', 9, 0.4, 6]],
    [['swarm', 24, 0.2, 0], ['tank', 4, 1.1, 6]],
    [['boss', 1, 0, 0], ['normal', 10, 0.55, 4]],
    [['armor', 8, 0.7, 0], ['tank', 5, 1.0, 6]],
    [['fast', 22, 0.3, 0], ['armor', 6, 0.85, 6]],
    [['tank', 9, 0.85, 0], ['swarm', 24, 0.2, 5]],
    [['boss', 2, 3, 0], ['armor', 7, 0.75, 5]],
    [['boss', 3, 2.5, 0], ['tank', 9, 0.75, 6], ['fast', 18, 0.28, 12]]
  ];

  // Oleadas extra para DIFÍCIL (21-24) y BRUTAL (25-28). NORMAL usa solo las 20 de WAVES.
  var EXTRA_WAVES = [
    [['armor', 10, 0.6, 0], ['fast', 24, 0.28, 5]],
    [['boss', 2, 3, 0], ['tank', 10, 0.8, 5], ['swarm', 28, 0.18, 10]],
    [['armor', 12, 0.55, 0], ['fast', 28, 0.25, 6]],
    [['boss', 3, 2.5, 0], ['tank', 12, 0.75, 6], ['armor', 8, 0.7, 12]],
    [['boss', 3, 2.5, 0], ['swarm', 40, 0.15, 8]],
    [['tank', 14, 0.7, 0], ['armor', 12, 0.6, 4], ['fast', 30, 0.22, 10]],
    [['boss', 4, 2.2, 0], ['tank', 12, 0.7, 6], ['armor', 10, 0.65, 12]],
    [['boss', 5, 2, 0], ['tank', 14, 0.65, 6], ['armor', 12, 0.6, 12], ['fast', 30, 0.2, 18]]
  ];
  var ALL_WAVES = WAVES.concat(EXTRA_WAVES);

  /* --------------------------------------------------------- dificultades */
  // NORMAL = valores originales exactos (las pruebas dependen de ellos).
  var DIFFS = {
    normal: { label: 'NORMAL', waves: 20, hp: 1,   speed: 1,   bounty: 1,   gold: 340, lives: 20, mult: 1 },
    hard:   { label: 'DIFÍCIL', waves: 24, hp: 1.4, speed: 1.1, bounty: 0.9, gold: 300, lives: 15, mult: 1.5 },
    brutal: { label: 'BRUTAL', waves: 28, hp: 1.9, speed: 1.2, bounty: 0.8, gold: 260, lives: 10, mult: 2 }
  };
  var DIFF_KEYS = ['normal', 'hard', 'brutal'];

  var BUILD_TIME = 9;

  /* ------------------------------------------------------------- utils */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function key(c, r) { return c + ',' + r; }

  GameRegistry.register({
    id: 'tower',
    title: 'Neon Defense',
    emoji: '🛡️',
    category: 'Estrategia',
    difficulty: 'Difícil',
    rating: 4.7,
    description: 'Construye torres, mejóralas y aguanta oleadas (20/24/28). Oro, rutas y decisiones.',
    color: '#a855f7',
    tags: ['tower defense', 'estrategia', 'torres', 'oleadas', 'estrategia'],
    controls: 'Elige una torre → clic en el mapa para construir · clic en una torre para mejorarla · ESC deselecciona',

    mount: function (root, ctx) {
      /* ------------------------------------------------------------ DOM */
      root.innerHTML =
        '<div class="game">' +
          '<div class="hud td-hud">' +
            '<div class="hud-box"><span>Vidas</span><b data-s="lives">20</b></div>' +
            '<div class="hud-box"><span>Oro</span><b data-s="gold">0</b></div>' +
            '<div class="hud-box"><span>Oleada</span><b data-s="wave">0/20</b></div>' +
            '<div class="hud-box"><span>Enemigos</span><b data-s="left">0</b></div>' +
            '<div class="spd-group">' +
              '<button class="spd on" data-speed="1">1×</button>' +
              '<button class="spd" data-speed="2">2×</button>' +
              '<button class="spd" data-speed="3">3×</button>' +
              '<button class="icon-btn" data-pause title="Pausa" aria-label="Pausa">⏸</button>' +
            '</div>' +
          '</div>' +

          '<div class="stage stage--td">' +
            '<canvas></canvas>' +
            '<div class="ovl ovl-ready" data-ovl="ready">' +
              '<span class="ovl-kicker">TOWER DEFENSE</span>' +
              '<h3 class="ovl-title">NEON<span>DEFENSE</span></h3>' +
              '<p>Elige una torre, colócala junto a la ruta y <b>aguanta las oleadas</b>.</p>' +
              '<p class="ovl-keys">CLIC = CONSTRUIR · CLIC EN TORRE = MEJORAR · ESC = DESELECCIONAR</p>' +
              '<div class="diff-row" role="group" aria-label="Dificultad">' +
                '<button type="button" class="diff-btn on" data-diff="normal">NORMAL<small>20 oleadas · ×1</small></button>' +
                '<button type="button" class="diff-btn" data-diff="hard">DIFÍCIL<small>24 oleadas · ×1,5</small></button>' +
                '<button type="button" class="diff-btn" data-diff="brutal">BRUTAL<small>28 oleadas · ×2</small></button>' +
              '</div>' +
              '<button class="btn btn-primary" data-start>▶ EMPEZAR</button>' +
            '</div>' +
            '<div class="ovl" data-ovl="pause" hidden>' +
              '<h3 class="ovl-title small">PAUSA</h3>' +
              '<div class="row">' +
                '<button class="btn btn-primary" data-resume>▶ REANUDAR</button>' +
                '<button class="btn btn-ghost" data-leave>SALIR</button>' +
              '</div>' +
            '</div>' +
            '<div class="ovl" data-ovl="end" hidden></div>' +
          '</div>' +

          '<div class="td-shop">' +
            '<div class="shop-cards" data-shop></div>' +
            '<div class="shop-info" data-info></div>' +
          '</div>' +
        '</div>';

      var stage    = root.querySelector('.stage--td');
      var canvas   = root.querySelector('canvas');
      var c2       = canvas.getContext('2d');
      var shopEl   = root.querySelector('[data-shop]');
      var infoEl   = root.querySelector('[data-info]');
      var ovlReady = root.querySelector('[data-ovl="ready"]');
      var ovlPause = root.querySelector('[data-ovl="pause"]');
      var ovlEnd   = root.querySelector('[data-ovl="end"]');
      var elLives  = root.querySelector('[data-s="lives"]');
      var elGold   = root.querySelector('[data-s="gold"]');
      var elWave   = root.querySelector('[data-s="wave"]');
      var elLeft   = root.querySelector('[data-s="left"]');

      /* -------------------------------------------------- ruta y bloqueos */
      var blocked = {}, waypoints = [], cum = [0], totalLen = 0;

      (function buildPath() {
        for (var i = 0; i < PATH_CELLS.length; i++) {
          var c = PATH_CELLS[i][0], r = PATH_CELLS[i][1];
          waypoints.push({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 });
          if (i === 0) continue;
          var pc = PATH_CELLS[i - 1][0], pr = PATH_CELLS[i - 1][1];
          var dc = Math.sign(c - pc), dr = Math.sign(r - pr);
          var cc = pc, rr = pr;
          for (;;) {
            if (cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS) blocked[key(cc, rr)] = true;
            if (cc === c && rr === r) break;
            cc += dc; rr += dr;
          }
        }
        for (var k = 1; k < waypoints.length; k++) {
          var dx = waypoints[k].x - waypoints[k - 1].x;
          var dy = waypoints[k].y - waypoints[k - 1].y;
          cum.push(cum[k - 1] + Math.sqrt(dx * dx + dy * dy));
        }
        totalLen = cum[cum.length - 1];
      })();

      function pointAt(d) {
        d = clamp(d, 0, totalLen);
        for (var i = 1; i < cum.length; i++) {
          if (d <= cum[i]) {
            var seg = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
            return {
              x: waypoints[i - 1].x + (waypoints[i].x - waypoints[i - 1].x) * seg,
              y: waypoints[i - 1].y + (waypoints[i].y - waypoints[i - 1].y) * seg,
              a: Math.atan2(waypoints[i].y - waypoints[i - 1].y, waypoints[i].x - waypoints[i - 1].x)
            };
          }
        }
        var last = waypoints.length - 1;
        return { x: waypoints[last].x, y: waypoints[last].y, a: 0 };
      }

      /* -------------------------------------------------------- lienzo */
      var scale = 1, offX = 0, offY = 0;

      function resize() {
        var r = stage.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr);
        if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
        scale = Math.min(r.width / W, r.height / H) * dpr;
        offX = (bw - W * scale) / 2;
        offY = (bh - H * scale) / 2;
      }

      /* ---------------------------------------------------------- estado */
      var state, gold, lives, waveIndex, kills;
      var towers, enemies, shots, parts, pops, spawnQ;
      var speedMult, waveTime, buildTimer, selType, selTower, hover, banner;
      var diff = 'normal';          // se conserva al reiniciar la partida
      var df = DIFFS.normal;
      var raf = 0, last = 0, t0 = 0;

      function reset() {
        df = DIFFS[diff];
        state = 'ready';
        gold = df.gold;
        lives = df.lives;
        waveIndex = 0;
        kills = 0;
        towers = [];
        enemies = [];
        shots = [];
        parts = [];
        pops = [];
        spawnQ = [];
        speedMult = 1;
        waveTime = 0;
        buildTimer = 0;
        selType = null;
        selTower = null;
        hover = null;
        banner = null;

        ovlReady.hidden = false;
        ovlPause.hidden = true;
        ovlEnd.hidden = true;
        ovlEnd.innerHTML = '';
        setSpeed(1);
        syncHud();
        renderShop();
        renderInfo();
      }

      function startGame() {
        reset();
        state = 'building';
        buildTimer = BUILD_TIME;
        ovlReady.hidden = true;
        ctx.sfx('click');
        renderInfo();
      }

      /* ---------------------------------------------------------- oleadas */
      function startWave() {
        waveIndex++;
        var def = ALL_WAVES[waveIndex - 1] || [];
        spawnQ = [];
        for (var i = 0; i < def.length; i++) {
          var g = def[i];
          for (var n = 0; n < g[1]; n++) {
            spawnQ.push({ type: g[0], at: (g[3] || 0) + n * g[2] });
          }
        }
        spawnQ.sort(function (a, b) { return a.at - b.at; });
        waveTime = 0;
        state = 'wave';
        if (waveIndex >= 10) ctx.setFlag('td_wave10');
        banner = { text: 'OLEADA ' + waveIndex, t: 1.5 };
        ctx.sfx('click');
        syncHud();
        renderInfo();
      }

      function endWave() {
        var bonus = 45 + waveIndex * 10;
        gold += bonus;
        pops.push({ x: W / 2, y: H / 2, vy: -34, life: 1.1, text: '+' + bonus + ' 🪙', color: '#facc15' });
        ctx.sfx('coin');

        if (waveIndex >= df.waves) { endGame(true); return; }
        state = 'building';
        buildTimer = BUILD_TIME;
        syncHud();
        renderInfo();
      }

      function spawnEnemy(type) {
        var E = ENEMIES[type];
        var hpScale = (1 + (waveIndex - 1) * 0.045) * df.hp;
        var spd = E.speed * df.speed;
        enemies.push({
          type: type,
          x: waypoints[0].x, y: waypoints[0].y,
          seg: 0, prog: 0,
          hp: Math.round(E.hp * hpScale),
          maxHp: Math.round(E.hp * hpScale),
          speed: spd, baseSpeed: spd,
          r: E.r, color: E.color, armor: E.armor || 0,
          bounty: Math.max(1, Math.round(E.bounty * df.bounty)), leak: E.lives || 1,
          slowT: 0, slowF: 0, wob: Math.random() * 6.28, dead: false
        });
      }

      /* ------------------------------------------------------- construcción */
      function towerStats(t) {
        var T = TOWERS[t.type], lv = t.lvl;
        return {
          range: T.range * (1 + 0.10 * (lv - 1)),
          dmg: Math.round(T.dmg * Math.pow(1.5, lv - 1)),
          rate: T.rate * Math.pow(1.12, lv - 1),
          splash: T.splash ? T.splash + (lv - 1) * 6 : 0,
          slow: T.slow || 0,
          slowT: T.slowT || 0
        };
      }

      function upgradeCost(t) { return Math.round(TOWERS[t.type].cost * 0.85 * t.lvl); }
      function sellValue(t)  { return Math.round(TOWERS[t.type].cost * 0.7 + (t.lvl - 1) * upgradeCost({ type: t.type, lvl: t.lvl - 1 }) * 0.7); }

      function canBuild(c, r) {
        return c >= 0 && c < COLS && r >= 0 && r < ROWS &&
               !blocked[key(c, r)] && !towerAt(c, r);
      }
      function towerAt(c, r) {
        for (var i = 0; i < towers.length; i++) {
          if (towers[i].col === c && towers[i].row === r) return towers[i];
        }
        return null;
      }

      function build(c, r) {
        if (!selType || !canBuild(c, r)) { ctx.sfx('hit'); return; }
        var T = TOWERS[selType];
        if (gold < T.cost) { ctx.sfx('hit'); return; }
        gold -= T.cost;
        var t = {
          col: c, row: r, x: c * CELL + CELL / 2, y: r * CELL + CELL / 2,
          type: selType, lvl: 1, cd: 0, angle: -Math.PI / 2, recoil: 0
        };
        towers.push(t);
        selTower = t;
        burst(t.x, t.y, 12, T.color, 140);
        ctx.sfx('click');
        syncHud(); renderInfo();
      }

      /* --------------------------------------------------------- combate */
      function findTarget(t, st) {
        var best = null, bestV = -1;
        for (var i = 0; i < enemies.length; i++) {
          var e = enemies[i];
          if (e.dead) continue;
          var dx = e.x - t.x, dy = e.y - t.y;
          if (dx * dx + dy * dy > st.range * st.range) continue;
          var v = TOWERS[t.type].target === 'strong' ? e.hp : e.prog;
          if (v > bestV) { bestV = v; best = e; }
        }
        return best;
      }

      function applyDamage(e, dmg, tower) {
        if (e.dead) return;
        var real = Math.max(1, dmg - e.armor);
        e.hp -= real;
        if (e.hp <= 0) {
          e.dead = true;
          kills++;
          gold += e.bounty;
          pops.push({ x: e.x, y: e.y - 8, vy: -40, life: 0.8, text: '+' + e.bounty, color: '#facc15' });
          burst(e.x, e.y, 12, e.color, 170);
          ctx.sfx('coin');
          syncHud();
        } else {
          burst(e.x, e.y, 3, tower ? TOWERS[tower.type].color : '#ffffff', 90);
        }
      }

      function fire(t, st, target) {
        t.angle = Math.atan2(target.y - t.y, target.x - t.x);
        t.recoil = 1;
        if (t.type === 'sniper') {
          applyDamage(target, st.dmg, t);
          shots.push({ beam: true, x1: t.x, y1: t.y, x2: target.x, y2: target.y, life: 0.14, color: TOWERS[t.type].color });
        } else {
          shots.push({
            x: t.x + Math.cos(t.angle) * 14,
            y: t.y + Math.sin(t.angle) * 14,
            target: target, speed: 520, dmg: st.dmg, type: t.type,
            splash: st.splash, slow: st.slow, slowT: st.slowT,
            color: TOWERS[t.type].color, life: 2.2
          });
        }
        ctx.sfx('drop');
      }

      function burst(x, y, n, color, power) {
        for (var i = 0; i < n; i++) {
          var a = Math.random() * Math.PI * 2, s = 40 + Math.random() * power;
          parts.push({
            x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: 0.35 + Math.random() * 0.3, max: 0.65,
            r: 1.5 + Math.random() * 2.6, c: color
          });
        }
      }

      /* ----------------------------------------------------------- update */
      function update(dt) {
        var i, j;

        if (state === 'building') {
          buildTimer -= dt;
          if (buildTimer <= 0) startWave();
        }

        if (state === 'wave') {
          waveTime += dt;
          elLeft.textContent = spawnQ.length + enemies.length;

          while (spawnQ.length && spawnQ[0].at <= waveTime) spawnEnemy(spawnQ.shift().type);

          /* enemigos */
          for (i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            if (e.dead) continue;
            if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 0; }

            var v = e.baseSpeed * (1 - e.slowF);
            var remaining = v * dt;
            while (remaining > 0 && e.seg < waypoints.length - 1) {
              var wp = waypoints[e.seg + 1];
              var dx = wp.x - e.x, dy = wp.y - e.y;
              var d = Math.sqrt(dx * dx + dy * dy);
              if (d <= remaining) {
                e.x = wp.x; e.y = wp.y; e.seg++; e.prog += d; remaining -= d;
              } else {
                e.x += dx / d * remaining; e.y += dy / d * remaining;
                e.prog += remaining; remaining = 0;
              }
            }
            if (e.seg >= waypoints.length - 1) {
              e.dead = true;
              lives -= e.leak;
              shake = 0.55;
              ctx.sfx('hit');
              burst(e.x, e.y, 16, '#ff2d55', 190);
              syncHud();
              if (lives <= 0) { lives = 0; endGame(false); return; }
            }
          }

          /* torres */
          for (i = 0; i < towers.length; i++) {
            var t = towers[i];
            var st = towerStats(t);
            t.cd -= dt;
            if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 6);
            if (t.cd <= 0) {
              var target = findTarget(t, st);
              if (target) {
                fire(t, st, target);
                t.cd = 1 / st.rate;
              }
            }
          }

          /* proyectiles */
          for (i = 0; i < shots.length; i++) {
            var s = shots[i];
            if (s.beam) { s.life -= dt; continue; }
            s.life -= dt;
            var tg = s.target;
            if (!tg || tg.dead) { s.life = 0; continue; }
            var ddx = tg.x - s.x, ddy = tg.y - s.y;
            var dd = Math.sqrt(ddx * ddx + ddy * ddy);
            var step = s.speed * dt;
            if (dd <= step + tg.r) {
              if (s.splash > 0) {
                for (j = 0; j < enemies.length; j++) {
                  var o = enemies[j];
                  if (o.dead) continue;
                  var ox = o.x - tg.x, oy = o.y - tg.y;
                  if (ox * ox + oy * oy <= s.splash * s.splash) applyDamage(o, s.dmg, s);
                }
              } else {
                applyDamage(tg, s.dmg, s);
              }
              if (s.slow > 0 && !tg.dead) { tg.slowF = Math.max(tg.slowF, s.slow); tg.slowT = s.slowT; }
              burst(s.x, s.y, 5, s.color, 110);
              s.life = 0;
            } else {
              s.x += ddx / dd * step;
              s.y += ddy / dd * step;
            }
          }

          shots = shots.filter(function (s2) { return s2.life > 0; });
          enemies = enemies.filter(function (e2) { return !e2.dead; });

          if (!spawnQ.length && !enemies.length) { endWave(); return; }
        }

        /* partículas y textos */
        for (i = parts.length - 1; i >= 0; i--) {
          var p = parts[i];
          p.life -= dt;
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          p.vy += 240 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
        for (i = pops.length - 1; i >= 0; i--) {
          var q = pops[i];
          q.life -= dt;
          if (q.life <= 0) { pops.splice(i, 1); continue; }
          q.y += q.vy * dt; q.vy += 70 * dt;
        }
        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
        if (shake > 0) shake = Math.max(0, shake - dt * 1.8);

        if (state === 'building') updateTimerLabel();
      }

      var timerSel = '[data-timer]';
      function updateTimerLabel() {
        var el = infoEl.querySelector(timerSel);
        if (el) el.textContent = Math.max(0, Math.ceil(buildTimer)) + ' s';
      }

      /* -------------------------------------------------------- fin partida */
      function endGame(won) {
        if (state === 'lost' || state === 'won') return;
        state = won ? 'won' : 'lost';
        selType = null; selTower = null;

        var score = Math.round((waveIndex * 100 + kills * 8 + lives * 20 + (won ? 500 : 0)) * df.mult);
        if (won) ctx.setFlag('td_win');      // antes de puntuar, para que el logro cuente
        var res = ctx.submitScore(score);
        ctx.sfx(won ? 'win' : 'over');

        ovlEnd.innerHTML =
          '<h3>' + (won ? '¡VICTORIA!' : '¡BASE DESTRUIDA!') + '</h3>' +
          '<div class="big">' + res.score + '</div>' +
          (res.isRecord ? '<p class="record">🏆 ¡NUEVO RÉCORD!</p>'
                        : '<p>Récord: ' + res.best + '</p>') +
          '<p class="ovl-sub">Oleada ' + waveIndex + '/' + df.waves +
            ' · ' + kills + ' bajas · ' + lives + ' vidas</p>' +
          (res.coins ? '<p class="coins">+' + res.coins + ' 🪙</p>' : '') +
          (res.achievements && res.achievements.length
            ? '<p class="ovl-ach">' + res.achievements.map(function (a) { return a.icon + ' ' + a.title; }).join(' · ') + '</p>'
            : '') +
          '<div class="row">' +
            '<button class="btn btn-primary" data-retry>🔄 REVANCHA</button>' +
            '<button class="btn btn-ghost" data-leave>SALIR</button>' +
          '</div>';
        ovlEnd.hidden = false;
        syncHud(); renderInfo();
      }

      /* ------------------------------------------------------------ HUD */
      function syncHud() {
        elLives.textContent = lives;
        elGold.textContent = gold;
        elWave.textContent = waveIndex + '/' + df.waves;
        elLeft.textContent = (spawnQ ? spawnQ.length : 0) + (enemies ? enemies.length : 0);
        syncShopAfford();
      }

      function setSpeed(v) {
        speedMult = v;
        var btns = root.querySelectorAll('[data-speed]');
        for (var i = 0; i < btns.length; i++) {
          btns[i].classList.toggle('on', Number(btns[i].getAttribute('data-speed')) === v);
        }
      }

      /* ------------------------------------------------------- tienda HTML */
      function renderShop() {
        shopEl.innerHTML = TOWER_KEYS.map(function (k) {
          var T = TOWERS[k];
          return '<button class="shop-card" data-tower="' + k + '" style="--c:' + T.color + '">' +
                   '<span class="sc-ico">' + T.icon + '</span>' +
                   '<span class="sc-name">' + T.name + '</span>' +
                   '<span class="sc-cost">🪙 ' + T.cost + '</span>' +
                 '</button>';
        }).join('');
        syncShopAfford();
      }

      function syncShopAfford() {
        var cards = shopEl.querySelectorAll('[data-tower]');
        for (var i = 0; i < cards.length; i++) {
          var k = cards[i].getAttribute('data-tower');
          cards[i].classList.toggle('poor', gold < TOWERS[k].cost);
          cards[i].classList.toggle('on', selType === k);
        }
      }

      function statLine(label, val) {
        return '<div class="si-row"><span>' + label + '</span><b>' + val + '</b></div>';
      }

      function renderInfo() {
        if (state === 'lost' || state === 'won' || state === 'ready') {
          infoEl.innerHTML = '<p class="si-hint">Elige una torre y construye junto a la ruta.</p>';
          syncShopAfford();
          return;
        }

        if (selTower && towers.indexOf(selTower) >= 0) {
          var T = TOWERS[selTower.type], st = towerStats(selTower);
          var uc = selTower.lvl < 3 ? upgradeCost(selTower) : 0;
          infoEl.innerHTML =
            '<div class="si-head" style="--c:' + T.color + '">' +
              '<span class="si-ico">' + T.icon + '</span>' +
              '<div><b>' + T.name + '</b><em>Nivel ' + selTower.lvl + ' / 3</em></div>' +
            '</div>' +
            statLine('Daño', st.dmg) +
            statLine('Alcance', Math.round(st.range)) +
            statLine('Disparos/s', st.rate.toFixed(1)) +
            (st.slow ? statLine('Ralentiza', Math.round(st.slow * 100) + '%') : '') +
            (st.splash ? statLine('Explosión', Math.round(st.splash)) : '') +
            '<div class="si-actions">' +
              (selTower.lvl < 3
                ? '<button class="btn btn-primary" data-act="upgrade"' + (gold < uc ? ' disabled' : '') + '>⬆ MEJORAR 🪙 ' + uc + '</button>'
                : '<span class="si-max">NIVEL MÁXIMO</span>') +
              '<button class="btn btn-ghost" data-act="sell">💰 VENDER 🪙 ' + sellValue(selTower) + '</button>' +
            '</div>';
        } else if (selType) {
          var S = TOWERS[selType];
          infoEl.innerHTML =
            '<div class="si-head" style="--c:' + S.color + '">' +
              '<span class="si-ico">' + S.icon + '</span>' +
              '<div><b>' + S.name + '</b><em>🪙 ' + S.cost + '</em></div>' +
            '</div>' +
            '<p class="si-desc">' + S.desc + '</p>' +
            statLine('Daño', S.dmg) + statLine('Alcance', S.range) + statLine('Disparos/s', S.rate.toFixed(1)) +
            '<p class="si-hint">Clic en una casilla libre para construir.</p>';
        } else if (state === 'building') {
          infoEl.innerHTML =
            '<div class="si-next">' +
              '<p>Siguiente oleada en <b data-timer>' + Math.max(0, Math.ceil(buildTimer)) + ' s</b></p>' +
              '<button class="btn btn-primary" data-act="start">▶ LANZAR AHORA (+🪙 ' +
                Math.max(0, Math.ceil(buildTimer * 5)) + ')</button>' +
            '</div>';
        } else {
          infoEl.innerHTML =
            '<div class="si-next"><p><b>OLEADA ' + waveIndex + ' EN CURSO</b></p>' +
            '<p class="si-hint">Puedes seguir construyendo mientras luchas.</p></div>';
        }
        syncShopAfford();
      }

      /* ---------------------------------------------------------- input */
      function cellFromEvent(e) {
        var r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        var lx = (e.clientX - r.left) * (W / r.width);
        var ly = (e.clientY - r.top) * (H / r.height);
        var c = Math.floor(lx / CELL), rr = Math.floor(ly / CELL);
        if (c < 0 || c >= COLS || rr < 0 || rr >= ROWS) return null;
        return { col: c, row: rr };
      }

      function onMove(e) {
        hover = cellFromEvent(e);
      }
      function onLeave() { hover = null; }

      function onDown(e) {
        if (state === 'lost' || state === 'won') return;
        var cell = cellFromEvent(e);
        if (!cell) return;
        var t = towerAt(cell.col, cell.row);
        if (t) {
          selTower = t; selType = null;
          ctx.sfx('click'); renderInfo();
        } else if (selType) {
          build(cell.col, cell.row);
        } else {
          selTower = null; renderInfo();
        }
        if (e.cancelable) e.preventDefault();
      }

      function onKey(e) {
        if (!document.body.contains(canvas)) return;
        if (e.key === 'Escape') { selType = null; selTower = null; renderInfo(); }
        else if (e.key === 'p' || e.key === 'P') togglePause();
        else if (e.key === ' ') {
          if (state === 'building') { buildTimer = 0; e.preventDefault(); }
        }
      }

      function togglePause() {
        if (state === 'paused') {
          state = ovlPause._prev || 'building';
          ovlPause.hidden = true; last = 0;
          ctx.sfx('click');
        } else if (state === 'building' || state === 'wave') {
          ovlPause._prev = state;
          state = 'paused';
          ovlPause.hidden = false;
          ctx.sfx('click');
        }
      }

      /* ----------------------------------------------------------- dibujo */
      function rr(x, y, w, h, r) {
        c2.beginPath();
        if (c2.roundRect) { c2.roundRect(x, y, w, h, r); return; }
        c2.moveTo(x + r, y);
        c2.arcTo(x + w, y, x + w, y + h, r);
        c2.arcTo(x + w, y + h, x, y + h, r);
        c2.arcTo(x, y + h, x, y, r);
        c2.arcTo(x, y, x + w, y, r);
        c2.closePath();
      }

      function poly(cx, cy, r, n, rot) {
        c2.beginPath();
        for (var i = 0; i < n; i++) {
          var a = rot + i * Math.PI * 2 / n;
          var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          if (i === 0) c2.moveTo(x, y); else c2.lineTo(x, y);
        }
        c2.closePath();
      }

      function drawPath(t) {
        c2.lineCap = 'round'; c2.lineJoin = 'round';

        c2.strokeStyle = 'rgba(34,211,238,.35)';
        c2.lineWidth = CELL - 4;
        c2.beginPath();
        c2.moveTo(waypoints[0].x, waypoints[0].y);
        for (var i = 1; i < waypoints.length; i++) c2.lineTo(waypoints[i].x, waypoints[i].y);
        c2.stroke();

        c2.strokeStyle = '#101736';
        c2.lineWidth = CELL - 10;
        c2.stroke();

        // flechas que avanzan por la ruta
        c2.strokeStyle = 'rgba(34,211,238,.45)';
        c2.lineWidth = 2.5;
        var ph = (t * 34) % 46;
        for (var d = ph; d < totalLen; d += 46) {
          var p = pointAt(d);
          c2.save();
          c2.translate(p.x, p.y);
          c2.rotate(p.a);
          c2.beginPath();
          c2.moveTo(-5, -6); c2.lineTo(5, 0); c2.lineTo(-5, 6);
          c2.stroke();
          c2.restore();
        }
      }

      function drawGrid(hoverCell) {
        c2.strokeStyle = 'rgba(124,146,255,.10)';
        c2.lineWidth = 1;
        for (var c = 0; c <= COLS; c++) {
          c2.beginPath(); c2.moveTo(c * CELL, 0); c2.lineTo(c * CELL, H); c2.stroke();
        }
        for (var r = 0; r <= ROWS; r++) {
          c2.beginPath(); c2.moveTo(0, r * CELL); c2.lineTo(W, r * CELL); c2.stroke();
        }

        // casillas libres: punto tenue
        c2.fillStyle = 'rgba(124,146,255,.22)';
        for (var cc = 0; cc < COLS; cc++) {
          for (var rr2 = 0; rr2 < ROWS; rr2++) {
            if (blocked[key(cc, rr2)] || towerAt(cc, rr2)) continue;
            c2.beginPath();
            c2.arc(cc * CELL + CELL / 2, rr2 * CELL + CELL / 2, 1.6, 0, Math.PI * 2);
            c2.fill();
          }
        }

        if (hoverCell && (selType || selTower === null)) {
          var ok = selType ? canBuild(hoverCell.col, hoverCell.row) : !blocked[key(hoverCell.col, hoverCell.row)];
          c2.fillStyle = selType
            ? (ok ? 'rgba(163,230,53,.22)' : 'rgba(255,45,85,.28)')
            : 'rgba(34,211,238,.16)';
          c2.fillRect(hoverCell.col * CELL, hoverCell.row * CELL, CELL, CELL);
          c2.strokeStyle = selType
            ? (ok ? '#a3e635' : '#ff2d55')
            : 'rgba(34,211,238,.7)';
          c2.lineWidth = 2;
          c2.strokeRect(hoverCell.col * CELL + 1, hoverCell.row * CELL + 1, CELL - 2, CELL - 2);
        }
      }

      function drawRange(x, y, range, color) {
        c2.save();
        c2.setLineDash([7, 7]);
        c2.lineWidth = 2;
        c2.strokeStyle = color;
        c2.beginPath(); c2.arc(x, y, range, 0, Math.PI * 2);
        c2.stroke();
        c2.restore();
      }

      function drawTower(t, time) {
        var T = TOWERS[t.type];
        var rec = t.recoil * 4;

        // sombra/base
        c2.fillStyle = '#0a0e22';
        c2.beginPath(); c2.arc(t.x, t.y, 16, 0, Math.PI * 2); c2.fill();
        c2.strokeStyle = T.color;
        c2.lineWidth = 2.5;
        c2.beginPath(); c2.arc(t.x, t.y, 16, 0, Math.PI * 2); c2.stroke();

        // cañón
        c2.save();
        c2.translate(t.x, t.y);
        c2.rotate(t.angle);
        c2.fillStyle = T.color;
        rr(0 - rec, -4, 20, 8, 3);
        c2.fill();
        c2.restore();

        // núcleo
        c2.fillStyle = T.color;
        c2.beginPath(); c2.arc(t.x, t.y, 7, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = '#04121a';
        c2.beginPath(); c2.arc(t.x, t.y, 3, 0, Math.PI * 2); c2.fill();

        // pips de nivel
        for (var i = 0; i < t.lvl; i++) {
          c2.fillStyle = '#facc15';
          c2.beginPath();
          c2.arc(t.x - 7 + i * 7, t.y + 21, 2.4, 0, Math.PI * 2);
          c2.fill();
        }
      }

      function drawEnemy(e, time) {
        var wob = Math.sin(time * 8 + e.wob) * 1.2;
        c2.save();
        c2.translate(e.x, e.y + wob);

        if (e.slowF > 0) {
          c2.strokeStyle = 'rgba(96,165,250,.9)';
          c2.lineWidth = 3;
          c2.beginPath(); c2.arc(0, 0, e.r + 4, 0, Math.PI * 2); c2.stroke();
        }

        c2.fillStyle = e.color;
        c2.strokeStyle = 'rgba(255,255,255,.55)';
        c2.lineWidth = 1.5;

        if (e.type === 'fast') {
          c2.rotate(Math.PI / 4);
          rr(-e.r * 0.8, -e.r * 0.8, e.r * 1.6, e.r * 1.6, 3); c2.fill(); c2.stroke();
        } else if (e.type === 'tank') {
          poly(0, 0, e.r, 6, 0); c2.fill(); c2.stroke();
        } else if (e.type === 'armor') {
          rr(-e.r, -e.r, e.r * 2, e.r * 2, 4); c2.fill(); c2.stroke();
          c2.strokeStyle = '#e2e8f0'; c2.lineWidth = 2.5;
          rr(-e.r * 0.55, -e.r * 0.55, e.r * 1.1, e.r * 1.1, 3); c2.stroke();
        } else if (e.type === 'boss') {
          poly(0, 0, e.r, 8, time * 0.6); c2.fill(); c2.stroke();
          c2.fillStyle = '#fff';
          c2.beginPath(); c2.arc(0, 0, e.r * 0.42, 0, Math.PI * 2); c2.fill();
        } else {
          c2.beginPath(); c2.arc(0, 0, e.r, 0, Math.PI * 2); c2.fill(); c2.stroke();
          if (e.type === 'swarm') {
            c2.fillStyle = 'rgba(0,0,0,.35)';
            c2.beginPath(); c2.arc(0, 0, e.r * 0.4, 0, Math.PI * 2); c2.fill();
          }
        }
        c2.restore();

        // barra de vida
        if (e.hp < e.maxHp) {
          var w = Math.max(24, e.r * 2.2);
          var x = e.x - w / 2, y = e.y - e.r - 11;
          c2.fillStyle = 'rgba(0,0,0,.65)';
          c2.fillRect(x, y, w, 4.5);
          var pct = clamp(e.hp / e.maxHp, 0, 1);
          c2.fillStyle = pct > 0.5 ? '#a3e635' : (pct > 0.25 ? '#facc15' : '#ff2d55');
          c2.fillRect(x, y, w * pct, 4.5);
        }
      }

      function draw(t) {
        c2.setTransform(1, 0, 0, 1, 0, 0);
        c2.fillStyle = '#04050c';
        c2.fillRect(0, 0, canvas.width, canvas.height);
        c2.setTransform(scale, 0, 0, scale, offX, offY);
        c2.save();
        c2.beginPath(); c2.rect(0, 0, W, H); c2.clip();

        if (shake > 0) c2.translate((Math.random() - 0.5) * shake * 9, (Math.random() - 0.5) * shake * 9);

        // fondo
        var bg = c2.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0b0f24');
        bg.addColorStop(1, '#070914');
        c2.fillStyle = bg;
        c2.fillRect(-10, -10, W + 20, H + 20);

        drawGrid(hover);
        drawPath(t);

        // alcance
        if (selTower && towers.indexOf(selTower) >= 0) {
          drawRange(selTower.x, selTower.y, towerStats(selTower).range, TOWERS[selTower.type].color);
        } else if (selType && hover) {
          drawRange(hover.col * CELL + CELL / 2, hover.row * CELL + CELL / 2, TOWERS[selType].range, TOWERS[selType].color);
        }

        for (var i = 0; i < towers.length; i++) drawTower(towers[i], t);
        for (i = 0; i < enemies.length; i++) drawEnemy(enemies[i], t);

        // proyectiles
        for (i = 0; i < shots.length; i++) {
          var s = shots[i];
          if (s.beam) {
            c2.save();
            c2.globalAlpha = clamp(s.life / 0.14, 0, 1);
            c2.strokeStyle = '#a3e635';
            c2.lineWidth = 3;
            c2.shadowColor = '#a3e635';
            c2.shadowBlur = 14;
            c2.beginPath(); c2.moveTo(s.x1, s.y1); c2.lineTo(s.x2, s.y2); c2.stroke();
            c2.restore();
            continue;
          }
          c2.save();
          c2.fillStyle = s.color;
          c2.shadowColor = s.color;
          c2.shadowBlur = 12;
          c2.beginPath(); c2.arc(s.x, s.y, 4, 0, Math.PI * 2); c2.fill();
          c2.restore();
        }

        // partículas
        for (i = 0; i < parts.length; i++) {
          var p = parts[i];
          c2.globalAlpha = clamp(p.life / p.max, 0, 1);
          c2.fillStyle = p.c;
          c2.beginPath(); c2.arc(p.x, p.y, p.r, 0, Math.PI * 2); c2.fill();
        }
        c2.globalAlpha = 1;

        // textos flotantes
        for (i = 0; i < pops.length; i++) {
          var q = pops[i];
          c2.globalAlpha = clamp(q.life, 0, 1);
          c2.fillStyle = q.color;
          c2.font = "700 17px 'Orbitron',sans-serif";
          c2.textAlign = 'center';
          c2.textBaseline = 'middle';
          c2.fillText(q.text, q.x, q.y);
        }
        c2.globalAlpha = 1;

        // aviso de conteo regresivo
        if (state === 'building') {
          c2.save();
          c2.globalAlpha = 0.85;
          c2.textAlign = 'center';
          c2.font = "700 15px 'Orbitron',sans-serif";
          c2.fillStyle = '#22d3ee';
          c2.fillText('SIGUIENTE OLEADA EN ' + Math.max(0, Math.ceil(buildTimer)) + ' s', W / 2, 20);
          c2.restore();
        }

        if (banner) {
          c2.save();
          c2.globalAlpha = clamp(banner.t * 1.4, 0, 1);
          c2.textAlign = 'center';
          c2.textBaseline = 'middle';
          c2.font = "900 40px 'Orbitron',sans-serif";
          c2.fillStyle = '#fff';
          c2.shadowColor = '#a855f7';
          c2.shadowBlur = 34;
          c2.fillText(banner.text, W / 2, H / 2);
          c2.restore();
        }

        c2.restore();
      }

      /* ------------------------------------------------------------- loop */
      function loop(ts) {
        raf = requestAnimationFrame(loop);
        if (!last) last = ts;
        var dt = Math.min((ts - last) / 1000, 0.033);
        last = ts;

        if (state !== 'paused' && state !== 'lost' && state !== 'won') {
          var steps = dt * speedMult;
          // sub-paso para que a 3× no atraviese paredes
          var n = Math.max(1, Math.ceil(steps / 0.02));
          var sub = steps / n;
          for (var i = 0; i < n; i++) update(sub);
        }
        draw(ts / 1000);
      }

      /* --------------------------------------------------------- eventos */
      var onWinKey = function (e) { onKey(e); };
      var onBlur = function () { if (state === 'wave' || state === 'building') togglePause(); };

      window.addEventListener('keydown', onWinKey);
      window.addEventListener('blur', onBlur);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerleave', onLeave);
      canvas.addEventListener('pointerdown', onDown);

      shopEl.addEventListener('click', function (e) {
        var card = e.target.closest('[data-tower]');
        if (!card) return;
        var k = card.getAttribute('data-tower');
        selType = (selType === k) ? null : k;
        selTower = null;
        ctx.sfx('click');
        renderInfo();
      });

      infoEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-act]');
        if (!btn) return;
        var act = btn.getAttribute('data-act');
        if (act === 'start') { buildTimer = 0; ctx.sfx('click'); }
        else if (act === 'upgrade' && selTower) {
          var uc = upgradeCost(selTower);
          if (gold >= uc && selTower.lvl < 3) {
            gold -= uc; selTower.lvl++;
            burst(selTower.x, selTower.y, 18, TOWERS[selTower.type].color, 200);
            ctx.sfx('coin'); syncHud(); renderInfo();
          } else ctx.sfx('hit');
        }
        else if (act === 'sell' && selTower) {
          gold += sellValue(selTower);
          burst(selTower.x, selTower.y, 12, '#facc15', 150);
          towers.splice(towers.indexOf(selTower), 1);
          selTower = null;
          ctx.sfx('coin'); syncHud(); renderInfo();
        }
      });

      root.querySelector('[data-start]').addEventListener('click', function (e) {
        e.stopPropagation(); startGame();
      });

      /* dificultad en la pantalla de inicio (delegación: segura en el arnés) */
      ovlReady.addEventListener('click', function (e) {
        var b = e.target.closest('[data-diff]');
        if (!b) return;
        var d = b.getAttribute('data-diff');
        if (!DIFFS[d] || d === diff) return;
        diff = d;
        for (var i = 0; i < DIFF_KEYS.length; i++) {
          var el = ovlReady.querySelector('[data-diff="' + DIFF_KEYS[i] + '"]');
          if (el) el.classList.toggle('on', DIFF_KEYS[i] === d);
        }
        reset();
        ctx.sfx('click');
      });
      root.querySelector('[data-pause]').addEventListener('click', function (e) {
        e.stopPropagation(); togglePause();
      });
      root.querySelector('[data-resume]').addEventListener('click', function (e) {
        e.stopPropagation(); togglePause();
      });
      ovlPause.querySelector('[data-leave]').addEventListener('click', function (e) {
        e.stopPropagation(); ctx.close();
      });
      ovlEnd.addEventListener('click', function (e) {
        if (e.target.closest('[data-retry]')) { e.stopPropagation(); startGame(); }
        if (e.target.closest('[data-leave]')) { e.stopPropagation(); ctx.close(); }
      });

      var spdGroup = root.querySelector('.spd-group');
      spdGroup.addEventListener('click', function (e) {
        var b = e.target.closest('[data-speed]');
        if (!b) return;
        setSpeed(Number(b.getAttribute('data-speed')));
        ctx.sfx('click');
      });

      var ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(function () { resize(); });
        ro.observe(stage);
      }
      window.addEventListener('resize', resize);

      /* --------------------------------------------------------- arranque */
      var shake = 0;
      reset();
      resize();
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          cancelAnimationFrame(raf);
          window.removeEventListener('keydown', onWinKey);
          window.removeEventListener('blur', onBlur);
          window.removeEventListener('resize', resize);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerleave', onLeave);
          canvas.removeEventListener('pointerdown', onDown);
          if (ro) ro.disconnect();
        }
      };
    }
  });

})();
