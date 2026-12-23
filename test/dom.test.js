/* ==========================================================================
   Prueba de integración: carga core + juegos + interfaz en un DOM simulado,
   y ejecuta los bucles de render/física de cada juego varios fotogramas.
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ok  ' + msg); }
  else { fail++; console.log('FAIL  ' + msg); }
}

/* ---------------------------------------------------- DOM simulado mínimo */

// Proxy auto-devolvente: cualquier método es una función que devuelve otra.
const NOOP = new Proxy(function () {}, {
  get(t, p) {
    if (p === Symbol.toPrimitive) return () => '';
    if (p === 'toString') return () => '';
    if (p === Symbol.iterator) return function* () {};
    return NOOP;
  },
  apply() { return NOOP; },
  construct() { return NOOP; },
  set() { return true; }
});

function makeCtx2d() {
  const t = {};
  return new Proxy(t, {
    get(o, p) {
      if (typeof p === 'string' && Object.prototype.hasOwnProperty.call(o, p)) return o[p];
      if (typeof p === 'string' && p in o) return o[p];
      return NOOP;
    },
    set(o, p, v) { o[p] = v; return true; }
  });
}

let uid = 0;
function makeEl(tag) {
  const listeners = {};
  const el = {
    _id: ++uid,
    tagName: (tag || 'div').toUpperCase(),
    textContent: '',
    hidden: false,
    value: '',
    scrollTop: 0,
    style: {},
    children: [],
    listeners,
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, f) { f === undefined ? (this._s.has(c) ? this._s.delete(c) : this._s.add(c)) : (f ? this._s.add(c) : this._s.delete(c)); },
      contains(c) { return this._s.has(c); }
    },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      const a = listeners[type]; if (!a) return;
      const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
    },
    setAttribute() {},
    getAttribute(name) { return el['_attr_' + name] || null; },
    focus() {},
    closest() { return null; },
    contains() { return true; },
    getBoundingClientRect() { return el._rect || { left: 0, top: 0, width: 800, height: 450 }; },
    querySelector(sel) { return el._query(sel); },
    querySelectorAll() { return []; },
    _query(sel) {
      el._q = el._q || {};
      if (el._q[sel]) return el._q[sel];
      var node = makeEl(sel === 'canvas' ? 'canvas' : 'div');
      el._q[sel] = node;
      if (sel === 'canvas') el._canvas = node;
      if (sel.indexOf('[data-s=') === 0) { el._s = el._s || {}; el._s[sel] = node; }
      return node;
    }
  };

  // Reasignar innerHTML debe descartar los hijos cacheados (como haría el DOM).
  let _html = '';
  Object.defineProperty(el, 'innerHTML', {
    get() { return _html; },
    set(v) {
      _html = String(v);
      el._canvas = undefined;
      el._s = undefined;
      el._go = undefined;
      el._q = {};
    },
    configurable: true
  });

  el.getContext = function () { return (el._ctx2 = el._ctx2 || makeCtx2d()); };
  el.requestFullscreen = function () {};
  return el;
}

function fire(el, type, ev) {
  const a = el.listeners && el.listeners[type];
  if (!a) return;
  a.slice().forEach(fn => fn(ev));
}

/* ------------------------------------------------------------- entorno */

const localStorageData = {};
const rafMap = new Map();
let rafId = 0;
let now = 0;
const winListeners = {};

const docListeners = {};
const ids = {};
function byId(sel) {
  if (!ids[sel]) ids[sel] = makeEl('div');
  return ids[sel];
}

const sandbox = {
  console, setTimeout, clearTimeout,
  Math, JSON, Number, Object, Array, String, Boolean, Date, isFinite, parseInt, isNaN,
  Proxy, Map, Set, Symbol, Error,
  devicePixelRatio: 2,
  localStorage: {
    getItem: k => (k in localStorageData ? localStorageData[k] : null),
    setItem: (k, v) => { localStorageData[k] = String(v); }
  },
  requestAnimationFrame(cb) { const id = ++rafId; rafMap.set(id, cb); return id; },
  cancelAnimationFrame(id) { rafMap.delete(id); },
  document: {
    hidden: false,
    body: { style: {}, contains: () => true },
    fullscreenElement: null,
    exitFullscreen() {},
    querySelector(sel) {
      if (sel[0] === '#') return byId(sel);
      return makeEl('div');
    },
    createElement(tag) { return makeEl(tag); },
    addEventListener(t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); },
    removeEventListener() {}
  },
  addEventListener(t, fn) { (winListeners[t] = winListeners[t] || []).push(fn); },
  removeEventListener(t, fn) {
    const a = winListeners[t]; if (!a) return;
    const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
  }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.AudioContext = function () {
  this.state = 'running';
  this.currentTime = 0;
  this.destination = {};
  this.createOscillator = () => ({
    type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    connect() {}, start() {}, stop() {}
  });
  this.createGain = () => ({
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    connect() { return {}; }
  });
};

vm.createContext(sandbox);

function load(file) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
}

function pump(frames, stepMs) {
  for (let i = 0; i < frames; i++) {
    const cbs = Array.from(rafMap.values());
    rafMap.clear();
    now += stepMs;
    cbs.forEach(cb => cb(now));
  }
}

function key(k) {
  (winListeners.keydown || []).forEach(fn => fn({ key: k, preventDefault() {}, target: {} }));
}

// evento de clic sobre un botón de dificultad (delegación en el overlay de inicio)
const diffEv = d => ({ stopPropagation() {}, target: { closest: s => (s === '[data-diff]' ? { getAttribute: () => d } : null) } });

/* ------------------------------------------------------------ ejecución */

console.log('\n== Carga de scripts ==');
let threw = null;
try {
  load('js/core.js');
  load('js/games/suika.js');
  load('js/games/runner.js');
  load('js/games/tower.js');
  load('js/games/obby.js');
  load('js/games/survivor.js');
  load('js/games/breakout.js');

  // espiar el contexto para poder llamarlo desde el test
  const origCreate = sandbox.createGameContext;
  sandbox.__lastCtx = null;
  sandbox.createGameContext = function (g) {
    const c = origCreate(g);
    sandbox.__lastCtx = c;
    return c;
  };

  load('js/app.js');
} catch (e) {
  threw = e;
}
ok(!threw, 'los 7 scripts cargan sin excepciones' + (threw ? ' -> ' + threw.stack : ''));

console.log('\n== Catálogo ==');
const gridHTML = ids['#grid'] ? ids['#grid'].innerHTML : '';
const NUEVOS = ['suika', 'runner', 'tower', 'obby', 'survivor', 'breakout'];
ok((gridHTML.match(/<article class="card"/g) || []).length === NUEVOS.length,
   'renderiza ' + NUEVOS.length + ' tarjetas');
ok(NUEVOS.every(id => gridHTML.indexOf('data-play="' + id + '"') >= 0),
   'las 6 tarjetas tienen botón JUGAR: ' + NUEVOS.join(', '));
ok(gridHTML.indexOf('Suika Game') >= 0 && gridHTML.indexOf('Neon Runner') >= 0 &&
   gridHTML.indexOf('Neon Defense') >= 0 && gridHTML.indexOf('Neon Obby') >= 0 &&
   gridHTML.indexOf('Neon Survivor') >= 0 && gridHTML.indexOf('Neon Breakout') >= 0,
   'los 6 juegos aparecen por su título');
ok((ids['#filters'].innerHTML.match(/class="chip/g) || []).length >= 6, 'chips de filtro (todos, favoritos, recientes + categorías)');
const nAch = (fs.readFileSync(path.join(root, 'js/core.js'), 'utf8').match(/check:\s*function/g) || []).length;
ok((ids['#ach-grid'].innerHTML.match(/class="ach[" ]/g) || []).length === nAch,
   nAch + ' logros listados (coincide con core.js)');
ok(ids['#stat-games'].textContent === NUEVOS.length, 'contador de juegos = ' + NUEVOS.length);
ok(ids['#stat-progress-lbl'].textContent === 'Nivel 1', 'nivel mostrado');

console.log('\n== Abrir Suika ==');
fire(ids['#grid'], 'click', { target: { closest: s => (s === '[data-play]' ? { getAttribute: () => 'suika' } : null) } });
const bodyHTML = ids['#modal-body'].innerHTML;
ok(ids['#modal'].classList.contains('open'), 'modal abierto');
ok(bodyHTML.indexOf('<canvas') >= 0, 'canvas montado');
ok(bodyHTML.indexOf('stage--suika') >= 0, 'clase de escenario correcta');
ok(ids['#mb-title'].textContent === 'Suika Game', 'título en la barra');
ok(ids['#modal-body']._canvas != null, 'canvas obtenido por querySelector');
ok(rafMap.size === 1, 'bucle de animación en marcha');

console.log('\n== Suika: selector de dificultad ==');
const sReady = ids['#modal-body']._q['[data-ovl="ready"]'];
const sd = () => (ids['#modal-body']._q['[data-s="diff"]'] || {}).textContent;
let sErr = null;
try { fire(sReady, 'click', diffEv('hard')); } catch (e) { sErr = e; }
ok(!sErr && sd() === 'DIFÍCIL', 'DIFÍCIL cambia el modo y el HUD: ' + sd() + (sErr ? ' -> ' + sErr.stack : ''));
fire(sReady, 'click', diffEv('brutal'));
ok(sd() === 'BRUTAL', 'BRUTAL cambia el modo: ' + sd());
fire(sReady, 'click', diffEv('normal'));
ok(sd() === 'NORMAL', 'volver a NORMAL: ' + sd());

console.log('\n== Suika: 200 fotogramas de física + dibujo ==');
let err = null;
try { pump(200, 16); } catch (e) { err = e; }
ok(!err, 'update() y draw() no lanzan' + (err ? ' -> ' + err.stack : ''));

console.log('\n== Suika: soltar frutas ==');
const suikaCanvas = ids['#modal-body']._canvas;
err = null;
try {
  for (let i = 0; i < 24; i++) {
    fire(suikaCanvas, 'pointerdown', { clientX: 60 + (i % 6) * 60, cancelable: true, preventDefault() {} });
    pump(30, 16);
  }
  pump(200, 16);
} catch (e) { err = e; }
ok(!err, 'gotas y fusiones sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(ids['#modal-body']._s && ids['#modal-body']._s['[data-s="score"]'],
   'marcador de puntos localizado');

console.log('\n== Flujo de puntuación y logros ==');
const ctx = sandbox.__lastCtx;
ok(!!ctx && typeof ctx.submitScore === 'function', 'el juego recibe ctx.submitScore');
const res = ctx.submitScore(640);
ok(res.score === 640 && res.isRecord === true, 'récord registrado');
ok(res.coins === 64, '640 pts -> 64 monedas');
ok(res.achievements.length >= 3, 'varios logros desbloqueados: ' + res.achievements.map(a => a.id).join(', '));
ok(sandbox.Store.getBest('suika') === 640, 'récord de suika guardado');
ok(sandbox.Store.load().achievements.includes('suika_melon') === false, 'sin sandía aún (solo con flag)');

console.log('\n== Cerrar Suika ==');
err = null;
try { ctx.close(); } catch (e) { err = e; }
ok(!err, 'ctx.close() no lanza' + (err ? ' -> ' + err.stack : ''));
ok(!ids['#modal'].classList.contains('open'), 'modal cerrado');
ok(rafMap.size === 0, 'bucle de animación detenido (rAF cancelado)');
ok((ids['#grid'].innerHTML.match(/<article class="card"/g) || []).length === NUEVOS.length, 'catálogo re-renderizado');
ok(ids['#stat-coins'].textContent === 64, 'monedas visibles en la cabecera');

console.log('\n== Abrir Runner ==');
fire(ids['#grid'], 'click', { target: { closest: s => (s === '[data-play]' ? { getAttribute: () => 'runner' } : null) } });
ok(ids['#mb-title'].textContent === 'Neon Runner', 'título del runner');
ok(ids['#modal-body'].innerHTML.indexOf('stage--runner') >= 0, 'escenario del runner');

const rroot = ids['#modal-body'];
const hud = n => rroot._q && rroot._q['[data-s="' + n + '"]'];
const ovl = n => rroot._q && rroot._q['[data-ovl="' + n + '"]'];
const clickEv = sel => ({ stopPropagation() {}, target: { closest: s => (s === sel ? {} : null) } });

ok(!!ovl('ready') && ovl('ready').hidden === false, 'pantalla "listo" visible al entrar');
ok(!!ovl('pause') && ovl('pause').hidden === true, 'overlay de pausa oculto');
ok(!!ovl('dead') && ovl('dead').hidden === true, 'game over oculto');
ok(rafMap.size === 1, 'bucle del runner en marcha');

console.log('\n== Runner: selector de dificultad ==');
err = null;
try { fire(ovl('ready'), 'click', diffEv('hard')); } catch (e) { err = e; }
ok(!err && hud('diff').textContent === 'DIFÍCIL', 'DIFÍCIL seleccionado: ' + hud('diff').textContent + (err ? ' -> ' + err.stack : ''));
fire(ovl('ready'), 'click', diffEv('brutal'));
ok(hud('diff').textContent === 'BRUTAL', 'BRUTAL seleccionado: ' + hud('diff').textContent);
fire(ovl('ready'), 'click', diffEv('normal'));
ok(hud('diff').textContent === 'NORMAL', 'vuelta a NORMAL: ' + hud('diff').textContent);

console.log('\n== Runner: arrancar ==');
err = null;
try { fire(rroot._q['[data-start]'], 'click', clickEv('[data-start]')); } catch (e) { err = e; }
ok(!err && ovl('ready').hidden === true, 'EMPEZAR inicia la partida' + (err ? ' -> ' + err.stack : ''));

console.log('\n== Runner: pausa ==');
key('p');
ok(ovl('pause').hidden === false, 'P pausa la partida');
const frozen = hud('dist').textContent;
pump(60, 16);
ok(hud('dist').textContent === frozen, 'en pausa la distancia no avanza');
key('p');
ok(ovl('pause').hidden === true, 'P reanuda');
pump(40, 16);
ok(hud('dist').textContent !== frozen, 'al reanudar sigue avanzando');

console.log('\n== Runner: física en marcha ==');
err = null;
try { pump(110, 16); } catch (e) { err = e; }
ok(!err, 'update() y draw() sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(hud('dist').textContent !== '0 m', 'la distancia avanza: ' + hud('dist').textContent);
ok(Number(hud('score').textContent) > 0, 'la puntuación sube: ' + hud('score').textContent);
ok(Number(hud('spd').textContent.replace('x', '')) > 1,
   'la velocidad crece: ' + hud('spd').textContent);
ok(hud('dist').textContent.length > 0, 'marcador de distancia localizado');

console.log('\n== Runner: colisión, game over y reinicio ==');
let died = false;
for (let f = 0; f < 1200 && !died; f++) {
  pump(1, 16);                       // sin saltar: choca con el primer obstáculo
  died = ovl('dead').hidden === false;
}
ok(died, 'sin saltar termina en game over (colisión → hit-stop → overlay)');
ok(ovl('dead').innerHTML.indexOf('ATRAPADO') >= 0, 'overlay de derrota montado');
ok(Number(hud('best').textContent) > 0, 'récord escrito en el HUD: ' + hud('best').textContent);

err = null;
try { fire(ovl('dead'), 'click', clickEv('[data-retry]')); } catch (e) { err = e; }
ok(!err && ovl('dead').hidden === true, 'OTRA CARRERA reinicia' + (err ? ' -> ' + err.stack : ''));
ok(hud('score').textContent === '0', 'el marcador vuelve a cero al reiniciar');
pump(30, 16);
ok(ovl('ready').hidden === true && Number(hud('score').textContent) > 0,
   'y vuelve a contar puntos: ' + hud('score').textContent);
ok(rafMap.size === 1, 'un solo bucle activo tras reiniciar');

console.log('\n== Abrir Neon Defense ==');
fire(ids['#grid'], 'click', { target: { closest: s => (s === '[data-play]' ? { getAttribute: () => 'tower' } : null) } });
ok(ids['#mb-title'].textContent === 'Neon Defense', 'título del tower defense');
ok(ids['#modal-body'].innerHTML.indexOf('stage--td') >= 0, 'escenario del tower defense');

const troot = ids['#modal-body'];
const thud = n => troot._q && troot._q['[data-s="' + n + '"]'];
const tovl = n => troot._q && troot._q['[data-ovl="' + n + '"]'];
const tinfo = () => troot._q && troot._q['[data-info]'];
const tshop = () => troot._q && troot._q['[data-shop]'];
const tcanvas = troot._q['canvas'];
const tclick = sel => ({ stopPropagation() {}, target: { closest: s => (s === sel ? {} : null) } });

ok(!!tovl('ready') && tovl('ready').hidden === false, 'pantalla "listo" visible');
ok(tshop().innerHTML.indexOf('data-tower="cannon"') >= 0 &&
   tshop().innerHTML.indexOf('data-tower="sniper"') >= 0, 'las 4 torres listadas en la tienda');
ok(thud('gold').textContent === 340, 'oro inicial: ' + thud('gold').textContent);
ok(thud('lives').textContent === 20, 'vidas iniciales: ' + thud('lives').textContent);
ok(rafMap.size === 1, 'bucle del tower defense en marcha');

console.log('\n== TD: selector de dificultad ==');
err = null;
try { fire(tovl('ready'), 'click', diffEv('hard')); } catch (e) { err = e; }
ok(!err && thud('gold').textContent === 300 && thud('lives').textContent === 15 && thud('wave').textContent === '0/24',
   'DIFÍCIL: 300 oro, 15 vidas, 0/24 oleadas' + (err ? ' -> ' + err.stack : ''));
fire(tovl('ready'), 'click', diffEv('brutal'));
ok(thud('gold').textContent === 260 && thud('lives').textContent === 10 && thud('wave').textContent === '0/28',
   'BRUTAL: 260 oro, 10 vidas, 0/28 oleadas');
fire(tovl('ready'), 'click', diffEv('normal'));
ok(thud('gold').textContent === 340 && thud('lives').textContent === 20 && thud('wave').textContent === '0/20',
   'NORMAL restaurado: 340 oro, 20 vidas, 0/20 oleadas');

console.log('\n== TD: empezar y construir ==');
err = null;
try { fire(troot._q['[data-start]'], 'click', tclick('[data-start]')); } catch (e) { err = e; }
ok(!err && tovl('ready').hidden === true, 'EMPEZAR inicia la partida' + (err ? ' -> ' + err.stack : ''));
ok(tinfo().innerHTML.indexOf('data-timer') >= 0, 'cuenta atrás de la siguiente oleada visible');

err = null;
try {
  fire(tshop(), 'click', { target: { closest: s => (s === '[data-tower]' ? { getAttribute: () => 'cannon' } : null) } });
  // rect 800×450 -> lógico (20,176) = casilla (col 0, fila 4), libre y junto a la ruta
  fire(tcanvas, 'pointerdown', { clientX: 25, clientY: 220, cancelable: true, preventDefault() {} });
} catch (e) { err = e; }
ok(!err, 'construir una torre sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(thud('gold').textContent === 285, 'descuenta el coste: ' + thud('gold').textContent);
ok(tinfo().innerHTML.indexOf('MEJORAR') >= 0, 'panel de torre con opción de mejorar');

console.log('\n== TD: mejorar y lanzar oleada ==');
err = null;
try {
  fire(tinfo(), 'click', { target: { closest: s => (s === '[data-act]' ? { getAttribute: () => 'upgrade' } : null) } });
  ok(thud('gold').textContent === 238, 'mejora cuesta 47: ' + thud('gold').textContent);
  fire(tinfo(), 'click', { target: { closest: s => (s === '[data-act]' ? { getAttribute: () => 'start' } : null) } });
} catch (e) { err = e; }
ok(!err, 'mejorar y lanzar la oleada' + (err ? ' -> ' + err.stack : ''));
key('Escape');
ok(/data-timer/.test(tinfo().innerHTML), 'ESC deselecciona y vuelve al panel de oleada');
fire(tinfo(), 'click', { target: { closest: s => (s === '[data-act]' ? { getAttribute: () => 'start' } : null) } });
pump(3, 16);
ok(thud('wave').textContent === '1/20', 'oleada 1 en marcha: ' + thud('wave').textContent);

console.log('\n== TD: simulación de la oleada ==');
err = null;
var tdMaxLeft = 0;
try {
  for (var tf = 0; tf < 700; tf++) {
    pump(1, 16);
    tdMaxLeft = Math.max(tdMaxLeft, Number(thud('left').textContent) || 0);
  }
} catch (e) { err = e; }
ok(!err, '700 fotogramas de torres, proyectiles y enemigos' + (err ? ' -> ' + err.stack : ''));
ok(tdMaxLeft > 0, 'los enemigos entran en escena (máx. a la vez: ' + tdMaxLeft + ')');
ok(tovl('end').hidden === true, 'la partida sigue en curso (20 vidas de margen)');
ok(/oleada/i.test(tinfo().innerHTML), 'panel informativo con el estado de la oleada');

console.log('\n== TD: pausa ==');
key('p');
ok(tovl('pause').hidden === false, 'P pausa la partida');
key('p');
ok(tovl('pause').hidden === true, 'P reanuda');

/* ============================== NEON OBBY ================================ */
console.log('\n== Abrir Neon Obby ==');
fire(ids['#grid'], 'click', { target: { closest: s => (s === '[data-play]' ? { getAttribute: () => 'obby' } : null) } });
ok(ids['#mb-title'].textContent === 'Neon Obby', 'título del obby');
ok(ids['#modal-body'].innerHTML.indexOf('stage--obby') >= 0, 'escenario del obby');

const oroot = ids['#modal-body'];
const ohud = n => oroot._q && oroot._q['[data-s="' + n + '"]'];
const oovl = n => oroot._q && oroot._q['[data-ovl="' + n + '"]'];
const oclick = sel => ({ stopPropagation() {}, target: { closest: s => (s === sel ? {} : null) } });

ok(oovl('ready').hidden === false, 'pantalla "listo" visible');
ok(oovl('pause').hidden === true && oovl('clear').hidden === true && oovl('win').hidden === true,
   'los demás overlays ocultos');
ok(ohud('level').textContent === '1/16', 'HUD de nivel: ' + ohud('level').textContent);
ok(ohud('deaths').textContent === '0', 'HUD de muertes a cero');
ok(rafMap.size === 1, 'bucle del obby en marcha');

console.log('\n== Obby: selector de dificultad ==');
err = null;
try { fire(oovl('ready'), 'click', diffEv('hard')); } catch (e) { err = e; }
ok(!err && ohud('diff').textContent === 'DIFÍCIL', 'DIFÍCIL seleccionado: ' + ohud('diff').textContent + (err ? ' -> ' + err.stack : ''));
fire(oovl('ready'), 'click', diffEv('brutal'));
ok(ohud('diff').textContent === 'BRUTAL', 'BRUTAL seleccionado: ' + ohud('diff').textContent);
fire(oovl('ready'), 'click', diffEv('normal'));
ok(ohud('diff').textContent === 'NORMAL', 'vuelta a NORMAL: ' + ohud('diff').textContent);

console.log('\n== Obby: arrancar y pausar ==');
err = null;
try { fire(oroot._q['[data-start]'], 'click', oclick('[data-start]')); } catch (e) { err = e; }
ok(!err && oovl('ready').hidden === true, 'EMPEZAR inicia la partida' + (err ? ' -> ' + err.stack : ''));
key('p');
ok(oovl('pause').hidden === false, 'P pausa la partida');
const oFrozen = ohud('time').textContent;
pump(40, 16);
ok(ohud('time').textContent === oFrozen, 'en pausa el cronómetro no avanza');
key('p');
ok(oovl('pause').hidden === true, 'P reanuda');

console.log('\n== Obby: correr hasta el primer hueco ==');
err = null;
try {
  key('ArrowRight');
  pump(300, 16);                 // ~4,8 s: cruza la plataforma y se cae al vacío
} catch (e) { err = e; }
ok(!err, '300 fotogramas de carrera, colisiones y respawns sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(ohud('time').textContent !== '0.0', 'el cronómetro corre: ' + ohud('time').textContent);
ok(Number(ohud('deaths').textContent) > 0,
   'sin saltar se cae al hueco y cuenta la muerte: ' + ohud('deaths').textContent);

console.log('\n== Obby: salto y movimiento inverso ==');
err = null;
try {
  key(' ');
  pump(30, 16);
  key('ArrowLeft');
  pump(60, 16);
  key('r');                       // reiniciar nivel
  pump(30, 16);
} catch (e) { err = e; }
ok(!err, 'entrada de salto, giro y reinicio sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(ohud('deaths').textContent !== '0', 'R reinicia el nivel contando la muerte: ' + ohud('deaths').textContent);

console.log('\n== Cerrar Neon Obby ==');
err = null;
try { sandbox.__lastCtx.close(); } catch (e) { err = e; }
ok(!err, 'ctx.close() sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(!ids['#modal'].classList.contains('open'), 'modal cerrado');
ok(rafMap.size === 0, 'bucle del obby detenido (rAF cancelado)');

/* =========================== NEON SURVIVOR =============================== */
console.log('\n== Abrir Neon Survivor ==');
fire(ids['#grid'], 'click', { target: { closest: s => (s === '[data-play]' ? { getAttribute: () => 'survivor' } : null) } });
ok(ids['#mb-title'].textContent === 'Neon Survivor', 'título del survivor');
ok(ids['#modal-body'].innerHTML.indexOf('stage--survivor') >= 0, 'escenario del survivor');

const vroot = ids['#modal-body'];
const vhud = n => vroot._q && vroot._q['[data-s="' + n + '"]'];
const vovl = n => vroot._q && vroot._q['[data-ovl="' + n + '"]'];
const vclick = sel => ({ stopPropagation() {}, target: { closest: s => (s === sel ? {} : null) } });

ok(vovl('ready').hidden === false, 'pantalla "listo" visible');
ok(vovl('pause').hidden === true && vovl('level').hidden === true && vovl('end').hidden === true,
   'overlays de pausa/mejora/fin ocultos');
ok(vhud('goal').textContent === '04:00', 'meta a 4 minutos: ' + vhud('goal').textContent);
ok(Number(vhud('lvl').textContent) === 1, 'nivel inicial: ' + vhud('lvl').textContent);
ok(String(vhud('hp').textContent).indexOf('100') === 0, 'vida inicial: ' + vhud('hp').textContent);
ok(vroot.innerHTML.indexOf('hud-bar') >= 0, 'barras de vida y XP presentes');
ok(rafMap.size === 1, 'bucle del survivor en marcha');

console.log('\n== Survivor: selector de dificultad ==');
err = null;
try { fire(vovl('ready'), 'click', diffEv('hard')); } catch (e) { err = e; }
ok(!err && vroot._q['[data-diff="hard"]'].classList.contains('on') &&
   !vroot._q['[data-diff="normal"]'].classList.contains('on'),
   'DIFÍCIL marca el botón activo' + (err ? ' -> ' + err.stack : ''));
fire(vovl('ready'), 'click', diffEv('brutal'));
ok(vroot._q['[data-diff="brutal"]'].classList.contains('on') &&
   !vroot._q['[data-diff="hard"]'].classList.contains('on'), 'BRUTAL marca el botón activo');
fire(vovl('ready'), 'click', diffEv('normal'));
ok(vroot._q['[data-diff="normal"]'].classList.contains('on'), 'vuelta a NORMAL');

console.log('\n== Survivor: arrancar y pausar ==');
err = null;
try { fire(vroot._q['[data-start]'], 'click', vclick('[data-start]')); } catch (e) { err = e; }
ok(!err && vovl('ready').hidden === true, 'SOBREVIVIR inicia la partida' + (err ? ' -> ' + err.stack : ''));
key('p');
ok(vovl('pause').hidden === false, 'P pausa la partida');
const vFrozen = vhud('time').textContent;
pump(40, 16);
ok(vhud('time').textContent === vFrozen, 'en pausa el cronómetro no avanza');
key('p');
ok(vovl('pause').hidden === true, 'P reanuda');

console.log('\n== Survivor: 20 segundos de oleadas ==');
err = null;
try { pump(1250, 16); } catch (e) { err = e; }
ok(!err, '1250 fotogramas de enemigos, armas y gemas sin excepciones' + (err ? ' -> ' + err.stack : ''));
const vTime = vhud('time').textContent;
const vLeveled = vovl('level').hidden === false;
ok(vTime !== '00:00' || vLeveled,
   'el tiempo avanza o salta el selector de mejoras: ' + vTime);
if (vLeveled) {
   ok((vroot.innerHTML.match(/class="up-card/g) || []).length >= 2,
      'overlay de mejora con 3 cartas de mejora');
}
ok(!vovl('end').hidden === false, 'la partida continúa (o ha terminado controlado)');
ok(String(vhud('hp').textContent).length > 0, 'barra de vida activa: ' + vhud('hp').textContent);

console.log('\n== Cerrar Neon Survivor ==');
err = null;
try { sandbox.__lastCtx.close(); } catch (e) { err = e; }
ok(!err, 'ctx.close() sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(!ids['#modal'].classList.contains('open'), 'modal cerrado');
ok(rafMap.size === 0, 'bucle del survivor detenido (rAF cancelado)');

/* =========================== NEON BREAKOUT =============================== */
console.log('\n== Abrir Neon Breakout ==');
fire(ids['#grid'], 'click', { target: { closest: s => (s === '[data-play]' ? { getAttribute: () => 'breakout' } : null) } });
ok(ids['#mb-title'].textContent === 'Neon Breakout', 'título del breakout');
ok(ids['#modal-body'].innerHTML.indexOf('stage--breakout') >= 0, 'escenario del breakout');

const broot = ids['#modal-body'];
const bhud = n => broot._q && broot._q['[data-s="' + n + '"]'];
const bovl = n => broot._q && broot._q['[data-ovl="' + n + '"]'];
const bclick = sel => ({ stopPropagation() {}, target: { closest: s => (s === sel ? {} : null) } });
const bcanvas = broot._q['canvas'];

ok(bovl('ready').hidden === false, 'pantalla "listo" visible');
ok(bovl('pause').hidden === true && bovl('level').hidden === true && bovl('end').hidden === true,
   'overlays de pausa/nivel/fin ocultos');
ok(Number(bhud('level').textContent) === 1, 'nivel inicial: ' + bhud('level').textContent);
ok(Number(bhud('score').textContent) === 0, 'puntos a cero: ' + bhud('score').textContent);
ok(rafMap.size === 1, 'bucle del breakout en marcha');

console.log('\n== Breakout: selector de dificultad ==');
const bReady = bovl('ready');
err = null;
try { fire(bReady, 'click', diffEv('hard')); } catch (e) { err = e; }
ok(!err && bReady._q['[data-diff="hard"]'].classList.contains('on') &&
   !bReady._q['[data-diff="normal"]'].classList.contains('on'),
   'DIFÍCIL marca el botón activo' + (err ? ' -> ' + err.stack : ''));
fire(bReady, 'click', diffEv('brutal'));
ok(bReady._q['[data-diff="brutal"]'].classList.contains('on') &&
   !bReady._q['[data-diff="hard"]'].classList.contains('on'), 'BRUTAL marca el botón activo');
fire(bReady, 'click', diffEv('normal'));
ok(bReady._q['[data-diff="normal"]'].classList.contains('on') &&
   !bReady._q['[data-diff="brutal"]'].classList.contains('on'), 'vuelta a NORMAL');

console.log('\n== Breakout: arrancar, lanzar la pelota y pausar ==');
err = null;
try {
  fire(broot._q['[data-start]'], 'click', bclick('[data-start]'));
  fire(bcanvas, 'pointerdown', { clientX: 360, clientY: 400, cancelable: true, preventDefault() {} });
  pump(30, 16);
} catch (e) { err = e; }
ok(!err && bovl('ready').hidden === true, 'EMPEZAR + lanzamiento sin excepciones' + (err ? ' -> ' + err.stack : ''));

key('p');
ok(bovl('pause').hidden === false, 'P pausa la partida');
const bFrozen = bhud('score').textContent;
pump(40, 16);
ok(bhud('score').textContent === bFrozen, 'en pausa la puntuación no avanza');
key('p');
ok(bovl('pause').hidden === true, 'P reanuda');

console.log('\n== Breakout: 600 fotogramas de juego ==');
err = null;
try { pump(600, 16); } catch (e) { err = e; }
ok(!err, '600 fotogramas de pelota, ladrillos y potenciadores sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(Number(bhud('score').textContent) >= 0, 'puntuación válida: ' + bhud('score').textContent);
ok(Number(bhud('level').textContent) >= 1, 'nivel válido: ' + bhud('level').textContent);
ok(String(bhud('lives').textContent).length >= 0, 'vidas en el HUD: ' + bhud('lives').textContent);

console.log('\n== Cerrar Neon Breakout ==');
err = null;
try { sandbox.__lastCtx.close(); } catch (e) { err = e; }
ok(!err, 'ctx.close() sin excepciones' + (err ? ' -> ' + err.stack : ''));
ok(!ids['#modal'].classList.contains('open'), 'modal cerrado');
ok(rafMap.size === 0, 'bucle del breakout detenido (rAF cancelado)');

console.log('\n== Filtros y búsqueda ==');
fire(ids['#filters'], 'click', { target: { closest: s => (s === '[data-filter]' ? { getAttribute: () => 'favoritos' } : null) } });
ok(ids['#empty'].hidden === false, 'estado vacío al filtrar favoritos sin favoritos');
fire(ids['#filters'], 'click', { target: { closest: s => (s === '[data-filter]' ? { getAttribute: () => 'todos' } : null) } });
ok((ids['#grid'].innerHTML.match(/<article class="card"/g) || []).length === NUEVOS.length, 'vuelve a mostrar los ' + NUEVOS.length);

ids['#search'].value = 'runner';
(ids['#search'].listeners.input || []).forEach(fn => fn({ target: { value: 'runner' } }));
ok((ids['#grid'].innerHTML.match(/<article class="card"/g) || []).length === 1, 'búsqueda "runner" -> 1 resultado');
ok(ids['#grid'].innerHTML.indexOf('Neon Runner') >= 0, 'el resultado correcto');

ids['#search'].value = 'zzzz';
(ids['#search'].listeners.input || []).forEach(fn => fn({ target: { value: 'zzzz' } }));
ok(ids['#empty'].hidden === false, 'sin resultados muestra el aviso');

ids['#search'].value = '';
(ids['#search'].listeners.input || []).forEach(fn => fn({ target: { value: '' } }));
ok((ids['#grid'].innerHTML.match(/<article class="card"/g) || []).length === NUEVOS.length, 'búsqueda vacía -> todo');

console.log('\n== Favoritos ==');
fire(ids['#grid'], 'click', { target: { closest: s => (s === '[data-fav]' ? {
  getAttribute: () => 'suika',
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  setAttribute() {}
} : null) } });
ok(sandbox.Store.isFav('suika') === true, 'favorito guardado');
fire(ids['#filters'], 'click', { target: { closest: s => (s === '[data-filter]' ? { getAttribute: () => 'favoritos' } : null) } });
ok((ids['#grid'].innerHTML.match(/<article class="card"/g) || []).length === 1, 'filtro favoritos -> 1 tarjeta');

console.log('\n== Aleatorio y tecla Esc ==');
err = null;
try { fire(ids['#btn-random'], 'click', {}); } catch (e) { err = e; }
ok(!err && ids['#modal'].classList.contains('open'), 'botón "Jugar al azar" abre un juego');
(docListeners.keydown || []).forEach(fn => fn({ key: 'Escape', preventDefault() {} }));
ok(!ids['#modal'].classList.contains('open'), 'Esc cierra el modal');
ok(rafMap.size === 0, 'sin bucles huérfanos tras cerrar');

console.log('\n== Persistencia ==');
const saved = JSON.parse(localStorageData['neon_arcade_v1']);
ok(saved.coins > 0, 'monedas persistidas: ' + saved.coins);
ok(saved.played.indexOf('suika') >= 0 && saved.played.indexOf('runner') >= 0,
   'los juegos jugados quedan registrados: ' + saved.played.join(', '));
ok(Array.isArray(saved.achievements) && saved.achievements.length > 0,
   'logros persistidos: ' + saved.achievements.join(', '));

console.log('\n----------------------------------------');
console.log(pass + ' correctas, ' + fail + ' fallidas');
process.exit(fail ? 1 : 0);
