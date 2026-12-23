/* ==========================================================================
   NEON RUNNER · endless runner
   --------------------------------------------------------------------------
   Diseñado como un producto real, no como un demo:
     · estados: listo → jugando → muriendo → muerto (+ pausa)
     · entrada con coyote time, buffer de salto y salto variable
     · curva de dificultad justa (reacción garantizada + pausas tras riesgos)
     · cámara, sacudida, hit-stop, partículas y textos flotantes
     · parallax en 4 capas con ciudad pre-renderizada
     · lienzo lógico adaptable: se ve igual de bien en PC y en móvil
   ========================================================================== */

(function () {
  'use strict';

  /* ---------------------------------------------------- ajustes de diseño */
  var VH = 540;                       // altura lógica fija
  var GROUND = VH - 92;               // 448 · línea del suelo
  var PX = 150;                       // posición fija del jugador (izquierda)

  var PW = 34, PH = 52;
  var GRAVITY = 2600;
  var JUMP_V = -900;                  // altura teórica ≈ 156 px
  var JUMP2_V = -810;
  var CUT = 0.45;                     // al soltar el salto, corta la subida
  var COYOTE = 0.11;                  // ms extra para saltar al salir del borde
  var BUFFER = 0.14;                  // salto pulsado antes de aterrizar

  var BASE_SPEED = 340, MAX_SPEED = 960, RAMP = 0.03;
  var START_GRACE = 1.1;              // s sin obstáculos al arrancar
  var M_PER_PX = 0.1;                 // metros = píxeles / 10

  /* ------------------------------------------------------- dificultades */
  // NORMAL = curva original exacta. ramp acelera la dificultad, react es el
  // suelo de tiempo de reacción, spawn acorta el hueco entre obstáculos y
  // pit/drone/stack son las pausas extra para que nada sea imposible.
  var DIFFS = {
    normal: { label: 'NORMAL',  ramp: 1,    react: 0.98, spawn: 1,    pit: 1.55, drone: 1.40, stack: 1.30, mult: 1 },
    hard:   { label: 'DIFÍCIL', ramp: 1.35, react: 0.88, spawn: 0.82, pit: 1.38, drone: 1.28, stack: 1.20, mult: 1.5 },
    brutal: { label: 'BRUTAL',  ramp: 1.75, react: 0.80, spawn: 0.70, pit: 1.26, drone: 1.18, stack: 1.12, mult: 2 }
  };
  var DIFF_KEYS = ['normal', 'hard', 'brutal'];

  /* --------------------------------------------------------------- utils */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  GameRegistry.register({
    id: 'runner',
    title: 'Neon Runner',
    emoji: '🏃',
    category: 'Acción',
    difficulty: 'Media',
    rating: 4.8,
    description: 'Corre, salta y esquiva. Doble salto, coyote time y una dificultad que crece sin traicionar.',
    color: '#22d3ee',
    tags: ['runner', 'infinito', 'reflejos', 'neón', 'correr'],
    controls: 'ESPACIO · ↑ · W · CLIC · TOCA para saltar (dos veces = doble salto) · P pausa · R reinicia',

    mount: function (root, ctx) {
      /* ------------------------------------------------------------ DOM */
      root.innerHTML =
        '<div class="game">' +
          '<div class="hud">' +
            '<div class="hud-box"><span>Puntos</span><b data-s="score">0</b></div>' +
            '<div class="hud-box"><span>Récord</span><b data-s="best">' + ctx.best + '</b></div>' +
            '<div class="hud-box"><span>Distancia</span><b data-s="dist">0 m</b></div>' +
            '<div class="hud-box"><span>Monedas</span><b data-s="coins">0</b></div>' +
            '<div class="hud-box"><span>Velocidad</span><b data-s="spd">x1.0</b></div>' +
            '<div class="hud-box"><span>Modo</span><b data-s="diff">NORMAL</b></div>' +
            '<button class="icon-btn" data-pause title="Pausa (P)" aria-label="Pausa">⏸</button>' +
          '</div>' +
          '<div class="stage stage--runner">' +
            '<canvas></canvas>' +
            '<div class="ovl ovl-ready" data-ovl="ready">' +
              '<span class="ovl-kicker">ENDLESS RUNNER</span>' +
              '<h3 class="ovl-title">NEON<span>RUNNER</span></h3>' +
              '<p>Corre lo más lejos que puedas. Salta dos veces para <b>doble salto</b>.</p>' +
              '<p class="ovl-keys">ESPACIO · ↑ · W · CLIC · TOCA</p>' +
              '<div class="diff-row" role="group" aria-label="Dificultad">' +
                '<button type="button" class="diff-btn on" data-diff="normal">NORMAL<small>curva clásica · ×1</small></button>' +
                '<button type="button" class="diff-btn" data-diff="hard">DIFÍCIL<small>rápido · ×1,5</small></button>' +
                '<button type="button" class="diff-btn" data-diff="brutal">BRUTAL<small>brutal · ×2</small></button>' +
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
            '<div class="ovl" data-ovl="dead" hidden></div>' +
          '</div>' +
          '<p class="hint">Toca la pantalla o pulsa <b>ESPACIO</b> para saltar · <b>P</b> pausa · <b>R</b> reinicia</p>' +
        '</div>';

      var stage    = root.querySelector('.stage--runner');
      var canvas   = root.querySelector('canvas');
      var c2       = canvas.getContext('2d');
      var ovlReady = root.querySelector('[data-ovl="ready"]');
      var ovlPause = root.querySelector('[data-ovl="pause"]');
      var ovlDead  = root.querySelector('[data-ovl="dead"]');
      var elScore  = root.querySelector('[data-s="score"]');
      var elBest   = root.querySelector('[data-s="best"]');
      var elDist   = root.querySelector('[data-s="dist"]');
      var elCoins  = root.querySelector('[data-s="coins"]');
      var elSpd    = root.querySelector('[data-s="spd"]');
      var elDiff   = root.querySelector('[data-s="diff"]');

      /* --------------------------------------------------- lienzo lógico */
      var VW = 960, scale = 1, offX = 0, offY = 0;

      function resize() {
        var r = stage.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

        var newVW = Math.max(560, Math.round(VH * (r.width / r.height)));
        if (newVW !== VW) {
          var dx = newVW - VW;
          for (var i = 0; i < obstacles.length; i++) obstacles[i].x += dx;
          for (var j = 0; j < coins.length; j++) coins[j].x += dx;
          VW = newVW;
        }
        scale = Math.min(r.width / VW, r.height / VH) * dpr;
        offX = (w - VW * scale) / 2;
        offY = (h - VH * scale) / 2;
      }

      /* ------------------------------------------------------- capa ciudad */
      var CITY = [], CITY_SPAN = 1800, cityCanvas = null;
      (function buildCity() {
        var x = 0;
        while (x < CITY_SPAN) {
          var w = Math.round(rnd(38, 92));
          var h = Math.round(rnd(48, 168));
          CITY.push({ x: x, w: w, h: h, lit: Math.random() > 0.35, seed: Math.random() });
          x += w + Math.round(rnd(5, 22));
        }
        CITY_SPAN = x + 80;

        cityCanvas = document.createElement('canvas');
        cityCanvas.width = CITY_SPAN;
        cityCanvas.height = 220;
        var g = cityCanvas.getContext('2d');
        for (var i = 0; i < CITY.length; i++) {
          var b = CITY[i], top = 220 - b.h;
          g.fillStyle = '#0b0a22';
          g.fillRect(b.x, top, b.w, b.h);
          g.strokeStyle = 'rgba(168,85,247,.55)';
          g.lineWidth = 1.5;
          g.strokeRect(b.x + .75, top + .75, b.w - 1.5, b.h - 1.5);
          if (b.lit) {
            for (var wy = top + 10; wy < 212; wy += 16) {
              for (var wx = b.x + 7; wx < b.x + b.w - 9; wx += 14) {
                if (Math.random() > 0.55) {
                  g.fillStyle = Math.random() > 0.5 ? 'rgba(34,211,238,.75)' : 'rgba(250,204,21,.6)';
                  g.fillRect(wx, wy, 5, 7);
                }
              }
            }
          }
        }
      })();

      /* ------------------------------------------------------------ estado */
      var state = 'ready';           // ready | playing | dying | dead | paused
      var diff = 'normal';           // dificultad elegida (se conserva al reiniciar)
      var df = DIFFS.normal;
      var prevState = 'ready';
      var player, obstacles, coins, pops, parts;
      var speed, scroll, distance, coinScore, coinCount, spawnTimer, coinTimer;
      var grace, hitstop, deathT, shake, runPhase, jumps, onGround, jumpHeld;
      var coyote, buffer, milestone, banner, elapsed, partIdx;

      var PARTS = 340;
      function newParts() {
        var a = [];
        for (var i = 0; i < PARTS; i++) {
          a.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, r: 2, c: '#fff', g: 0 });
        }
        return a;
      }

      function reset() {
        df = DIFFS[diff];
        player = { x: PX, y: GROUND - PH, vy: 0, sx: 1, sy: 1, rot: 0, tumble: 0 };
        obstacles = [];
        coins = [];
        pops = [];
        parts = newParts();
        partIdx = 0;
        speed = BASE_SPEED;
        scroll = 0;
        distance = 0;
        coinScore = 0;
        coinCount = 0;
        spawnTimer = 0;
        coinTimer = 900;
        grace = 0;
        hitstop = 0;
        deathT = 0;
        shake = 0;
        runPhase = 0;
        jumps = 0;
        onGround = true;
        jumpHeld = false;
        coyote = 0;
        buffer = 0;
        milestone = {};
        banner = null;
        elapsed = 0;

        state = 'ready';
        ovlReady.hidden = false;
        ovlPause.hidden = true;
        ovlDead.hidden = true;
        elScore.textContent = '0';
        elDist.textContent = '0 m';
        elCoins.textContent = '0';
        elSpd.textContent = 'x1.0';
        elDiff.textContent = df.label;
        elBest.textContent = ctx.best;
      }

      function startRun() {
        reset();
        state = 'playing';
        grace = START_GRACE;
        ovlReady.hidden = true;
        ctx.sfx('click');
      }

      /* -------------------------------------------------------- dificultad */
      function difficulty() { return clamp(distance * df.ramp / 16000, 0, 1); }

      function reactionTime() { return lerp(1.55, df.react, difficulty()); }

      function pickType() {
        var d = difficulty();
        var pool = ['box', 'box', 'spike'];
        if (d > 0.06) pool.push('tall');
        if (d > 0.22) pool.push('pit');
        if (d > 0.38) pool.push('stack');
        if (d > 0.48) pool.push('drone');
        return pick(pool);
      }

      /* Genera un obstáculo y la distancia hasta el siguiente, garantizando
         tiempo de reacción y una pausa extra tras los tipos peligrosos. */
      function spawnObstacle() {
        var type = pickType();
        var o = { type: type, x: VW + 40, w: 0, h: 0, y: 0, phase: Math.random() * 6.28 };

        if (type === 'pit')      o.w = Math.round(clamp(96 + difficulty() * 62 + speed * 0.02, 96, 170));
        else if (type === 'spike'){ o.w = 36; o.h = 48; }
        else if (type === 'tall') { o.w = Math.round(rnd(38, 48)); o.h = Math.round(rnd(82, 102)); }
        else if (type === 'stack'){ o.w = Math.round(rnd(42, 54)); o.h = Math.round(rnd(120, 138)); }
        else if (type === 'drone'){ o.w = Math.round(rnd(64, 84)); o.h = 46; o.y = GROUND - 116; }
        else                      { o.w = Math.round(rnd(30, 48)); o.h = Math.round(rnd(40, 58)); }

        if (type !== 'drone' && type !== 'pit') o.y = GROUND - o.h;
        obstacles.push(o);

        // distancia al siguiente
        var gap = speed * reactionTime() * rnd(0.86, 1.34) * df.spawn;
        if (type === 'pit')   gap *= df.pit;
        if (type === 'drone') gap *= df.drone;
        if (type === 'stack') gap *= df.stack;
        spawnTimer = Math.max(420, gap);
      }

      function spawnCoins() {
        var hard = difficulty() > 0.15;
        var n = Math.round(rnd(3, hard ? 6 : 5));
        var arc = Math.random() < 0.55;
        var baseY = GROUND - (arc ? rnd(70, 150) : rnd(46, 92));
        var x0 = VW + 50;
        for (var i = 0; i < n; i++) {
          var lift = arc ? Math.sin((i / (n - 1 || 1)) * Math.PI) * 42 : 0;
          coins.push({
            x: x0 + i * 42,
            y: baseY - lift,
            ph: Math.random() * 6.28,
            gem: false,
            dead: false
          });
        }
        // gema rara: 100 puntos
        if (Math.random() < 0.16) {
          coins.push({ x: x0 + n * 42 + 30, y: GROUND - rnd(90, 165), ph: 0, gem: true, dead: false });
        }
      }

      /* --------------------------------------------------------- partículas */
      function puff(x, y, vx, vy, life, r, color, g) {
        var p = parts[partIdx];
        partIdx = (partIdx + 1) % PARTS;
        p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
        p.life = life; p.max = life; p.r = r; p.c = color; p.g = g;
      }

      function burst(x, y, n, color, power) {
        for (var i = 0; i < n; i++) {
          var a = Math.random() * Math.PI * 2;
          var s = rnd(power * 0.35, power);
          puff(x, y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.25, 0.6), rnd(2, 5), color, 320);
        }
      }

      function popup(x, y, text, color) {
        pops.push({ x: x, y: y, vy: -46, life: 0.85, text: text, color: color });
      }

      /* ------------------------------------------------------------- input */
      function pressJump() {
        if (state === 'ready') { startRun(); return; }
        if (state === 'dead')  { startRun(); return; }
        if (state !== 'playing') return;
        buffer = BUFFER;
        jumpHeld = true;
        tryJump();
      }

      function releaseJump() {
        jumpHeld = false;
        if (state === 'playing' && player.vy < 0) player.vy *= CUT;
      }

      function tryJump() {
        if (buffer <= 0) return;
        if (onGround || coyote > 0) {
          player.vy = JUMP_V;
          onGround = false; coyote = 0; buffer = 0;
          player.sy = 1.28; player.sx = 0.8;
          ctx.sfx('jump');
          for (var i = 0; i < 7; i++) {
            puff(player.x + rnd(4, PW - 4), GROUND, rnd(-70, 70), rnd(-60, -10), rnd(0.2, 0.4), rnd(2, 4), '#22d3ee', 260);
          }
        } else if (jumps === 1) {
          player.vy = JUMP2_V;
          jumps = 2; buffer = 0;
          player.sy = 1.24; player.sx = 0.84;
          ctx.sfx('double');
          burst(player.x + PW / 2, player.y + PH, 10, '#a855f7', 150);
        }
      }

      function togglePause() {
        if (state === 'playing') {
          prevState = state; state = 'paused';
          ovlPause.hidden = false;
          ctx.sfx('click');
        } else if (state === 'paused') {
          state = prevState;
          ovlPause.hidden = true;
          last = 0;
          ctx.sfx('click');
        }
      }

      function onKey(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
          if (!e.repeat) pressJump();
          e.preventDefault();
        } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
          releaseJump();
        } else if (k === 'p' || k === 'P') {
          togglePause();
        } else if (k === 'r' || k === 'R') {
          startRun();
        } else if (k === 'Enter') {
          if (state === 'ready' || state === 'dead') startRun();
        }
      }

      function onKeyUp(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') releaseJump();
      }

      function onPointerDown(e) {
        pressJump();
        if (e.cancelable) e.preventDefault();
      }
      function onPointerUp() { releaseJump(); }

      /* ------------------------------------------------------------ update */
      function die() {
        if (state !== 'playing') return;
        state = 'dying';
        hitstop = 0.13;
        deathT = 0;
        shake = 1;
        jumpHeld = false;
        player.tumble = 0;
        player.vy = -420;
        player.rot = 0;
        ctx.sfx('hit');
        burst(player.x + PW / 2, player.y + PH / 2, 26, '#ff2d95', 320);
        burst(player.x + PW / 2, player.y + PH / 2, 14, '#22d3ee', 220);
      }

      function update(dt) {
        var i, o;

        // fondo: siempre se mueve (más lento en "listo")
        var bgSpeed = state === 'playing' ? speed : (state === 'ready' ? 130 : speed * 0.25);
        scroll += bgSpeed * dt;
        runPhase += dt * (state === 'playing' ? 15 * (speed / BASE_SPEED) : 6);

        if (hitstop > 0) { hitstop -= dt; return; }

        if (state === 'dying') {
          deathT += dt;
          player.vy += GRAVITY * dt;
          player.y += player.vy * dt;
          player.rot += dt * 9;
          if (player.y + PH > GROUND) { player.y = GROUND - PH; player.vy *= -0.32; }
          updateParticles(dt);
          updatePops(dt);
          if (deathT > 0.72) showDead();
          return;
        }

        if (state !== 'playing') {
          // listo: el corredor respira en el sitio
          player.y = GROUND - PH + Math.sin(runPhase * 0.55) * 3;
          updateParticles(dt);
          updatePops(dt);
          return;
        }

        elapsed += dt;
        if (grace > 0) grace -= dt;

        /* --- velocidad y distancia --- */
        speed = Math.min(MAX_SPEED, BASE_SPEED + distance * RAMP * df.ramp);
        distance += speed * dt;
        scroll += speed * dt;

        var meters = Math.floor(distance * M_PER_PX);
        if (meters >= 500 && !milestone.m500) { milestone.m500 = true; ctx.setFlag('runner_500m'); }
        [100, 250, 500, 1000, 2000].forEach(function (m) {
          if (meters >= m && !milestone['m' + m]) {
            milestone['m' + m] = true;
            if (m !== 500) banner = { text: m + ' m', t: 1.4 };
            else banner = { text: '500 m · ¡Maratón!', t: 1.6 };
          }
        });

        /* --- cooldowns de entrada --- */
        if (buffer > 0) buffer -= dt;
        if (coyote > 0) coyote -= dt;
        tryJump();

        /* --- física del jugador --- */
        var wasGround = onGround;
        player.vy += GRAVITY * dt;
        player.y += player.vy * dt;

        var feet = player.y + PH;
        var inPit = isOverPit();
        if (!inPit && feet >= GROUND) {
          player.y = GROUND - PH;
          if (player.vy > 0) player.vy = 0;
          onGround = true;
          if (!wasGround) {          // aterrizaje: aplastamiento + polvo
            player.sy = 0.72; player.sx = 1.3;
            shake = Math.min(shake + 0.16, 0.5);
            ctx.sfx('click');
            for (var d = 0; d < 9; d++) {
              puff(player.x + rnd(0, PW), GROUND, rnd(-160, -20), rnd(-90, -10), rnd(0.2, 0.45), rnd(2, 5), '#67e8f9', 300);
            }
          }
          jumps = 0;
          coyote = COYOTE;
        } else {
          if (onGround) coyote = COYOTE;
          onGround = false;
        }

        // se recuperó el salto simple al tocar suelo
        if (onGround && jumps === 0) coyote = COYOTE;

        // estela de polvo al correr
        if (onGround && Math.random() < 0.55) {
          puff(player.x + 3, GROUND - 1, rnd(-speed * 0.25, -speed * 0.1), rnd(-40, -5), rnd(0.18, 0.38), rnd(1.5, 3.5), '#38bdf8', 120);
        }

        // animación: recupera la forma
        player.sx += (1 - player.sx) * Math.min(1, dt * 14);
        player.sy += (1 - player.sy) * Math.min(1, dt * 14);

        if (player.y + PH > GROUND + 16) { die(); return; }

        /* --- obstáculos --- */
        if (grace <= 0) {
          spawnTimer -= speed * dt;
          if (spawnTimer <= 0) spawnObstacle();
        }
        for (i = 0; i < obstacles.length; i++) obstacles[i].x -= speed * dt;
        obstacles = obstacles.filter(function (o2) { return o2.x + o2.w > -80; });

        for (i = 0; i < obstacles.length; i++) {
          o = obstacles[i];
          if (o.type === 'pit') continue;
          var hw = o.type === 'spike' ? o.w * 0.5 : o.w - 7;
          var hx = o.x + (o.w - hw) / 2;
          var hh = o.type === 'spike' ? o.h * 0.66 : o.h - 5;
          var hy = o.type === 'spike' ? GROUND - o.h + o.h * 0.34 : o.y + 3;

          if (player.x + 5 < hx + hw &&
              player.x + PW - 5 > hx &&
              player.y + 4 < hy + hh &&
              player.y + PH - 4 > hy) { die(); return; }
        }

        /* --- monedas --- */
        coinTimer -= speed * dt;
        if (coinTimer <= 0) { spawnCoins(); coinTimer = rnd(700, 1500); }

        for (i = 0; i < coins.length; i++) {
          var c = coins[i];
          if (c.dead) continue;
          c.x -= speed * dt;
          var cx = clamp(c.x, player.x, player.x + PW);
          var cy = clamp(c.y, player.y, player.y + PH);
          var ddx = c.x - cx, ddy = c.y - cy;
          if (ddx * ddx + ddy * ddy < (c.gem ? 200 : 150)) {
            c.dead = true;
            var gain = c.gem ? 100 : 25;
            coinScore += gain;
            coinCount++;
            elCoins.textContent = coinCount;
            popup(c.x, c.y - 8, '+' + gain, c.gem ? '#c084fc' : '#facc15');
            burst(c.x, c.y, c.gem ? 18 : 9, c.gem ? '#c084fc' : '#facc15', c.gem ? 220 : 140);
            ctx.sfx('coin');
          }
        }
        coins = coins.filter(function (c2) { return c2.x > -50 && !c2.dead; });

        /* --- puntuación --- */
        var score = Math.round((Math.floor(distance * M_PER_PX * 1.4) + coinScore) * df.mult);
        elScore.textContent = score;
        elDist.textContent = meters + ' m';
        elSpd.textContent = 'x' + (speed / BASE_SPEED).toFixed(1);

        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }

        updateParticles(dt);
        updatePops(dt);
      }

      function isOverPit() {
        for (var i = 0; i < obstacles.length; i++) {
          var o = obstacles[i];
          if (o.type !== 'pit') continue;
          if (player.x + PW > o.x + 6 && player.x < o.x + o.w - 6) return true;
        }
        return false;
      }

      function updateParticles(dt) {
        for (var i = 0; i < PARTS; i++) {
          var p = parts[i];
          if (!p.on) continue;
          p.life -= dt;
          if (p.life <= 0) { p.on = false; continue; }
          p.vy += p.g * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > GROUND && p.g > 0) { p.y = GROUND; p.vy *= -0.35; p.vx *= 0.7; }
        }
      }

      function updatePops(dt) {
        for (var i = pops.length - 1; i >= 0; i--) {
          var q = pops[i];
          q.life -= dt;
          q.y += q.vy * dt;
          q.vy += 120 * dt;
          if (q.life <= 0) pops.splice(i, 1);
        }
      }

      function showDead() {
        state = 'dead';
        var score = Math.round((Math.floor(distance * M_PER_PX * 1.4) + coinScore) * df.mult);
        var res = ctx.submitScore(score);
        elBest.textContent = res.best;
        ctx.sfx('over');

        ovlDead.innerHTML =
          '<h3>¡ATRAPADO!</h3>' +
          '<div class="big">' + res.score + '</div>' +
          (res.isRecord ? '<p class="record">🏆 ¡NUEVO RÉCORD!</p>' : '<p>Récord: ' + res.best + '</p>' +
             '<p class="ovl-sub">' + Math.floor(distance * M_PER_PX) + ' m · ' + coinCount + ' monedas</p>') +
          (df.mult > 1 ? '<p class="ovl-sub">Modo ' + df.label + ' · ×' + String(df.mult).replace('.', ',') + '</p>' : '') +
          (res.coins ? '<p class="coins">+' + res.coins + ' 🪙</p>' : '') +
          (res.achievements && res.achievements.length
            ? '<p class="ovl-ach">' + res.achievements.map(function (a) { return a.icon + ' ' + a.title; }).join(' · ') + '</p>'
            : '') +
          '<div class="row">' +
            '<button class="btn btn-primary" data-retry>🔄 OTRA CARRERA</button>' +
            '<button class="btn btn-ghost" data-leave>SALIR</button>' +
          '</div>';
        ovlDead.hidden = false;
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

      var stars = [];
      for (var si = 0; si < 110; si++) {
        stars.push({ x: Math.random(), y: Math.random(), r: rnd(0.4, 1.7), p: Math.random() * 6.28 });
      }
      var HILLS = [];
      for (var hi = 0; hi < 72; hi++) {
        var hv = Math.abs(Math.sin(hi * 1.7) + 0.45 * Math.sin(hi * 0.61)) / 1.45;
        HILLS.push(0.24 + 0.76 * hv);
      }

      function drawHills(scrollPx, factor, spacing, baseY, maxH, fill, stroke) {
        var off = scrollPx * factor;
        var idx = Math.floor(off / spacing);
        var shift = off - idx * spacing;
        c2.beginPath();
        c2.moveTo(-spacing, baseY);
        for (var i = -1; i <= VW / spacing + 1; i++) {
          var n = ((idx + i) % HILLS.length + HILLS.length) % HILLS.length;
          var x = i * spacing - shift;
          c2.lineTo(x, baseY - maxH * HILLS[n]);
          c2.lineTo(x + spacing / 2, baseY);
        }
        c2.lineTo(VW + spacing, baseY);
        c2.closePath();
        if (fill)   { c2.fillStyle = fill; c2.fill(); }
        if (stroke) { c2.strokeStyle = stroke; c2.lineWidth = 2; c2.stroke(); }
      }

      function drawBackground(t) {
        var sky = c2.createLinearGradient(0, 0, 0, VH);
        sky.addColorStop(0, '#0a0620');
        sky.addColorStop(0.55, '#170d38');
        sky.addColorStop(1, '#06070f');
        c2.fillStyle = sky;
        c2.fillRect(0, 0, VW, VH);

        // estrellas
        for (var i = 0; i < stars.length; i++) {
          var s = stars[i];
          var sx = ((s.x * 2600 - scroll * 0.05) % 2600 + 2600) % 2600;
          if (sx > VW) continue;
          c2.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 1.7 + s.p));
          c2.fillStyle = '#dbeafe';
          c2.beginPath(); c2.arc(sx, s.y * 300, s.r, 0, Math.PI * 2); c2.fill();
        }
        c2.globalAlpha = 1;

        // sol synthwave
        var sunX = VW * 0.74, sunY = 150, sunR = 76;
        var sg = c2.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
        sg.addColorStop(0, '#fde68a');
        sg.addColorStop(0.5, '#fb7185');
        sg.addColorStop(1, '#a855f7');
        c2.save();
        c2.shadowColor = '#a855f7';
        c2.shadowBlur = 60;
        c2.beginPath(); c2.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        c2.fillStyle = sg; c2.fill();
        c2.restore();
        c2.save();
        c2.beginPath(); c2.arc(sunX, sunY, sunR, 0, Math.PI * 2); c2.clip();
        c2.fillStyle = '#140c31';
        for (var y = sunY + 8; y < sunY + sunR; y += 13) c2.fillRect(sunX - sunR, y, sunR * 2, 5);
        c2.restore();

        // ciudad (pre-renderizada, dos veces para efecto infinito)
        var cityOff = -((scroll * 0.34) % CITY_SPAN);
        var cityY = GROUND - 220;
        c2.globalAlpha = 0.9;
        c2.drawImage(cityCanvas, cityOff, cityY);
        c2.drawImage(cityCanvas, cityOff + CITY_SPAN, cityY);
        c2.globalAlpha = 1;

        // colinas
        drawHills(scroll, 0.12, 156, GROUND + 6, 126, '#160f36', 'rgba(168,85,247,.5)');
        drawHills(scroll, 0.3, 100, GROUND + 6, 78, '#0d0a24', 'rgba(34,211,238,.45)');
      }

      function drawGround() {
        // segmentos separados por los huecos
        var pits = [], i;
        for (i = 0; i < obstacles.length; i++) if (obstacles[i].type === 'pit') pits.push(obstacles[i]);
        pits.sort(function (a, b) { return a.x - b.x; });

        var segs = [], cursor = 0;
        for (i = 0; i < pits.length; i++) {
          if (pits[i].x > cursor) segs.push([cursor, pits[i].x - cursor]);
          cursor = Math.max(cursor, pits[i].x + pits[i].w);
        }
        if (cursor < VW) segs.push([cursor, VW - cursor]);

        var gg = c2.createLinearGradient(0, GROUND, 0, VH);
        gg.addColorStop(0, '#0b1226');
        gg.addColorStop(1, '#05060f');

        for (i = 0; i < segs.length; i++) {
          var sx = segs[i][0], sw = segs[i][1];

          c2.fillStyle = gg;
          c2.fillRect(sx, GROUND, sw, VH - GROUND);

          c2.save();
          c2.beginPath(); c2.rect(sx, GROUND, sw, VH - GROUND); c2.clip();

          // rejilla de velocidad
          c2.strokeStyle = 'rgba(34,211,238,.20)';
          c2.lineWidth = 1;
          var gap = 54, off = scroll % gap;
          for (var x = -off; x < VW + gap; x += gap) {
            c2.beginPath();
            c2.moveTo(x, GROUND + 3);
            c2.lineTo(x - 26, VH);
            c2.stroke();
          }
          c2.strokeStyle = 'rgba(34,211,238,.13)';
          c2.beginPath(); c2.moveTo(sx, GROUND + 26); c2.lineTo(sx + sw, GROUND + 26); c2.stroke();
          c2.restore();

          // borde neón
          c2.save();
          c2.strokeStyle = '#22d3ee';
          c2.lineWidth = 3;
          c2.shadowColor = '#22d3ee';
          c2.shadowBlur = 16;
          c2.beginPath(); c2.moveTo(sx, GROUND + 1.5); c2.lineTo(sx + sw, GROUND + 1.5); c2.stroke();
          c2.restore();
        }

        // marcas de los huecos
        for (i = 0; i < pits.length; i++) {
          var p = pits[i];
          if (p.x > VW + 30 || p.x + p.w < -30) continue;
          c2.save();
          c2.strokeStyle = '#ff2d95';
          c2.lineWidth = 3;
          c2.shadowColor = '#ff2d95';
          c2.shadowBlur = 16;
          c2.beginPath();
          c2.moveTo(p.x, GROUND); c2.lineTo(p.x, VH);
          c2.moveTo(p.x + p.w, GROUND); c2.lineTo(p.x + p.w, VH);
          c2.stroke();
          c2.restore();
        }
      }

      function drawObstacle(o, t) {
        c2.save();

        if (o.type === 'spike') {
          var g = c2.createLinearGradient(0, GROUND - o.h, 0, GROUND);
          g.addColorStop(0, '#ff2d95');
          g.addColorStop(1, '#7c1d6f');
          c2.fillStyle = g;
          c2.beginPath();
          c2.moveTo(o.x + o.w / 2, GROUND - o.h);
          c2.lineTo(o.x + o.w, GROUND);
          c2.lineTo(o.x, GROUND);
          c2.closePath();
          c2.fill();
          c2.strokeStyle = 'rgba(255,255,255,.55)';
          c2.lineWidth = 1.5;
          c2.stroke();

        } else if (o.type === 'drone') {
          // sombra en el suelo → avisa de que hay que pasar por debajo
          c2.save();
          c2.globalAlpha = 0.5;
          c2.fillStyle = '#ff2d95';
          c2.beginPath();
          c2.ellipse(o.x + o.w / 2, GROUND + 8, o.w * 0.42, 7, 0, 0, Math.PI * 2);
          c2.fill();
          c2.restore();

          var bodyY = o.y + Math.sin(t * 3 + o.phase) * 2;
          c2.shadowColor = '#ff2d95';
          c2.shadowBlur = 18;
          var gb = c2.createLinearGradient(0, bodyY, 0, bodyY + o.h);
          gb.addColorStop(0, '#f472b6');
          gb.addColorStop(1, '#8b1055');
          c2.fillStyle = gb;
          rr(o.x, bodyY, o.w, o.h, 14);
          c2.fill();
          c2.shadowBlur = 0;
          c2.strokeStyle = 'rgba(255,255,255,.5)';
          c2.lineWidth = 1.5;
          c2.stroke();

          // rotor
          c2.strokeStyle = 'rgba(255,255,255,.55)';
          c2.lineWidth = 3;
          c2.beginPath();
          c2.moveTo(o.x + 8, bodyY - 7); c2.lineTo(o.x + 30, bodyY - 7);
          c2.moveTo(o.x + o.w - 30, bodyY - 7); c2.lineTo(o.x + o.w - 8, bodyY - 7);
          c2.stroke();

          // ojo rojo
          var blink = Math.sin(t * 8 + o.phase) > 0;
          c2.fillStyle = blink ? '#fff' : '#ff2d55';
          c2.beginPath();
          c2.arc(o.x + o.w / 2, bodyY + o.h / 2, 7, 0, Math.PI * 2);
          c2.fill();

        } else {
          var grad = c2.createLinearGradient(0, o.y, 0, GROUND);
          grad.addColorStop(0, '#ff2d95');
          grad.addColorStop(1, '#8b1055');
          c2.fillStyle = grad;
          rr(o.x, o.y, o.w, o.h, 6);
          c2.fill();
          c2.strokeStyle = 'rgba(255,255,255,.45)';
          c2.lineWidth = 1.5;
          c2.stroke();

          c2.save();
          rr(o.x, o.y, o.w, o.h, 6);
          c2.clip();
          c2.strokeStyle = 'rgba(0,0,0,.26)';
          c2.lineWidth = 7;
          for (var k = -o.h; k < o.w + o.h; k += 17) {
            c2.beginPath();
            c2.moveTo(o.x + k, o.y);
            c2.lineTo(o.x + k + o.h, o.y + o.h);
            c2.stroke();
          }
          c2.restore();

          // remate superior brillante
          c2.fillStyle = 'rgba(255,255,255,.7)';
          c2.fillRect(o.x + 3, o.y + 2, o.w - 6, 3);
        }
        c2.restore();
      }

      function drawCoin(c, t) {
        var y = c.y + Math.sin(t * 5 + c.ph) * 4;
        var pulse = 1 + Math.sin(t * 6 + c.ph) * 0.08;
        c2.save();
        c2.translate(c.x, y);
        c2.scale(pulse, pulse);
        if (c.gem) {
          c2.shadowColor = '#c084fc';
          c2.shadowBlur = 22;
          c2.fillStyle = '#c084fc';
          c2.beginPath();
          c2.moveTo(0, -13); c2.lineTo(11, 0); c2.lineTo(0, 13); c2.lineTo(-11, 0);
          c2.closePath(); c2.fill();
          c2.shadowBlur = 0;
          c2.fillStyle = 'rgba(255,255,255,.85)';
          c2.beginPath();
          c2.moveTo(0, -7); c2.lineTo(5, 0); c2.lineTo(0, 7); c2.lineTo(-5, 0);
          c2.closePath(); c2.fill();
        } else {
          c2.shadowColor = '#facc15';
          c2.shadowBlur = 18;
          c2.fillStyle = '#facc15';
          c2.beginPath(); c2.arc(0, 0, 10, 0, Math.PI * 2); c2.fill();
          c2.shadowBlur = 0;
          c2.strokeStyle = '#a16207';
          c2.lineWidth = 2.5;
          c2.beginPath(); c2.arc(0, 0, 5.5, 0, Math.PI * 2); c2.stroke();
        }
        c2.restore();
      }

      function drawRunner(t) {
        var p = player;
        var cx = p.x + PW / 2, cy = p.y + PH / 2;

        // estela cuando va rápido
        if (state === 'playing' && speed > 520) {
          var n = Math.min(5, Math.round((speed - 500) / 110));
          for (var i = n; i >= 1; i--) {
            c2.globalAlpha = 0.06 * (n - i + 1);
            c2.fillStyle = '#22d3ee';
            rr(p.x - i * 13, p.y + 6, PW, PH - 12, 9);
            c2.fill();
          }
          c2.globalAlpha = 1;
        }

        c2.save();
        c2.translate(cx, cy);
        if (state === 'dying' || state === 'dead') c2.rotate(p.rot);
        c2.scale(p.sx, p.sy);
        c2.translate(-cx, -cy);

        // bufanda
        if (state !== 'dying') {
          c2.save();
          c2.strokeStyle = '#ff2d95';
          c2.lineWidth = 6;
          c2.lineCap = 'round';
          c2.shadowColor = '#ff2d95';
          c2.shadowBlur = 12;
          c2.beginPath();
          var bx = p.x + 6, by = p.y + 15;
          c2.moveTo(bx, by);
          for (var s = 1; s <= 4; s++) {
            c2.lineTo(bx - s * 13, by + Math.sin(t * 11 - s * 0.8) * (4 + s * 3) + s * 2);
          }
          c2.stroke();
          c2.restore();
        }

        // cuerpo
        var g = c2.createLinearGradient(p.x, p.y, p.x, p.y + PH);
        g.addColorStop(0, '#67e8f9');
        g.addColorStop(1, '#0e7490');
        c2.shadowColor = '#22d3ee';
        c2.shadowBlur = 24;
        c2.fillStyle = g;
        rr(p.x, p.y, PW, PH, 10);
        c2.fill();
        c2.shadowBlur = 0;
        c2.strokeStyle = 'rgba(255,255,255,.35)';
        c2.lineWidth = 1.5;
        c2.stroke();

        // visor
        c2.fillStyle = '#04121a';
        rr(p.x + 7, p.y + 12, PW - 13, 11, 5);
        c2.fill();
        c2.fillStyle = onGround ? '#a3e635' : '#facc15';
        c2.fillRect(p.x + PW - 14, p.y + 15, 7, 4);

        // piernas
        c2.fillStyle = '#075985';
        if (onGround) {
          var swing = Math.sin(runPhase) * 6;
          rr(p.x + 5, p.y + PH - 10 + swing, 10, 11, 4); c2.fill();
          rr(p.x + PW - 15, p.y + PH - 10 - swing, 10, 11, 4); c2.fill();
        } else {
          rr(p.x + 4, p.y + PH - 14, 11, 13, 4); c2.fill();
          rr(p.x + PW - 15, p.y + PH - 10, 11, 13, 4); c2.fill();
        }

        c2.restore();
      }

      function drawParticles() {
        for (var i = 0; i < PARTS; i++) {
          var p = parts[i];
          if (!p.on) continue;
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
        for (var i = 0; i < pops.length; i++) {
          var q = pops[i];
          c2.globalAlpha = clamp(q.life / 0.85, 0, 1);
          c2.fillStyle = q.color;
          c2.font = "700 22px 'Orbitron',sans-serif";
          c2.textAlign = 'center';
          c2.textBaseline = 'middle';
          c2.fillText(q.text, q.x, q.y);
        }
        c2.globalAlpha = 1;
      }

      function drawSpeedLines() {
        var prog = (speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
        if (prog <= 0.15) return;
        var n = Math.round(prog * 16);
        c2.save();
        c2.strokeStyle = 'rgba(255,255,255,.5)';
        c2.lineWidth = 2;
        for (var i = 0; i < n; i++) {
          var yy = (i * 97 + ((scroll * 1.6) % 97)) % VH;
          if (yy > GROUND - 10) continue;
          var xx = ((i * 313 + scroll * 2.4) % (VW + 240)) - 120;
          var len = 60 + prog * 130;
          c2.globalAlpha = 0.1 + prog * 0.3;
          c2.beginPath(); c2.moveTo(xx, yy); c2.lineTo(xx + len, yy); c2.stroke();
        }
        c2.restore();
      }

      function drawVignette() {
        var prog = clamp((speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED), 0, 1);
        var v = c2.createRadialGradient(VW / 2, VH / 2, VH * 0.28, VW / 2, VH / 2, VH * 0.95);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,' + (0.32 + prog * 0.28).toFixed(3) + ')');
        c2.fillStyle = v;
        c2.fillRect(0, 0, VW, VH);
      }

      function drawBanner() {
        if (!banner) return;
        var k = clamp(banner.t / 1.4, 0, 1);
        var scaleIn = 1 + (1 - k) * 0.0;
        c2.save();
        c2.globalAlpha = clamp(banner.t * 1.6, 0, 1);
        c2.translate(VW / 2, VH * 0.32);
        c2.scale(scaleIn, scaleIn);
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.font = "900 46px 'Orbitron',sans-serif";
        c2.fillStyle = '#22d3ee';
        c2.shadowColor = '#22d3ee';
        c2.shadowBlur = 34;
        c2.fillText(banner.text, 0, 0);
        c2.restore();
      }

      function draw(t) {
        c2.setTransform(1, 0, 0, 1, 0, 0);
        c2.fillStyle = '#04050c';
        c2.fillRect(0, 0, canvas.width, canvas.height);

        c2.setTransform(scale, 0, 0, scale, offX, offY);
        c2.save();
        c2.beginPath(); c2.rect(0, 0, VW, VH); c2.clip();

        if (shake > 0) {
          c2.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16);
          shake = Math.max(0, shake - 0.055);
        }

        drawBackground(t);
        drawGround();

        for (var i = 0; i < coins.length; i++) if (!coins[i].dead) drawCoin(coins[i], t);
        for (i = 0; i < obstacles.length; i++) drawObstacle(obstacles[i], t);

        drawParticles();
        drawRunner(t);
        drawPops();
        drawSpeedLines();
        drawVignette();
        drawBanner();

        c2.restore();
      }

      /* -------------------------------------------------------------- loop */
      var raf = 0, last = 0;

      function loop(ts) {
        raf = requestAnimationFrame(loop);
        if (!last) last = ts;
        var dt = Math.min((ts - last) / 1000, 0.033);
        last = ts;
        if (state !== 'paused') update(dt);
        draw(ts / 1000);
      }

      /* ------------------------------------------------------------ eventos */
      var onWindowKey = function (e) { onKey(e); };
      var onWindowKeyUp = function (e) { onKeyUp(e); };
      var onDocBlur = function () { if (state === 'playing') togglePause(); };

      window.addEventListener('keydown', onWindowKey, { passive: false });
      window.addEventListener('keyup', onWindowKeyUp);
      window.addEventListener('blur', onDocBlur);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
      canvas.addEventListener('pointerleave', onPointerUp);

      root.querySelector('[data-start]').addEventListener('click', function (e) {
        e.stopPropagation(); startRun();
      });

      /* dificultad en la pantalla de inicio (delegación) */
      ovlReady.addEventListener('click', function (e) {
        var b = e.target.closest('[data-diff]');
        if (!b) return;
        var d = b.getAttribute('data-diff');
        if (!DIFFS[d]) return;
        diff = d;
        df = DIFFS[diff];
        for (var i = 0; i < DIFF_KEYS.length; i++) {
          var el = ovlReady.querySelector('[data-diff="' + DIFF_KEYS[i] + '"]');
          if (el) el.classList.toggle('on', DIFF_KEYS[i] === d);
        }
        elDiff.textContent = df.label;
        ctx.sfx('click');
      });
      root.querySelector('[data-pause]').addEventListener('click', function (e) {
        e.stopPropagation(); togglePause();
      });
      root.querySelector('[data-resume]').addEventListener('click', function (e) {
        e.stopPropagation(); togglePause();
      });
      ovlDead.addEventListener('click', function (e) {
        if (e.target.closest('[data-retry]')) { e.stopPropagation(); startRun(); }
        if (e.target.closest('[data-leave]')) { e.stopPropagation(); ctx.close(); }
      });
      ovlPause.querySelector('[data-leave]').addEventListener('click', function (e) {
        e.stopPropagation(); ctx.close();
      });

      var ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(function () { resize(); });
        ro.observe(stage);
      }
      window.addEventListener('resize', resize);

      /* ------------------------------------------------------------- arranque */
      reset();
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
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerUp);
          canvas.removeEventListener('pointerleave', onPointerUp);
          if (ro) ro.disconnect();
        }
      };
    }
  });

})();
