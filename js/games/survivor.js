/* ==========================================================================
   NEON SURVIVOR · oleadas estilo Vampire Survivors
   --------------------------------------------------------------------------
   · Arena acotada de 1800×1300 y cámara centrada en el jugador
   · Bucle: mover → matar → gemas XP → subir de nivel → elegir 1 de 3 → repetir
   · 5 armas (pulso, llamas, rayo, órbita, boomerang) + 6 pasivas
   · corredor / veloz / tanque / enjambre / jefe (aparece a los 120 s)
   · 3 dificultades: NORMAL · DIFÍCIL · BRUTAL (oleadas, PV, velocidad, daño)
   · victoria a los 4:00, derrota con vida ≤ 0
   · stick virtual en táctil, números de daño, sacudida y rejilla neón
   ========================================================================== */

(function () {
  'use strict';

  /* ---------------------------------------------------- ajustes de diseño */
  var VW = 960, VH = 540;                  // lienzo lógico
  var ARENA_W = 1800, ARENA_H = 1300;      // arena acotada
  var WIN_T = 240;                         // victoria a los 4:00
  var BOSS_T = 120;                        // el jefe aparece a los 2:00
  var GRID = 64;                           // paso de la rejilla neón

  /* dificultad: escala oleadas, PV/velocidad de los enemigos y daño recibido.
     La meta sigue siendo 4:00 en todas. NORMAL = juego original (todo ×1). */
  var DIFFS = {
    normal: { spawn: 1,   hp: 1,    spd: 1,    dmg: 1,   boss: BOSS_T, boss2: 0,   score: 1 },
    hard:   { spawn: 1.4, hp: 1.35, spd: 1.08, dmg: 1.3, boss: 105,    boss2: 0,   score: 1.5 },
    brutal: { spawn: 1.9, hp: 1.7,  spd: 1.15, dmg: 1.6, boss: 90,     boss2: 150, score: 2 }
  };
  var DIFF_IDS = ['normal', 'hard', 'brutal'];

  var P_R = 16, P_SPEED = 210, P_HP = 100;
  var INVULN = 0.6, HIT_DMG = 10, HIT_CD = 0.7;
  var MAGNET = 90;                         // radio base del ímán
  var CELL = 72;                           // celdas para separar enemigos
  var MAX_ENEMIES = 220;

  var XP0 = 3, XP_STEP = 2;                // XP necesaria = 3 + nivel * 2

  /* --------------------------------------------------------------- utils */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(s) {
    s = Math.max(0, Math.floor(s));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function xpFor(l) { return XP0 + l * XP_STEP; }
  function d2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function angleDelta(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /* -------------------------------------------------------------- armas */
  var WEAPONS = {
    pulso: {
      name: 'Pulso', icon: '🔵', color: '#22d3ee', rate: 0.9, max: 5, dmg: 16,
      desc: 'Anillo de 6 proyectiles hacia el enemigo más cercano.',
      up: '+1 proyectil y +4 de daño.'
    },
    llamas: {
      name: 'Llamas', icon: '🔥', color: '#ff7a1a', rate: 0.45, max: 5, dmg: 11,
      desc: 'Abanico corto de 3 conos: mucho daño a corta distancia.',
      up: 'Conos más anchos y +4 de daño por golpe.'
    },
    rayo: {
      name: 'Rayo', icon: '⚡', color: '#facc15', rate: 1.1, max: 5, dmg: 22,
      desc: 'Salta a 3 enemigos con daño decreciente.',
      up: '+1 objetivo y +5 de daño.'
    },
    orbita: {
      name: 'Órbita', icon: '🪐', color: '#a855f7', rate: 0, max: 5, dmg: 13,
      desc: '3 orbes girando a 120 px, daño por contacto continuo.',
      up: '+1 orbe y +3 de daño.'
    },
    boomerang: {
      name: 'Boomerang', icon: '🌀', color: '#a3e635', rate: 1.5, max: 5, dmg: 26,
      desc: 'Proyectil de ida y vuelta que atraviesa a todos.',
      up: 'Más boomerangs y +7 de daño.'
    }
  };
  var WKEYS = ['pulso', 'llamas', 'rayo', 'orbita', 'boomerang'];

  /* ------------------------------------------------------------ pasivas */
  var PASSIVES = {
    velocidad: { name: 'Velocidad', icon: '👟', color: '#22d3ee', max: 5, desc: '+12 % de velocidad de movimiento.' },
    dano:      { name: 'Daño', icon: '💥', color: '#ff2d95', max: 5, desc: '+20 % de daño de todas tus armas.' },
    cadencia:  { name: 'Cadencia', icon: '⏱️', color: '#facc15', max: 5, desc: '−15 % de enfriamiento de las armas.' },
    vida:      { name: 'Vida máx', icon: '❤️', color: '#f472b6', max: 5, desc: '+20 de vida máxima y cura 20.' },
    iman:      { name: 'Ímán', icon: '🧲', color: '#a855f7', max: 5, desc: '+40 % de radio de recogida de gemas.' },
    regen:     { name: 'Regeneración', icon: '💚', color: '#a3e635', max: 5, desc: '+0,6 de vida por segundo.' }
  };
  var PKEYS = ['velocidad', 'dano', 'cadencia', 'vida', 'iman', 'regen'];

  /* ----------------------------------------------------------- enemigos */
  var ETYPES = {
    corredor: { hp: 26,  speed: 56,  r: 13, color: '#ff2d95', xp: 1 },
    veloz:    { hp: 16,  speed: 104, r: 11, color: '#facc15', xp: 1 },
    tanque:   { hp: 90,  speed: 32,  r: 19, color: '#a855f7', xp: 1 },
    enjambre: { hp: 10,  speed: 80,  r: 7,  color: '#a3e635', xp: 1 },
    jefe:     { hp: 750, speed: 40,  r: 34, color: '#ef4444', xp: 20 }
  };

  /* ------------------------------------------------------------ 3 cartas */
  function upCardHtml(i) {
    return '<button class="up-card" type="button" data-up="' + i + '">' +
             '<span class="up-ico"></span>' +
             '<b class="up-name"></b>' +
             '<span class="up-tag"></span>' +
             '<span class="up-desc"></span>' +
           '</button>';
  }

  GameRegistry.register({
    id: 'survivor',
    title: 'Neon Survivor',
    emoji: '⚔️',
    category: 'Supervivencia',
    difficulty: 'Difícil',
    rating: 4.7,
    description: 'Sobrevive 4 minutos: mata oleadas, recoge gemas de XP y elige mejoras.',
    color: '#ff2d95',
    tags: ['survivor', 'oleadas', 'supervivencia', 'mejoras', 'waves'],
    controls: 'WASD / flechas mover · arrastra en el canvas (stick virtual) · P pausa',

    mount: function (root, ctx) {
      /* ------------------------------------------------------------ DOM */
      root.innerHTML =
        '<div class="game">' +
          '<div class="hud">' +
            '<div class="hud-box"><span>Tiempo</span><b data-s="time">00:00</b></div>' +
            '<div class="hud-box"><span>Nivel</span><b data-s="lvl">1</b></div>' +
            '<div class="hud-box"><span>Bajas</span><b data-s="kills">0</b></div>' +
            '<div class="hud-box"><span>Meta</span><b data-s="goal">04:00</b></div>' +
            '<button class="icon-btn" data-pause title="Pausa" aria-label="Pausa">⏸</button>' +
          '</div>' +
          '<div class="bars">' +
            '<div class="hud-bar"><i class="hp-fill"></i><span data-s="hp">100 / 100</span></div>' +
            '<div class="hud-bar"><i class="xp-fill"></i><span data-s="xp">XP 0 / 6</span></div>' +
          '</div>' +
          '<div class="stage stage--survivor">' +
            '<canvas></canvas>' +
            '<div class="ovl ovl-ready" data-ovl="ready">' +
              '<span class="ovl-kicker">OLEADAS · 4 MINUTOS</span>' +
              '<h3 class="ovl-title">NEON<span>SURVIVOR</span></h3>' +
              '<p>Mata, recoge <b>gemas de XP</b> y sube de nivel antes de que te rodeen.</p>' +
              '<div class="diff-row" role="group" aria-label="Dificultad">' +
                '<button type="button" class="diff-btn on" data-diff="normal">NORMAL<small>oleadas clásicas · ×1</small></button>' +
                '<button type="button" class="diff-btn" data-diff="hard">DIFÍCIL<small>más enemigos · ×1,5</small></button>' +
                '<button type="button" class="diff-btn" data-diff="brutal">BRUTAL<small>infierno · ×2</small></button>' +
              '</div>' +
              '<p class="ovl-keys">WASD · FLECHAS · ARRASTRA EN EL CANVAS</p>' +
              '<button class="btn btn-primary" data-start>▶ SOBREVIVIR</button>' +
            '</div>' +
            '<div class="ovl ovl-level" data-ovl="level" hidden>' +
              '<span class="ovl-kicker">NIVEL <b data-s="nlvl">2</b></span>' +
              '<h3 class="ovl-title small">ELIGE UNA MEJORA</h3>' +
              '<div class="up-cards">' + upCardHtml(0) + upCardHtml(1) + upCardHtml(2) + '</div>' +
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
          '<p class="hint"><b>WASD</b> / flechas mover · arrastra para el stick · <b>P</b> pausa</p>' +
        '</div>';

      var stage      = root.querySelector('.stage--survivor');
      var canvas     = root.querySelector('canvas');
      var c2         = canvas.getContext('2d');
      var ovlReady   = root.querySelector('[data-ovl="ready"]');
      var ovlLevel   = root.querySelector('[data-ovl="level"]');
      var ovlPause   = root.querySelector('[data-ovl="pause"]');
      var ovlEnd     = root.querySelector('[data-ovl="end"]');
      var elTime     = root.querySelector('[data-s="time"]');
      var elLvl      = root.querySelector('[data-s="lvl"]');
      var elKills    = root.querySelector('[data-s="kills"]');
      var elGoal     = root.querySelector('[data-s="goal"]');
      var elHp       = root.querySelector('[data-s="hp"]');
      var elXp       = root.querySelector('[data-s="xp"]');
      var elNlvl     = root.querySelector('[data-s="nlvl"]');
      var hpFill     = root.querySelector('.hp-fill');
      var xpFill     = root.querySelector('.xp-fill');
      var cardEls    = [
        root.querySelector('[data-up="0"]'),
        root.querySelector('[data-up="1"]'),
        root.querySelector('[data-up="2"]')
      ];
      var diffBtns   = [
        root.querySelector('[data-diff="normal"]'),
        root.querySelector('[data-diff="hard"]'),
        root.querySelector('[data-diff="brutal"]')
      ];

      /* --------------------------------------------------- lienzo lógico */
      var scale = 1, offX = 0, offY = 0;

      function resize() {
        var r = stage.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr);
        if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
        scale = Math.min(r.width / VW, r.height / VH) * dpr;
        offX = (bw - VW * scale) / 2;
        offY = (bh - VH * scale) / 2;
      }

      function beginFrame() {
        c2.setTransform(1, 0, 0, 1, 0, 0);
        c2.fillStyle = '#04050c';
        c2.fillRect(0, 0, canvas.width, canvas.height);
        c2.setTransform(scale, 0, 0, scale, offX, offY);
        c2.save();
        c2.beginPath(); c2.rect(0, 0, VW, VH); c2.clip();
      }

      /* ------------------------------------------------------------ estado */
      var state = 'ready';                 // ready | playing | levelup | paused | ended
      var player, camX, camY;
      var enemies, gems, projs, flames, bolts, parts, pops, orbs;
      var weapons, pas, cds, cardOpts;
      var orbA, spawnT, elapsed, kills, level, xp, xpNeed;
      var shake, banner, bossDone, boss2Done, bossRef, yaPuntuado, coinT, uid;
      var diff = 'normal', df = DIFFS.normal;   // dificultad elegida y sus parámetros
      var keys = { up: false, down: false, left: false, right: false };
      var stick = { on: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
      var tmpV = { x: 0, y: 0 };

      function reset() {
        player = {
          x: ARENA_W / 2, y: ARENA_H / 2,
          hp: P_HP, maxHp: P_HP,
          inv: 0, aim: 0, anim: 0
        };
        camX = clamp(player.x - VW / 2, 0, ARENA_W - VW);
        camY = clamp(player.y - VH / 2, 0, ARENA_H - VH);

        enemies = []; gems = []; projs = []; flames = [];
        bolts = []; parts = []; pops = []; orbs = [];

        weapons = { pulso: 1 };
        pas = { velocidad: 0, dano: 0, cadencia: 0, vida: 0, iman: 0, regen: 0 };
        cds = { pulso: 0.35, llamas: 0.5, rayo: 0.7, boomerang: 1 };
        cardOpts = [null, null, null];

        orbA = 0;
        spawnT = 1.5;
        elapsed = 0;
        kills = 0;
        level = 1;
        xp = 0;
        xpNeed = xpFor(1);
        shake = 0;
        banner = null;
        bossDone = false;
        boss2Done = false;
        bossRef = null;
        yaPuntuado = false;
        coinT = 0;
        uid = 0;

        keys.up = keys.down = keys.left = keys.right = false;
        stick.on = false; stick.id = null;

        state = 'ready';
        ovlReady.hidden = false;
        ovlLevel.hidden = true;
        ovlPause.hidden = true;
        ovlEnd.hidden = true;
        ovlEnd.innerHTML = '';
        syncHud();
      }

      function startGame() {
        reset();
        state = 'playing';
        ovlReady.hidden = true;
        last = 0;
        ctx.sfx('click');
      }

      /* ------------------------------------------------------- dificultad */
      function setDiff(id) {
        if (!DIFFS[id]) return;
        diff = id;
        df = DIFFS[id];
        for (var i = 0; i < DIFF_IDS.length; i++) {
          if (diffBtns[i]) diffBtns[i].classList.toggle('on', DIFF_IDS[i] === id);
        }
        ctx.sfx('click');
      }

      /* ------------------------------------------------------- multiplicadores */
      function dmgMult() { return 1 + 0.2 * pas.dano; }
      function cadMult() { return Math.pow(0.85, pas.cadencia); }
      function spdMult() { return 1 + 0.12 * pas.velocidad; }
      function magnetR() { return MAGNET * (1 + 0.4 * pas.iman); }
      function regenRate() { return 0.6 * pas.regen; }
      function hpMul() { return 1 + (elapsed / WIN_T) * 0.6; }
      function spdEnemy() { return 1 + (elapsed / WIN_T) * 0.18; }
      function orbitCount() { return (weapons.orbita || 0) > 0 ? 2 + weapons.orbita : 0; }
      function orbitDmg() { return (WEAPONS.orbita.dmg + 3 * ((weapons.orbita || 1) - 1)) * dmgMult(); }

      /* --------------------------------------------------------- fx básico */
      function puff(x, y, vx, vy, life, r, c, g) {
        parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, r: r, c: c, g: g || 0 });
        if (parts.length > 420) parts.shift();
      }

      function burst(x, y, n, c, power) {
        for (var i = 0; i < n; i++) {
          var a = rnd(0, Math.PI * 2), s = rnd(power * 0.35, power);
          puff(x, y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.25, 0.6), rnd(2, 5), c, 320);
        }
      }

      function pop(x, y, text, color) {
        pops.push({ x: x, y: y, vy: -54, life: 0.85, text: text, color: color });
        if (pops.length > 60) pops.shift();
      }

      function updateFx(dt) {
        var i, p, q;
        for (i = parts.length - 1; i >= 0; i--) {
          p = parts[i];
          p.life -= dt;
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          p.vy += p.g * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        for (i = pops.length - 1; i >= 0; i--) {
          q = pops[i];
          q.life -= dt;
          q.y += q.vy * dt;
          q.vy += 90 * dt;
          if (q.life <= 0) pops.splice(i, 1);
        }
        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
        if (shake > 0) shake = Math.max(0, shake - dt * 2.4);
        if (coinT > 0) coinT -= dt;
      }

      /* --------------------------------------------------------- enemigos */
      function nearestEnemy(x, y, maxD) {
        var best = null, bd = maxD * maxD;
        for (var i = 0; i < enemies.length; i++) {
          var e = enemies[i];
          if (e.dead) continue;
          var d = d2(e.x, e.y, x, y);
          if (d < bd) { bd = d; best = e; }
        }
        return best;
      }

      /* Punto de aparición SIEMPRE fuera de la vista, en el borde de la arena */
      function spawnPoint() {
        var camL = camX, camR = camX + VW, camT = camY, camB = camY + VH;
        var sides = [];
        if (camL >= 140) sides.push(0);                      // izquierda
        if (ARENA_W - camR >= 140) sides.push(1);            // derecha
        if (camT >= 140) sides.push(2);                      // arriba
        if (ARENA_H - camB >= 140) sides.push(3);            // abajo
        if (!sides.length) sides.push(ARENA_W - camR >= camL ? 1 : 0);
        var s = sides[(Math.random() * sides.length) | 0];
        var off = rnd(56, 110);            // deja fuera el margen de los racimos (±46)
        if (s === 0) return { x: camL - off, y: rnd(camT + 24, camB - 24) };
        if (s === 1) return { x: camR + off, y: rnd(camT + 24, camB - 24) };
        if (s === 2) return { x: rnd(camL + 24, camR - 24), y: camT - off };
        return { x: rnd(camL + 24, camR - 24), y: camB + off };
      }

      function spawnEnemy(type, x, y, hpScale) {
        var d = ETYPES[type];
        var hp = Math.max(1, Math.round(d.hp * hpMul() * df.hp * (hpScale || 1)));
        enemies.push({
          id: ++uid,
          type: type,
          x: clamp(x, d.r, ARENA_W - d.r),
          y: clamp(y, d.r, ARENA_H - d.r),
          hp: hp, maxHp: hp, r: d.r,
          speed: d.speed * rnd(0.92, 1.08) * spdEnemy() * df.spd,
          color: d.color, xp: d.xp,
          cdt: rnd(0, HIT_CD), orbCd: 0, flash: 0
        });
        if (type === 'jefe') bossRef = enemies[enemies.length - 1];
      }

      function pickType() {
        var t = elapsed;
        var pool = [['corredor', 100]];
        if (t > 20) pool.push(['veloz', 55]);
        if (t > 45) pool.push(['enjambre', 45]);
        if (t > 60) pool.push(['tanque', 45]);
        if (t > 110) { pool.push(['veloz', 45]); pool.push(['tanque', 55]); pool.push(['enjambre', 40]); }
        var total = 0, i;
        for (i = 0; i < pool.length; i++) total += pool[i][1];
        var r = Math.random() * total;
        for (i = 0; i < pool.length; i++) { r -= pool[i][1]; if (r <= 0) return pool[i][0]; }
        return 'corredor';
      }

      /* la dificultad acorta el intervalo: ×1.4 de oleadas = intervalo ÷1.4 */
      function spawnInterval() { return Math.max(0.6, 1.6 - elapsed * 0.0045) / df.spawn; }

      function spawnWave() {
        if (enemies.length >= MAX_ENEMIES) return;
        var type = pickType();
        var n = 1 + Math.floor(elapsed / 100);
        if (type === 'enjambre') n = 6 + Math.floor(rnd(0, 4));   // racimos
        n = Math.min(n, MAX_ENEMIES - enemies.length);
        var p = spawnPoint();
        for (var i = 0; i < n; i++) spawnEnemy(type, p.x + rnd(-46, 46), p.y + rnd(-46, 46));
      }

      function spawnBoss() {
        bossDone = true;
        var p = spawnPoint();
        spawnEnemy('jefe', p.x, p.y);
        banner = { text: '⚠ JEFE ⚠', t: 1.8, color: '#ef4444' };
        shake = Math.min(shake + 0.5, 1);
        ctx.sfx('hit');
      }

      /* segundo jefe (solo BRUTAL): mini-jefe a mitad de partida */
      function spawnMiniBoss() {
        boss2Done = true;
        var p = spawnPoint();
        spawnEnemy('jefe', p.x, p.y, 0.6);
        banner = { text: '⚠ MINI-JEFE ⚠', t: 1.8, color: '#ef4444' };
        shake = Math.min(shake + 0.5, 1);
        ctx.sfx('hit');
      }

      function dropGems(e) {
        if (e.type === 'jefe') {
          // el jefe suelta 40 gemas: las dos suyas valen 20
          for (var i = 0; i < 40; i++) {
            var a = (i / 40) * Math.PI * 2;
            gems.push({
              x: e.x + Math.cos(a) * 46, y: e.y + Math.sin(a) * 46,
              val: i < 2 ? 20 : 1, ph: rnd(0, 6.28), pull: false, sp: 0
            });
          }
          return;
        }
        gems.push({ x: e.x, y: e.y, val: 1, ph: rnd(0, 6.28), pull: false, sp: 0 });
      }

      function killEnemy(e) {
        if (e.dead) return;
        e.dead = true;
        kills++;
        dropGems(e);
        var boss = e.type === 'jefe';
        burst(e.x, e.y, boss ? 40 : 8, e.color, boss ? 340 : 180);
        if (boss) {
          bossRef = null;
          // si queda otro jefe vivo (BRUTAL), su barra manda
          for (var i = 0; i < enemies.length; i++) {
            if (enemies[i].type === 'jefe' && !enemies[i].dead) { bossRef = enemies[i]; break; }
          }
          banner = { text: '¡JEFE DERROTADO!', t: 1.6, color: '#facc15' };
          shake = Math.min(shake + 0.6, 1);
          ctx.sfx('ach');
        }
      }

      function damageEnemy(e, dmg, color) {
        if (!e || e.dead) return;
        var v = Math.max(1, Math.round(dmg));
        e.hp -= v;
        e.flash = 0.12;
        pop(e.x, e.y - e.r - 8, String(v), color || '#ffffff');
        if (e.hp <= 0) killEnemy(e);
      }

      function hurtPlayer(dmg) {
        if (state !== 'playing' || player.inv > 0) return;
        var v = Math.max(1, Math.round(dmg * df.dmg));   // daño según dificultad
        player.hp -= v;
        player.inv = INVULN;
        shake = Math.min(shake + 0.55, 1);
        pop(player.x, player.y - 28, '-' + v, '#ff2d95');
        burst(player.x, player.y, 10, '#ff2d95', 200);
        ctx.sfx('hit');
      }

      /* separación con hash de celdas: los enemigos no se apelotonan en un punto */
      function separate() {
        var grid = {}, i, k, e, o, j, key;
        for (i = 0; i < enemies.length; i++) {
          e = enemies[i];
          key = Math.floor(e.x / CELL) + ',' + Math.floor(e.y / CELL);
          (grid[key] = grid[key] || []).push(i);
        }
        for (i = 0; i < enemies.length; i++) {
          e = enemies[i];
          var gx = Math.floor(e.x / CELL), gy = Math.floor(e.y / CELL);
          for (var ox = -1; ox <= 1; ox++) {
            for (var oy = -1; oy <= 1; oy++) {
              var arr = grid[(gx + ox) + ',' + (gy + oy)];
              if (!arr) continue;
              for (k = 0; k < arr.length; k++) {
                j = arr[k];
                if (j <= i) continue;
                o = enemies[j];
                var dx = o.x - e.x, dy = o.y - e.y;
                var dd = dx * dx + dy * dy;
                var min = (e.r + o.r) * 0.82;
                if (dd > 0.01 && dd < min * min) {
                  var dl = Math.sqrt(dd);
                  var push = (min - dl) * 0.5;
                  var nx = dx / dl, ny = dy / dl;
                  e.x -= nx * push; e.y -= ny * push;
                  o.x += nx * push; o.y += ny * push;
                }
              }
            }
          }
        }
        for (i = 0; i < enemies.length; i++) {
          e = enemies[i];
          e.x = clamp(e.x, e.r, ARENA_W - e.r);
          e.y = clamp(e.y, e.r, ARENA_H - e.r);
        }
      }

      /* --------------------------------------------------------- proyectiles */
      function makeBolt(pts) {
        var out = [pts[0]];
        for (var i = 1; i < pts.length; i++) {
          var a = pts[i - 1], b = pts[i];
          var nx = -(b.y - a.y), ny = (b.x - a.x);
          var len = Math.sqrt(nx * nx + ny * ny) || 1;
          for (var s = 1; s <= 5; s++) {
            var t = s / 5;
            var x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
            if (s < 5) {
              var off = rnd(-15, 15);
              x += (nx / len) * off; y += (ny / len) * off;
            }
            out.push({ x: x, y: y });
          }
        }
        return out;
      }

      function fire(w, lvl) {
        var def = WEAPONS[w];
        var near = nearestEnemy(player.x, player.y, 700);
        var base = near ? Math.atan2(near.y - player.y, near.x - player.x) : player.aim;
        var dm = dmgMult();
        var i, ang, n;

        if (w === 'pulso') {
          n = 5 + lvl;
          var pd = (def.dmg + 4 * (lvl - 1)) * dm;
          for (i = 0; i < n; i++) {
            ang = base + (i * Math.PI * 2) / n;
            projs.push({
              k: 'pulso', x: player.x, y: player.y,
              vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420,
              life: 1.15, dmg: pd, r: 10, hits: {}, left: 3, dead: false
            });
          }
          if (projs.length > 160) projs.splice(0, projs.length - 160);

        } else if (w === 'llamas') {
          var cones = 3 + Math.floor((lvl - 1) / 2);
          var range = 120 + 6 * (lvl - 1);
          var fd = (def.dmg + 4 * (lvl - 1)) * dm;
          var spread = 0.44;
          var half = 0.3;
          for (i = 0; i < cones; i++) {
            ang = base + (i - (cones - 1) / 2) * spread;
            flames.push({ x: player.x, y: player.y, a: ang, range: range, life: 0.24, max: 0.24 });
          }
          for (i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            if (e.dead) continue;
            var dx = e.x - player.x, dy = e.y - player.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > range + e.r) continue;
            var ea = Math.atan2(dy, dx);
            for (var c = 0; c < cones; c++) {
              var ca = base + (c - (cones - 1) / 2) * spread;
              if (Math.abs(angleDelta(ea, ca)) < half) { damageEnemy(e, fd, '#ff7a1a'); break; }
            }
          }

        } else if (w === 'rayo') {
          var targets = 3 + Math.floor((lvl - 1) / 2);
          var rd = (def.dmg + 5 * (lvl - 1)) * dm;
          var from = { x: player.x, y: player.y };
          var used = {}, pts = [{ x: player.x, y: player.y }];
          var chain = rd;
          for (var k = 0; k < targets; k++) {
            var rad = k === 0 ? 520 : 300;
            var best = null, bd = rad * rad;
            for (i = 0; i < enemies.length; i++) {
              var en = enemies[i];
              if (en.dead || used[en.id]) continue;
              var dd = d2(en.x, en.y, from.x, from.y);
              if (dd < bd) { bd = dd; best = en; }
            }
            if (!best) break;
            used[best.id] = 1;
            damageEnemy(best, chain, '#facc15');
            pts.push({ x: best.x, y: best.y });
            from = { x: best.x, y: best.y };
            chain *= 0.7;
          }
          if (pts.length > 1) bolts.push({ pts: makeBolt(pts), life: 0.24, max: 0.24 });
          ctx.sfx('drop');

        } else if (w === 'boomerang') {
          var count = 1 + Math.floor((lvl - 1) / 2);
          var bd2 = (def.dmg + 7 * (lvl - 1)) * dm;
          for (i = 0; i < count; i++) {
            var a2 = base + (count > 1 ? (i - (count - 1) / 2) * 0.32 : 0);
            projs.push({
              k: 'boom', x: player.x, y: player.y,
              vx: Math.cos(a2) * 470, vy: Math.sin(a2) * 470,
              spd: 470, dir: 1, d: 0, maxD: 340,
              dmg: bd2, r: 13, life: 4, seed: rnd(0, 6.28),
              hits: {}, dead: false
            });
          }
        }
      }

      function updateWeapons(dt) {
        for (var i = 0; i < WKEYS.length; i++) {
          var w = WKEYS[i];
          var lvl = weapons[w] || 0;
          if (lvl <= 0) continue;
          if (w === 'orbita') continue;                  // daño continuo, sin cadencia
          var cd = cds[w] - dt;
          if (cd <= 0) {
            cd = WEAPONS[w].rate * cadMult();
            fire(w, lvl);
          }
          cds[w] = cd;
        }
      }

      function updateProjs(dt) {
        var i, j, p, e;
        for (i = projs.length - 1; i >= 0; i--) {
          p = projs[i];
          p.life -= dt;

          if (p.k === 'boom') {
            p.x += p.vx * dt; p.y += p.vy * dt;
            p.d += Math.sqrt(p.vx * p.vx + p.vy * p.vy) * dt;
            if (p.dir > 0 && p.d >= p.maxD) p.dir = -1;
            if (p.dir < 0) {
              var rx = player.x - p.x, ry = player.y - p.y;
              var rl = Math.sqrt(rx * rx + ry * ry) || 1;
              p.vx = (rx / rl) * p.spd; p.vy = (ry / rl) * p.spd;
              if (rl < 22) p.life = 0;
            }
            var phase = p.dir > 0 ? 'a' : 'b';
            for (j = 0; j < enemies.length; j++) {
              e = enemies[j];
              if (e.dead || p.hits[phase + e.id]) continue;
              if (d2(p.x, p.y, e.x, e.y) < (p.r + e.r) * (p.r + e.r)) {
                p.hits[phase + e.id] = 1;
                damageEnemy(e, p.dmg, '#a3e635');
              }
            }
          } else {
            p.x += p.vx * dt; p.y += p.vy * dt;
            for (j = 0; j < enemies.length; j++) {
              e = enemies[j];
              if (e.dead || p.hits[e.id]) continue;
              if (d2(p.x, p.y, e.x, e.y) < (p.r + e.r) * (p.r + e.r)) {
                p.hits[e.id] = 1;
                p.left--;
                damageEnemy(e, p.dmg, '#67e8f9');
                burst(p.x, p.y, 5, '#22d3ee', 150);
                if (p.left <= 0) p.dead = true;      // atraviesa hasta 3 enemigos
                break;
              }
            }
          }

          if (p.life <= 0 || p.dead) projs.splice(i, 1);
        }

        for (i = flames.length - 1; i >= 0; i--) {
          flames[i].life -= dt;
          if (flames[i].life <= 0) flames.splice(i, 1);
        }
        for (i = bolts.length - 1; i >= 0; i--) {
          bolts[i].life -= dt;
          if (bolts[i].life <= 0) bolts.splice(i, 1);
        }
      }

      /* --------------------------------------------------------- gemas XP */
      function addXp(v) {
        xp += v;
        if (state === 'playing') checkLevel();
      }

      function updateGems(dt) {
        var mr = magnetR();
        for (var i = gems.length - 1; i >= 0; i--) {
          var g = gems[i];
          var dx = player.x - g.x, dy = player.y - g.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d < mr) {
            g.pull = true;
            g.sp = Math.min(640, g.sp + 1900 * dt);
            g.x += (dx / d) * g.sp * dt;
            g.y += (dy / d) * g.sp * dt;
          } else { g.pull = false; g.sp = 0; }

          if (d < 24) {
            gems.splice(i, 1);
            addXp(g.val);
            burst(g.x, g.y, g.val >= 20 ? 14 : 5, g.val >= 20 ? '#facc15' : '#a3e635', 150);
            if (coinT <= 0) { ctx.sfx('coin'); coinT = 0.14; }
          }
        }
      }

      /* ------------------------------------------------------- mejoras */
      function buildOptions() {
        var pool = [], out = [], i;
        for (i = 0; i < WKEYS.length; i++) {
          if ((weapons[WKEYS[i]] || 0) < WEAPONS[WKEYS[i]].max) pool.push({ kind: 'w', id: WKEYS[i] });
        }
        for (i = 0; i < PKEYS.length; i++) {
          if (pas[PKEYS[i]] < PASSIVES[PKEYS[i]].max) pool.push({ kind: 'p', id: PKEYS[i] });
        }
        while (pool.length && out.length < 3) {
          out.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
        }
        return out;
      }

      function upgradeInfo(u) {
        if (u.kind === 'w') {
          var w = WEAPONS[u.id], lvl = weapons[u.id] || 0;
          return {
            icon: w.icon, color: w.color, name: w.name,
            tag: lvl === 0 ? 'NUEVA' : 'NV ' + lvl + ' → ' + (lvl + 1),
            desc: lvl === 0 ? w.desc : w.up
          };
        }
        var p = PASSIVES[u.id], n = pas[u.id];
        return {
          icon: p.icon, color: p.color, name: p.name,
          tag: 'NV ' + n + ' → ' + (n + 1), desc: p.desc
        };
      }

      function fillCard(i, up) {
        var el = cardEls[i];
        if (!el) return;
        if (!up) { cardOpts[i] = null; el.hidden = true; return; }
        var info = upgradeInfo(up);
        cardOpts[i] = up;
        el.hidden = false;
        el.setAttribute('style', '--c:' + info.color);
        el.innerHTML =
          '<span class="up-ico">' + info.icon + '</span>' +
          '<b class="up-name">' + info.name + '</b>' +
          '<span class="up-tag' + (info.tag === 'NUEVA' ? ' new' : '') + '">' + info.tag + '</span>' +
          '<span class="up-desc">' + info.desc + '</span>';
      }

      function openLevelUp() {
        var opts = buildOptions();
        if (!opts.length) {
          // ya no queda nada que mejorar → cura 25 %
          var heal = Math.round(player.maxHp * 0.25);
          player.hp = Math.min(player.maxHp, player.hp + heal);
          pop(player.x, player.y - 32, '+' + heal, '#a3e635');
          banner = { text: 'CURACIÓN +25 %', t: 1.2, color: '#a3e635' };
          syncHud();
          return;
        }
        state = 'levelup';
        elNlvl.textContent = level;
        for (var i = 0; i < 3; i++) fillCard(i, opts[i]);
        ovlLevel.hidden = false;
        syncHud();
        ctx.sfx('ach');
      }

      function checkLevel() {
        if (state !== 'playing' || xp < xpNeed) return;
        xp -= xpNeed;
        level++;
        xpNeed = xpFor(level);
        openLevelUp();
      }

      function applyUpgrade(u) {
        if (u.kind === 'w') {
          weapons[u.id] = (weapons[u.id] || 0) + 1;
          var w = WEAPONS[u.id];
          banner = { text: w.icon + ' ' + w.name + ' · NV ' + weapons[u.id], t: 1.3, color: w.color };
        } else {
          pas[u.id]++;
          var p = PASSIVES[u.id];
          if (u.id === 'vida') {
            player.maxHp = P_HP + 20 * pas.vida;
            player.hp = Math.min(player.maxHp, player.hp + 20);
            pop(player.x, player.y - 30, '+20', '#f472b6');
          }
          banner = { text: p.icon + ' ' + p.name + ' · NV ' + pas[u.id], t: 1.3, color: p.color };
        }
        ctx.sfx('click');
      }

      function chooseUpgrade(i) {
        if (state !== 'levelup') return;
        var up = cardOpts[i];
        if (!up) return;
        cardOpts = [null, null, null];
        ovlLevel.hidden = true;
        state = 'playing';
        last = 0;
        applyUpgrade(up);
        syncHud();
        checkLevel();                    // puede encadenar otro nivel
      }

      /* --------------------------------------------------------- update */
      function moveVec() {
        var dx = 0, dy = 0;
        if (keys.left) dx -= 1;
        if (keys.right) dx += 1;
        if (keys.up) dy -= 1;
        if (keys.down) dy += 1;
        var l = Math.sqrt(dx * dx + dy * dy);
        if (l > 0) { tmpV.x = dx / l; tmpV.y = dy / l; return tmpV; }
        if (stick.on) {
          var sx = stick.x - stick.ox, sy = stick.y - stick.oy;
          var sl = Math.sqrt(sx * sx + sy * sy);
          if (sl > 10) { tmpV.x = sx / sl; tmpV.y = sy / sl; return tmpV; }
        }
        tmpV.x = 0; tmpV.y = 0;
        return tmpV;
      }

      function updatePlayer(dt) {
        var v = moveVec();
        var sp = P_SPEED * spdMult();
        if (v.x || v.y) {
          player.x = clamp(player.x + v.x * sp * dt, P_R, ARENA_W - P_R);
          player.y = clamp(player.y + v.y * sp * dt, P_R, ARENA_H - P_R);
          player.aim = Math.atan2(v.y, v.x);
          if (Math.random() < 0.5) {
            puff(player.x - v.x * 12, player.y - v.y * 12,
                 rnd(-24, 24) - v.x * 40, rnd(-24, 24) - v.y * 40,
                 rnd(0.2, 0.4), rnd(1.5, 3.5), '#22d3ee', 0);
          }
        }
        player.anim += dt;
        if (player.inv > 0) player.inv -= dt;
      }

      function updateCamera() {
        camX = clamp(player.x - VW / 2, 0, ARENA_W - VW);
        camY = clamp(player.y - VH / 2, 0, ARENA_H - VH);
      }

      function updateOrbs(dt) {
        var n = orbitCount();
        orbs.length = 0;
        if (!n) return;
        orbA += dt * 2.4;
        for (var i = 0; i < n; i++) {
          var a = orbA + (i * Math.PI * 2) / n;
          orbs.push({ x: player.x + Math.cos(a) * 120, y: player.y + Math.sin(a) * 120 });
        }
      }

      function updateEnemies(dt) {
        var i, e;
        for (i = 0; i < enemies.length; i++) {
          e = enemies[i];
          if (e.flash > 0) e.flash -= dt;
          if (e.orbCd > 0) e.orbCd -= dt;
          if (e.cdt > 0) e.cdt -= dt;

          var dx = player.x - e.x, dy = player.y - e.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 1;
          e.x += (dx / d) * e.speed * dt;
          e.y += (dy / d) * e.speed * dt;
          e.x = clamp(e.x, e.r, ARENA_W - e.r);
          e.y = clamp(e.y, e.r, ARENA_H - e.r);

          if (d < e.r + P_R - 8 && e.cdt <= 0) {   // daño de contacto 10 / 0,7 s
                                 // (× dificultad; 8 px de tolerancia: rozar no es golpe)
            e.cdt = HIT_CD;
            hurtPlayer(HIT_DMG);
          }

          if (orbs.length && e.orbCd <= 0) {
            for (var o = 0; o < orbs.length; o++) {
              if (d2(orbs[o].x, orbs[o].y, e.x, e.y) < (e.r + 13) * (e.r + 13)) {
                e.orbCd = 0.4;
                damageEnemy(e, orbitDmg(), '#c084fc');
                break;
              }
            }
          }
        }
        separate();
        for (i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
      }

      function update(dt) {
        elapsed += dt;
        if (elapsed >= WIN_T) { endGame(true); return; }

        if (regenRate() > 0 && player.hp < player.maxHp) {
          player.hp = Math.min(player.maxHp, player.hp + regenRate() * dt);
        }

        updatePlayer(dt);
        updateCamera();
        updateOrbs(dt);
        updateWeapons(dt);
        updateProjs(dt);
        updateEnemies(dt);
        updateGems(dt);
        updateFx(dt);

        spawnT -= dt;
        if (spawnT <= 0) { spawnWave(); spawnT = spawnInterval(); }
        if (!bossDone && elapsed >= df.boss) spawnBoss();
        if (!boss2Done && df.boss2 && elapsed >= df.boss2) spawnMiniBoss();

        if (player.hp <= 0) { player.hp = 0; endGame(false); return; }
        syncHud();
      }

      /* --------------------------------------------------------- HUD */
      function syncHud() {
        elTime.textContent = mmss(elapsed);
        elLvl.textContent = level;
        elKills.textContent = kills;
        elGoal.textContent = mmss(WIN_T - elapsed);
        elHp.textContent = Math.max(0, Math.ceil(player.hp)) + ' / ' + player.maxHp;
        elXp.textContent = 'XP ' + xp + ' / ' + xpNeed;
        hpFill.style.width = clamp((player.hp / player.maxHp) * 100, 0, 100).toFixed(1) + '%';
        xpFill.style.width = clamp((xp / xpNeed) * 100, 0, 100).toFixed(1) + '%';
      }

      /* ------------------------------------------------------- fin partida */
      function endGame(won) {
        if (state === 'ended') return;
        state = 'ended';
        stick.on = false;
        cardOpts = [null, null, null];
        ovlLevel.hidden = true;

        var segundos = Math.round(Math.min(WIN_T, elapsed));
        var score = Math.max(0, Math.round(segundos * 10 + kills * 5 + level * 50));

        var res = null;
        if (!yaPuntuado) {
          yaPuntuado = true;
          if (won) ctx.setFlag('survivor_beat');      // antes de puntuar
          // puntuación final con el multiplicador de la dificultad elegida
          res = ctx.submitScore(Math.round(score * df.score));
        }
        ctx.sfx(won ? 'win' : 'over');

        ovlEnd.innerHTML =
          '<h3>' + (won ? '¡SUPERVIVIENTE!' : '¡CAÍSTE!') + '</h3>' +
          '<div class="big">' + (res ? res.score : score) + '</div>' +
          (res && res.isRecord ? '<p class="record">🏆 ¡NUEVO RÉCORD!</p>'
                               : '<p>Récord: ' + (res ? res.best : ctx.best) + '</p>') +
          '<p class="ovl-sub">' + mmss(segundos) + ' · ' + kills + ' bajas · nivel ' + level + '</p>' +
          (res && res.coins ? '<p class="coins">+' + res.coins + ' 🪙</p>' : '') +
          (res && res.achievements && res.achievements.length
            ? '<p class="ovl-ach">' + res.achievements.map(function (a) { return a.icon + ' ' + a.title; }).join(' · ') + '</p>'
            : '') +
          '<div class="row">' +
            '<button class="btn btn-primary" data-retry>🔄 REVANCHA</button>' +
            '<button class="btn btn-ghost" data-leave>SALIR</button>' +
          '</div>';
        ovlEnd.hidden = false;
        syncHud();
      }

      function togglePause() {
        if (state === 'playing') {
          state = 'paused';
          ovlPause.hidden = false;
          ctx.sfx('click');
        } else if (state === 'paused') {
          state = 'playing';
          ovlPause.hidden = true;
          last = 0;
          ctx.sfx('click');
        }
      }

      /* ============================================================ DRAW */
      function rr(x, y, w, h, r) {
        c2.beginPath();
        if (w <= 0 || h <= 0) return;
        if (c2.roundRect) { c2.roundRect(x, y, w, h, r); return; }
        c2.moveTo(x + r, y);
        c2.arcTo(x + w, y, x + w, y + h, r);
        c2.arcTo(x + w, y + h, x, y + h, r);
        c2.arcTo(x, y + h, x, y, r);
        c2.arcTo(x, y, x + w, y, r);
        c2.closePath();
      }

      /* rejilla neón que se desplaza con la cámara */
      function drawFloor() {
        c2.fillStyle = '#06070f';
        c2.fillRect(0, 0, ARENA_W, ARENA_H);

        var x0 = Math.max(0, Math.floor(camX / GRID) * GRID);
        var x1 = Math.min(ARENA_W, camX + VW + GRID);
        var y0 = Math.max(0, Math.floor(camY / GRID) * GRID);
        var y1 = Math.min(ARENA_H, camY + VH + GRID);
        var i;

        c2.lineWidth = 1;
        c2.strokeStyle = 'rgba(34,211,238,.14)';
        c2.beginPath();
        for (i = x0; i <= x1; i += GRID) { c2.moveTo(i + 0.5, y0); c2.lineTo(i + 0.5, y1); }
        for (i = y0; i <= y1; i += GRID) { c2.moveTo(x0, i + 0.5); c2.lineTo(x1, i + 0.5); }
        c2.stroke();

        c2.lineWidth = 1.5;
        c2.strokeStyle = 'rgba(168,85,247,.24)';
        c2.beginPath();
        for (i = x0; i <= x1; i += GRID * 4) { c2.moveTo(i + 0.5, y0); c2.lineTo(i + 0.5, y1); }
        for (i = y0; i <= y1; i += GRID * 4) { c2.moveTo(x0, i + 0.5); c2.lineTo(x1, i + 0.5); }
        c2.stroke();

        // borde de la arena
        c2.save();
        c2.strokeStyle = '#ff2d95';
        c2.lineWidth = 5;
        c2.shadowColor = '#ff2d95';
        c2.shadowBlur = 26;
        c2.strokeRect(3, 3, ARENA_W - 6, ARENA_H - 6);
        c2.restore();
      }

      function drawGems(t) {
        for (var i = 0; i < gems.length; i++) {
          var g = gems[i];
          var big = g.val >= 20;
          var s = 1 + Math.sin(t * 6 + g.ph) * 0.12;
          var col = big ? '#facc15' : '#a3e635';

          if (g.pull) {                    // imán visual: estela hacia el jugador
            var dx = player.x - g.x, dy = player.y - g.y;
            var d = Math.sqrt(dx * dx + dy * dy) || 1;
            c2.save();
            c2.globalAlpha = 0.45;
            c2.strokeStyle = col;
            c2.lineWidth = 2;
            c2.beginPath();
            c2.moveTo(g.x, g.y);
            c2.lineTo(g.x - (dx / d) * 26, g.y - (dy / d) * 26);
            c2.stroke();
            c2.restore();
          }

          c2.save();
          c2.translate(g.x, g.y);
          c2.scale(s, s);
          c2.shadowColor = col;
          c2.shadowBlur = big ? 24 : 14;
          c2.fillStyle = col;
          c2.beginPath();
          c2.moveTo(0, -9); c2.lineTo(6.5, 0); c2.lineTo(0, 9); c2.lineTo(-6.5, 0);
          c2.closePath(); c2.fill();
          c2.shadowBlur = 0;
          c2.fillStyle = 'rgba(255,255,255,.85)';
          c2.beginPath();
          c2.moveTo(0, -4.5); c2.lineTo(3.2, 0); c2.lineTo(0, 4.5); c2.lineTo(-3.2, 0);
          c2.closePath(); c2.fill();
          c2.restore();
        }
      }

      function drawEnemy(e, t) {
        var r = e.r;

        // sombra
        c2.save();
        c2.globalAlpha = 0.34;
        c2.fillStyle = '#000';
        c2.beginPath();
        c2.ellipse(e.x, e.y + r * 0.78, r * 0.92, r * 0.36, 0, 0, Math.PI * 2);
        c2.fill();
        c2.restore();

        var face = Math.atan2(player.y - e.y, player.x - e.x);
        c2.save();
        c2.translate(e.x, e.y);
        if (e.type === 'veloz' || e.type === 'jefe') c2.rotate(face);
        else c2.rotate(t * 0.7 + e.id);

        c2.shadowColor = e.color;
        c2.shadowBlur = e.type === 'jefe' ? 32 : 14;
        c2.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
        c2.strokeStyle = 'rgba(255,255,255,.55)';
        c2.lineWidth = 1.5;

        if (e.type === 'tanque') {
          rr(-r, -r, r * 2, r * 2, 6); c2.fill(); c2.shadowBlur = 0; c2.stroke();
          c2.fillStyle = 'rgba(0,0,0,.35)';
          c2.fillRect(-r * 0.5, -r * 0.5, r, r);
        } else if (e.type === 'veloz') {
          c2.beginPath();
          c2.moveTo(r, 0); c2.lineTo(-r * 0.8, r * 0.8); c2.lineTo(-r * 0.8, -r * 0.8);
          c2.closePath(); c2.fill(); c2.shadowBlur = 0; c2.stroke();
        } else if (e.type === 'jefe') {
          c2.beginPath();
          for (var i = 0; i < 16; i++) {
            var a = (i / 16) * Math.PI * 2;
            var rad = i % 2 === 0 ? r * 1.32 : r;
            c2.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          c2.closePath(); c2.fill(); c2.shadowBlur = 0; c2.stroke();
          c2.fillStyle = 'rgba(255,255,255,.9)';
          c2.beginPath(); c2.arc(0, 0, r * 0.4, 0, Math.PI * 2); c2.fill();
          c2.fillStyle = '#ef4444';
          c2.beginPath(); c2.arc(0, 0, r * 0.2, 0, Math.PI * 2); c2.fill();
        } else {
          c2.beginPath(); c2.arc(0, 0, r, 0, Math.PI * 2); c2.fill();
          c2.shadowBlur = 0; c2.stroke();
          c2.fillStyle = 'rgba(0,0,0,.4)';
          c2.beginPath(); c2.arc(0, 0, r * 0.46, 0, Math.PI * 2); c2.fill();
          c2.fillStyle = 'rgba(255,255,255,.9)';
          c2.beginPath(); c2.arc(r * 0.2, -r * 0.16, r * 0.16, 0, Math.PI * 2); c2.fill();
        }
        c2.restore();

        // barra de vida de los tanques y del jefe
        if ((e.type === 'tanque' || e.type === 'jefe') && e.hp < e.maxHp) {
          var w = r * 2, hp = clamp(e.hp / e.maxHp, 0, 1);
          c2.save();
          c2.fillStyle = 'rgba(0,0,0,.6)';
          c2.fillRect(e.x - w / 2, e.y - r - 12, w, 5);
          c2.fillStyle = e.type === 'jefe' ? '#ef4444' : '#a3e635';
          c2.fillRect(e.x - w / 2, e.y - r - 12, w * hp, 5);
          c2.restore();
        }
      }

      function drawFlames() {
        for (var i = 0; i < flames.length; i++) {
          var f = flames[i];
          var k = clamp(f.life / f.max, 0, 1);
          c2.save();
          c2.globalAlpha = 0.8 * k;
          var g = c2.createRadialGradient(f.x, f.y, 6, f.x, f.y, f.range);
          g.addColorStop(0, 'rgba(255,225,130,.95)');
          g.addColorStop(0.45, 'rgba(255,122,26,.65)');
          g.addColorStop(1, 'rgba(255,45,149,0)');
          c2.fillStyle = g;
          c2.beginPath();
          c2.moveTo(f.x, f.y);
          c2.arc(f.x, f.y, f.range, f.a - 0.3, f.a + 0.3);
          c2.closePath();
          c2.fill();
          c2.restore();
        }
      }

      function drawBolts() {
        for (var i = 0; i < bolts.length; i++) {
          var b = bolts[i], pts = b.pts;
          var k = clamp(b.life / b.max, 0, 1);
          c2.save();
          c2.globalAlpha = k;
          c2.lineJoin = 'round';
          c2.strokeStyle = '#facc15';
          c2.shadowColor = '#facc15';
          c2.shadowBlur = 22;
          c2.lineWidth = 6;
          c2.beginPath();
          c2.moveTo(pts[0].x, pts[0].y);
          for (var j = 1; j < pts.length; j++) c2.lineTo(pts[j].x, pts[j].y);
          c2.stroke();
          c2.shadowBlur = 0;
          c2.strokeStyle = '#fff';
          c2.lineWidth = 2;
          c2.stroke();
          c2.restore();
        }
      }

      function drawProjs(t) {
        for (var i = 0; i < projs.length; i++) {
          var p = projs[i];
          if (p.k === 'pulso') {
            c2.save();
            c2.shadowColor = '#22d3ee';
            c2.shadowBlur = 16;
            c2.fillStyle = '#67e8f9';
            c2.beginPath(); c2.arc(p.x, p.y, p.r, 0, Math.PI * 2); c2.fill();
            c2.shadowBlur = 0;
            c2.fillStyle = '#fff';
            c2.beginPath(); c2.arc(p.x, p.y, p.r * 0.42, 0, Math.PI * 2); c2.fill();
            c2.restore();
          } else {
            c2.save();
            c2.translate(p.x, p.y);
            c2.rotate(t * 16 + p.seed);
            c2.strokeStyle = '#a3e635';
            c2.shadowColor = '#a3e635';
            c2.shadowBlur = 18;
            c2.lineWidth = 8;
            c2.lineCap = 'round';
            c2.beginPath(); c2.arc(0, 0, 12, 0.5, 4.4); c2.stroke();
            c2.shadowBlur = 0;
            c2.strokeStyle = 'rgba(255,255,255,.8)';
            c2.lineWidth = 2.5;
            c2.beginPath(); c2.arc(0, 0, 12, 0.5, 4.4); c2.stroke();
            c2.restore();
          }
        }
      }

      function drawOrbs() {
        if (!orbs.length) return;
        c2.save();
        c2.strokeStyle = 'rgba(168,85,247,.35)';
        c2.lineWidth = 1.5;
        c2.setLineDash([8, 10]);
        c2.beginPath(); c2.arc(player.x, player.y, 120, 0, Math.PI * 2); c2.stroke();
        c2.setLineDash([]);
        for (var i = 0; i < orbs.length; i++) {
          var o = orbs[i];
          c2.shadowColor = '#a855f7';
          c2.shadowBlur = 18;
          c2.fillStyle = '#c084fc';
          c2.beginPath(); c2.arc(o.x, o.y, 12, 0, Math.PI * 2); c2.fill();
          c2.shadowBlur = 0;
          c2.fillStyle = '#fff';
          c2.beginPath(); c2.arc(o.x, o.y, 4.5, 0, Math.PI * 2); c2.fill();
        }
        c2.restore();
      }

      function drawPlayer() {
        // parpadeo durante la invulnerabilidad
        if (player.inv > 0 && Math.floor(player.inv * 20) % 2 === 0) return;
        c2.save();
        c2.translate(player.x, player.y);

        c2.shadowColor = '#22d3ee';
        c2.shadowBlur = 26;
        c2.fillStyle = '#0a1424';
        c2.beginPath(); c2.arc(0, 0, P_R, 0, Math.PI * 2); c2.fill();
        c2.shadowBlur = 0;

        c2.strokeStyle = '#22d3ee';
        c2.lineWidth = 3;
        c2.beginPath(); c2.arc(0, 0, P_R - 1.5, 0, Math.PI * 2); c2.stroke();

        c2.fillStyle = '#ff2d95';
        c2.beginPath(); c2.arc(0, 0, 7, 0, Math.PI * 2); c2.fill();

        c2.rotate(player.aim);
        c2.fillStyle = '#fff';
        c2.beginPath();
        c2.moveTo(P_R + 8, 0); c2.lineTo(P_R - 3, -5); c2.lineTo(P_R - 3, 5);
        c2.closePath(); c2.fill();
        c2.restore();
      }

      function drawParts() {
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i];
          var a = clamp(p.life / p.max, 0, 1);
          c2.globalAlpha = a;
          c2.fillStyle = p.c;
          c2.beginPath();
          c2.arc(p.x, p.y, p.r * (0.4 + a * 0.6), 0, Math.PI * 2);
          c2.fill();
        }
        c2.globalAlpha = 1;
      }

      function drawPops() {
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.font = "700 15px 'Orbitron',sans-serif";
        for (var i = 0; i < pops.length; i++) {
          var q = pops[i];
          c2.globalAlpha = clamp(q.life / 0.85, 0, 1);
          c2.fillStyle = q.color;
          c2.fillText(q.text, q.x, q.y);
        }
        c2.globalAlpha = 1;
      }

      function drawBossBar() {
        if (!bossRef || bossRef.dead) return;
        var w = 420, h = 12, x = (VW - w) / 2, y = 18;
        c2.save();
        c2.fillStyle = 'rgba(0,0,0,.6)';
        rr(x - 3, y - 3, w + 6, h + 6, 8); c2.fill();
        c2.fillStyle = '#ef4444';
        rr(x, y, w * clamp(bossRef.hp / bossRef.maxHp, 0, 1), h, 6); c2.fill();
        c2.fillStyle = '#fff';
        c2.font = "700 10px 'Orbitron',sans-serif";
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.fillText('JEFE', VW / 2, y + h / 2 + 0.5);
        c2.restore();
      }

      function drawBanner() {
        if (!banner) return;
        c2.save();
        c2.globalAlpha = clamp(banner.t * 1.8, 0, 1);
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.font = "900 42px 'Orbitron',sans-serif";
        c2.fillStyle = banner.color || '#22d3ee';
        c2.shadowColor = banner.color || '#22d3ee';
        c2.shadowBlur = 30;
        c2.fillText(banner.text, VW / 2, VH * 0.3);
        c2.restore();
      }

      function drawVignette() {
        var v = c2.createRadialGradient(VW / 2, VH / 2, VH * 0.32, VW / 2, VH / 2, VH);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,.42)');
        c2.fillStyle = v;
        c2.fillRect(0, 0, VW, VH);
      }

      function drawStick() {
        if (!stick.on) return;
        var dx = stick.x - stick.ox, dy = stick.y - stick.oy;
        var l = Math.sqrt(dx * dx + dy * dy) || 1;
        var m = Math.min(l, 46);
        c2.save();
        c2.globalAlpha = 0.35;
        c2.strokeStyle = '#22d3ee';
        c2.lineWidth = 3;
        c2.beginPath(); c2.arc(stick.ox, stick.oy, 46, 0, Math.PI * 2); c2.stroke();
        c2.globalAlpha = 0.65;
        c2.fillStyle = '#ff2d95';
        c2.beginPath();
        c2.arc(stick.ox + (dx / l) * m, stick.oy + (dy / l) * m, 18, 0, Math.PI * 2);
        c2.fill();
        c2.restore();
      }

      function draw(t) {
        beginFrame();

        if (shake > 0) c2.translate(rnd(-1, 1) * shake * 9, rnd(-1, 1) * shake * 9);

        c2.save();
        c2.translate(-camX, -camY);
        drawFloor();
        drawGems(t);
        for (var i = 0; i < enemies.length; i++) drawEnemy(enemies[i], t);
        drawFlames();
        drawBolts();
        drawProjs(t);
        drawOrbs();
        drawPlayer();
        drawParts();
        drawPops();
        c2.restore();

        drawBossBar();
        drawBanner();
        drawVignette();
        drawStick();

        c2.restore();
      }

      /* ------------------------------------------------------------ loop */
      var raf = 0, last = 0;

      function loop(ts) {
        raf = requestAnimationFrame(loop);
        if (!last) last = ts;
        var dt = Math.min((ts - last) / 1000, 0.033);
        last = ts;
        if (state === 'playing') update(dt);
        draw(ts / 1000);
      }

      /* ------------------------------------------------------------ input */
      function onKey(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === 'w' || k === 'W' || k === 'ArrowUp') { keys.up = true; e.preventDefault(); }
        else if (k === 's' || k === 'S' || k === 'ArrowDown') { keys.down = true; e.preventDefault(); }
        else if (k === 'a' || k === 'A' || k === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
        else if (k === 'd' || k === 'D' || k === 'ArrowRight') { keys.right = true; e.preventDefault(); }
        else if (k === 'p' || k === 'P') togglePause();
        else if (k === 'Enter' && (state === 'ready' || state === 'ended')) startGame();
      }

      function onKeyUp(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === 'w' || k === 'W' || k === 'ArrowUp') keys.up = false;
        else if (k === 's' || k === 'S' || k === 'ArrowDown') keys.down = false;
        else if (k === 'a' || k === 'A' || k === 'ArrowLeft') keys.left = false;
        else if (k === 'd' || k === 'D' || k === 'ArrowRight') keys.right = false;
      }

      /* punto del puntero en coordenadas lógicas del lienzo */
      function toLogical(e) {
        if (typeof e.clientX !== 'number' || typeof e.clientY !== 'number') return null;
        if (!scale) return null;
        var r = canvas.getBoundingClientRect();
        if (!r.width) return null;
        var px = canvas.width / r.width;
        var lx = ((e.clientX - r.left) * px - offX) / scale;
        var ly = ((e.clientY - r.top) * px - offY) / scale;
        if (!isFinite(lx) || !isFinite(ly)) return null;
        return { x: lx, y: ly };
      }

      function onPointerDown(e) {
        if (state !== 'playing') return;
        var p = toLogical(e);
        if (!p) return;
        stick.on = true;
        stick.id = (e.pointerId === undefined ? null : e.pointerId);
        stick.ox = p.x; stick.oy = p.y;
        stick.x = p.x; stick.y = p.y;
        if (e.cancelable) e.preventDefault();
      }

      function onPointerMove(e) {
        if (!stick.on) return;
        if (stick.id !== null && e.pointerId !== undefined && e.pointerId !== stick.id) return;
        var p = toLogical(e);
        if (p) { stick.x = p.x; stick.y = p.y; }
      }

      function onPointerUp(e) {
        if (!stick.on) return;
        if (e && stick.id !== null && e.pointerId !== undefined && e.pointerId !== stick.id) return;
        stick.on = false;
        stick.id = null;
      }

      function onBlur() { if (state === 'playing') togglePause(); }

      /* --------------------------------------------------------- eventos */
      root.querySelector('[data-start]').addEventListener('click', function (e) {
        e.stopPropagation(); startGame();
      });

      // selector de dificultad (delegación en el overlay de inicio)
      ovlReady.addEventListener('click', function (e) {
        var b = e.target.closest('[data-diff]');
        if (!b) return;
        var s = b.getAttribute ? b.getAttribute('data-diff') : null;
        if (!s || !DIFFS[s]) return;
        e.stopPropagation();
        setDiff(s);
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

      // cartas de mejora (delegación: 3 botones con data-up)
      ovlLevel.addEventListener('click', function (e) {
        var b = e.target.closest('[data-up]');
        if (!b) return;
        var s = b.getAttribute ? b.getAttribute('data-up') : null;
        if (s === null || s === undefined || s === '') return;
        var idx = Number(s);
        if (!(idx >= 0 && idx < 3)) return;
        e.stopPropagation();
        chooseUpgrade(idx);
      });

      ovlEnd.addEventListener('click', function (e) {
        if (e.target.closest('[data-retry]')) { e.stopPropagation(); startGame(); }
        if (e.target.closest('[data-leave]')) { e.stopPropagation(); ctx.close(); }
      });

      window.addEventListener('keydown', onKey, { passive: false });
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      window.addEventListener('resize', resize);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
      canvas.addEventListener('pointerleave', onPointerUp);

      var ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(function () { resize(); });
        ro.observe(stage);
      }

      /* --------------------------------------------------------- arranque */
      reset();
      resize();
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          cancelAnimationFrame(raf);
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onBlur);
          window.removeEventListener('resize', resize);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerUp);
          canvas.removeEventListener('pointerleave', onPointerUp);
          if (ro) ro.disconnect();
        }
      };
    }
  });

})();
