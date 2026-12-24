// Сборка: node build.mjs [коммит с моделями] — src/main.js → app.js одним файлом (без import map — для старых iPhone и встроенных браузеров),
// подставляет размеры и отпечатки моделей, чтобы страница докачивала их при обрыве и не путала версии.
// Нужен Node.js. Один раз: npm i three@0.160.0 esbuild@0.24.0. Модели перед этим сжать: gzip -9 -k models/*.glb models/lite/*.glb
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const here = path.dirname(fileURLToPath(import.meta.url)), req = createRequire(process.env.KREML_NODE || import.meta.url), at = (p) => path.join(here, p);
const print = (p) => crypto.createHash('sha256').update(fs.readFileSync(at(p))).digest('hex').slice(0, 10);
const F = {};
for (const d of ['', 'lite/']) for (const y of [1913, 1938, 2026, 2030]) { const p = `models/${d}k${y}.glb.gz`; if (fs.existsSync(at(p))) F[`${d}k${y}`] = [fs.statSync(at(p)).size, print(p)]; }
for (const n of ['meta', 'tops', 'spots', 'wallpath']) F[`models/${n}.json`] = print(`models/${n}.json`);
// Фоновый поток распаковки собирается из текста функций; при сжатии имена меняются, поэтому вставляем исходный текст строкой.
const body = (t, n) => { const i = t.indexOf(`function ${n}(`); let k = t.indexOf('{', i), d = 0; for (;; k++) { if (t[k] === '{') d++; else if (t[k] === '}' && !--d) return t.slice(i, k + 1); } };
const fix = { name: 'meshopt-worker', setup(b) { b.onLoad({ filter: /meshopt_decoder\.module\.js$/ }, (a) => {
  const t = fs.readFileSync(a.path, 'utf8'), o = 'decode.toString() + workerProcess.toString()';
  if (!t.includes(o)) throw new Error('three.js изменился: проверьте фоновые потоки');
  return { contents: t.replace(o, () => JSON.stringify(body(t, 'decode') + body(t, 'workerProcess'))), loader: 'js' };
}); } };
const sha = process.argv[2] || '', define = { __FILES__: JSON.stringify(F) };
if (sha) define.__MIRROR__ = JSON.stringify(`https://cdn.jsdelivr.net/gh/DoctorTima/YABLOKO@${sha}/kreml/`);
await req('esbuild').build({ entryPoints: [at('src/main.js')], bundle: true, minify: true, format: 'iife', target: ['es2019', 'safari13', 'chrome70', 'firefox68'], legalComments: 'none', define, plugins: [fix], outfile: at('app.js'), nodePaths: process.env.KREML_NODE ? [path.join(path.dirname(process.env.KREML_NODE), 'node_modules')] : [] });
const v = print('app.js'); let h = fs.readFileSync(at('index.html'), 'utf8');
h = h.replace(/(href|src)="app\.js(\?v=\w+)?"/g, `$1="app.js?v=${v}"`); fs.writeFileSync(at('index.html'), h);
console.log('app.js', v, fs.statSync(at('app.js')).size, JSON.stringify(F));
