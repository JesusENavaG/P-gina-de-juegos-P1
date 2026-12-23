/* ==========================================================================
   NEON BREAKOUT · Rompe-muros arcade (juego 6)
   --------------------------------------------------------------------------
   · lienzo lógico 720×540 (arcade clásico)
   · pala con puntero/touch y ← →; la pelota rebota según dónde la golpees
     (offset −1..1 → ángulo máx. ±58°, nunca horizontal en pura)
   · 12 muros con layouts distintos, 5 tipos de ladrillo y 5 potenciadores
   · dificultad elegible en el inicio: NORMAL / DIFÍCIL / BRUTAL
   · juice: destello al impactar, partículas, estela, sacudida, combos
   ========================================================================== */

(function () {
  'use strict';

  /* ---------------------------------------------------- ajustes de diseño */
  var VW = 720, VH = 540;                    // lienzo lógico

  var PADDLE_W = 110, PADDLE_H = 14;         // pala base
  var PADDLE_Y = VH - 46;
  var PADDLE_SPEED = 640;                    // px/s con el teclado
  var PADDLE_MAX_ANGLE = 58 * Math.PI / 180; // ±58° desde la vertical
  var PADDLE_GROW = 1.6;                     // potenciador "expandir"

  var BALL_R = 7;
  var SPEED_BASE = 300, SPEED_PER_LEVEL = 22, SPEED_CAP = 470;

  var BRICK_W = 64, BRICK_H = 24, BRICK_COLS = 10;
  var GRID_X = (VW - BRICK_COLS * BRICK_W) / 2;   // 40 → muro centrado
  var GRID_Y = 64;

  var MAX_LEVEL = 12;
  var CAP_CHANCE = 0.22;                     // prob. de soltar cápsula (NORMAL)
  var CAP_SPEED = 96;                        // px/s de caída
  var LASER_SPEED = 640, LASER_CD = 0.24;
  var MAX_BALLS = 6;

  /* ------------------------------------------------------ dificultad */
  // elegible en la pantalla de inicio; NORMAL = comportamiento original
  var DIFFS = {
    normal: { pad: 1,    vel: 1,    cap: CAP_CHANCE, mult: 1 },
    hard:   { pad: 0.8,  vel: 1.12, cap: 0.15,       mult: 1.5 },
    brutal: { pad: 0.65, vel: 1.25, cap: 0.1,        mult: 2 }
  };

  /* --------------------------------------------------------------- utils */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function hearts(n) { var s = ''; for (var i = 0; i < n; i++) s += '♥'; return s; }

  /* ------------------------------------------------------ tipos ladrillo */
  // hp: golpes que resiste · pts: puntos al destruirlo
  var TYPES = {
    normal:  { hp: 1, pts: 10, color: '#22d3ee', dark: '#0e7490' },
    duro:    { hp: 2, pts: 20, color: '#a855f7', dark: '#6b21a8' },
    muyduro: { hp: 3, pts: 30, color: '#ff2d95', dark: '#9d174d' },
    oro:     { hp: 1, pts: 50, color: '#facc15', dark: '#b45309' },
    acero:   { hp: Infinity, pts: 0, color: '#cbd5e1', dark: '#475569' }
  };
  var CH2TYPE = { n: 'normal', d: 'duro', m: 'muyduro', o: 'oro', a: 'acero' };

  /* ------------------------------------------------------ 12 layouts     */
  // n=normal d=duro m=muyduro o=oro a=acero .=hueco   (10 columnas fijas)
  var LEVELS = [
    /* 1 · filas clásicas */
    ['nnnnnnnnnn',
     'nnnnooonnn',
     'nnnnnnnnnn',
     'nnnnnnnnnn'],
    /* 2 · filas con ladrillos duros */
    ['ndnnnnnndn',
     'nnnnooonnn',
     'nnndddnnnn',
     'nnnnooonnn',
     'dnnoooonnd'],
    /* 3 · pirámide */
    ['....nn....',
     '...nnnn...',
     '..nnnnnn..',
     '.nnnnnnnn.',
     'nnoooddnnn'],
    /* 4 · ajedrez (oro y duros alternos) */
    ['nonononono',
     'ononononon',
     'ndndndndnd',
     'dndndndndn'],
    /* 5 · túnel con paredes de acero */
    ['aannnnnnaa',
     'anddddddna',
     'an......na',
     'an......na',
     'an......na',
     'anddddddna',
     'aannnnnnaa'],
    /* 6 · mixto: muyduros y oro con pasillos */
    ['mmm....mmm',
     'nndnnnndnn',
     'nnnommoonn',
     'ndnnnnnndn',
     'nnnoooonnn',
     'mmm....mmm'],
    /* 7 · pirámide dura */
    ['....mm....',
     '...nddn...',
     '..onmmon..',
     '.ndmmmmdn.',
     'nnnooodnnn'],
    /* 8 · fortaleza final (acero + muyduro + oro) */
    ['ammmmmmmma',
     'aoddddddoa',
     'adnnnnnnda',
     'an......na',
     'an......na',
     'aoddddddoa',
     'ammmmmmmma'],
    /* 9 · doble pirámide */
    ['..n....n..',
     '.nnn..nnn.',
     'nnnnoonnnn',
     'nddnnnnndn',
     'mmm....mmm',
     'nnnoooonnn'],
    /* 10 · laberinto de acero con vetas de oro */
    ['aaaaaaaaaa',
     'o..o..o..o',
     '.aa.aa.aa.',
     'nnonnoonnn',
     'ddnnnnnndd',
     'mm..mm..mm',
     'nnnooonnnn'],
    /* 11 · túnel con paredes de muyduro */
    ['ammmmmmma',
     'mo......om',
     'md......dm',
     'mo......om',
     'mm..mm..mm',
     'nnnooonnnn'],
    /* 12 · diamante con núcleo de acero */
    ['....oo....',
     '..nnnnnn..',
     'nnnnaannnn',
     'nnooaaoonn',
     '..dddddd..',
     '....oo....',
     'mmmooooomm']
  ];

  /* --------------------------------------------------- potenciadores */
  var POWERS = {
    expandir: { label: 'PALA ×1.6',  glyph: '↔', color: '#a3e635' },
    multi:    { label: '×3 PELOTAS', glyph: '≡', color: '#22d3ee' },
    lento:    { label: 'PELOTA LENTA', glyph: '⧗', color: '#60a5fa' },
    vida:     { label: '+1 VIDA',    glyph: '♥', color: '#ff2d95' },
    laser:    { label: 'LÁSER',      glyph: '⚡', color: '#facc15' }
  };
  var POWER_IDS = ['expandir', 'multi', 'lento', 'vida', 'laser'];

  GameRegistry.register({
    id: 'breakout',
    title: 'Neon Breakout',
    emoji: '🧱',
    category: 'Arcade',
    difficulty: 'Media',
    rating: 4.6,
    description: 'Rompe los 12 muros con la pala: rebotes con ángulo, acero indestructible y cápsulas que caen.',
    color: '#a3e635',
    tags: ['breakout', 'ladrillos', 'arcade', 'neón', 'pala', 'rompe muros'],
    controls: 'Ratón/← → mover la pala · CLIC o ESPACIO lanza la pelota y dispara · P pausa',

    mount: function (root, ctx) {
      /* ------------------------------------------------------------ DOM */
      root.innerHTML =
        '<div class="game">' +
          '<div class="hud">' +
            '<div class="hud-box"><span>Puntos</span><b data-s="score">0</b></div>' +
            '<div class="hud-box"><span>Nivel</span><b data-s="level">1</b></div>' +
            '<div class="hud-box"><span>Vidas</span><b data-s="lives">♥♥♥</b></div>' +
            '<div class="hud-box"><span>Récord</span><b data-s="best">' + ctx.best + '</b></div>' +
            '<button class="icon-btn" data-pause title="Pausa" aria-label="Pausa">⏸</button>' +
          '</div>' +
          '<div class="stage stage--breakout">' +
            '<canvas></canvas>' +
            '<div class="ovl ovl-ready" data-ovl="ready">' +
              '<span class="ovl-kicker">ROMPE MUROS</span>' +
              '<h3 class="ovl-title">NEON<span>BREAKOUT</span></h3>' +
              '<p>Derriba los <b>12 muros</b> con la pala. La pelota rebota según dónde la golpees: <b>escapa de los lados</b> y cuidado con el <b>acero</b>, no se rompe.</p>' +
              '<p class="ovl-keys">RATÓN / TOQUE · ← → MOVER · CLIC / ESPACIO LANZAR</p>' +
              '<div class="diff-row" role="group" aria-label="Dificultad">' +
                '<button type="button" class="diff-btn on" data-diff="normal">NORMAL<small>pala normal · ×1</small></button>' +
                '<button type="button" class="diff-btn" data-diff="hard">DIFÍCIL<small>pala −20 % · +12 % vel · ×1,5</small></button>' +
                '<button type="button" class="diff-btn" data-diff="brutal">BRUTAL<small>pala −35 % · +25 % vel · ×2</small></button>' +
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
            '<div class="ovl" data-ovl="level" hidden></div>' +
            '<div class="ovl" data-ovl="end" hidden></div>' +
          '</div>' +
          '<p class="hint">Mueve la pala con el <b>ratón</b> o <b>← →</b> · <b>Clic / ESPACIO</b> lanza la pelota y dispara el láser · <b>P</b> pausa</p>' +
        '</div>';

      var stage     = root.querySelector('.stage--breakout');
      var canvas    = root.querySelector('canvas');
      var c2        = canvas.getContext('2d');
      var ovlReady  = root.querySelector('[data-ovl="ready"]');
      var ovlPause  = root.querySelector('[data-ovl="pause"]');
      var ovlLevel  = root.querySelector('[data-ovl="level"]');
      var ovlEnd    = root.querySelector('[data-ovl="end"]');
      var elScore   = root.querySelector('[data-s="score"]');
      var elLevel   = root.querySelector('[data-s="level"]');
      var elLives   = root.querySelector('[data-s="lives"]');
      var elBest    = root.querySelector('[data-s="best"]');

      elLives.classList.add('brk-lives');     // corazones en rojo neón

      /* --------------------------------------------------- lienzo lógico */
      var scale = 1, offX = 0, offY = 0;

      function resize() {
        var r = stage.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        scale = Math.min(r.width / VW, r.height / VH) * dpr;
        offX = (w - VW * scale) / 2;
        offY = (h - VH * scale) / 2;
      }

      // convierte el clientX del puntero a coordenadas lógicas del juego
      function logicalX(e) {
        if (typeof e.clientX !== 'number') return pad.x + pad.w / 2;
        var r = canvas.getBoundingClientRect();
        if (!r.width) return pad.x + pad.w / 2;
        var px = (e.clientX - r.left) * (canvas.width / r.width);
        return (px - offX) / scale;
      }

      /* ------------------------------------------------------------ estado */
      var state = 'ready';        // ready | playing | paused | levelup | over
      var score = 0, level = 1, lives = 3;
      var diff = 'normal';        // dificultad elegida en la pantalla de inicio
      var yaPuntuado = false;
      var pad  = { x: (VW - PADDLE_W) / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
      var balls = [], bricks = [], caps = [], lasers = [], parts = [], pops = [];
      var fx = { expand: 0, slow: 0, laser: 0 };
      var comboN = 0, comboT = 0, laserCd = 0, shake = 0, clock = 0;
      var keyL = false, keyR = false;

      /* --------------------------------------------------------- partículas */
      function puff(x, y, vx, vy, life, r, color, g) {
        if (parts.length > 300) parts.shift();
        parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, r: r, c: color, g: g || 0 });
      }

      function burst(x, y, n, color, power, g) {
        for (var i = 0; i < n; i++) {
          var a = rnd(0, Math.PI * 2), s = rnd(power * 0.3, power);
          puff(x, y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.25, 0.65),
               rnd(1.5, 4.5), color, g === undefined ? 340 : g);
        }
      }

      function popup(x, y, text, color, size) {
        pops.push({ x: x, y: y, vy: -54, life: 0.95, text: text, c: color, size: size || 18 });
      }

      /* ------------------------------------------------------------- nivel */
      function buildLevel() {
        bricks = [];
        var rows = LEVELS[Math.min(level, MAX_LEVEL) - 1];
        for (var r = 0; r < rows.length; r++) {
          for (var c = 0; c < BRICK_COLS; c++) {
            var ch = rows[r].charAt(c);
            var type = CH2TYPE[ch];
            if (!type) continue;                       // '.' o hueco
            var t = TYPES[type];
            bricks.push({
              x: GRID_X + c * BRICK_W,
              y: GRID_Y + r * BRICK_H,
              type: type, hp: t.hp, maxHp: t.hp,
              flash: 0, dead: false
            });
          }
        }
      }

      // quedan ladrillos rompibles (el acero no cuenta para limpiar)
      function pendingBricks() {
        var n = 0;
        for (var i = 0; i < bricks.length; i++) {
          var b = bricks[i];
          if (!b.dead && b.type !== 'acero') n++;
        }
        return n;
      }

      function targetSpeed() {
        var s = Math.min(SPEED_BASE + level * SPEED_PER_LEVEL, SPEED_CAP);
        s *= DIFFS[diff].vel;                 // NORMAL ×1 (sin cambios)
        if (fx.slow > 0) s *= 0.72;
        return s;
      }

      // ancho de la pala según la dificultad (NORMAL: 110 px exactos)
      function paddleW(expand) {
        var w = Math.round(PADDLE_W * DIFFS[diff].pad);
        return expand ? Math.round(w * PADDLE_GROW) : w;
      }

      function resetBalls() {
        balls = [{
          x: pad.x + pad.w / 2, y: pad.y - BALL_R - 1,
          vx: 0, vy: 0, stuck: true, trail: []
        }];
      }

      function syncStuck() {
        for (var i = 0; i < balls.length; i++) {
          var b = balls[i];
          if (!b.stuck) continue;
          b.x = pad.x + pad.w / 2;
          b.y = pad.y - BALL_R - 1;
          b.trail.length = 0;
        }
      }

      function launchBall(b) {
        var sp = targetSpeed();
        var a = rnd(-0.2, 0.2);            // casi vertical, nunca lateral
        b.vx = Math.sin(a) * sp;
        b.vy = -Math.cos(a) * sp;
        b.stuck = false;
        ctx.sfx('drop');
      }

      function updateHud() {
        elScore.textContent = score;
        elLevel.textContent = level;
        elLives.textContent = lives > 0 ? hearts(lives) : '—';
      }

      /* --------------------------------------------------------- puntuación */
      function addScore(n) {
        score += n;
        elScore.textContent = score;
      }

      // puntuación final con el multiplicador de la dificultad (×1 / ×1,5 / ×2)
      function finalScore() {
        return Math.max(0, Math.round(score * DIFFS[diff].mult));
      }

      function clearLevel() {
        addScore(400 * level);                       // bonus por pasar de nivel
        if (level >= MAX_LEVEL) { winGame(); return; }
        ctx.sfx('win');
        state = 'levelup';
        ovlLevel.innerHTML =
          '<span class="ovl-kicker">NIVEL ' + level + ' SUPERADO</span>' +
          '<h3 class="ovl-title small">BONUS +' + (400 * level) + '</h3>' +
          '<p class="ovl-sub">Puntos: <b>' + score + '</b> · Nivel siguiente: <b>' + (level + 1) + '</b></p>' +
          '<div class="row">' +
            '<button class="btn btn-primary" data-next>SIGUIENTE ▶</button>' +
            '<button class="btn btn-ghost" data-leave>SALIR</button>' +
          '</div>';
        ovlLevel.hidden = false;
      }

      function nextLevel() {
        level++;
        fx.expand = 0; fx.slow = 0; fx.laser = 0;
        comboN = 0; comboT = 0; laserCd = 0;
        caps = []; lasers = [];
        pad.w = paddleW(false);
        pad.x = clamp(pad.x, 0, VW - pad.w);
        buildLevel();
        resetBalls();
        updateHud();
        state = 'playing';
        ovlLevel.hidden = true;
        ctx.sfx('click');
      }

      // UNA sola puntuación por partida (bandera yaPuntuado)
      function terminar(ganar) {
        if (state === 'over') return;
        state = 'over';
        if (!yaPuntuado) {
          yaPuntuado = true;
          var res = ctx.submitScore(finalScore());
          elBest.textContent = res.best;
          ovlEnd.innerHTML =
            (ganar
              ? '<span class="ovl-kicker">MURO DERRIBADO</span><h3 class="ovl-title">¡VICTORIA!</h3>'
              : '<span class="ovl-kicker">SIN VIDAS</span><h3 class="ovl-title">GAME OVER</h3>') +
            '<div class="big">' + res.score + '</div>' +
            (res.isRecord
              ? '<p class="record">🏆 ¡NUEVO RÉCORD!</p>'
              : '<p>Récord: ' + res.best + '</p>') +
            '<p class="ovl-sub">Nivel ' + level + (ganar ? ' · ¡los 12 muros fuera!' : '') + '</p>' +
            (res.coins ? '<p class="coins">+' + res.coins + ' 🪙</p>' : '') +
            (res.achievements && res.achievements.length
              ? '<p class="ovl-ach">' + res.achievements.map(function (a) {
                  return a.icon + ' ' + a.title;
                }).join(' · ') + '</p>'
              : '') +
            '<div class="row">' +
              '<button class="btn btn-primary" data-retry>🔄 OTRA PARTIDA</button>' +
              '<button class="btn btn-ghost" data-leave>SALIR</button>' +
            '</div>';
        }
        ovlEnd.hidden = false;
        ctx.sfx(ganar ? 'win' : 'over');
      }

      function winGame() {
        addScore(3000);
        ctx.setFlag('breakout_beat');       // ANTES de submitScore
        terminar(true);
      }

      function gameOver() { terminar(false); }

      function loseLife() {
        lives--;
        updateHud();
        shake = 1;
        ctx.sfx('hit');
        burst(pad.x + pad.w / 2, VH - 8, 22, '#ff2d95', 260, 0);
        if (lives <= 0) { gameOver(); return; }
        caps = []; lasers = [];
        resetBalls();
      }

      /* ------------------------------------------------------- ladrillos */
      function damage(br, px, py) {
        var T = TYPES[br.type];
        br.flash = 0.15;

        if (br.type === 'acero') {                 // indestructible
          ctx.sfx('hit');
          burst(px, py, 5, '#cbd5e1', 130, 0);
          return;
        }

        br.hp--;
        if (br.hp > 0) {                           // solo se agrieta
          ctx.sfx('hit');
          burst(px, py, 5, T.color, 150, 280);
          return;
        }

        br.dead = true;
        addScore(T.pts);

        // combo: destrucciones encadenadas en < 0,7 s
        if (comboT > 0) comboN++; else comboN = 1;
        comboT = 0.7;

        var cx = br.x + BRICK_W / 2, cy = br.y + BRICK_H / 2;
        burst(cx, cy, 16, T.color, 250);
        burst(cx, cy, 6, '#ffffff', 150, 0);
        popup(cx, cy, '+' + T.pts, T.color, 18);
        if (comboN >= 3) popup(cx, cy - 18, 'COMBO ×' + comboN, '#a3e635', 21);
        ctx.sfx('hit');

        if (Math.random() < DIFFS[diff].cap) {
          caps.push({ x: cx, y: cy, type: pick(POWER_IDS), ph: rnd(0, 6.28) });
        }

        if (pendingBricks() === 0) clearLevel();
      }

      function hitBrick(b, br) {
        // eje de rebote = penetración mínima
        var ox = (BRICK_W / 2 + BALL_R) - Math.abs(b.x - (br.x + BRICK_W / 2));
        var oy = (BRICK_H / 2 + BALL_R) - Math.abs(b.y - (br.y + BRICK_H / 2));

        if (ox < oy) {
          var left = b.x < br.x + BRICK_W / 2;
          b.x += left ? -ox : ox;
          b.vx = left ? -Math.abs(b.vx) : Math.abs(b.vx);
        } else {
          var up = b.y < br.y + BRICK_H / 2;
          b.y += up ? -oy : oy;
          b.vy = up ? -Math.abs(b.vy) : Math.abs(b.vy);
        }
        sanitize(b);
        damage(br, b.x, b.y);
      }

      // evita rebotes casi horizontales (trampas de ángulo muerto)
      function sanitize(b) {
        var sp = targetSpeed();
        var min = sp * 0.32;
        if (Math.abs(b.vy) >= min) return;
        var sign = b.vy < 0 ? -1 : 1;
        b.vy = sign * min;
        var vx = Math.sqrt(Math.max(1, sp * sp - min * min));
        b.vx = b.vx < 0 ? -vx : vx;
      }

      /* --------------------------------------------------- potenciadores */
      function splitBalls() {
        var src = balls[0];
        if (!src) return;
        if (src.stuck) launchBall(src);
        if (balls.length >= MAX_BALLS) return;
        var sp = Math.sqrt(src.vx * src.vx + src.vy * src.vy) || targetSpeed();
        var base = Math.atan2(src.vy, src.vx);
        for (var i = -1; i <= 1; i += 2) {
          if (balls.length >= MAX_BALLS) break;
          var a = base + i * 0.42;
          balls.push({
            x: src.x, y: src.y,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            stuck: false, trail: []
          });
        }
        ctx.sfx('double');
        burst(src.x, src.y, 14, '#22d3ee', 220, 0);
      }

      function applyPower(type) {
        if (type === 'expandir')      fx.expand = 12;
        else if (type === 'multi')    splitBalls();
        else if (type === 'lento')    fx.slow = 8;
        else if (type === 'laser')    fx.laser = 8;
        else if (type === 'vida')     { if (lives < 9) lives++; updateHud(); }

        var P = POWERS[type];
        popup(pad.x + pad.w / 2, pad.y - 26, P.label, P.color, 20);
        ctx.sfx(type === 'multi' ? 'double' : 'coin');
        burst(pad.x + pad.w / 2, pad.y, 12, P.color, 180, 0);
      }

      function fireLaser() {
        if (fx.laser <= 0 || laserCd > 0) return;
        laserCd = LASER_CD;
        lasers.push({ x: pad.x + 7, y: pad.y - 6 });
        lasers.push({ x: pad.x + pad.w - 7, y: pad.y - 6 });
        ctx.sfx('click');
      }

      /* ---------------------------------------------------------- update */
      function movePaddle(dt) {
        var wantW = paddleW(fx.expand > 0);   // ancho según la dificultad
        if (wantW !== pad.w) {                      // al crecer/encoger, centrado
          var cx = pad.x + pad.w / 2;
          pad.w = wantW;
          pad.x = clamp(cx - wantW / 2, 0, VW - wantW);
        }
        if (keyL) pad.x -= PADDLE_SPEED * dt;
        if (keyR) pad.x += PADDLE_SPEED * dt;
        pad.x = clamp(pad.x, 0, VW - pad.w);
      }

      function updatePlay(dt) {
        var i, j;

        if (fx.expand > 0) fx.expand -= dt;
        if (fx.slow > 0)   fx.slow -= dt;
        if (fx.laser > 0)  fx.laser -= dt;
        if (laserCd > 0)   laserCd -= dt;
        if (comboT > 0) { comboT -= dt; if (comboT <= 0) comboN = 0; }

        movePaddle(dt);
        syncStuck();

        /* --- pelotas (con subpasos para que no atraviese ladrillos) --- */
        for (i = balls.length - 1; i >= 0; i--) {
          var b = balls[i];
          if (b.stuck) continue;

          var sp = targetSpeed();
          var len = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
          b.vx = b.vx / len * sp;
          b.vy = b.vy / len * sp;
          var ux = b.vx / sp, uy = b.vy / sp;

          var dist = sp * dt;
          var steps = Math.max(1, Math.ceil(dist / 5));
          var step = dist / steps;

          for (var s = 0; s < steps; s++) {
            b.x += ux * step;
            b.y += uy * step;

            /* paredes */
            if (b.x - BALL_R < 0)        { b.x = BALL_R;        b.vx = Math.abs(b.vx);  ux = Math.abs(ux); }
            else if (b.x + BALL_R > VW)  { b.x = VW - BALL_R;   b.vx = -Math.abs(b.vx); ux = -Math.abs(ux); }
            if (b.y - BALL_R < 0)        { b.y = BALL_R;        b.vy = Math.abs(b.vy);  uy = Math.abs(uy); }

            /* pala: el rebote depende del punto de golpe (±58°) */
            if (b.vy > 0 &&
                b.y + BALL_R >= pad.y && b.y - BALL_R <= pad.y + pad.h &&
                b.x + BALL_R >= pad.x && b.x - BALL_R <= pad.x + pad.w) {
              b.y = pad.y - BALL_R;
              var off = clamp((b.x - (pad.x + pad.w / 2)) / (pad.w / 2), -1, 1);
              var ang = off * PADDLE_MAX_ANGLE;
              b.vx = Math.sin(ang) * sp;
              b.vy = -Math.cos(ang) * sp;
              ux = Math.sin(ang); uy = -Math.cos(ang);
              burst(b.x, pad.y, 6, '#a3e635', 130, 0);
              ctx.sfx('hit');
            }

            /* ladrillos */
            for (j = 0; j < bricks.length; j++) {
              var br = bricks[j];
              if (br.dead) continue;
              if (b.x + BALL_R < br.x || b.x - BALL_R > br.x + BRICK_W ||
                  b.y + BALL_R < br.y || b.y - BALL_R > br.y + BRICK_H) continue;
              hitBrick(b, br);
              ux = b.vx / sp; uy = b.vy / sp;
              if (state !== 'playing') return;      // nivel superado / fin
              break;
            }

            if (b.y - BALL_R > VH) { b.dead = true; break; }
          }

          if (b.dead) continue;
          b.trail.push({ x: b.x, y: b.y });
          if (b.trail.length > 9) b.trail.shift();
        }

        for (i = balls.length - 1; i >= 0; i--) if (balls[i].dead) balls.splice(i, 1);
        if (!balls.length) { loseLife(); return; }

        /* --- cápsulas --- */
        for (i = caps.length - 1; i >= 0; i--) {
          var cp = caps[i];
          cp.y += CAP_SPEED * dt;
          if (cp.y + 9 >= pad.y && cp.y - 9 <= pad.y + pad.h &&
              cp.x + 18 >= pad.x && cp.x - 18 <= pad.x + pad.w) {
            caps.splice(i, 1);
            applyPower(cp.type);
          } else if (cp.y - 12 > VH) {
            caps.splice(i, 1);
          }
        }

        /* --- láseres --- */
        for (i = lasers.length - 1; i >= 0; i--) {
          var L = lasers[i];
          L.y -= LASER_SPEED * dt;
          var hit = null;
          for (j = 0; j < bricks.length; j++) {
            var br2 = bricks[j];
            if (br2.dead) continue;
            if (L.x >= br2.x && L.x <= br2.x + BRICK_W &&
                L.y <= br2.y + BRICK_H && L.y >= br2.y - 6) { hit = br2; break; }
          }
          if (hit) {
            lasers.splice(i, 1);
            damage(hit, L.x, hit.y + BRICK_H / 2);
            if (state !== 'playing') return;
          } else if (L.y < -12) {
            lasers.splice(i, 1);
          }
        }

        bricks = bricks.filter(function (b2) { return !b2.dead; });
      }

      function update(dt) {
        clock += dt;
        if (shake > 0) shake = Math.max(0, shake - dt * 2.8);

        /* partículas y textos flotantes (también bajo los overlays) */
        for (var i = parts.length - 1; i >= 0; i--) {
          var p = parts[i];
          p.life -= dt;
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          p.vy += p.g * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.g > 0 && p.y > VH) { parts.splice(i, 1); }
        }
        for (i = pops.length - 1; i >= 0; i--) {
          var q = pops[i];
          q.life -= dt;
          q.y += q.vy * dt;
          q.vy += 96 * dt;
          if (q.life <= 0) pops.splice(i, 1);
        }

        if (state === 'playing') updatePlay(dt);
        else if (state === 'ready') { movePaddle(dt); syncStuck(); }
      }

      /* -------------------------------------------------------------- draw */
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

      function drawBg() {
        var g = c2.createLinearGradient(0, 0, 0, VH);
        g.addColorStop(0, '#0a0d20');
        g.addColorStop(1, '#04050c');
        c2.fillStyle = g;
        c2.fillRect(0, 0, VW, VH);

        // rejilla horizontal que baja despacio (aire arcade)
        c2.strokeStyle = 'rgba(163,230,53,.06)';
        c2.lineWidth = 1;
        var off = (clock * 16) % 36;
        for (var y = -36 + off; y < VH; y += 36) {
          c2.beginPath(); c2.moveTo(0, y); c2.lineTo(VW, y); c2.stroke();
        }

        // línea de peligro
        c2.strokeStyle = 'rgba(255,45,149,.5)';
        c2.lineWidth = 2;
        c2.beginPath(); c2.moveTo(0, VH - 3); c2.lineTo(VW, VH - 3); c2.stroke();
      }

      function drawBrick(b) {
        var T = TYPES[b.type];
        var x = b.x + 1.5, y = b.y + 1.5, w = BRICK_W - 3, h = BRICK_H - 3;
        c2.save();

        if (b.type === 'acero') {
          var gs = c2.createLinearGradient(0, y, 0, y + h);
          gs.addColorStop(0, '#e2e8f0');
          gs.addColorStop(0.5, '#94a3b8');
          gs.addColorStop(1, '#64748b');
          c2.fillStyle = gs;
          rr(x, y, w, h, 4); c2.fill();
          c2.strokeStyle = 'rgba(15,23,42,.55)';
          c2.lineWidth = 1;
          c2.stroke();
          c2.fillStyle = '#475569';
          c2.beginPath(); c2.arc(x + 7, y + h / 2, 2.2, 0, 6.283); c2.fill();
          c2.beginPath(); c2.arc(x + w - 7, y + h / 2, 2.2, 0, 6.283); c2.fill();
        } else {
          var g = c2.createLinearGradient(0, y, 0, y + h);
          g.addColorStop(0, T.color);
          g.addColorStop(1, T.dark);
          c2.fillStyle = g;
          rr(x, y, w, h, 4); c2.fill();

          // remate superior brillante
          c2.fillStyle = 'rgba(255,255,255,.32)';
          c2.fillRect(x + 3, y + 2, w - 6, 2.5);

          // grietas: cuanto menos vida, más rotas
          if (b.hp < b.maxHp) {
            c2.strokeStyle = 'rgba(4,5,12,.55)';
            c2.lineWidth = 1.4;
            c2.beginPath();
            c2.moveTo(x + w * 0.35, y);
            c2.lineTo(x + w * 0.48, y + h * 0.6);
            c2.lineTo(x + w * 0.3, y + h);
            if (b.hp <= 1 && b.maxHp > 1) {
              c2.moveTo(x + w * 0.7, y);
              c2.lineTo(x + w * 0.6, y + h * 0.55);
              c2.lineTo(x + w * 0.78, y + h);
            }
            c2.stroke();
          }
        }

        if (b.flash > 0) {                       // destello al impactar
          c2.globalAlpha = clamp(b.flash / 0.15, 0, 1);
          c2.fillStyle = '#ffffff';
          rr(x, y, w, h, 4); c2.fill();
        }
        c2.restore();
      }

      function drawCapsule(cp) {
        var P = POWERS[cp.type];
        var blink = 0.55 + 0.45 * Math.sin(clock * 9 + cp.ph);   // parpadeo
        c2.save();
        c2.globalAlpha = blink;
        c2.shadowColor = P.color;
        c2.shadowBlur = 16;
        c2.fillStyle = 'rgba(5,7,18,.94)';
        rr(cp.x - 24, cp.y - 9, 48, 18, 9); c2.fill();
        c2.shadowBlur = 0;
        c2.strokeStyle = P.color;
        c2.lineWidth = 2;
        c2.stroke();
        c2.fillStyle = P.color;
        c2.font = "800 12px 'Rajdhani',sans-serif";
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.fillText(P.glyph, cp.x, cp.y + 1);
        c2.restore();
      }

      function drawPad() {
        c2.save();
        c2.shadowColor = '#a3e635';
        c2.shadowBlur = 18;
        var g = c2.createLinearGradient(0, pad.y, 0, pad.y + pad.h);
        g.addColorStop(0, '#d9f99d');
        g.addColorStop(1, '#65a30d');
        c2.fillStyle = g;
        rr(pad.x, pad.y, pad.w, pad.h, 7);
        c2.fill();
        c2.shadowBlur = 0;
        c2.fillStyle = 'rgba(255,255,255,.5)';
        rr(pad.x + 5, pad.y + 2, pad.w - 10, 2.5, 1.5);
        c2.fill();

        if (fx.laser > 0) {                     // emisores del láser
          c2.fillStyle = '#ff2d95';
          rr(pad.x + 2, pad.y - 4, 10, 8, 3); c2.fill();
          rr(pad.x + pad.w - 12, pad.y - 4, 10, 8, 3); c2.fill();
        }
        c2.restore();
      }

      function drawBalls() {
        for (var i = 0; i < balls.length; i++) {
          var b = balls[i];
          // estela
          for (var t = 0; t < b.trail.length; t++) {
            var p = b.trail[t];
            c2.globalAlpha = ((t + 1) / (b.trail.length + 1)) * 0.4;
            c2.fillStyle = '#a3e635';
            c2.beginPath();
            c2.arc(p.x, p.y, BALL_R * (0.35 + 0.6 * (t + 1) / (b.trail.length + 1)), 0, 6.283);
            c2.fill();
          }
          c2.globalAlpha = 1;
          c2.save();
          c2.shadowColor = '#a3e635';
          c2.shadowBlur = 20;
          c2.fillStyle = '#f7fee7';
          c2.beginPath();
          c2.arc(b.x, b.y, BALL_R, 0, 6.283);
          c2.fill();
          c2.restore();
        }
      }

      function drawParticles() {
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i];
          c2.globalAlpha = clamp(p.life / p.max, 0, 1);
          c2.fillStyle = p.c;
          c2.beginPath();
          c2.arc(p.x, p.y, p.r * (0.4 + 0.6 * p.life / p.max), 0, 6.283);
          c2.fill();
        }
        c2.globalAlpha = 1;
      }

      function drawPops() {
        for (var i = 0; i < pops.length; i++) {
          var q = pops[i];
          c2.globalAlpha = clamp(q.life / 0.95, 0, 1);
          c2.fillStyle = q.c;
          c2.font = "800 " + q.size + "px 'Orbitron',sans-serif";
          c2.textAlign = 'center';
          c2.textBaseline = 'middle';
          c2.fillText(q.text, q.x, q.y);
        }
        c2.globalAlpha = 1;
      }

      function drawTag(text, k, color, y) {
        var w = 138;
        c2.save();
        c2.fillStyle = 'rgba(4,5,12,.72)';
        rr(8, y, w, 16, 8); c2.fill();
        c2.globalAlpha = 0.75;
        c2.fillStyle = color;
        rr(8, y, Math.max(8, w * clamp(k, 0, 1)), 16, 8); c2.fill();
        c2.globalAlpha = 1;
        c2.fillStyle = '#ffffff';
        c2.font = "800 10px 'Rajdhani',sans-serif";
        c2.textAlign = 'left';
        c2.textBaseline = 'middle';
        c2.fillText(text, 15, y + 8.5);
        c2.restore();
      }

      function drawTags() {
        var y = VH - 34;
        if (fx.expand > 0) { drawTag('PALA ×1.6', fx.expand / 12, '#a3e635', y); y -= 21; }
        if (fx.slow > 0)   { drawTag('PELOTA LENTA', fx.slow / 8, '#60a5fa', y); y -= 21; }
        if (fx.laser > 0)  { drawTag('LÁSER', fx.laser / 8, '#facc15', y); }
      }

      function drawVignette() {
        var v = c2.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VH * 0.95);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,.45)');
        c2.fillStyle = v;
        c2.fillRect(0, 0, VW, VH);
      }

      function draw() {
        c2.setTransform(1, 0, 0, 1, 0, 0);
        c2.fillStyle = '#04050c';
        c2.fillRect(0, 0, canvas.width, canvas.height);

        c2.setTransform(scale, 0, 0, scale, offX, offY);
        c2.save();
        c2.beginPath(); c2.rect(0, 0, VW, VH); c2.clip();

        if (shake > 0) {                       // sacudida al perder vida
          c2.translate(rnd(-1, 1) * shake * 11, rnd(-1, 1) * shake * 11);
        }

        drawBg();
        for (var i = 0; i < bricks.length; i++) {
          if (bricks[i].dead) continue;          // recién destruido (aún sin filtrar)
          drawBrick(bricks[i]);
        }
        for (i = 0; i < caps.length; i++) drawCapsule(caps[i]);

        c2.save();                              // láseres
        c2.strokeStyle = '#ff2d95';
        c2.lineWidth = 3;
        c2.shadowColor = '#ff2d95';
        c2.shadowBlur = 12;
        for (i = 0; i < lasers.length; i++) {
          c2.beginPath();
          c2.moveTo(lasers[i].x, lasers[i].y);
          c2.lineTo(lasers[i].x, lasers[i].y + 18);
          c2.stroke();
        }
        c2.restore();

        drawPad();
        drawBalls();
        drawParticles();
        drawPops();
        drawTags();
        drawVignette();

        c2.restore();
      }

      /* ------------------------------------------------------------ input */
      function primaryAction() {
        if (state !== 'playing') return;
        for (var i = 0; i < balls.length; i++) {
          if (balls[i].stuck) { launchBall(balls[i]); return; }
        }
        fireLaser();                            // con la pelota en marcha, dispara
      }

      function startGame() {
        score = 0; level = 1; lives = 3;
        yaPuntuado = false;
        fx.expand = 0; fx.slow = 0; fx.laser = 0;
        comboN = 0; comboT = 0; laserCd = 0; shake = 0;
        caps = []; lasers = [];
        pad.w = paddleW(false);
        pad.x = clamp(pad.x, 0, VW - pad.w);
        buildLevel();
        resetBalls();
        updateHud();
        state = 'playing';
        ovlReady.hidden = true;
        ovlPause.hidden = true;
        ovlLevel.hidden = true;
        ovlEnd.hidden = true;
        ctx.sfx('click');
      }

      function togglePause() {
        if (state === 'playing') {
          state = 'paused';
          ovlPause.hidden = false;
          ctx.sfx('click');
        } else if (state === 'paused') {
          state = 'playing';
          ovlPause.hidden = true;
          last = 0;                             // sin salto de tiempo al volver
          ctx.sfx('click');
        }
      }

      function onKey(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
          keyL = true; e.preventDefault();
        } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
          keyR = true; e.preventDefault();
        } else if (k === ' ') {
          if (!e.repeat) primaryAction();
          e.preventDefault();
        } else if (k === 'p' || k === 'P') {
          togglePause();
        } else if (k === 'Enter') {
          if (state === 'ready') startGame();
        }
      }

      function onKeyUp(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') keyL = false;
        if (k === 'ArrowRight' || k === 'd' || k === 'D') keyR = false;
      }

      function onPointerMove(e) {
        if (state !== 'playing' && state !== 'ready') return;
        if (typeof e.clientX !== 'number') return;
        pad.x = clamp(logicalX(e) - pad.w / 2, 0, VW - pad.w);
      }

      function onPointerDown(e) {
        if (e.cancelable && e.preventDefault) e.preventDefault();
        onPointerMove(e);                       // la pala salta al punto tocado
        primaryAction();
      }

      /* ------------------------------------------------------------- loop */
      var raf = 0, last = 0;

      function loop(ts) {
        raf = requestAnimationFrame(loop);
        if (!last) last = ts;
        var dt = Math.min((ts - last) / 1000, 0.033);
        last = ts;
        if (state !== 'paused') update(dt);     // pausa: frame congelado
        draw();
      }

      /* ----------------------------------------------------------- eventos */
      var onWindowKey   = function (e) { onKey(e); };
      var onWindowKeyUp = function (e) { onKeyUp(e); };
      var onDocBlur     = function () { if (state === 'playing') togglePause(); };

      window.addEventListener('keydown', onWindowKey, { passive: false });
      window.addEventListener('keyup', onWindowKeyUp);
      window.addEventListener('blur', onDocBlur);
      window.addEventListener('resize', resize);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);

      root.querySelector('[data-start]').addEventListener('click', function (e) {
        e.stopPropagation(); startGame();
      });

      /* dificultad en la pantalla de inicio (delegación) */
      ovlReady.addEventListener('click', function (e) {
        var b = e.target.closest('[data-diff]');
        if (!b) return;
        var d = b.getAttribute('data-diff');
        if (!DIFFS[d]) return;
        diff = d;
        for (var k in DIFFS) {
          if (!Object.prototype.hasOwnProperty.call(DIFFS, k)) continue;
          var el = ovlReady.querySelector('[data-diff="' + k + '"]');
          if (el) el.classList.toggle('on', k === d);
        }
        // la pala se adapta al ancho de la dificultad elegida
        pad.w = paddleW(false);
        pad.x = clamp(pad.x, 0, VW - pad.w);
        syncStuck();
        ctx.sfx('click');
      });
      root.querySelector('[data-pause]').addEventListener('click', function (e) {
        e.stopPropagation(); togglePause();
      });
      ovlPause.addEventListener('click', function (e) {
        if (e.target.closest('[data-resume]')) { e.stopPropagation(); togglePause(); }
        if (e.target.closest('[data-leave]'))  { e.stopPropagation(); ctx.close(); }
      });
      ovlLevel.addEventListener('click', function (e) {
        if (e.target.closest('[data-next]'))  { e.stopPropagation(); nextLevel(); }
        if (e.target.closest('[data-leave]')) { e.stopPropagation(); ctx.close(); }
      });
      ovlEnd.addEventListener('click', function (e) {
        if (e.target.closest('[data-retry]')) { e.stopPropagation(); startGame(); }
        if (e.target.closest('[data-leave]')) { e.stopPropagation(); ctx.close(); }
      });

      var ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(function () { resize(); });
        ro.observe(stage);
      }

      /* --------------------------------------------------------- arranque */
      buildLevel();
      resetBalls();
      updateHud();
      elBest.textContent = ctx.best;
      ovlReady.hidden = false;                 // estado inicial explícito
      ovlPause.hidden = true;
      ovlLevel.hidden = true;
      ovlEnd.hidden = true;
      resize();
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          cancelAnimationFrame(raf);
          window.removeEventListener('keydown', onWindowKey);
          window.removeEventListener('keyup', onWindowKeyUp);
          window.removeEventListener('blur', onDocBlur);
          window.removeEventListener('resize', resize);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          if (ro) ro.disconnect();
          // si se cerró a media partida, se puntúa lo conseguido (una sola vez)
          if (!yaPuntuado && score > 0) {
            yaPuntuado = true;
            ctx.submitScore(finalScore());
          }
        }
      };
    }
  });

})();
