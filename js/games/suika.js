/* ==========================================================================
   SUICA GAME · fisica de circulos, fusiones y gravedad
   ========================================================================== */

(function () {
  'use strict';

  var W = 400, H = 560;        // tamaño logico del canvas
  var LINE_Y = 100;            // linea de peligro (NORMAL)
  var SPAWN_Y = 56;            // donde aparece la fruta al soltarla
  var GRAVITY = 1600;          // px / s^2
  var MAX_DANGER = 1.2;        // segundos tolerados sobre la linea
  var DROP_CD = 0.45;          // enfriamiento entre soltadas
  var SPAWN_MAX = 4;           // indices 0..4 = frutas que salen al soltar

  /* ------------------------------------------------------- dificultades */
  // NORMAL = tablero original exacto (las pruebas dependen de el).
  // w: fracción del ancho jugable · line: altura de la línea de peligro · mult: puntuación
  var DIFFS = {
    normal: { label: 'NORMAL', w: 1,    line: LINE_Y, mult: 1 },
    hard:   { label: 'DIFÍCIL', w: 0.78, line: 137,   mult: 1.5 },
    brutal: { label: 'BRUTAL', w: 0.62, line: 169,    mult: 2 }
  };
  var DIFF_KEYS = ['normal', 'hard', 'brutal'];

  var FRUITS = [
    { r: 15, c: '#ff4d6d', d: '#9f1239', e: '🍒', s: 2  },
    { r: 21, c: '#ff2d78', d: '#9d174d', e: '🍓', s: 4  },
    { r: 27, c: '#c084fc', d: '#7e22ce', e: '🍇', s: 7  },
    { r: 33, c: '#fb923c', d: '#c2410c', e: '🍊', s: 11 },
    { r: 39, c: '#facc15', d: '#a16207', e: '🍋', s: 16 },
    { r: 46, c: '#a3e635', d: '#4d7c0f', e: '🍏', s: 22 },
    { r: 53, c: '#fde68a', d: '#b45309', e: '🍐', s: 29 },
    { r: 61, c: '#fda4af', d: '#be123c', e: '🍑', s: 37 },
    { r: 70, c: '#34d399', d: '#047857', e: '🍈', s: 46 },
    { r: 80, c: '#facc15', d: '#b45309', e: '🍍', s: 56 },
    { r: 95, c: '#22c55e', d: '#15803d', e: '🍉', s: 75 }
  ];
  var LAST = FRUITS.length - 1;

  var EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

  GameRegistry.register({
    id: 'suika',
    title: 'Suika Game',
    emoji: '🍉',
    category: 'Puzle',
    difficulty: 'Media',
    rating: 4.8,
    description: 'Une frutas iguales hasta formar la temida sandía. Física real y cero prisa.',
    color: '#f43f5e',
    tags: ['física', 'casual', 'viral', 'relajado'],
    controls: 'Arrastra / mueve para apuntar · clic o toca para soltar · ← → para apuntar · R reinicia',

    mount: function (root, ctx) {
      root.innerHTML =
        '<div class="game">' +
          '<div class="hud">' +
            '<div class="hud-box"><span>Puntos</span><b data-s="score">0</b></div>' +
            '<div class="hud-box"><span>Récord</span><b data-s="best">' + ctx.best + '</b></div>' +
            '<div class="hud-box next"><span>Siguiente</span><b data-s="next">–</b></div>' +
            '<div class="hud-box"><span>Modo</span><b data-s="diff">NORMAL</b></div>' +
          '</div>' +
          '<div class="stage stage--suika">' +
            '<canvas width="' + W + '" height="' + H + '"></canvas>' +
            '<div class="ovl ovl-ready" data-ovl="ready">' +
              '<span class="ovl-kicker">UNE LAS FRUTAS</span>' +
              '<h3 class="ovl-title">SUIKA<span>GAME</span></h3>' +
              '<p>Une frutas iguales hasta formar la sandía.</p>' +
              '<div class="diff-row" role="group" aria-label="Dificultad">' +
                '<button type="button" class="diff-btn on" data-diff="normal">NORMAL<small>tablero normal · ×1</small></button>' +
                '<button type="button" class="diff-btn" data-diff="hard">DIFÍCIL<small>tablero estrecho · ×1,5</small></button>' +
                '<button type="button" class="diff-btn" data-diff="brutal">BRUTAL<small>muy estrecho · ×2</small></button>' +
              '</div>' +
              '<div class="row">' +
                '<button type="button" class="btn btn-primary" data-start>▶ JUGAR</button>' +
                '<button type="button" class="btn btn-ghost" data-leave>SALIR</button>' +
              '</div>' +
            '</div>' +
            '<div class="ovl" data-go hidden></div>' +
          '</div>' +
          '<p class="hint">Clic o toca para soltar · ← → para apuntar · R reinicia</p>' +
        '</div>';

      var canvas = root.querySelector('canvas');
      var c2 = canvas.getContext('2d');
      var scoreEl = root.querySelector('[data-s="score"]');
      var bestEl  = root.querySelector('[data-s="best"]');
      var nextEl  = root.querySelector('[data-s="next"]');
      var diffEl  = root.querySelector('[data-s="diff"]');
      var readyEl = root.querySelector('[data-ovl="ready"]');
      var goEl    = root.querySelector('[data-go]');

      // DPI
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width  = W * dpr;
      canvas.height = H * dpr;
      c2.setTransform(dpr, 0, 0, dpr, 0, 0);

      /* ---------------------------------------------------------- estado */
      var fruits = [];
      var score = 0;
      var over = false;
      var started = false;
      var diff = 'normal';         // se conserva entre partidas
      var df = DIFFS.normal;
      var boardX = 0;              // borde izquierdo del tablero jugable
      var boardW = W;              // ancho jugable (NORMAL = W)
      var lineY = LINE_Y;          // linea de peligro actual
      var cd = 0;
      var aimX = W / 2;
      var holding = rand();
      var preview = rand();
      var maxDanger = 0;
      var raf = 0;
      var last = 0;

      // aplica la dificultad actual al tablero (bordes, línea, HUD)
      function applyDiff() {
        df = DIFFS[diff];
        boardW = Math.round(W * df.w);
        boardX = Math.round((W - boardW) / 2);
        lineY = df.line;
        aimX = W / 2;
        if (diffEl) diffEl.textContent = df.label;
      }
      applyDiff();

      var uidN = 0;
      function uid() { return 'f' + (++uidN); }
      function rand() { return Math.floor(Math.random() * (SPAWN_MAX + 1)); }

      function setScore(v) {
        score = v;
        scoreEl.textContent = score;
      }

      function updateHud() {
        nextEl.textContent = FRUITS[preview].e;
        bestEl.textContent = ctx.best;
      }

      /* -------------------------------------------------------- fisica */
      function step(dt) {
        var i, j, a, b, dx, dy, d2, min, d, nx, ny, ov, ma, mb, tm, rvx, rvy, vn, imp;

        // integracion
        for (i = 0; i < fruits.length; i++) {
          var f = fruits[i];
          f.age += dt;
          if (f.pop > 0) f.pop = Math.max(0, f.pop - dt);
          f.vy += GRAVITY * dt;
          f.vx *= 0.9985;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
        }

        // fusiones (se detectan ANTES de separar, con un poco de margen)
        var dead = {};
        var born = [];
        for (i = 0; i < fruits.length; i++) {
          for (j = i + 1; j < fruits.length; j++) {
            a = fruits[i]; b = fruits[j];
            if (dead[a.id] || dead[b.id] || a.type !== b.type) continue;
            if (a.type >= LAST) continue;
            dx = b.x - a.x; dy = b.y - a.y;
            d2 = dx * dx + dy * dy;
            min = a.r + b.r;
            if (d2 >= (min * 0.93) * (min * 0.93)) continue;

            var nt = a.type + 1;
            ma = a.r * a.r; mb = b.r * b.r; tm = ma + mb;
            born.push({
              id: uid(),
              x: (a.x * ma + b.x * mb) / tm,
              y: (a.y * ma + b.y * mb) / tm,
              vx: (a.vx + b.vx) / 2,
              vy: (a.vy + b.vy) / 2 - 40,
              type: nt, r: FRUITS[nt].r, age: 0.6, danger: 0, pop: 1
            });
            dead[a.id] = true; dead[b.id] = true;
            setScore(score + FRUITS[nt].s);
            ctx.sfx('merge');
            if (nt === LAST) ctx.setFlag('suika_melon');
          }
        }
        if (born.length) {
          fruits = fruits.filter(function (f) { return !dead[f.id]; });
          for (i = 0; i < born.length; i++) fruits.push(born[i]);
        }

        // resolver colisiones y limites
        for (var it = 0; it < 6; it++) {
          for (i = 0; i < fruits.length; i++) {
            a = fruits[i];
            if (a.x - a.r < boardX) { a.x = boardX + a.r; if (a.vx < 0) a.vx = -a.vx * 0.25; }
            if (a.x + a.r > boardX + boardW) { a.x = boardX + boardW - a.r; if (a.vx > 0) a.vx = -a.vx * 0.25; }
            if (a.y + a.r > H) {
              a.y = H - a.r;
              if (a.vy > 0) a.vy = -a.vy * 0.14;
              a.vx *= 0.90;
            }
          }
          for (i = 0; i < fruits.length; i++) {
            for (j = i + 1; j < fruits.length; j++) {
              a = fruits[i]; b = fruits[j];
              dx = b.x - a.x; dy = b.y - a.y;
              d2 = dx * dx + dy * dy;
              min = a.r + b.r;
              if (d2 >= min * min || d2 === 0) continue;
              d = Math.sqrt(d2);
              nx = dx / d; ny = dy / d;
              ov = min - d;
              ma = a.r * a.r; mb = b.r * b.r; tm = ma + mb;

              a.x -= nx * ov * (mb / tm); a.y -= ny * ov * (mb / tm);
              b.x += nx * ov * (ma / tm); b.y += ny * ov * (ma / tm);

              rvx = b.vx - a.vx; rvy = b.vy - a.vy;
              vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                imp = -(1 + 0.14) * vn / (1 / ma + 1 / mb);
                a.vx -= imp * nx / ma; a.vy -= imp * ny / ma;
                b.vx += imp * nx / mb; b.vy += imp * ny / mb;
              }
            }
          }
        }

        // peligro / game over
        maxDanger = 0;
        for (i = 0; i < fruits.length; i++) {
          a = fruits[i];
          if (a.age > 1 && a.y < lineY) a.danger += dt;
          else a.danger = Math.max(0, a.danger - dt * 2.5);
          if (a.danger > maxDanger) maxDanger = a.danger;
          if (a.danger > MAX_DANGER) { gameOver(); return; }
        }

        if (cd > 0) cd -= dt;
      }

      /* --------------------------------------------------------- soltar */
      function drop() {
        if (over || cd > 0) return;
        var t = holding;
        var r = FRUITS[t].r;
        fruits.push({
          id: uid(),
          x: Math.max(boardX + r, Math.min(boardX + boardW - r, aimX)),
          y: SPAWN_Y, vx: 0, vy: 60,
          type: t, r: r, age: 0, danger: 0, pop: 0
        });
        holding = preview;
        preview = rand();
        cd = DROP_CD;
        updateHud();
        ctx.sfx('drop');
      }

      /* ------------------------------------------------------ game over */
      function gameOver() {
        if (over) return;
        over = true;
        ctx.sfx('over');
        var res = ctx.submitScore(Math.round(score * df.mult));
        bestEl.textContent = res.best;

        goEl.innerHTML =
          '<h3>¡GAME OVER!</h3>' +
          '<div class="big">' + res.score + '</div>' +
          (df.mult > 1 ? '<p class="ovl-sub">Modo ' + df.label + ' · ×' + String(df.mult).replace('.', ',') + '</p>' : '') +
          (res.isRecord ? '<p class="record">🏆 ¡NUEVO RÉCORD!</p>' : '<p>Récord: ' + res.best + '</p>') +
          (res.coins ? '<p class="coins">+' + res.coins + ' 🪙</p>' : '') +
          '<div class="row">' +
            '<button class="btn btn-primary" data-retry>🔄 JUGAR DE NUEVO</button>' +
            '<button class="btn btn-ghost" data-leave>SALIR</button>' +
          '</div>';
        goEl.hidden = false;
      }

      function reset() {
        fruits = [];
        setScore(0);
        over = false;
        cd = 0;
        maxDanger = 0;
        aimX = W / 2;
        holding = rand();
        preview = rand();
        goEl.hidden = true;
        goEl.innerHTML = '';
        updateHud();
      }

      function start() {
        applyDiff();
        started = true;
        readyEl.hidden = true;
        reset();
        ctx.sfx('click');
      }

      /* ---------------------------------------------------------- dibujo */
      function drawFruit(f, ghost) {
        var F = FRUITS[f.type];
        var sc = f.pop > 0 ? 1 + f.pop * 0.34 : 1;
        var r = F.r * sc;

        c2.save();
        c2.globalAlpha = ghost ? 0.55 : 1;
        c2.translate(f.x, f.y);

        var g = c2.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.12, 0, 0, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.3, F.c);
        g.addColorStop(1, F.d);

        c2.shadowColor = 'rgba(0,0,0,.55)';
        c2.shadowBlur = 10;
        c2.shadowOffsetY = 5;
        c2.beginPath();
        c2.arc(0, 0, r, 0, Math.PI * 2);
        c2.fillStyle = g;
        c2.fill();

        c2.shadowColor = 'transparent';
        c2.shadowBlur = 0;
        c2.shadowOffsetY = 0;
        c2.lineWidth = 2;
        c2.strokeStyle = 'rgba(255,255,255,.35)';
        c2.stroke();

        c2.font = Math.round(r * 1.95) + 'px ' + EMOJI_FONT;
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.fillText(F.e, 0, r * 0.07);

        c2.restore();
      }

      function draw() {
        // fondo
        var bg = c2.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0c1030');
        bg.addColorStop(1, '#06070f');
        c2.fillStyle = bg;
        c2.fillRect(0, 0, W, H);

        // rejilla suave
        c2.strokeStyle = 'rgba(124,146,255,.06)';
        c2.lineWidth = 1;
        for (var x = 0; x <= W; x += 40) {
          c2.beginPath(); c2.moveTo(x, 0); c2.lineTo(x, H); c2.stroke();
        }
        for (var y = 0; y <= H; y += 40) {
          c2.beginPath(); c2.moveTo(0, y); c2.lineTo(W, y); c2.stroke();
        }

        // tablero jugable (paredes neón cuando es más estrecho que el lienzo)
        if (boardW < W) {
          c2.fillStyle = 'rgba(4,6,16,.62)';
          c2.fillRect(0, 0, boardX, H);
          c2.fillRect(boardX + boardW, 0, W - boardX - boardW, H);
          c2.strokeStyle = 'rgba(34,211,238,.75)';
          c2.lineWidth = 3;
          c2.shadowColor = '#22d3ee';
          c2.shadowBlur = 12;
          c2.beginPath();
          c2.moveTo(boardX, 0); c2.lineTo(boardX, H);
          c2.moveTo(boardX + boardW, 0); c2.lineTo(boardX + boardW, H);
          c2.stroke();
          c2.shadowColor = 'transparent';
          c2.shadowBlur = 0;
        }

        // linea de peligro
        var danger = maxDanger > 0;
        c2.save();
        c2.setLineDash([13, 9]);
        c2.lineWidth = 3;
        c2.strokeStyle = danger ? '#ff2d55' : 'rgba(255,255,255,.22)';
        c2.shadowColor = danger ? '#ff2d55' : 'transparent';
        c2.shadowBlur = danger ? 16 : 0;
        c2.beginPath();
        c2.moveTo(boardX, lineY); c2.lineTo(boardX + boardW, lineY);
        c2.stroke();
        c2.restore();

        if (!over) {
          // linea de puntería
          var F = FRUITS[holding];
          c2.save();
          c2.setLineDash([4, 11]);
          c2.lineWidth = 2;
          c2.strokeStyle = 'rgba(34,211,238,.45)';
          c2.beginPath();
          c2.moveTo(aimX, SPAWN_Y + F.r);
          c2.lineTo(aimX, H);
          c2.stroke();
          c2.restore();

          drawFruit({ x: aimX, y: SPAWN_Y, type: holding, pop: 0 }, true);
        }

        for (var i = 0; i < fruits.length; i++) drawFruit(fruits[i], false);

        // aviso rojo alrededor cuando algo se pasa de la linea
        if (maxDanger > 0) {
          c2.save();
          c2.globalAlpha = Math.min(0.55, maxDanger * 0.55);
          c2.strokeStyle = '#ff2d55';
          c2.lineWidth = 9;
          c2.strokeRect(4, 4, W - 8, H - 8);
          c2.restore();
        }
      }

      /* --------------------------------------------------------- bucle */
      function loop(t) {
        raf = requestAnimationFrame(loop);
        if (!last) last = t;
        var dt = Math.min((t - last) / 1000, 0.033);
        last = t;
        if (!over) step(dt);
        draw();
      }

      /* --------------------------------------------------------- input */
      function toLocalX(clientX) {
        var rect = canvas.getBoundingClientRect();
        return (clientX - rect.left) * (W / rect.width);
      }

      function clampAim() {
        var r = FRUITS[holding].r;
        aimX = Math.max(boardX + r, Math.min(boardX + boardW - r, aimX));
      }
      function onMove(e) {
        aimX = toLocalX(e.clientX);
        clampAim();
      }
      function onDown(e) {
        if (!started) start();       // en el navegador el overlay tapa el lienzo; en pruebas entra aquí
        onMove(e);
        drop();
        if (e.cancelable) e.preventDefault();
      }
      function onKey(e) {
        if (!current() || !started) return;
        if (e.key === 'ArrowLeft')  { aimX -= 24; clampAim(); e.preventDefault(); }
        if (e.key === 'ArrowRight') { aimX += 24; clampAim(); e.preventDefault(); }
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') { drop(); e.preventDefault(); }
        if (e.key === 'r' || e.key === 'R') reset();
      }
      function current() { return document.body.contains(canvas); }

      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerdown', onDown);
      window.addEventListener('keydown', onKey);

      /* dificultad y botones del overlay de inicio (delegación) */
      readyEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-diff]');
        if (b) {
          var d = b.getAttribute('data-diff');
          if (!DIFFS[d]) return;
          diff = d;
          for (var i = 0; i < DIFF_KEYS.length; i++) {
            var el = readyEl.querySelector('[data-diff="' + DIFF_KEYS[i] + '"]');
            if (el) el.classList.toggle('on', DIFF_KEYS[i] === d);
          }
          applyDiff();
          ctx.sfx('click');
          return;
        }
        if (e.target.closest('[data-start]')) { start(); return; }
        if (e.target.closest('[data-leave]')) { ctx.close(); }
      });

      goEl.addEventListener('click', function (e) {
        if (e.target.closest('[data-retry]')) { reset(); ctx.sfx('click'); }
        if (e.target.closest('[data-leave]')) { ctx.close(); }
      });

      updateHud();
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          cancelAnimationFrame(raf);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerdown', onDown);
          window.removeEventListener('keydown', onKey);
        }
      };
    }
  });

})();
