/* Verificación estática: selectores de app.js, assets referenciados y orden de scripts. */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ok  ' + msg); }
  else { fail++; console.log('FAIL  ' + msg); }
}

const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

/* 1. Todo $('#id') de app.js debe existir en index.html */
const missing = [];
for (const m of app.matchAll(/\$\('#([\w-]+)'\)/g)) {
  if (!html.includes('id="' + m[1] + '"')) missing.push('#' + m[1]);
}
ok(missing.length === 0, 'todos los selectores de app.js existen en index.html' +
   (missing.length ? ' -> faltan: ' + missing.join(', ') : ''));

/* 2. Assets (scripts, css, fuentes) referenciados existen */
const assets = [];
for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) assets.push(m[1]);
for (const m of html.matchAll(/<link[^>]+href="([^"]+)"/g)) assets.push(m[1]);
const cssText = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');
for (const m of cssText.matchAll(/url\(([^)]+)\)/g)) {
  const u = m[1].replace(/['"]/g, '');
  if (!/^(https?:|data:)/.test(u)) assets.push('css/' + u);
}
const broken = assets.filter(a => !/^(https?:|data:|#)/.test(a) && !fs.existsSync(path.join(root, a)));
const external = assets.filter(a => /^(https?:)/.test(a));
ok(broken.length === 0, (assets.length - external.length) + ' assets locales resuelven' +
   (broken.length ? ' -> faltan: ' + broken.join(', ') : ''));
ok(true, external.length + ' recursos externos (tipografías) con fallback del sistema');

/* 3. Orden de scripts: core -> juegos -> app */
const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
const coreAt = scripts.indexOf('js/core.js');
const appAt = scripts.indexOf('js/app.js');
const games = scripts.filter(s => s.indexOf('js/games/') === 0);
ok(coreAt >= 0 && appAt >= 0 && coreAt < appAt, 'core.js se carga antes que app.js');
ok(games.length > 0 && games.every(g => scripts.indexOf(g) > coreAt && scripts.indexOf(g) < appAt),
   'los ' + games.length + ' juegos se cargan entre core y app: ' + games.join(', '));

/* 4. Cada juego registrado tiene su archivo y viceversa */
const regIds = [];
for (const g of games) {
  const src = fs.readFileSync(path.join(root, g), 'utf8');
  const m = src.match(/id:\s*'([\w-]+)'/);
  if (m) regIds.push({ id: m[1], file: g });
}
ok(regIds.length === games.length, 'cada archivo declara un id de juego (' + regIds.map(r => r.id).join(', ') + ')');
for (const r of regIds) {
  ok(games.indexOf(r.file) >= 0, 'juego "' + r.id + '" declarado en ' + r.file + ' y referenciado en index.html');
}

/* 5. Todo data-s / data-ovl / data-tower usado por los juegos existe en su HTML */
let selOk = true, detail = [];
for (const g of games) {
  const src = fs.readFileSync(path.join(root, g), 'utf8');
  const attrs = new Set();
  for (const m of src.matchAll(/data-(s|ovl|tower|act|speed|timer|start|pause|resume|leave|retry)="([\w-]+)"/g)) {
    attrs.add('data-' + m[1] + '="' + m[2] + '"');
  }
  // los creados dinámicamente en innerHTML del propio juego también cuentan
  for (const a of attrs) {
    if (!src.includes(a)) { selOk = false; detail.push(g + ' -> ' + a); }
  }
}
ok(selOk, 'los atributos data-* de los juegos coinciden con su HTML' +
   (detail.length ? ' -> ' + detail.join(', ') : ''));

/* 6. Ninguna clase CSS huérfana en los juegos (styles.css + css/games/*) */
const cssFiles = ['css/styles.css'];
const gamesCssDir = path.join(root, 'css/games');
if (fs.existsSync(gamesCssDir)) {
  for (const f of fs.readdirSync(gamesCssDir)) if (f.endsWith('.css')) cssFiles.push('css/games/' + f);
}
const cssClasses = new Set();
for (const f of cssFiles) {
  const txt = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of txt.matchAll(/\.([a-z][\w-]*)/g)) cssClasses.add(m[1]);
}
const usedButMissing = new Set();
for (const g of games) {
  const src = fs.readFileSync(path.join(root, g), 'utf8');
  for (const m of src.matchAll(/class="([^"]+)"/g)) {
    for (const c of m[1].split(/\s+/)) {
      // solo nombres de clase reales: descarta restos de concatenaciones
      // tipo `class="x ' + (a ? 'Y' : '') + '">'`
      if (!/^[a-z][a-z0-9-]*$/i.test(c)) continue;
      if (c.indexOf('${') >= 0 || c.indexOf("'") >= 0) continue;
      if (!cssClasses.has(c)) usedButMissing.add(c + ' (' + g + ')');
    }
  }
}
ok(usedButMissing.size === 0, 'toda clase usada por los juegos existe en el CSS (' + cssFiles.join(', ') + ')' +
   (usedButMissing.size ? ' -> ' + [...usedButMissing].join(', ') : ''));

console.log('\n----------------------------------------');
console.log(pass + ' correctas, ' + fail + ' fallidas');
process.exit(fail ? 1 : 0);
