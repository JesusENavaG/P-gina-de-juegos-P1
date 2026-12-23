/* ==========================================================================
   NEON OBBY · plataforma estilo Roblox
   --------------------------------------------------------------------------
   Curso lineal de 16 niveles con cámara lateral, checkpoints y una física
   afinada para que los saltos se sientan justos:
     · coyote time, buffer de salto y salto variable
     · velocidad de carrera con aceleración / fricción
     · plataformas móviles que arrastran al jugador
     · plataformas que se desmoronan, pedales de rebote y espinas
     · 3 dificultades: en DIFÍCIL y BRUTAL no hay checkpoints (×1,5 / ×2)
   ========================================================================== */

(function () {
  'use strict';

  /* ---------------------------------------------------- ajustes de diseño */
  var VW = 960, VH = 540;             // lienzo lógico
  var PW = 28, PH = 36;               // caja del jugador

  var GRAV = 2400;                    // px/s²
  var RUN = 300;                      // velocidad de carrera
  var ACC_TIERRA = 2600, ACC_AIRE = 1600, FRICC = 2200;
  var JUMP_V = -880;                  // altura teórica ≈ 161 px
  var COYOTE = 0.10, BUFFER = 0.12, CUT = 0.45;
  var BOUNCE_V = -1250;               // impulso de los pedales

  var CAIDA_Y = 660;                  // por debajo de esto = muerte
  var TIEMPO_RESPAWN = 0.45;

  /* ------------------------------------------------------- dificultades */
  // NORMAL = comportamiento original exacto (checkpoints activos, ×1).
  // DIFÍCIL y BRUTAL desactivan los checkpoints: al morir se vuelve al inicio
  // del nivel. El multiplicador se aplica a la puntuación final.
  var DIFFS = {
    normal: { label: 'NORMAL',  checkpoints: true,  mult: 1 },
    hard:   { label: 'DIFÍCIL', checkpoints: false, mult: 1.5 },
    brutal: { label: 'BRUTAL',  checkpoints: false, mult: 2 }
  };
  var DIFF_KEYS = ['normal', 'hard', 'brutal'];

  /* --------------------------------------------------------------- utils */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function choca(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  }

  /* ================================================================ NIVELES
     Cada nivel es una línea de obstáculos de izquierda a derecha.
     Reglas de diseño (respetadas por los 16):
       · hueco horizontal máximo 200 px  (el salto cubre ≈ 220 px)
       · subida máxima 130 px            (el salto sube ≈ 161 px)
     plataformas: {x,y,w,h[,t:'move'|'crumble'|'bounce', ...]}
     espinas:     [x,y,w,h]   (y = punta superior)
     checkpoints: [x, ySuelo]  (ySuelo = cara superior de la plataforma)
     meta:        [x, y, w, h]
     ===================================================================== */
  var NIVELES = [

    /* 1 · tutorial: solo saltos simples */
    {
      nombre: 'Primeros pasos', w: 2300,
      inicio: [60, 440],
      plataformas: [
        { x: 0,    y: 500, w: 420, h: 40 },
        { x: 520,  y: 500, w: 300, h: 40 },
        { x: 920,  y: 460, w: 150, h: 30 },
        { x: 1150, y: 420, w: 150, h: 30 },
        { x: 1370, y: 500, w: 350, h: 40 },
        { x: 1830, y: 500, w: 400, h: 40 }
      ],
      espinas: [],
      checkpoints: [[1420, 500]],
      meta: [2120, 420, 44, 80]
    },

    /* 2 · aparecen las espinas */
    {
      nombre: 'Primeras espinas', w: 2400,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 300, h: 40 },
        { x: 420,  y: 470, w: 160, h: 30 },
        { x: 680,  y: 440, w: 160, h: 30 },
        { x: 940,  y: 500, w: 300, h: 40 },
        { x: 1360, y: 500, w: 200, h: 40 },
        { x: 1660, y: 430, w: 160, h: 30 },
        { x: 1930, y: 500, w: 400, h: 40 }
      ],
      espinas: [[1010, 476, 70, 24]],
      checkpoints: [[1400, 500]],
      meta: [2200, 420, 44, 80]
    },

    /* 3 · plataformas que se mueven */
    {
      nombre: 'Plataformas móviles', w: 2620,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 340, h: 40 },
        { x: 460,  y: 470, w: 140, h: 30, t: 'move', eje: 'x', rango: 40, vel: 1.0, fase: 0 },
        { x: 740,  y: 500, w: 260, h: 40 },
        { x: 1140, y: 430, w: 130, h: 28, t: 'move', eje: 'y', rango: 45, vel: 1.2, fase: 1 },
        { x: 1400, y: 500, w: 300, h: 40 },
        { x: 1820, y: 460, w: 150, h: 30, t: 'move', eje: 'x', rango: 70, vel: 1.3, fase: 2 },
        { x: 2100, y: 500, w: 440, h: 40 }
      ],
      espinas: [],
      checkpoints: [[1450, 500]],
      meta: [2420, 420, 44, 80]
    },

    /* 4 · plataformas que se desmoronan */
    {
      nombre: 'Suelo roto', w: 3100,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 320, h: 40 },
        { x: 440,  y: 470, w: 120, h: 28, t: 'crumble' },
        { x: 650,  y: 440, w: 120, h: 28, t: 'crumble' },
        { x: 860,  y: 470, w: 120, h: 28, t: 'crumble' },
        { x: 1080, y: 500, w: 300, h: 40 },
        { x: 1500, y: 450, w: 110, h: 26, t: 'crumble' },
        { x: 1700, y: 420, w: 110, h: 26, t: 'crumble' },
        { x: 1920, y: 500, w: 340, h: 40 },
        { x: 2380, y: 460, w: 130, h: 30, t: 'crumble' },
        { x: 2620, y: 500, w: 380, h: 40 }
      ],
      espinas: [],
      checkpoints: [[1120, 500]],
      meta: [2900, 420, 44, 80]
    },

    /* 5 · pedales de rebote */
    {
      nombre: 'Rebotines', w: 2900,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 340, h: 40 },
        { x: 440,  y: 490, w: 120, h: 20, t: 'bounce' },
        { x: 640,  y: 340, w: 180, h: 30 },
        { x: 880,  y: 470, w: 190, h: 30 },
        { x: 1180, y: 500, w: 300, h: 40 },
        { x: 1580, y: 490, w: 120, h: 20, t: 'bounce' },
        { x: 1800, y: 300, w: 200, h: 30 },
        { x: 2100, y: 440, w: 140, h: 30 },
        { x: 2360, y: 500, w: 400, h: 40 }
      ],
      espinas: [[960, 446, 70, 24]],
      checkpoints: [[1220, 500]],
      meta: [2650, 420, 44, 80]
    },

    /* 6 · plataformas estrechas + movimiento combinado */
    {
      nombre: 'Paso estrecho', w: 3100,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 280, h: 40 },
        { x: 400,  y: 470, w: 90,  h: 24 },
        { x: 600,  y: 440, w: 90,  h: 24 },
        { x: 800,  y: 470, w: 90,  h: 24 },
        { x: 1000, y: 500, w: 240, h: 40 },
        { x: 1360, y: 420, w: 100, h: 26, t: 'move', eje: 'y', rango: 40, vel: 1.4, fase: 0 },
        { x: 1580, y: 470, w: 100, h: 26, t: 'move', eje: 'x', rango: 55, vel: 1.2, fase: 1.5 },
        { x: 1820, y: 500, w: 260, h: 40 },
        { x: 2200, y: 450, w: 90,  h: 24, t: 'crumble' },
        { x: 2400, y: 420, w: 90,  h: 24, t: 'crumble' },
        { x: 2620, y: 500, w: 360, h: 40 }
      ],
      espinas: [[1120, 476, 60, 24]],
      checkpoints: [[1040, 500]],
      meta: [2860, 420, 44, 80]
    },

    /* 7 · subida con roto y espinas */
    {
      nombre: 'El pico', w: 3300,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 260, h: 40 },
        { x: 380,  y: 470, w: 110, h: 26, t: 'crumble' },
        { x: 580,  y: 440, w: 110, h: 26, t: 'crumble' },
        { x: 780,  y: 410, w: 110, h: 26, t: 'crumble' },
        { x: 990,  y: 500, w: 300, h: 40 },
        { x: 1420, y: 450, w: 120, h: 28, t: 'move', eje: 'x', rango: 60, vel: 1.4, fase: 0 },
        { x: 1660, y: 500, w: 260, h: 40 },
        { x: 2060, y: 430, w: 110, h: 26, t: 'crumble' },
        { x: 2260, y: 460, w: 110, h: 26, t: 'crumble' },
        { x: 2460, y: 490, w: 110, h: 26, t: 'crumble' },
        { x: 2700, y: 500, w: 420, h: 40 }
      ],
      espinas: [[1080, 476, 90, 24], [2800, 476, 90, 24]],
      checkpoints: [[1020, 500]],
      meta: [3020, 420, 44, 80]
    },

    /* 8 · todo junto */
    {
      nombre: 'El final', w: 3900,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 300, h: 40 },
        { x: 420,  y: 470, w: 120, h: 28, t: 'move', eje: 'x', rango: 45, vel: 1.3, fase: 0 },
        { x: 680,  y: 500, w: 240, h: 40 },
        { x: 1040, y: 450, w: 110, h: 26, t: 'crumble' },
        { x: 1240, y: 420, w: 110, h: 26, t: 'crumble' },
        { x: 1460, y: 500, w: 260, h: 40 },
        { x: 1840, y: 490, w: 120, h: 20, t: 'bounce' },
        { x: 2060, y: 320, w: 200, h: 30 },
        { x: 2360, y: 440, w: 100, h: 26, t: 'move', eje: 'y', rango: 45, vel: 1.5, fase: 0.7 },
        { x: 2600, y: 500, w: 240, h: 40 },
        { x: 2960, y: 470, w: 110, h: 26, t: 'crumble' },
        { x: 3160, y: 440, w: 110, h: 26, t: 'crumble' },
        { x: 3400, y: 500, w: 380, h: 40 }
      ],
      espinas: [[760, 476, 70, 24], [2680, 476, 80, 24]],
      checkpoints: [[1500, 500], [2640, 500]],
      meta: [3660, 420, 44, 80]
    },

    /* 9 · cintas móviles + primeros rotos */
    {
      nombre: 'Cintas', w: 3440,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 300, h: 40 },
        { x: 420,  y: 470, w: 130, h: 28, t: 'move', eje: 'x', rango: 40, vel: 1.1, fase: 0 },
        { x: 700,  y: 500, w: 260, h: 40 },
        { x: 1060, y: 440, w: 120, h: 26, t: 'move', eje: 'y', rango: 45, vel: 1.2, fase: 1 },
        { x: 1280, y: 460, w: 110, h: 26, t: 'crumble' },
        { x: 1460, y: 430, w: 110, h: 26, t: 'crumble' },
        { x: 1660, y: 500, w: 260, h: 40 },
        { x: 2020, y: 470, w: 120, h: 28, t: 'move', eje: 'x', rango: 50, vel: 1.3, fase: 2 },
        { x: 2280, y: 500, w: 280, h: 40 },
        { x: 2660, y: 470, w: 110, h: 26, t: 'crumble' },
        { x: 2840, y: 440, w: 110, h: 26, t: 'crumble' },
        { x: 3040, y: 500, w: 400, h: 40 }
      ],
      espinas: [[1780, 476, 70, 24]],
      checkpoints: [[1700, 500], [2320, 500]],
      meta: [3290, 420, 44, 80]
    },

    /* 10 · rebotes encadenados */
    {
      nombre: 'Doble rebote', w: 3640,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 300, h: 40 },
        { x: 400,  y: 490, w: 110, h: 20, t: 'bounce' },
        { x: 620,  y: 330, w: 170, h: 28 },
        { x: 900,  y: 380, w: 110, h: 26, t: 'move', eje: 'x', rango: 50, vel: 1.4, fase: 0 },
        { x: 1100, y: 500, w: 380, h: 40 },
        { x: 1560, y: 490, w: 120, h: 20, t: 'bounce' },
        { x: 1820, y: 300, w: 180, h: 28 },
        { x: 2080, y: 350, w: 110, h: 26, t: 'crumble' },
        { x: 2300, y: 420, w: 110, h: 26, t: 'move', eje: 'y', rango: 50, vel: 1.3, fase: 1.2 },
        { x: 2520, y: 500, w: 300, h: 40 },
        { x: 2900, y: 490, w: 110, h: 20, t: 'bounce' },
        { x: 3120, y: 360, w: 180, h: 28 },
        { x: 3400, y: 500, w: 240, h: 40 }
      ],
      espinas: [[1270, 476, 80, 24]],
      checkpoints: [[1160, 500], [2580, 500]],
      meta: [3500, 420, 44, 80]
    },

    /* 11 · cascada de plataformas rotas */
    {
      nombre: 'Cascada rota', w: 3720,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 280, h: 40 },
        { x: 380,  y: 470, w: 110, h: 26, t: 'crumble' },
        { x: 570,  y: 440, w: 110, h: 26, t: 'crumble' },
        { x: 760,  y: 410, w: 110, h: 26, t: 'crumble' },
        { x: 940,  y: 500, w: 300, h: 40 },
        { x: 1320, y: 470, w: 100, h: 26, t: 'crumble' },
        { x: 1490, y: 440, w: 100, h: 26, t: 'crumble' },
        { x: 1650, y: 470, w: 110, h: 26, t: 'move', eje: 'x', rango: 45, vel: 1.3, fase: 0 },
        { x: 1900, y: 500, w: 360, h: 40 },
        { x: 2300, y: 460, w: 110, h: 26, t: 'crumble' },
        { x: 2480, y: 430, w: 110, h: 26, t: 'crumble' },
        { x: 2660, y: 490, w: 120, h: 20, t: 'bounce' },
        { x: 2900, y: 330, w: 180, h: 28 },
        { x: 3180, y: 380, w: 110, h: 26, t: 'crumble' },
        { x: 3380, y: 500, w: 340, h: 40 }
      ],
      espinas: [[1100, 476, 80, 24], [2020, 476, 70, 24]],
      checkpoints: [[980, 500], [1920, 500]],
      meta: [3580, 420, 44, 80]
    },

    /* 12 · ascenso y descenso vertical */
    {
      nombre: 'La torre', w: 3520,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 300, h: 40 },
        { x: 420,  y: 470, w: 120, h: 28 },
        { x: 640,  y: 440, w: 110, h: 26, t: 'move', eje: 'y', rango: 45, vel: 1.2, fase: 0 },
        { x: 860,  y: 400, w: 110, h: 26 },
        { x: 1040, y: 340, w: 120, h: 26 },
        { x: 1240, y: 380, w: 120, h: 26, t: 'move', eje: 'x', rango: 50, vel: 1.4, fase: 0.5 },
        { x: 1480, y: 340, w: 110, h: 26 },
        { x: 1670, y: 290, w: 120, h: 26 },
        { x: 1880, y: 250, w: 110, h: 26, t: 'crumble' },
        { x: 2080, y: 230, w: 220, h: 28 },
        { x: 2360, y: 320, w: 120, h: 26, t: 'move', eje: 'x', rango: 50, vel: 1.5, fase: 1 },
        { x: 2590, y: 400, w: 120, h: 26 },
        { x: 2780, y: 470, w: 120, h: 20, t: 'bounce' },
        { x: 3010, y: 300, w: 220, h: 28 },
        { x: 3270, y: 500, w: 250, h: 40 }
      ],
      espinas: [[3130, 276, 70, 24]],
      checkpoints: [[2100, 230], [3320, 500]],
      meta: [3370, 420, 44, 80]
    },

    /* 13 · pasarelas mínimas sobre el vacío */
    {
      nombre: 'Al filo', w: 3920,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 280, h: 40 },
        { x: 380,  y: 480, w: 70,  h: 24 },
        { x: 530,  y: 460, w: 70,  h: 24 },
        { x: 660,  y: 430, w: 80,  h: 24, t: 'move', eje: 'y', rango: 40, vel: 1.5, fase: 0 },
        { x: 850,  y: 420, w: 80,  h: 24 },
        { x: 1010, y: 500, w: 320, h: 40 },
        { x: 1410, y: 460, w: 80,  h: 24, t: 'crumble' },
        { x: 1580, y: 440, w: 90,  h: 24, t: 'move', eje: 'x', rango: 55, vel: 1.6, fase: 0.8 },
        { x: 1790, y: 470, w: 70,  h: 24 },
        { x: 1940, y: 430, w: 70,  h: 24, t: 'crumble' },
        { x: 2090, y: 500, w: 300, h: 40 },
        { x: 2470, y: 460, w: 100, h: 26, t: 'move', eje: 'x', rango: 60, vel: 1.5, fase: 2 },
        { x: 2730, y: 420, w: 70,  h: 24 },
        { x: 2870, y: 390, w: 70,  h: 24, t: 'crumble' },
        { x: 3010, y: 420, w: 70,  h: 24, t: 'crumble' },
        { x: 3160, y: 460, w: 90,  h: 24, t: 'move', eje: 'y', rango: 45, vel: 1.4, fase: 1 },
        { x: 3360, y: 500, w: 560, h: 40 }
      ],
      espinas: [[1130, 476, 90, 24], [2220, 476, 80, 24], [3530, 476, 90, 24]],
      checkpoints: [[1030, 500], [2120, 500], [3400, 500]],
      meta: [3720, 420, 44, 80]
    },

    /* 14 · mezcla total de mecánicas */
    {
      nombre: 'Laberinto', w: 4520,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 280, h: 40 },
        { x: 390,  y: 470, w: 110, h: 26, t: 'crumble' },
        { x: 580,  y: 440, w: 110, h: 26, t: 'crumble' },
        { x: 770,  y: 420, w: 110, h: 26, t: 'move', eje: 'x', rango: 45, vel: 1.3, fase: 0 },
        { x: 960,  y: 390, w: 110, h: 26 },
        { x: 1150, y: 500, w: 300, h: 40 },
        { x: 1550, y: 490, w: 120, h: 20, t: 'bounce' },
        { x: 1800, y: 320, w: 160, h: 28 },
        { x: 2030, y: 370, w: 110, h: 26, t: 'crumble' },
        { x: 2210, y: 340, w: 110, h: 26, t: 'crumble' },
        { x: 2400, y: 390, w: 110, h: 26, t: 'move', eje: 'y', rango: 45, vel: 1.4, fase: 0.6 },
        { x: 2590, y: 500, w: 320, h: 40 },
        { x: 3030, y: 460, w: 90,  h: 24 },
        { x: 3210, y: 430, w: 100, h: 26, t: 'move', eje: 'x', rango: 55, vel: 1.5, fase: 1.5 },
        { x: 3410, y: 460, w: 100, h: 26, t: 'crumble' },
        { x: 3580, y: 490, w: 120, h: 20, t: 'bounce' },
        { x: 3820, y: 350, w: 170, h: 28 },
        { x: 4060, y: 500, w: 460, h: 40 }
      ],
      espinas: [[1300, 476, 80, 24], [2730, 476, 80, 24]],
      checkpoints: [[1180, 500], [2610, 500], [3880, 350]],
      meta: [4250, 420, 44, 80]
    },

    /* 15 · preciso y con pocos checkpoints */
    {
      nombre: 'Sin red', w: 4960,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 280, h: 40 },
        { x: 390,  y: 470, w: 70,  h: 24 },
        { x: 540,  y: 450, w: 80,  h: 24, t: 'move', eje: 'x', rango: 55, vel: 1.6, fase: 0 },
        { x: 720,  y: 430, w: 70,  h: 24, t: 'crumble' },
        { x: 860,  y: 400, w: 70,  h: 24 },
        { x: 1000, y: 420, w: 90,  h: 24, t: 'move', eje: 'y', rango: 50, vel: 1.5, fase: 1 },
        { x: 1190, y: 500, w: 300, h: 40 },
        { x: 1620, y: 490, w: 110, h: 20, t: 'bounce' },
        { x: 1840, y: 310, w: 150, h: 28 },
        { x: 2070, y: 360, w: 100, h: 26, t: 'move', eje: 'x', rango: 55, vel: 1.5, fase: 0.5 },
        { x: 2260, y: 400, w: 90,  h: 24, t: 'crumble' },
        { x: 2420, y: 370, w: 90,  h: 24, t: 'crumble' },
        { x: 2580, y: 340, w: 90,  h: 24, t: 'crumble' },
        { x: 2740, y: 380, w: 100, h: 26, t: 'move', eje: 'y', rango: 50, vel: 1.6, fase: 0.3 },
        { x: 2920, y: 500, w: 320, h: 40 },
        { x: 3380, y: 460, w: 80,  h: 24 },
        { x: 3550, y: 440, w: 90,  h: 24, t: 'move', eje: 'x', rango: 60, vel: 1.7, fase: 1.2 },
        { x: 3730, y: 410, w: 80,  h: 24, t: 'crumble' },
        { x: 3880, y: 380, w: 80,  h: 24 },
        { x: 4060, y: 490, w: 110, h: 20, t: 'bounce' },
        { x: 4310, y: 330, w: 170, h: 28 },
        { x: 4560, y: 500, w: 400, h: 40 }
      ],
      espinas: [[1370, 476, 80, 24], [3070, 476, 90, 24]],
      checkpoints: [[1240, 500], [2960, 500], [4370, 330]],
      meta: [4720, 420, 44, 80]
    },

    /* 16 · el núcleo: todo junto y sin respiro */
    {
      nombre: 'El núcleo', w: 5240,
      inicio: [50, 440],
      plataformas: [
        { x: 0,    y: 500, w: 300, h: 40 },
        { x: 410,  y: 470, w: 100, h: 26, t: 'crumble' },
        { x: 590,  y: 450, w: 100, h: 26, t: 'move', eje: 'x', rango: 50, vel: 1.4, fase: 0 },
        { x: 760,  y: 420, w: 80,  h: 24 },
        { x: 910,  y: 390, w: 80,  h: 24, t: 'crumble' },
        { x: 1080, y: 490, w: 110, h: 20, t: 'bounce' },
        { x: 1330, y: 300, w: 160, h: 28 },
        { x: 1590, y: 340, w: 100, h: 26, t: 'move', eje: 'y', rango: 45, vel: 1.6, fase: 0.4 },
        { x: 1770, y: 380, w: 100, h: 26, t: 'crumble' },
        { x: 1940, y: 350, w: 100, h: 26, t: 'crumble' },
        { x: 2110, y: 500, w: 340, h: 40 },
        { x: 2570, y: 460, w: 110, h: 26, t: 'move', eje: 'x', rango: 55, vel: 1.6, fase: 0.8 },
        { x: 2780, y: 430, w: 80,  h: 24 },
        { x: 2960, y: 460, w: 100, h: 26, t: 'move', eje: 'y', rango: 50, vel: 1.5, fase: 1 },
        { x: 3160, y: 500, w: 360, h: 40 },
        { x: 3620, y: 490, w: 110, h: 20, t: 'bounce' },
        { x: 3830, y: 350, w: 100, h: 26, t: 'crumble' },
        { x: 4000, y: 320, w: 100, h: 26, t: 'crumble' },
        { x: 4170, y: 290, w: 100, h: 26, t: 'crumble' },
        { x: 4340, y: 300, w: 110, h: 26, t: 'move', eje: 'x', rango: 45, vel: 1.7, fase: 1.5 },
        { x: 4540, y: 300, w: 160, h: 28 },
        { x: 4780, y: 500, w: 460, h: 40 }
      ],
      espinas: [[2260, 476, 90, 24], [3320, 476, 90, 24]],
      checkpoints: [[2140, 500], [3210, 500], [4580, 300]],
      meta: [5000, 420, 44, 80]
    }
  ];

  /* ------------------------------------------------------- capa de fondo */
  var ESTRELLAS = [];
  for (var si = 0; si < 90; si++) {
    ESTRELLAS.push({ x: Math.random() * 2400, y: Math.random() * 300, r: rnd(0.4, 1.6), p: Math.random() * 6.28 });
  }
  var COLINAS = [];
  for (var ci = 0; ci < 64; ci++) {
    var hv = Math.abs(Math.sin(ci * 1.9) + 0.5 * Math.sin(ci * 0.7)) / 1.5;
    COLINAS.push(0.2 + 0.8 * hv);
  }

  GameRegistry.register({
    id: 'obby',
    title: 'Neon Obby',
    emoji: '🧗',
    category: 'Plataforma',
    difficulty: 'Media',
    rating: 4.6,
    description: 'Salta, esquiva y llega a la bandera: 16 niveles de plataformas móviles, rotas y rebotes.',
    color: '#facc15',
    tags: ['obby', 'parkour', 'plataformas', 'salto', 'niveles', 'roblox'],
    controls: '← → o A/D mover · ESPACIO saltar · R reiniciar nivel · P pausa · toca ◀ ▶ ▲ en móvil',

    mount: function (root, ctx) {
      /* ------------------------------------------------------------ DOM */
      root.innerHTML =
        '<div class="game">' +
          '<div class="hud">' +
            '<div class="hud-box"><span>Nivel</span><b data-s="level">1/16</b></div>' +
            '<div class="hud-box"><span>Tiempo</span><b data-s="time">0.0</b></div>' +
            '<div class="hud-box"><span>Muertes</span><b data-s="deaths">0</b></div>' +
            '<div class="hud-box"><span>Modo</span><b data-s="diff">NORMAL</b></div>' +
            '<div class="hud-box"><span>Récord</span><b data-s="best">' + ctx.best + '</b></div>' +
            '<button class="icon-btn" data-pause title="Pausa (P)" aria-label="Pausa">⏸</button>' +
          '</div>' +

          '<div class="stage stage--obby">' +
            '<canvas></canvas>' +
            '<div class="ovl ovl-ready" data-ovl="ready">' +
              '<span class="ovl-kicker">PLATAFORMAS</span>' +
              '<h3 class="ovl-title">NEON<span>OBBY</span></h3>' +
              '<p>Corre y salta hasta la bandera. Ojo con las espinas: reapareces en el ' +
                 'último <b>checkpoint</b> que tocaste.</p>' +
              '<p class="ovl-keys">← → / A D MOVER · ESPACIO SALTAR · R REINICIAR</p>' +
              '<div class="diff-row" role="group" aria-label="Dificultad">' +
                '<button type="button" class="diff-btn on" data-diff="normal">NORMAL<small>con checkpoints · ×1</small></button>' +
                '<button type="button" class="diff-btn" data-diff="hard">DIFÍCIL<small>sin checkpoints · ×1,5</small></button>' +
                '<button type="button" class="diff-btn" data-diff="brutal">BRUTAL<small>sin checkpoints · ×2</small></button>' +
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
            '<div class="ovl" data-ovl="clear" hidden></div>' +
            '<div class="ovl" data-ovl="win" hidden></div>' +
            '<div class="touch-pad" data-pad>' +
              '<div class="tp-side">' +
                '<button class="tp-btn" data-dir="-1" aria-label="Izquierda">◀</button>' +
                '<button class="tp-btn" data-dir="1" aria-label="Derecha">▶</button>' +
              '</div>' +
              '<button class="tp-btn tp-jump" data-jump aria-label="Saltar">▲</button>' +
            '</div>' +
          '</div>' +

          '<p class="hint">Toca <b>◀ ▶</b> para moverte y <b>▲</b> para saltar</p>' +
        '</div>';

      var stage     = root.querySelector('.stage--obby');
      var canvas    = root.querySelector('canvas');
      var c2        = canvas.getContext('2d');
      var pad       = root.querySelector('[data-pad]');
      var ovlReady  = root.querySelector('[data-ovl="ready"]');
      var ovlPause  = root.querySelector('[data-ovl="pause"]');
      var ovlClear  = root.querySelector('[data-ovl="clear"]');
      var ovlWin    = root.querySelector('[data-ovl="win"]');
      var elLevel   = root.querySelector('[data-s="level"]');
      var elTime    = root.querySelector('[data-s="time"]');
      var elDeaths  = root.querySelector('[data-s="deaths"]');
      var elDiff    = root.querySelector('[data-s="diff"]');
      var elBest    = root.querySelector('[data-s="best"]');

      // el arnés (y el navegador) no infieren `hidden` desde el innerHTML:
      // los dejamos explícitos para que el estado inicial sea inequívoco
      ovlPause.hidden = true;
      ovlClear.hidden = true;
      ovlWin.hidden = true;

      /* ------------------------------------------------------ lienzo */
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

      /* -------------------------------------------------------- estado */
      var estado;                       // ready | playing | dying | cleared | paused | finished
      var nivel, nivelIdx;
      var jug, camX, shake;
      var plataformas, espinas, checkpoints, meta;
      var checkpointAct;
      var muertes, tiempoNivel, tiempoTotal, puntuando, puntuado, nivelesSuperados;
      var parts, partIdx;
      var raf = 0, last = 0, morirT = 0;
      var diff = 'normal';              // se conserva al reiniciar
      var df = DIFFS.normal;

      var PARTS = 190;
      function nuevasParticulas() {
        var a = [];
        for (var i = 0; i < PARTS; i++) a.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, r: 2, c: '#fff', g: 0 });
        return a;
      }

      function puff(x, y, vx, vy, life, r, color, g) {
        var p = parts[partIdx];
        partIdx = (partIdx + 1) % PARTS;
        p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
        p.life = life; p.max = life; p.r = r; p.c = color; p.g = g;
      }

      function estallar(x, y, n, color, pot) {
        for (var i = 0; i < n; i++) {
          var a = Math.random() * Math.PI * 2, s = rnd(pot * 0.3, pot);
          puff(x, y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.25, 0.6), rnd(1.5, 4), color, 500);
        }
      }

      function cargarNivel(i) {
        nivelIdx = i;
        nivel = NIVELES[i];
        plataformas = nivel.plataformas.map(function (p) {
          return {
            x: p.x, y: p.y, w: p.w, h: p.h,
            t: p.t || 'solid',
            bx: p.x, by: p.y,
            eje: p.eje || 'x', rango: p.rango || 0, vel: p.vel || 1, fase: p.fase || 0,
            dx: 0, dy: 0,
            estado: 'idle', timer: 0, temblor: 0
          };
        });
        espinas = nivel.espinas.map(function (s) { return { x: s[0], y: s[1], w: s[2], h: s[3] }; });
        checkpoints = nivel.checkpoints.map(function (c, k) {
          return { x: c[0], suelo: c[1], activo: false, idx: k };
        });
        meta = { x: nivel.meta[0], y: nivel.meta[1], w: nivel.meta[2], h: nivel.meta[3] };
        checkpointAct = null;
        reposicionar();
        camX = clamp(jug.x - VW * 0.35, 0, Math.max(0, nivel.w - VW));
        elLevel.textContent = (i + 1) + '/' + NIVELES.length;
        tiempoNivel = 0;
      }

      function reposicionar() {
        var desde = checkpointAct ? { x: checkpointAct.x, y: checkpointAct.suelo - PH - 2 }
                                  : { x: nivel.inicio[0], y: nivel.inicio[1] };
        jug = {
          x: desde.x, y: desde.y, w: PW, h: PH,
          vx: 0, vy: 0, cara: 1,
          enSuelo: false, sueloPlat: null,
          coyote: 0, buffer: 0, salto: false,
          sx: 1, sy: 1, fase: 0, parpadeo: 0
        };
      }

      function reiniciarNivel() {
        checkpointAct = null;
        muertes++;
        cargarNivel(nivelIdx);
        elDeaths.textContent = muertes;
        ctx.sfx('hit');
        shake = 0.5;
      }

      function morir() {
        if (estado !== 'playing') return;
        estado = 'dying';
        morirT = 0;
        muertes++;
        shake = 0.62;
        ctx.sfx('hit');
        estallar(jug.x + PW / 2, jug.y + PH / 2, 22, '#facc15', 300);
        estallar(jug.x + PW / 2, jug.y + PH / 2, 12, '#ff2d95', 220);
        elDeaths.textContent = muertes;
      }

      function completar() {
        if (estado !== 'playing') return;
        nivelesSuperados = Math.max(nivelesSuperados, nivelIdx + 1);
        ctx.sfx('win');
        estallar(meta.x + meta.w / 2, meta.y + meta.h / 2, 30, '#a3e635', 340);

        if (nivelIdx >= NIVELES.length - 1) { terminar(true); return; }

        estado = 'cleared';
        ovlClear.innerHTML =
          '<span class="ovl-kicker">' + nivel.nombre.toUpperCase() + '</span>' +
          '<h3 class="ovl-title">NIVEL ' + (nivelIdx + 1) + ' SUPERADO</h3>' +
          '<div class="big">' + tiempoNivel.toFixed(1) + 's</div>' +
          '<p class="ovl-sub">Total ' + tiempoTotal.toFixed(1) + ' s · ' + muertes + ' muertes</p>' +
          '<div class="row"><button class="btn btn-primary" data-next>▶ SIGUIENTE NIVEL</button>' +
          '<button class="btn btn-ghost" data-leave>SALIR</button></div>';
        ovlClear.hidden = false;
      }

      function terminar(ganado) {
        if (puntuado) return;
        puntuado = true;
        estado = 'finished';

        // puntuación: 500 por nivel + premio por rapidez (sin tiempo no hay bonus)
        var bonus = Math.max(0, 2000 - Math.round(tiempoTotal * 10));
        var score = Math.round((nivelesSuperados * 500 + bonus) * df.mult);

        if (ganado) ctx.setFlag('obby_beat');            // antes de puntuar
        var res = ctx.submitScore(score);
        elBest.textContent = res.best;
        ctx.sfx('over');

        ovlWin.innerHTML =
          '<h3>' + (ganado ? '¡CURSO COMPLETADO!' : '¡HASTA AQUÍ!') + '</h3>' +
          '<div class="big">' + res.score + '</div>' +
          (res.isRecord ? '<p class="record">🏆 ¡NUEVO RÉCORD!</p>'
                        : '<p>Récord: ' + res.best + '</p>') +
          '<p class="ovl-sub">' + nivelesSuperados + '/' + NIVELES.length + ' niveles · ' +
            tiempoTotal.toFixed(1) + ' s · ' + muertes + ' muertes</p>' +
          (res.coins ? '<p class="coins">+' + res.coins + ' 🪙</p>' : '') +
          (res.achievements && res.achievements.length
            ? '<p class="ovl-ach">' + res.achievements.map(function (a) { return a.icon + ' ' + a.title; }).join(' · ') + '</p>'
            : '') +
          '<div class="row">' +
            '<button class="btn btn-primary" data-retry>🔄 OTRA VEZ</button>' +
            '<button class="btn btn-ghost" data-leave>SALIR</button>' +
          '</div>';
        ovlWin.hidden = false;
      }

      /* --------------------------------------------------------- input */
      var izq = false, der = false, touchDir = 0, jumpHeld = false;

      function pressJump() {
        if (estado === 'ready') { empezar(); return; }
        if (estado === 'finished') { empezar(); return; }
        if (estado !== 'playing') return;
        jug.buffer = BUFFER;
        jumpHeld = true;
        intentarSalto();
      }

      function releaseJump() {
        jumpHeld = false;
        if (estado === 'playing' && jug.vy < 0) jug.vy *= CUT;
      }

      function intentarSalto() {
        if (jug.buffer <= 0) return;
        if (jug.enSuelo || jug.coyote > 0) {
          jug.vy = JUMP_V;
          jug.enSuelo = false; jug.sueloPlat = null;
          jug.coyote = 0; jug.buffer = 0;
          jug.sy = 1.26; jug.sx = 0.82;
          ctx.sfx('jump');
          for (var i = 0; i < 7; i++) {
            puff(jug.x + rnd(2, PW - 2), jug.y + PH, rnd(-80, 80), rnd(-40, 0), rnd(0.18, 0.36), rnd(1.5, 3.5), '#fde68a', 420);
          }
        }
      }

      function togglePause() {
        if (estado === 'playing') {
          estado = 'paused'; ovlPause.hidden = false; ctx.sfx('click');
        } else if (estado === 'paused') {
          estado = 'playing'; ovlPause.hidden = true; last = 0; ctx.sfx('click');
        }
      }

      function empezar() {
        df = DIFFS[diff];
        elDiff.textContent = df.label;
        muertes = 0; tiempoTotal = 0; puntuado = false; puntuando = true;
        nivelesSuperados = 0;
        parts = nuevasParticulas(); partIdx = 0;
        shake = 0;
        cargarNivel(0);
        elDeaths.textContent = '0';
        elTime.textContent = '0.0';
        elBest.textContent = ctx.best;
        ovlReady.hidden = true;
        ovlClear.hidden = true;
        ovlWin.hidden = true;
        estado = 'playing';
        ctx.sfx('click');
      }

      function onKey(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
          if (!e.repeat) pressJump();
          e.preventDefault();
        } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { izq = true; e.preventDefault(); }
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') { der = true; e.preventDefault(); }
        else if (k === 'p' || k === 'P') togglePause();
        else if (k === 'r' || k === 'R') { if (estado === 'playing') reiniciarNivel(); }
        else if (k === 'Enter' && (estado === 'ready' || estado === 'finished')) empezar();
      }

      function onKeyUp(e) {
        if (!document.body.contains(canvas)) return;
        var k = e.key;
        if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') releaseJump();
        else if (k === 'ArrowLeft' || k === 'a' || k === 'A') izq = false;
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') der = false;
      }

      function onPointerDown(e) {
        if (e.target.closest && e.target.closest('[data-pad]')) return;
        if (e.target.closest && e.target.closest('.ovl')) return;
        pressJump();
        if (e.cancelable) e.preventDefault();
      }
      function onPointerUp(e) {
        if (e.target.closest && e.target.closest('[data-pad]')) return;
        releaseJump();
      }

      function padDown(e) {
        var b = e.target.closest('[data-dir]');
        if (b) { touchDir = Number(b.getAttribute('data-dir')); if (e.cancelable) e.preventDefault(); return; }
        if (e.target.closest('[data-jump]')) { pressJump(); if (e.cancelable) e.preventDefault(); }
      }
      function padUp() { touchDir = 0; releaseJump(); }

      /* ------------------------------------------------------- update */
      function update(dt) {
        var i, p;

        /* partículas siempre */
        for (i = 0; i < PARTS; i++) {
          var pt = parts[i];
          if (!pt.on) continue;
          pt.life -= dt;
          if (pt.life <= 0) { pt.on = false; continue; }
          pt.vy += pt.g * dt;
          pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        }

        if (shake > 0) shake = Math.max(0, shake - dt * 1.7);

        if (estado === 'dying') {
          morirT += dt;
          if (morirT >= TIEMPO_RESPAWN) {
            cargarNivel(nivelIdx);
            estado = 'playing';
          }
          return;
        }

        if (estado !== 'playing') return;

        tiempoNivel += dt;
        tiempoTotal += dt;
        elTime.textContent = tiempoTotal.toFixed(1);

        /* --- plataformas: calcular desplazamiento de este fotograma --- */
        for (i = 0; i < plataformas.length; i++) {
          p = plataformas[i];
          var px = p.x, py = p.y;
          if (p.t === 'move') {
            var o = Math.sin(tiempoNivel * p.vel + p.fase) * p.rango;
            p.x = p.bx + (p.eje === 'x' ? o : 0);
            p.y = p.by + (p.eje === 'y' ? o : 0);
          }
          p.dx = p.x - px; p.dy = p.y - py;

          if (p.t === 'crumble') {
            if (p.estado === 'shaking') {
              p.timer -= dt;
              p.temblor = 6;
              if (p.timer <= 0) {
                p.estado = 'gone';
                p.timer = 2;                  // reaparece a los 2 s
                estallar(p.x + p.w / 2, p.y + p.h / 2, 14, '#facc15', 190);
                ctx.sfx('drop');
              }
            } else if (p.estado === 'gone') {
              p.timer -= dt;
              if (p.timer <= 0) { p.estado = 'idle'; p.temblor = 0; }
            } else if (p.temblor > 0) {
              p.temblor = Math.max(0, p.temblor - dt * 14);
            }
          }
        }

        /* --- arrastrar al jugador con la plataforma en la que pisa --- */
        if (jug.enSuelo && jug.sueloPlat) {
          jug.x += jug.sueloPlat.dx;
          jug.y += jug.sueloPlat.dy;
        }

        /* --- input horizontal --- */
        var dir = ((izq ? -1 : 0) + (der ? 1 : 0) + touchDir);
        dir = clamp(dir, -1, 1);
        var acc = jug.enSuelo ? ACC_TIERRA : ACC_AIRE;
        if (dir !== 0) {
          jug.vx += dir * acc * dt;
          jug.vx = clamp(jug.vx, -RUN, RUN);
          jug.cara = dir;
        } else if (jug.enSuelo) {
          var f = FRICC * dt;
          if (Math.abs(jug.vx) <= f) jug.vx = 0; else jug.vx -= Math.sign(jug.vx) * f;
        } else {
          jug.vx *= Math.pow(0.12, dt);        // roce leve en el aire
        }

        /* --- salto --- */
        if (jug.buffer > 0) jug.buffer -= dt;
        if (jug.coyote > 0) jug.coyote -= dt;
        intentarSalto();

        /* --- gravedad --- */
        jug.vy += GRAV * dt;
        if (jug.vy > 1500) jug.vy = 1500;

        var eraSuelo = jug.enSuelo;
        var platAntes = jug.sueloPlat;
        jug.enSuelo = false;
        jug.sueloPlat = null;

        /* --- mover X y resolver --- */
        jug.x += jug.vx * dt;
        if (jug.x < 0) { jug.x = 0; jug.vx = 0; }
        for (i = 0; i < plataformas.length; i++) {
          p = plataformas[i];
          if (!solida(p)) continue;
          if (choca(jug, p)) {
            if (jug.vx > 0) jug.x = p.x - PW; else if (jug.vx < 0) jug.x = p.x + p.w;
            jug.vx = 0;
          }
        }

        /* --- mover Y y resolver --- */
        jug.y += jug.vy * dt;
        for (i = 0; i < plataformas.length; i++) {
          p = plataformas[i];
          if (!solida(p)) continue;
          if (choca(jug, p)) {
            if (jug.vy > 0) {
              if (p.t === 'bounce') {
                jug.y = p.y - PH;
                jug.vy = BOUNCE_V;
                jug.sy = 1.35; jug.sx = 0.78;
                ctx.sfx('double');
                estallar(jug.x + PW / 2, p.y, 12, '#ff2d95', 240);
                p.temblor = 8;
                continue;
              }
              jug.y = p.y - PH;
              jug.vy = 0;
              jug.enSuelo = true;
              jug.sueloPlat = p;
              if (!eraSuelo) {                 // aterrizaje
                jug.sy = 0.7; jug.sx = 1.32;
                shake = Math.min(shake + 0.1, 0.34);
                ctx.sfx('click');
                for (var d = 0; d < 8; d++) {
                  puff(jug.x + rnd(0, PW), p.y, rnd(-150, -20), rnd(-70, -8), rnd(0.18, 0.4), rnd(1.5, 3.5), '#fde68a', 320);
                }
              }
              if (p.t === 'crumble' && p.estado === 'idle') {
                p.estado = 'shaking'; p.timer = 0.35;
              }
            } else if (jug.vy < 0) {
              jug.y = p.y + p.h;
              jug.vy = 0;
            }
          }
        }

        if (jug.enSuelo) {
          jug.coyote = COYOTE;
          jug.fase += dt * 13 * (Math.abs(jug.vx) / RUN + 0.35);
          if (Math.abs(jug.vx) > 40 && Math.random() < 0.35) {
            puff(jug.x + PW / 2, jug.y + PH, rnd(-40, 40), rnd(-30, -5), rnd(0.16, 0.32), rnd(1.4, 3), '#fde68a', 300);
          }
        } else if (eraSuelo && platAntes) {
          jug.coyote = COYOTE;
        }

        /* --- peligros --- */
        if (jug.y > CAIDA_Y) { morir(); return; }

        for (i = 0; i < espinas.length; i++) {
          if (choca(jug, espinas[i])) { morir(); return; }
        }

        /* --- checkpoints (desactivados en DIFÍCIL y BRUTAL) --- */
        if (df.checkpoints) {
          for (i = 0; i < checkpoints.length; i++) {
            var c = checkpoints[i];
            var caja = { x: c.x - 10, y: c.suelo - 74, w: 40, h: 74 };
            if (!c.activo && choca(jug, caja)) {
              for (var q = 0; q <= i; q++) checkpoints[q].activo = true;
              c.activo = true;
              checkpointAct = c;
              ctx.sfx('coin');
              estallar(c.x + 8, c.suelo - 60, 16, '#a3e635', 200);
            }
          }
        }

        /* --- meta --- */
        if (choca(jug, meta)) { completar(); return; }

        /* --- cámara --- */
        var objetivo = clamp(jug.x + PW / 2 - VW * 0.38, 0, Math.max(0, nivel.w - VW));
        camX = lerp(camX, objetivo, Math.min(1, dt * 7));

        /* --- animación --- */
        jug.sx += (1 - jug.sx) * Math.min(1, dt * 14);
        jug.sy += (1 - jug.sy) * Math.min(1, dt * 14);
      }

      function solida(p) {
        return p.t !== 'crumble' || p.estado !== 'gone';
      }

      /* ---------------------------------------------------------- dibujo */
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

      function fondo(t) {
        var g = c2.createLinearGradient(0, 0, 0, VH);
        g.addColorStop(0, '#0a0722');
        g.addColorStop(0.6, '#160e3a');
        g.addColorStop(1, '#07070f');
        c2.fillStyle = g;
        c2.fillRect(-20, -20, VW + 40, VH + 40);

        for (var i = 0; i < ESTRELLAS.length; i++) {
          var s = ESTRELLAS[i];
          var sx = ((s.x - camX * 0.06) % 2400 + 2400) % 2400;
          if (sx > VW) continue;
          c2.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 1.6 + s.p));
          c2.fillStyle = '#dbeafe';
          c2.beginPath(); c2.arc(sx, s.y, s.r, 0, Math.PI * 2); c2.fill();
        }
        c2.globalAlpha = 1;

        // luna
        var lx = 780 - camX * 0.03, ly = 96;
        c2.save();
        c2.shadowColor = '#a855f7'; c2.shadowBlur = 55;
        c2.fillStyle = '#c4b5fd';
        c2.beginPath(); c2.arc(lx, ly, 46, 0, Math.PI * 2); c2.fill();
        c2.restore();
        c2.fillStyle = '#160e3a';
        c2.beginPath(); c2.arc(lx + 18, ly - 12, 40, 0, Math.PI * 2); c2.fill();

        // colinas (2 capas)
        colinas(0.12, 150, 300, '#150f36', 'rgba(168,85,247,.45)');
        colinas(0.3, 92, 372, '#0d0a26', 'rgba(34,211,238,.4)');
      }

      function colinas(factor, spacing, baseY, fill, stroke) {
        var off = camX * factor;
        var idx = Math.floor(off / spacing);
        var shift = off - idx * spacing;
        c2.beginPath();
        c2.moveTo(-spacing, baseY);
        for (var i = -1; i <= VW / spacing + 1; i++) {
          var n = ((idx + i) % COLINAS.length + COLINAS.length) % COLINAS.length;
          var x = i * spacing - shift;
          c2.lineTo(x, baseY - 130 * COLINAS[n]);
          c2.lineTo(x + spacing / 2, baseY);
        }
        c2.lineTo(VW + spacing, baseY);
        c2.closePath();
        c2.fillStyle = fill; c2.fill();
        c2.strokeStyle = stroke; c2.lineWidth = 2; c2.stroke();
      }

      function dibujarPlataforma(p, t) {
        var x = p.x, y = p.y;
        if (p.t === 'crumble' && p.temblor > 0) x += rnd(-p.temblor, p.temblor);
        if (p.t === 'crumble' && p.estado === 'gone') return;

        var alpha = 1;
        if (p.t === 'crumble' && p.estado === 'shaking') alpha = 0.55 + 0.45 * Math.abs(Math.sin(t * 40));

        c2.save();
        c2.globalAlpha = alpha;

        var grosor = p.t === 'bounce' ? '#ff2d95' : (p.t === 'move' ? '#22d3ee' : '#facc15');

        var g = c2.createLinearGradient(0, y, 0, y + p.h);
        g.addColorStop(0, '#1b1740');
        g.addColorStop(1, '#0b0a20');
        c2.fillStyle = g;
        rr(x, y, p.w, p.h, 5);
        c2.fill();

        // borde superior neón
        c2.strokeStyle = grosor;
        c2.lineWidth = 3;
        c2.shadowColor = grosor;
        c2.shadowBlur = 14;
        c2.beginPath();
        c2.moveTo(x + 3, y + 1.5);
        c2.lineTo(x + p.w - 3, y + 1.5);
        c2.stroke();
        c2.shadowBlur = 0;

        c2.strokeStyle = 'rgba(255,255,255,.16)';
        c2.lineWidth = 1;
        rr(x + .5, y + .5, p.w - 1, p.h - 1, 5);
        c2.stroke();

        if (p.t === 'crumble') {
          c2.strokeStyle = 'rgba(255,255,255,.24)';
          c2.lineWidth = 1.4;
          c2.beginPath();
          c2.moveTo(x + p.w * 0.3, y + 3);
          c2.lineTo(x + p.w * 0.44, y + p.h - 3);
          c2.moveTo(x + p.w * 0.66, y + 3);
          c2.lineTo(x + p.w * 0.55, y + p.h - 3);
          c2.stroke();
        }

        if (p.t === 'move') {
          c2.fillStyle = '#22d3ee';
          var marcas = Math.max(2, Math.floor(p.w / 34));
          for (var m = 0; m < marcas; m++) {
            var mx = x + (m + 0.5) * (p.w / marcas);
            c2.beginPath();
            if (p.eje === 'x') {
              c2.moveTo(mx - 5, y + p.h * 0.55); c2.lineTo(mx + 5, y + p.h * 0.55);
              c2.moveTo(mx + 5, y + p.h * 0.55); c2.lineTo(mx + 1, y + p.h * 0.35);
              c2.moveTo(mx + 5, y + p.h * 0.55); c2.lineTo(mx + 1, y + p.h * 0.75);
            } else {
              c2.moveTo(mx, y + p.h * 0.3); c2.lineTo(mx, y + p.h * 0.8);
              c2.moveTo(mx, y + p.h * 0.3); c2.lineTo(mx - 4, y + p.h * 0.45);
              c2.moveTo(mx, y + p.h * 0.3); c2.lineTo(mx + 4, y + p.h * 0.45);
            }
            c2.stroke();
          }
          c2.strokeStyle = '#22d3ee';
          c2.lineWidth = 1.6;
          c2.stroke();
        }

        if (p.t === 'bounce') {
          c2.strokeStyle = '#ff2d95';
          c2.lineWidth = 2.5;
          c2.beginPath();
          for (var s = 0; s <= 6; s++) {
            var sx2 = x + 8 + s * ((p.w - 16) / 6);
            var sy2 = y + p.h - 4 - (s % 2 ? 0 : 7);
            if (s === 0) c2.moveTo(sx2, sy2); else c2.lineTo(sx2, sy2);
          }
          c2.stroke();
        }

        c2.restore();
      }

      function dibujarEspina(s) {
        var g = c2.createLinearGradient(0, s.y, 0, s.y + s.h);
        g.addColorStop(0, '#ff2d95');
        g.addColorStop(1, '#7c1d6f');
        c2.fillStyle = g;
        c2.beginPath();
        var n = Math.max(1, Math.round(s.w / 22));
        var ancho = s.w / n;
        for (var i = 0; i < n; i++) {
          var x0 = s.x + i * ancho;
          c2.moveTo(x0, s.y + s.h);
          c2.lineTo(x0 + ancho / 2, s.y);
          c2.lineTo(x0 + ancho, s.y + s.h);
        }
        c2.closePath();
        c2.fill();
        c2.strokeStyle = 'rgba(255,255,255,.5)';
        c2.lineWidth = 1.2;
        c2.stroke();
      }

      function dibujarCheckpoint(c, t) {
        var activo = c.activo;
        var col = !df.checkpoints ? '#475569' : (activo ? '#a3e635' : '#64748b');
        c2.save();
        c2.strokeStyle = col;
        c2.lineWidth = 4;
        c2.shadowColor = col;
        c2.shadowBlur = activo ? 16 : 0;
        c2.beginPath();
        c2.moveTo(c.x, c.suelo);
        c2.lineTo(c.x, c.suelo - 72);
        c2.stroke();
        c2.shadowBlur = 0;

        var ondeo = activo ? Math.sin(t * 6) * 4 : 0;
        c2.fillStyle = col;
        c2.beginPath();
        c2.moveTo(c.x + 2, c.suelo - 72);
        c2.lineTo(c.x + 36 + ondeo, c.suelo - 60);
        c2.lineTo(c.x + 2, c.suelo - 46);
        c2.closePath();
        c2.fill();
        c2.restore();
      }

      function dibujarMeta(t) {
        c2.save();
        var pulso = 0.6 + 0.4 * Math.sin(t * 4);
        c2.shadowColor = '#a3e635';
        c2.shadowBlur = 26 * pulso;
        c2.strokeStyle = '#a3e635';
        c2.lineWidth = 5;
        c2.beginPath();
        c2.moveTo(meta.x + 3, meta.y + meta.h);
        c2.lineTo(meta.x + 3, meta.y);
        c2.stroke();
        c2.shadowBlur = 0;
        c2.fillStyle = '#a3e635';
        c2.beginPath();
        c2.moveTo(meta.x + 5, meta.y + 2);
        c2.lineTo(meta.x + meta.w + 8 + Math.sin(t * 5) * 4, meta.y + 18);
        c2.lineTo(meta.x + 5, meta.y + 34);
        c2.closePath();
        c2.fill();
        c2.restore();
      }

      function dibujarJugador(t) {
        var p = jug;
        var cx = p.x + PW / 2, cy = p.y + PH / 2;
        var parpadea = estado === 'dying' && Math.floor(morirT * 22) % 2 === 0;
        if (parpadea) return;

        c2.save();
        c2.translate(cx, cy);
        c2.scale(p.sx, p.sy);
        c2.translate(-cx, -cy);

        var g = c2.createLinearGradient(0, p.y, 0, p.y + PH);
        g.addColorStop(0, '#fde68a');
        g.addColorStop(1, '#d97706');
        c2.shadowColor = '#facc15';
        c2.shadowBlur = 22;
        c2.fillStyle = g;
        rr(p.x, p.y, PW, PH, 8);
        c2.fill();
        c2.shadowBlur = 0;
        c2.strokeStyle = 'rgba(255,255,255,.4)';
        c2.lineWidth = 1.4;
        c2.stroke();

        // visor
        c2.fillStyle = '#1a1206';
        rr(p.x + 5, p.y + 9, PW - 11, 10, 4);
        c2.fill();
        c2.fillStyle = p.cara > 0 ? '#a3e635' : '#22d3ee';
        c2.fillRect(p.cara > 0 ? p.x + PW - 13 : p.x + 6, p.y + 12, 7, 4);

        // piernas
        c2.fillStyle = '#92400e';
        if (p.enSuelo && Math.abs(p.vx) > 30) {
          var sw = Math.sin(p.fase) * 5;
          rr(p.x + 4, p.y + PH - 8 + sw, 9, 9, 3); c2.fill();
          rr(p.x + PW - 13, p.y + PH - 8 - sw, 9, 9, 3); c2.fill();
        } else {
          rr(p.x + 4, p.y + PH - 9, 9, 9, 3); c2.fill();
          rr(p.x + PW - 13, p.y + PH - 9, 9, 9, 3); c2.fill();
        }
        c2.restore();
      }

      function draw(t) {
        c2.setTransform(1, 0, 0, 1, 0, 0);
        c2.fillStyle = '#04050c';
        c2.fillRect(0, 0, canvas.width, canvas.height);
        c2.setTransform(scale, 0, 0, scale, offX, offY);
        c2.save();
        c2.beginPath(); c2.rect(0, 0, VW, VH); c2.clip();

        if (shake > 0) c2.translate(rnd(-1, 1) * shake * 14, rnd(-1, 1) * shake * 14);

        fondo(t);

        c2.save();
        c2.translate(-Math.round(camX), 0);

        // marco inferior del nivel
        c2.fillStyle = '#07060f';
        c2.fillRect(-40, 540, (nivel ? nivel.w : VW) + 80, 200);

        var i;
        if (plataformas) for (i = 0; i < plataformas.length; i++) {
          var p = plataformas[i];
          if (p.x + p.w < camX - 60 || p.x > camX + VW + 60) continue;
          dibujarPlataforma(p, t);
        }
        if (espinas) for (i = 0; i < espinas.length; i++) {
          var s = espinas[i];
          if (s.x + s.w < camX - 60 || s.x > camX + VW + 60) continue;
          dibujarEspina(s);
        }
        if (checkpoints) for (i = 0; i < checkpoints.length; i++) dibujarCheckpoint(checkpoints[i], t);
        if (meta) dibujarMeta(t);

        // partículas (en espacio de nivel)
        for (i = 0; i < PARTS; i++) {
          var q = parts[i];
          if (!q.on) continue;
          c2.globalAlpha = Math.max(0, q.life / q.max);
          c2.fillStyle = q.c;
          c2.beginPath(); c2.arc(q.x, q.y, q.r, 0, Math.PI * 2); c2.fill();
        }
        c2.globalAlpha = 1;

        if (jug) dibujarJugador(t);

        c2.restore();

        // aviso de nombre de nivel al entrar
        if (estado === 'playing' && tiempoNivel < 1.8) {
          c2.save();
          c2.globalAlpha = clamp(1.8 - tiempoNivel, 0, 1);
          c2.textAlign = 'center';
          c2.textBaseline = 'middle';
          c2.font = "900 34px 'Orbitron',sans-serif";
          c2.fillStyle = '#facc15';
          c2.shadowColor = '#facc15';
          c2.shadowBlur = 30;
          c2.fillText((nivelIdx + 1) + ' · ' + nivel.nombre.toUpperCase(), VW / 2, 96);
          c2.restore();
        }

        // viñeta
        var v = c2.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VH);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,.42)');
        c2.fillStyle = v;
        c2.fillRect(0, 0, VW, VH);

        c2.restore();
      }

      /* ------------------------------------------------------------- loop */
      function loop(ts) {
        raf = requestAnimationFrame(loop);
        if (!last) last = ts;
        var dt = Math.min((ts - last) / 1000, 0.033);
        last = ts;
        if (estado !== 'paused' && estado !== 'cleared' && estado !== 'ready' && estado !== 'finished') update(dt);
        draw(ts / 1000);
      }

      /* --------------------------------------------------------- eventos */
      var onWinKey = function (e) { onKey(e); };
      var onWinKeyUp = function (e) { onKeyUp(e); };
      var onBlur = function () { if (estado === 'playing') togglePause(); };
      var onCanvasDown = function (e) { onPointerDown(e); };
      var onCanvasUp = function (e) { onPointerUp(e); };
      var onPadDown = function (e) { padDown(e); };
      var onPadUp = function () { padUp(); };

      window.addEventListener('keydown', onWinKey, { passive: false });
      window.addEventListener('keyup', onWinKeyUp);
      window.addEventListener('blur', onBlur);
      canvas.addEventListener('pointerdown', onCanvasDown);
      canvas.addEventListener('pointerup', onCanvasUp);
      canvas.addEventListener('pointercancel', onCanvasUp);
      pad.addEventListener('pointerdown', onPadDown);
      pad.addEventListener('pointerup', onPadUp);
      pad.addEventListener('pointercancel', onPadUp);
      pad.addEventListener('pointerleave', onPadUp);

      root.querySelector('[data-start]').addEventListener('click', function (e) {
        e.stopPropagation(); empezar();
      });

      /* dificultad en la pantalla de inicio (delegación) */
      ovlReady.addEventListener('click', function (e) {
        var b = e.target.closest('[data-diff]');
        if (!b) return;
        var d = b.getAttribute('data-diff');
        if (!DIFFS[d] || d === diff) return;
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
      ovlPause.querySelector('[data-leave]').addEventListener('click', function (e) {
        e.stopPropagation(); ctx.close();
      });
      ovlClear.addEventListener('click', function (e) {
        if (e.target.closest('[data-next]')) {
          e.stopPropagation();
          nivelesSuperados = nivelIdx + 1;
          ovlClear.hidden = true;
          cargarNivel(nivelIdx + 1);
          estado = 'playing';
          ctx.sfx('click');
        }
        if (e.target.closest('[data-leave]')) { e.stopPropagation(); ctx.close(); }
      });
      ovlWin.addEventListener('click', function (e) {
        if (e.target.closest('[data-retry]')) { e.stopPropagation(); empezar(); }
        if (e.target.closest('[data-leave]')) { e.stopPropagation(); ctx.close(); }
      });

      var ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(function () { resize(); });
        ro.observe(stage);
      }
      window.addEventListener('resize', resize);

      /* --------------------------------------------------------- arranque */
      estado = 'ready';
      muertes = 0; tiempoTotal = 0; tiempoNivel = 0;
      nivelesSuperados = 0; puntuado = false;
      parts = nuevasParticulas(); partIdx = 0;
      shake = 0;
      cargarNivel(0);
      elDeaths.textContent = '0';
      elBest.textContent = ctx.best;
      resize();
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          if (!puntuado && nivelesSuperados > 0) {
            try { terminar(false); } catch (e) { /* nada */ }
          }
          cancelAnimationFrame(raf);
          window.removeEventListener('keydown', onWinKey);
          window.removeEventListener('keyup', onWinKeyUp);
          window.removeEventListener('blur', onBlur);
          window.removeEventListener('resize', resize);
          canvas.removeEventListener('pointerdown', onCanvasDown);
          canvas.removeEventListener('pointerup', onCanvasUp);
          canvas.removeEventListener('pointercancel', onCanvasUp);
          pad.removeEventListener('pointerdown', onPadDown);
          pad.removeEventListener('pointerup', onPadUp);
          pad.removeEventListener('pointercancel', onPadUp);
          pad.removeEventListener('pointerleave', onPadUp);
          if (ro) ro.disconnect();
        }
      };
    }
  });

})();
