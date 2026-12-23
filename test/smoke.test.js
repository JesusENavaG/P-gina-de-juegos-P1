// Prueba de humo de js/core.js con stubs mínimos del navegador.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const store = {};
const sandbox = {
  console,
  setTimeout,
  Math,
  JSON,
  Number,
  Object,
  Array,
  String,
  isFinite,
  parseInt,
  isNaN,
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  },
  window: null,
  document: { hidden: false }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
const root = path.join(__dirname, '..');
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'core.js'), 'utf8'), sandbox, { filename: 'core.js' });

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ok  ' + msg); }
  else { fail++; console.log('FAIL  ' + msg); }
}

const { Store, GameRegistry, Achievements, Sfx, createGameContext, evaluateAchievements } = sandbox;

console.log('\n-- Registro de juegos --');
ok(GameRegistry.all().length === 0, 'empieza vacío');
ok(GameRegistry.register({ id: 'x' }) === null, 'rechaza juego sin mount');
ok(GameRegistry.register({ id: 'demo', mount: () => ({}) }) !== null, 'acepta juego válido');
ok(GameRegistry.register({ id: 'demo', mount: () => ({}) }) === null, 'rechaza id duplicado');
ok(!!GameRegistry.get('demo'), 'get() lo encuentra');
ok(GameRegistry.categories().length === 1, 'detecta categorías');

console.log('\n-- Puntuación y monedas --');
const ctx = createGameContext(GameRegistry.get('demo'));
const r1 = ctx.submitScore(137);
ok(r1.score === 137, 'normaliza la puntuación');
ok(r1.isRecord === true, 'primer score es récord');
ok(r1.coins === 13, '137 pts -> 13 monedas (floor(137/10))');
ok(Store.getBest('demo') === 137, 'récord guardado');
ok(Store.coins === 13, 'monedas acumuladas');
ok(Store.plays === 1, 'partida contada');
ok(Store.load().played.includes('demo'), 'juego marcado como jugado');
ok(r1.achievements.some(a => a.id === 'first_play'), 'submitScore devuelve el logro Primera partida');
ok(r1.achievements.some(a => a.id === 'explorer'), 'submitScore devuelve el logro Explorador');

const r2 = ctx.submitScore(50);
ok(r2.isRecord === false, 'score menor no es récord');
ok(r2.coins === 5, '50 pts -> 5 monedas');
ok(Store.getBest('demo') === 137, 'récord intacto');
ok(Store.coins === 18, 'monedas sumadas: 18');

const r0 = ctx.submitScore(0);
ok(r0.coins === 0, 'score 0 no da monedas');

console.log('\n-- Nivel --');
ok(Store.level === 1, 'nivel 1 con 18 monedas');
Store.addCoins(32);
ok(Store.level === 2, 'nivel 2 con 50 monedas');
const p = Store.levelProgress();
ok(p.next === 200 && p.lvl === 2, 'progreso hacia 200 monedas = nivel 3');
ok(p.pct >= 0 && p.pct < 1, 'porcentaje entre 0 y 1');

console.log('\n-- Favoritos y recientes --');
ok(Store.toggleFav('demo') === true, 'marcar favorito');
ok(Store.isFav('demo') === true, 'favorito activo');
ok(Store.toggleFav('demo') === false, 'desmarcar favorito');
Store.pushRecent('demo');
Store.pushRecent('otro');
Store.pushRecent('demo');
ok(Store.recent[0] === 'demo' && Store.recent.length === 2, 'recientes sin duplicados y ordenado');

console.log('\n-- Logros --');
const unlocked = evaluateAchievements();
ok(Store.load().achievements.includes('first_play'), 'Primera partida persistida (se dio en submitScore)');
ok(Store.load().achievements.includes('explorer'), 'Explorador persistida (se dio en submitScore)');
ok(unlocked.some(a => a.id === 'coin50'), 'desbloquea Alcancía (>=50 monedas)');
ok(evaluateAchievements().length === 0, 'no repite logros ya dados');
ok(Store.load().achievements.length === 3, 'exactamente 3 logros desbloqueados');

console.log('\n-- Banderas y sonido --');
Store.setFlag('prueba');
ok(Store.getFlag('prueba') === true, 'setFlag/getFlag');
Sfx.muted = false;
let tonos = 0;
sandbox.AudioContext = function () {
  this.state = 'running';
  this.currentTime = 0;
  this.destination = {};
  this.createOscillator = () => ({ type: '', frequency: { setValueAtTime(){}, exponentialRampToValueAtTime(){} }, connect(){}, start(){}, stop(){} });
  this.createGain = () => ({ gain: { setValueAtTime(){}, exponentialRampToValueAtTime(){} }, connect(){ return {}; } });
};
Sfx.play('coin');
ok(true, 'Sfx.play no lanza excepciones con AudioContext de prueba');

console.log('\n-- Persistencia --');
const raw = JSON.parse(store['neon_arcade_v1']);
ok(raw.coins === 50, 'localStorage escrito correctamente');

console.log('\n----------------------------------------');
console.log(pass + ' correctas, ' + fail + ' fallidas');
process.exit(fail ? 1 : 0);
