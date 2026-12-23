# 🕹️ Especificación — juegos 4, 5 y 6 de NEON ARCADE

Documento de contrato. **Léelo entero antes de escribir una sola línea.**
Proyecto: sitio de arcade con **HTML + CSS + JS puro** (sin frameworks, sin dependencias,
sin `import`, sin `fetch` de módulos). Se abre con doble clic en `index.html`.

Lee también `README.md` y un juego de referencia (`js/games/runner.js` o
`js/games/tower.js`) para copiar estilo, formato y nivel de comentarios.

---

## 0. Archivos que PUEDES crear (y solo esos)

```
js/games/<tu-juego>.js     ← tu juego
css/games/<tu-juego>.css   ← tus estilos
```

**PROHIBIDO** tocar cualquier otro archivo: `index.html`, `css/styles.css`,
`js/core.js`, `js/app.js`, `js/games/*` de otros juegos, `test/*`, `README.md`.
Quien integra se encarga de los `<link>` y `<script>`.

---

## 1. Contrato de registro

Cada juego es un IIFE que se registra solo:

```js
(function () {
  'use strict';

  GameRegistry.register({
    id: 'obby',                 // único, minúsculas, sin espacios ni tildes
    title: 'Neon Obby',
    emoji: '🧗',
    category: 'Plataforma',     // crea un chip de filtro automáticamente
    difficulty: 'Media',        // 'Fácil' | 'Media' | 'Difícil'
    rating: 4.6,                // 0 a 5
    description: 'Una línea para la tarjeta del catálogo.',
    color: '#facc15',           // neón de la tarjeta (hex)
    tags: ['obby', 'parkour', 'plataformas'],   // para la búsqueda
    controls: '← → mover · ESPACIO saltar',     // se muestra en el modal

    mount: function (root, ctx) {
      // ... construyes el DOM, arrancas el bucle ...
      return {
        destroy: function () { /* limpia TODO */ }
      };
    }
  });
})();
```

### `ctx` (segundo parámetro de `mount`)

| Miembro | Uso |
|---|---|
| `ctx.best` | Mejor puntuación guardada (número) — ponlo en el HUD |
| `ctx.submitScore(n)` | **Llámalo UNA sola vez al terminar** (victoria o derrota). Devuelve `{ score, isRecord, coins, best, achievements }`. Redondea a entero ≥ 0, guarda récord, suma monedas (`score/10`), cuenta la partida y **evalúa los logros** |
| `ctx.sfx(nombre)` | `click`, `jump`, `double`, `coin`, `merge`, `drop`, `hit`, `over`, `win`, `ach` |
| `ctx.setFlag(nombre)` | Marca una bandera persistente para logros. **Llámalo ANTES de `submitScore`** si el logro depende de esa bandera |
| `ctx.close()` | Cierra el modal (usalo en tu botón "SALIR") |
| `ctx.muted` | `true` si el usuario silenció (no hace falta comprobarlo: `sfx` ya lo respeta) |

> ⚠️ Los logros se evalúan **dentro** de `submitScore`. Si necesitas una bandera
> para un logro, `setFlag` va antes.

### `destroy()` — obligatorio y completo

Debe retirar **todo** lo que registraste fuera del `root`:

- `cancelAnimationFrame(raf)`
- `window.removeEventListener('keydown'|'keyup'|'pointerup'|'blur'|'resize', ...)`
- `document.removeEventListener(...)`
- `canvas.removeEventListener('pointerdown'|'pointermove'|...)`
- `ro.disconnect()` si usaste `ResizeObserver`

Los listeners de elementos **dentro** de `root` mueren solos con `innerHTML = ''`
que hace `app.js` al cerrar; no hace falta quitarlos. Los de `window`/`document`
**sí**, o el juego seguirá corriendo tras cerrar la ventana.

---

## 2. Estructura DOM obligatoria

```js
root.innerHTML =
  '<div class="game">' +
    '<div class="hud">' +
      '<div class="hud-box"><span>Nivel</span><b data-s="level">1</b></div>' +
      '<div class="hud-box"><span>Tiempo</span><b data-s="time">0.0</b></div>' +
      '<button class="icon-btn" data-pause title="Pausa" aria-label="Pausa">⏸</button>' +
    '</div>' +
    '<div class="stage stage--TUJUEGO">' +
      '<canvas></canvas>' +
      '<div class="ovl ovl-ready" data-ovl="ready">…</div>' +
      '<div class="ovl" data-ovl="pause" hidden>…</div>' +
      '<div class="ovl" data-ovl="end" hidden></div>' +
    '</div>' +
    '<p class="hint">Controles…</p>' +
  '</div>';
```

- **`data-s="clave"`** → el HUD; consulta con `root.querySelector('[data-s="clave"]')`
- **`data-ovl="nombre"`** → overlays; se muestran/ocultan con `.hidden = true|false`
- La **clase del escenario** la defines tú en tu CSS: `stage--obby`, `stage--survivor`,
  `stage--breakout`. Debe llevar `aspect-ratio` para que tenga tamaño real.

### Overlays ya diseñados (usa estas clases, no inventes otras para lo común)

| Clase | Para qué |
|---|---|
| `.ovl` | base: capa a pantalla completa centrada, se oculta con `hidden` |
| `.ovl-ready` | variante con fondo más translúcido (pantalla de inicio) |
| `.ovl-kicker` | texto pequeño en versalitas encima del título |
| `.ovl-title` | título grande (`<h3 class="ovl-title">NEON<span>OBBY</span></h3>`); `.ovl-title.small` para "PAUSA" |
| `.ovl-keys` | línea de controles en monoespaciada |
| `.ovl-sub`, `.ovl-ach` | subtítulo y fila de logros desbloqueados |
| `.big` | número de puntos grande |
| `.record`, `.coins` | "¡NUEVO RÉCORD!", "+N 🪙" |
| `.row` | fila de botones |
| `.btn`, `.btn-primary`, `.btn-ghost` | botones |

El botón **"SALIR"** de todos los overlays debe llamar a `ctx.close()`.
El de **pausa** debe usar `.ovl` + `.ovl-title.small` igual que los juegos existentes.

---

## 3. Canvas y lienzo lógico

El modal ya está visible cuando se llama a `mount()` (se abre antes), así que
`getBoundingClientRect()` devuelve tamaño real. **El escenario tiene `aspect-ratio`
en CSS, por eso siempre hay medida.**

Patrón obligatorio (cópialo de `runner.js`):

```js
var VW = 960, VH = 540, scale = 1, offX = 0, offY = 0;

function resize() {
  var r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);     // tope 2
  var bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr);
  if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
  scale = Math.min(r.width / VW, r.height / VH) * dpr;
  offX = (bw - VW * scale) / 2;
  offY = (bh - VH * scale) / 2;
}

function beginFrame() {                       // llámalo al inicio de draw()
  c2.setTransform(1, 0, 0, 1, 0, 0);
  c2.fillStyle = '#04050c';
  c2.fillRect(0, 0, canvas.width, canvas.height);
  c2.setTransform(scale, 0, 0, scale, offX, offY);
  c2.save();
  c2.beginPath(); c2.rect(0, 0, VW, VH); c2.clip();
}
// ... dibujas en coordenadas lógicas 0..VW, 0..VH ...
// c2.restore(); al final
```

- Llama a `resize()` una vez al montar y pon un `ResizeObserver` sobre el stage
  (con `typeof ResizeObserver !== 'undefined'` por si acaso) + `window.resize` de respaldo.
- Bucle: `requestAnimationFrame`, `dt = Math.min((ts-last)/1000, 0.033)`.
- **Pausa**: no actualices, pero **sí** dibuja (frame congelado bajo el overlay).

---

## 4. Cómo se prueba tu juego (importante)

Hay un arnés de pruebas (`test/dom.test.js`) que simula el navegador:

- `root.querySelector(sel)` **cachea por selector** y devuelve siempre el mismo nodo
- `root.querySelectorAll(sel)` devuelve **siempre `[]`** → **no lo uses para lógica**
  (solo vale para recorrer botones de la interfaz si asumes que puede no encontrar nada)
- `document.createElement(tag)` funciona (canvas de respaldo, etc.)
- `getBoundingClientRect()` devuelve `{left:0, top:0, width:800, height:450}`
  en cualquier nodo → tenlo en cuenta con el mapeo de puntero
- `classList`, `hidden`, `textContent`, `innerHTML`, `getAttribute` funcionan
- Se disparan listeners con objetos planos tipo
  `{ target: { closest: s => … } }`, así que usa `e.target.closest(...)`
- Se **abren y cierran los 3 juegos existentes** antes y después del tuyo; tu
  `destroy()` tiene que ser limpio o rompes sus pruebas

Al terminar ejecuta:

```bash
node --check js/games/tu-juego.js
```

y asegúrate de que no queda ningún `console.log`.

---

## 5. Estilos

Crea `css/games/<tu-juego>.css`. Puedes usar todas las variables de `styles.css`:

`--bg, --panel, --line, --txt, --muted, --cyan, --magenta, --purple, --yellow,
--lime, --red, --f-d (Orbitron), --f-b (Rajdhani), --f-m`

y las utilidades `.game, .hud, .hud-box, .icon-btn, .hint, .stage, .ovl…, .btn…`.

**Añade tus clases nuevas solo en tu archivo.** No modifiques `styles.css`.
Diseña pensando en móvil: el escenario ocupa el ancho de la pantalla, los botones
tactiles tienen ≥44 px.

---

## 6. Diseño de los tres juegos

Asignaciones (no cambies `id`, `title`, `emoji`, `category`):

| # | id | title | emoji | category | color | CSS |
|---|---|---|---|---|---|---|
| 4 | `obby` | Neon Obby | 🧗 | Plataforma | `#facc15` | `css/games/obby.css` |
| 5 | `survivor` | Neon Survivor | ⚔️ | Supervivencia | `#ff2d95` | `css/games/survivor.css` |
| 6 | `breakout` | Neon Breakout | 🧱 | Arcade | `#a3e635` | `css/games/breakout.css` |

---

### 🧗 JUEGO 4 — `obby` · Plataforma estilo Roblox

**Lienzo lógico 960×540**, niveles más anchos que la pantalla, **cámara que sigue al
jugador** con zona muerta, limitada a los bordes del nivel.

**Física (ajústala, pero parte de esto):**
- Gravedad `2400`, velocidad de carrera `300 px/s` con aceleración/desaceleración
- Salto `vy = -880` (altura ≈ 161 px) · gravedad 2400
- **Coyote time 0,10 s**, **buffer de salto 0,12 s**, **salto variable** (soltar corta `vy × 0.45`)
- Un solo salto (como en un obby de verdad)

**Elementos:**
- `solid` — plataforma fija
- `move` — se desplaza en horizontal o vertical (`axis`, `range`, `speed`, `phase`)
- `crumble` — se desmorona 0,35 s después de pisarla y reaparece a los 2 s
- `bomba` (bounce pad) — impulsa a `vy = -1250`
- `spike` — espinas: muerte instantánea
- `checkpoint` — banderín; al morir reapareces en el último tocado
- `goal` — bandera de meta al final del nivel

**8 niveles** con dificultad creciente (defínelos como arrays de objetos al inicio
del archivo). Cada nivel: plataformas, espinas, checkpoints y meta. Los primeros 2
son tutorials (sin espinas o con poquísimas).

**Controles:** `←/→` o `A/D` mover · `ESPACIO`/`↑`/`W`/clic saltar · `R` reiniciar
nivel · `P` pausa. **Controles táctiles**: un `.touch-pad` dentro del stage con
botones ◀ ▶ ▲ (que solo se vean en pantallas táctiles con `@media (hover:none)`),
usando `pointerdown`/`pointerup`.

**HUD:** `level`, `time` (segundos con decimal), `deaths`, `best`.
**Overlays:** `ready` (inicio), `pause`, `level` (nivel superado → botón SIGUIENTE),
`win` (los 8 niveles).

**Puntuación** (una sola `submitScore`, al terminar):
```js
score = nivelesSuperados * 500 + Math.max(0, 2000 - Math.round(segundosTotales * 10))
```
Llama `ctx.setFlag('obby_beat')` **antes** de `submitScore` si superaste los 8.
También puntúa si el jugador sale por el botón SALIR (si `nivelesSuperados > 0`),
y en `destroy()` si aún no se había puntuado (guarda un flag `yaPuntuado`).

**Sensación:** partículas de polvo al correr y aterrizar, squash & stretch en el
salto, sacudida leve al morir, parallax de 2 capas al fondo, brillo neón en el
borde superior de cada plataforma.

---

### ⚔️ JUEGO 5 — `survivor` · Oleadas estilo *Vampire Survivors*

**Lienzo lógico 960×540**, arena acotada de **1800×1300**, cámara centrada en el
jugador (recortada a los bordes de la arena).

**Bucle central (esto es lo que hay que clavar):**
 mover → matar → recoger gemas de XP → **subir de nivel → elegir 1 de 3 mejoras** → repetir.

**Jugador:** radio 16, velocidad `210`, vida `100`, **0,6 s de invulnerabilidad**
tras recibir daño (parpadeo), daño por contacto `10` cada 0,7 s.

**Controles:** `WASD`/flechas. **Táctil**: arrastrar en cualquier punto del canvas
crea un *stick* virtual (el origen es donde tocaste, el vector es el delta →
normalizado). Suelta y se detiene.

**Armas** (empiezas con `pulso`; al subir de nivel se eligen entre 3 cartas):

| id | Nombre | Comportamiento |
|---|---|---|
| `pulso` | Pulso | anillo de 6 proyectiles hacia el enemigo más cercano cada 0,9 s |
| `llamas` | Llamas | abanico corto (120 px) de 3 conos, mucho daño a corta distancia, 0,45 s |
| `rayo` | Rayo | cadencia 1,1 s, salta a **3** enemigos con daño decreciente (dibuja el rayo) |
| `orbita` | Órbita | 3 orbes girando a 120 px, daño por contacto continuo |
| `boomerang` | Boomerang | proyectil de ida y vuelta que atraviesa |

**Pasivas:** `velocidad +12 %`, `daño +20 %`, `cadencia −15 %`, `vida máx +20` (y cura),
`ímán +40 %` (radio de recogida), `regeneración +0,6/s`.

**Nivel:** la barra XP se llena → **se pausa el juego** y se muestra el overlay
`level` con **3 cartas** (`.up-cards` / `.up-card`) de mejoras aleatorias (sin
repetir las máximas). Al elegir, se reanuda. Si ya no caben mejoras, cura 25.

**Enemigos:** `corredor` (normal), `veloz` (rápido, poca vida), `tanque` (lento,
mucha vida), `enjambre` (radio 7, sale en racimos), `jefe` (radio 34, aparece a los
120 s, mucha vida, 40 gemas). La tasa de aparición sube con el tiempo y salen
**fuera de la vista**, en los bordes de la arena.

**Gemas XP:** valor 1 (normal) / 20 (jefe). Se recogen solas dentro del radio del
ímán, con imán visual.

**Victoria:** llegar a **4:00**. **Derrota:** vida ≤ 0.

**HUD:** `time` (mm:ss), `lvl`, `kills`, `goal`. **Barras** de vida y XP en HTML
(`.hud-bar`, `.hp-fill`, `.xp-fill`) por encima del stage.
**Overlays:** `ready`, `level` (mejoras), `pause`, `end` (victoria/derrota).

**Puntuación:**
```js
score = segundos * 10 + bajas * 5 + nivelAlcanzado * 50
```
`ctx.setFlag('survivor_beat')` antes de `submitScore` solo si ganaste.

**Sensación:** números de daño flotantes, explosión de gemas, sacudida al recibir
daño, parpadeo del jugador, estelas, sombras de los enemigos, fondo de rejilla
neón que se desplaza con la cámara.

---

### 🧱 JUEGO 6 — `breakout` · Rompe-muros arcade

**Lienzo lógico 720×540** (formato arcade vertical, como los clásicos).

**Paleta (pala):** 110×14, se mueve con el puntero/touch y con `←/→`. Rebota la
pelota según **dónde golpee**: offset −1..1 → ángulo máximo ±58°. Nunca horizontal
puro (evita trampas).

**Pelota:** radio 7, velocidad base `300 + nivel * 22` (tope 470). **Arranque**: la
pelota pegada a la pala, toque/clic/ESPACIO para lanzar.

**Ladrillos:** rejilla de 10 columnas, filas según el nivel, cada ladrillo 64×24.

| tipo | golpes | puntos |
|---|---|---|
| `normal` | 1 | 10 |
| `duro` | 2 (se agrieta al primero) | 20 |
| `muyduro` | 3 | 30 |
| `oro` | 1 | 50 |
| `acero` | ∞ (no se destruye, no cuenta para limpiar) | 0 |

**Potenciadores** (cápsulas que caen al destruir ladrillo, 22 % de probabilidad):

| id | Efecto |
|---|---|
| `expandir` | pala ×1,6 durante 12 s |
| `multi` | divide en 3 pelotas |
| `lento` | velocidad ×0,72 durante 8 s |
| `vida` | +1 vida |
| `laser` | la pala dispara (clic/tocar) durante 8 s |

**Vidas:** 3 (se representan con `♥`). Pierdes una al perder todas las pelotas.
**Niveles:** 8 layouts distintos (filas, pirámide, ajedrez, túnel, con acero…).
**Victoria:** limpiar el nivel 8.

**HUD:** `score`, `level`, `lives` (texto `♥♥♥`), `best`.
**Overlays:** `ready`, `pause`, `level` (nivel superado → SIGUIENTE), `end`.

**Puntuación:**
```js
score += puntosLadrillo;
// al pasar de nivel:
score += 400 * nivel;
// al ganar el juego:
score += 3000;
```
`ctx.setFlag('breakout_beat')` antes de `submitScore` solo si terminaste el nivel 8.

**Controles:** mover con ratón/touch sobre el canvas, o `←/→`. Clic/ESPACIO lanza
la pelota y dispara con láser.

**Sensación:** los ladrillos brillan al impactar, partículas al destruirse, la
pelota deja estela, sacudida de cámara al perder vida, cápsulas con parpadeo,
combos visuales al encadenar destrucciones rápidas.

---

## 7. Checklist final antes de entregar

- [ ] `node --check js/games/<tu>.js` sin errores
- [ ] Ningún `console.log` / `debugger` / `TODO` suelto
- [ ] `destroy()` retira todos los listeners de `window`/`document`/`canvas` y el rAF
- [ ] Solo has creado tus 2 archivos
- [ ] El overlay "SALIR" llama a `ctx.close()`
- [ ] `setFlag` (si aplica) va **antes** de `submitScore`, y `submitScore` se llama una sola vez
- [ ] Funciona con teclado Y con táctil
- [ ] El escenario tiene `aspect-ratio` y se ve bien a 390 px de ancho
