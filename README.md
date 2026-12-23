# 🕹️ NEON ARCADE

Página web de videojuegos con estética **neón oscura**, hecha **sin frameworks ni dependencias**:
solo HTML, CSS y JavaScript puro. Abre `index.html` en el navegador y juega.

```
doble clic en index.html  →  listo
```

No necesitas servidor, ni `npm install`, ni internet (salvo para la tipografía de Google Fonts,
que tiene respaldo si no hay conexión).

---

## 🎮 Qué incluye

| | |
|---|---|
| **Catálogo modular** | Tarjetas con miniatura, categoría, dificultad, rating y récord |
| **Búsqueda + filtros** | Por texto, por categoría, favoritos y recientes |
| **Progresión** | Monedas, nivel con barra XP y **16 logros** (todo en `localStorage`) |
| **Sonido** | Efectos con WebAudio, botón de silenciar |
| **Suika Game** 🍉 | Motor de físicas propio: gravedad, colisiones circulares, fusiones y línea de peligro. 3 dificultades (tablero cada vez más estrecho) |
| **Neon Runner** 🏃 | Endless runner con coyote time, salto variable, doble salto, hit-stop, partículas y parallax en 4 capas. 3 dificultades |
| **Neon Defense** 🛡️ | Tower Defense con 4 torres mejorables, 6 tipos de enemigo y **20 / 24 / 28 oleadas** según dificultad |
| **Neon Obby** 🧗 | Plataforma estilo Roblox: **16 niveles**, checkpoints, plataformas móviles, que se desmoronan y pedales de rebote. 3 dificultades |
| **Neon Survivor** ⚔️ | Oleadas tipo *Vampire Survivors*: 5 armas automáticas, 6 pasivas y **elige 1 de 3 mejoras** al subir de nivel. 3 dificultades |
| **Neon Breakout** 🧱 | Rompe-muros arcade: **12 muros**, 5 tipos de ladrillo y potenciadores (multi-pelota, láser, imán…). 3 dificultades |

### Modos de dificultad

Los seis juegos tienen en su pantalla de inicio un selector **NORMAL / DIFÍCIL / BRUTAL**
(estilos compartidos en `css/games/difficulty.css`). **NORMAL es siempre el juego clásico**;
las otras dos multiplican la puntuación final (×1,5 y ×2) a cambio de más presión:

| Juego | NORMAL | DIFÍCIL (×1,5) | BRUTAL (×2) |
|---|---|---|---|
| **Suika** | tablero completo | tablero al 78 % de ancho, línea de peligro más baja | tablero al 62 %, línea aún más baja |
| **Runner** | curva clásica (reacción 0,98 s) | rampa ×1,35 · reacción 0,88 s · huecos ×0,82 | rampa ×1,75 · reacción 0,80 s · huecos ×0,70 |
| **Neon Defense** | 340 oro, 20 vidas, 20 oleadas | 300 oro, 15 vidas, 24 oleadas · PV ×1,4 · vel ×1,1 | 260 oro, 10 vidas, 28 oleadas · PV ×1,9 · vel ×1,2 |
| **Neon Obby** | con checkpoints | **sin checkpoints** (al morir, al inicio del nivel) | **sin checkpoints** |
| **Neon Survivor** | oleadas clásicas, jefe a los 2:00 | +40 % enemigos · PV ×1,35 · daño recibido ×1,3 · jefe a 1:45 | +90 % enemigos · PV ×1,7 · daño ×1,6 · jefe a 1:30 + mini-jefe |
| **Neon Breakout** | pala normal | pala −20 % · pelota +12 % · menos cápsulas | pala −35 % · pelota +25 % · aún menos cápsulas |

### Detalles "de producto" del Runner

- **Entrada honesta**: *coyote time* (110 ms), *buffer de salto* (140 ms), salto variable
  (soltar antes corta la subida) y doble salto. Es lo que hace que un salto se sienta justo.
- **Estados**: `listo → jugando → muriendo → muerto` + pausa. Nada arranca solo: hay
  pantalla de inicio, y morir tiene *hit-stop* de 130 ms antes de la animación de derrota.
- **Dificultad justa**: el tiempo de reacción baja de 1,55 s a 0,98 s gradualmente, y tras
  un hueco, un dron o una pila se amplía el hueco siguiente (1,3–1,55×) para que nunca
  haya una combinación imposible. En DIFÍCIL y BRUTAL esa curva se acelera y el suelo de
  reacción baja a 0,88 s / 0,80 s, con huecos más cortos pero siempre jugables.
- **Lienzo adaptable**: la altura lógica fija (540 px) y el ancho se deriva de la relación
  de aspecto del contenedor (16/9 en escritorio, 4/3 en móvil), así que en el móvil el
  juego ocupa la anchura completa en vez de una tira minúscula.
- **Juice**: sacudida de cámara, estela a alta velocidad, polvo al aterrizar, chispas al
  recoger monedas, líneas de velocidad, viñeta dinámica, textos flotantes (`+25`) y
  avisos de hito (`250 m`, `¡Maratón!`).

### Detalles "de producto" del Obby

- **Salto honesto**: *coyote time* (100 ms), *buffer de salto* (120 ms), salto variable
  (soltar corta la velocidad a ×0,45) y aceleración distinta en tierra y en el aire.
- **16 niveles** diseñados a mano dentro de límites comprobables: hueco ≤ 200 px y
  subida ≤ 130 px (el salto cubre ≈ 220 px y sube ≈ 161 px), así ningún salto es imposible.
  Los niveles 9–16 encadenan rebotes, cintas móviles, plataformas rotas y pasarelas mínimas.
- **Checkpoints** con banderín: al morir reapareces en el último tocado, no al principio.
  En DIFÍCIL y BRUTAL los checkpoints se desactivan (se ven apagados) y se vuelve al inicio
  del nivel, con multiplicador de puntuación ×1,5 / ×2.
- **Tipos de plataforma**: fija, móvil (arrastra al jugador), que se desmorona (0,35 s
  tras pisarla) y pedal de rebote. Las espinas matan al contacto.
- **Mando táctil** flotante (◀ ▶ ▲) que solo aparece en pantallas táctiles.

### Detalles "de producto" del Survivor

- **Bucle central**: mover → matar → gemas de XP → **subir de nivel → elegir 1 de 3
  cartas** → repetir. El overlay de mejora pausa la partida para que decidas sin prisa.
- **Armas**: Pulso (anillo), Llamas (cono corto), Rayo (cadena a 3 enemigos), Órbita
  (3 orbes) y Boomerang (atraviesa). **Pasivas**: velocidad, daño, cadencia, vida máx,
  ímán y regeneración. Cada mejora llega hasta nivel 5.
- **Jefe** a los 2:00 (750 PV, 40 gemas) y **victoria a los 4:00** en todas las dificultades.
  En DIFÍCIL el jefe llega a 1:45; en BRUTAL a 1:30 y además aparece un mini-jefe a 2:30.
- **Sensibilidad táctil**: *stick* virtual — tocas donde quieras y el vector es el delta
  respecto al punto de toque, así el pulgar no tapa al personaje.

### Detalles "de producto" del Breakout

- **Rebote justo**: la pelota sale según dónde golpee la pala (offset −1..1 → ±58°) y
  nunca queda horizontal pura, así que no hay trampas ni puntos muertos.
- **12 muros** con `normal / duro / muyduro / oro / acero`; el acero no cuenta para
  limpiar el muro, así que hay que buscar el hueco.
- **Potenciadores**: pala ×1,6 · multi-pelota · pelota lenta · vida extra · láser.
  Aparecen al 22 % de destruir un ladrillo (15 % en DIFÍCIL, 10 % en BRUTAL) y se recogen
  dejándolos caer encima. En DIFÍCIL / BRUTAL la pala es un 20 % / 35 % más estrecha y la
  pelota un 12 % / 25 % más rápida.

---

## 📁 Estructura

```
JUEGO1.0/
├── index.html              ← página principal y modal de juegos
├── css/
│   ├── styles.css          ← tema neón, tarjetas, modal, overlays, responsive
│   └── games/              ← estilos propios de los juegos
│       ├── difficulty.css  ← selector NORMAL / DIFÍCIL / BRUTAL (compartido)
│       ├── suika.css
│       ├── runner.css
│       ├── tower.css
│       ├── obby.css
│       ├── survivor.css
│       └── breakout.css
├── js/
│   ├── core.js             ← Store, logros, sonido y GameRegistry
│   ├── app.js              ← interfaz: catálogo, filtros, modal
│   └── games/
│       ├── suika.js        ← juego 1 · puzzle
│       ├── runner.js       ← juego 2 · reflejos
│       ├── tower.js        ← juego 3 · estrategia
│       ├── obby.js         ← juego 4 · plataformas
│       ├── survivor.js     ← juego 5 · oleadas
│       └── breakout.js     ← juego 6 · arcade
├── SPEC-JUEGOS.md          ← contrato para añadir juegos sin romper nada
├── render.yaml             ← Blueprint de Render (Static Site, sin build)
├── scripts/
│   └── dev-server.js       ← servidor local con recarga automática (Node puro)
├── test/
│   ├── smoke.test.js       ← 36 pruebas del núcleo
│   ├── dom.test.js         ← 162 pruebas de integración (simula el DOM)
│   └── assets.check.js     ← 14 comprobaciones estáticas de la página
└── README.md
```

**Orden de los `<script>`** en `index.html` importa:

```html
<script src="js/core.js"></script>            <!-- 1. registro y utilidades -->
<script src="js/games/suika.js"></script>      <!-- 2. cada juego se registra solo -->
<script src="js/games/runner.js"></script>     <!-- 2. -->
<script src="js/games/tower.js"></script>      <!-- 2. -->
<script src="js/games/obby.js"></script>       <!-- 2. -->
<script src="js/games/survivor.js"></script>   <!-- 2. -->
<script src="js/games/breakout.js"></script>   <!-- 2. -->
<script src="js/app.js"></script>              <!-- 3. la interfaz pinta el catálogo -->
```

Los `<link>` de `css/games/*.css` van en el `<head>`, después de `styles.css`.

### El sistema de overlays

Todos los juegos comparten una capa superpuesta dentro de `.stage`:

```html
<div class="stage stage--runner">
  <canvas></canvas>
  <div class="ovl ovl-ready" data-ovl="ready">…</div>   <!-- pantalla de inicio -->
  <div class="ovl" data-ovl="pause" hidden>…</div>      <!-- pausa -->
  <div class="ovl" data-ovl="dead"  hidden></div>       <!-- derrota (se rellena en JS) -->
</div>
```

`.ovl` se oculta con el atributo `hidden`. Hay modificadores: `.ovl-ready` (fondo más
claro), `.ovl-title`, `.ovl-kicker`, `.ovl-keys`, `.ovl-sub`, `.ovl-ach`. El modal se
abre **antes** de llamar a `mount()`, para que los juegos puedan medir su lienzo con
`getBoundingClientRect()` (`.modal` es `display:none` hasta `.open`).

---

## ➕ Cómo agregar un juego nuevo

### Paso 1 — Crea `js/games/mi-juego.js`

```js
(function () {
  'use strict';

  GameRegistry.register({
    id: 'mi-juego',              // único en todo el sitio (sin espacios ni tildes)
    title: 'Mi Juego',
    emoji: '🚀',
    category: 'Acción',          // aparece como chip de filtro automáticamente
    difficulty: 'Fácil',         // 'Fácil' | 'Media' | 'Difícil'
    rating: 4.5,                 // 0 a 5
    description: 'Texto corto para la tarjeta del catálogo.',
    color: '#22d3ee',            // color neón de la tarjeta
    tags: ['correr', 'infinito'], // sirve para la búsqueda
    controls: 'Espacio para saltar',

    mount(root, ctx) {
      // `root` es el contenedor donde va tu juego
      root.innerHTML =
        '<div class="game">' +
          '<div class="hud">' +
            '<div class="hud-box"><span>Puntos</span><b data-s="score">0</b></div>' +
          '</div>' +
          '<div class="stage stage--mi-juego">' +  // definida en css/games/mi-juego.css
            '<canvas></canvas>' +
            '<div class="ovl ovl-ready" data-ovl="ready">…</div>' +
            '<div class="ovl" data-ovl="end" hidden></div>' +
          '</div>' +
        '</div>';

      const canvas = root.querySelector('canvas');
      const ctx2d  = canvas.getContext('2d');
      let score = 0, raf = 0;

      function loop(t) { /* ... tu dibujo y física ... */ raf = requestAnimationFrame(loop); }
      raf = requestAnimationFrame(loop);

      // Cuando el jugador pierda:
      // const res = ctx.submitScore(score);

      return {
        destroy() { cancelAnimationFrame(raf); }   // ¡obligatorio! limpia todo
      };
    }
  });
})();
```

> **Overlays**: usa la clase base `.ovl` (y `.ovl-ready`, `.ovl-title`, `.ovl-keys`,
> `.ovl-sub`, `.ovl-ach`, `.row`, `.btn…`). Se muestran y ocultan con la **propiedad**
> `.hidden = true|false` — el arnés de pruebas no infiere `hidden` desde el `innerHTML`,
> así que repítelo en JS. El botón de salir debe llamar a `ctx.close()`.
>
> **Lienzo**: si tu juego necesita medirse, hazlo al montar y en un `ResizeObserver`
> (el modal ya está visible cuando se llama a `mount`). Copia el patrón de
> `resize()` de `runner.js`: altura lógica fija, ancho derivado del aspecto, `dpr`
> limitado a 2 y `setTransform` centrado.

### Paso 2 — Regístralo en `index.html`

Añade tu CSS en el `<head>` (después de `styles.css`) y el script **antes** de `app.js`:

```html
<link rel="stylesheet" href="css/games/mi-juego.css">
…
<script src="js/games/mi-juego.js"></script>
```

Listo. Ya aparece una tarjeta nueva, con sus filtros, favoritos, récords y logros.
**No hay que tocar `app.js` ni `styles.css`.**

---

## 🧰 API del contexto (`ctx`)

Lo que tu juego recibe en `mount(root, ctx)`:

| Método / propiedad | Qué hace |
|---|---|
| `ctx.best` | Tu mejor puntuación guardada (para el HUD) |
| `ctx.submitScore(n)` | **Llámalo al perder.** Guarda récord, suma monedas, cuenta la partida y evalúa logros. Devuelve `{ score, isRecord, coins, best, achievements }` |
| `ctx.sfx(nombre)` | Sonidos: `click`, `jump`, `double`, `coin`, `merge`, `drop`, `hit`, `over`, `win`, `ach` |
| `ctx.setFlag('nombre')` | Marca una bandera para logros especiales (ver `suika_melon` en `core.js`) |
| `ctx.close()` | Cierra el modal (úsalo en tu botón "Salir") |
| `ctx.muted` | `true` si el usuario silenció el sitio |

**Regla de oro de `destroy()`**: cancela `requestAnimationFrame`, borra `setTimeout`,
quita los `addEventListener` y limpia el DOM. Si no lo haces, el juego seguirá corriendo
en segundo plano después de cerrar la ventana.

---

## 🏆 Cómo agregar un logro

En `js/core.js`, dentro del array `Achievements`:

```js
{ id: 'mi_logro', icon: '🎯', title: 'Título', desc: 'Descripción',
  check: function (d) { return (d.scores['mi-juego'] || 0) >= 500; } },
```

Campos disponibles en `d`: `coins`, `plays`, `favorites`, `played`, `scores`,
`recent`, `achievements`, `flags`.

---

## 🧪 Pruebas

```bash
node test/smoke.test.js     # núcleo: 36 pruebas
node test/dom.test.js       # integración: 162 pruebas
node test/assets.check.js   # estático: 14 comprobaciones de la página
```

`dom.test.js` simula el navegador (DOM, canvas, `requestAnimationFrame`), carga los
**8 scripts**, abre los **seis juegos**, prueba el selector de dificultad de cada uno y
**ejecuta cientos de fotogramas** de física y dibujo: suelta frutas en Suika, corre y muere
en Runner, construye/mejora torres y simula una oleada entera en Neon Defense, corre y se
cae en Neon Obby, aguanta 20 s de oleadas en Neon Survivor y lanza la pelota en Neon
Breakout. Caza errores de ejecución, fugas de `requestAnimationFrame` y desajustes entre
selectores y HTML.

`assets.check.js` verifica sin abrir el navegador que todos los `$('#id')` de `app.js`
existen, que los assets resuelven, que el orden de `<script>` es el correcto y que toda
clase CSS usada por un juego está definida (revisa `css/styles.css` **y** `css/games/*`).

---

## ⚡ Desarrollo en vivo y publicación

### Servidor local con recarga automática (Node, sin dependencias)

```bash
node scripts/dev-server.js        # → http://localhost:5173 (abre el navegador)
```

Sirve la carpeta del proyecto igual que en producción e inyecta un cliente que **recarga
la página sola** cuando guardas cualquier archivo (HTML, CSS o JS). Opciones:
`PORT=8080 node scripts/dev-server.js` (otro puerto) y `NO_OPEN=1` (no abrir el navegador).
No modifica los archivos en disco.

### Publicación en Render (Static Site)

Sitio publicado: **https://neon-arcade-w5vx.onrender.com**

El repositorio incluye `render.yaml`, así que lo más rápido es:

1. En Render: **New → Blueprint** → elige el repositorio `P-gina-de-juegos-P1` → **Apply**.
   (Blueprint crea el sitio con *runtime* `static` y carpeta de publicación `.`.)
2. Alternativa manual: **New → Static Site** → conecta el repositorio →
   *Build Command* vacío → *Publish Directory* `.` → **Create**.

No hay compilación ni variables de entorno: es HTML/CSS/JS puro. Los récords y logros se
guardan en el `localStorage` de cada navegador (no hay base de datos). Cada `git push` a
`main` redepliega el sitio automáticamente.

```bash
git add -A
git commit -m "descripción del cambio"
git push
```

---

## 💡 Próximos juegos sugeridos

Ideas que encajan con el sistema y con lo que hoy juega la gente:

- **Suika con IA / versus** — retos diarios con puntuación en la tabla
- **Horror de escape** — partida de 5 minutos tipo FNAF
- **Puzzle diario** — un juego distinto cada día
- **Dungeon roguelike** — habitaciones, objetos y muerte permanente
- **Tabla de clasificación** — requiere un servidor (por ejemplo Firebase)

> **Multiplayer real** (tipo `.io` o battle royale) necesita backend. Todo lo demás
> funciona 100 % en el navegador.
