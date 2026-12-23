// «Кремль для всех» — интерактив Московского «Яблока».
// 3D-сцена: модели атласа DGC.Interactive «Кремль и Зарядье» (1913, 1938, сегодня, проект).
// Сборка: sh build.sh → app.js (один файл, без import map — для встроенных браузеров Telegram и старых iOS).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const cv = $('cv');
const isTouch = matchMedia('(pointer: coarse)').matches;
const lite = isTouch && Math.min(screen.width, screen.height) < 820; // телефоны получают облегчённые модели
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Модели лежат сжатыми (gzip): GitHub Pages сам .glb не сжимает, а так они в 2,5 раза легче.
// mb — вес файла в мегабайтах: [полная модель, облегчённая для телефонов].
const EPOCHS = {
  1913: { mb: [2.3, 2.1], name: '1913' },
  1938: { mb: [2.0, 1.7], name: '1938' },
  2026: { mb: [2.9, 2.4], name: 'Сегодня' },
  2030: { mb: [3.2, 2.7], name: 'Проект' }
};
// Если модели лежат не рядом со страницей, их адреса задаёт window.KREML_MODELS = {2026: '…', lite: {2026: '…'}}
const URLS = window.KREML_MODELS ? (lite && window.KREML_MODELS.lite) || window.KREML_MODELS : null;
for (const y in EPOCHS) {
  const e = EPOCHS[y];
  e.file = (URLS && URLS[y]) || `models/${lite ? 'lite/' : ''}k${y}.glb.gz`;
  e.mb = e.mb[lite ? 1 : 0];
}
const debug = /[?&]debug/.test(location.search);

// Ракурсы: t — точка взгляда, d — расстояние, az — откуда смотрим (0 — с юга, от реки; 90 — с востока, от Красной площади), el — высота в градусах
const CAMS = {
  hero:     { t: [6, 2, 4], d: 245, az: -28, el: 36 },
  overview: { t: [8, 2, 0], d: 225, az: -18, el: 40 },
  east:     { t: [16, 3, -8], d: 105, az: 32, el: 36 },
  monast:   { t: [16.2, 3.6, -7], d: 58, az: 24, el: 42 },
  senate:   { t: [2, 4, -22], d: 120, az: 118, el: 38 },
  arsenal:  { t: [-10, 4, -28], d: 78, az: 150, el: 40 },
  red:      { t: [18, 4, -29], d: 46, az: 62, el: 24 },
  walls:    { t: [-8.5, 2.2, 33], d: 26, az: -28, el: 34 },
  eagle:    { t: [30.28, 10.7, -14.1], d: 17, az: 70, el: 7 },
  fair:     { t: [5, 4, 9.5], d: 62, az: 196, el: 36 },
  build:    { t: [8, 2, -4], d: 195, az: 14, el: 42 }
};

// Что включается в проекте. Имена — узлы моделей атласа.
const FEATURES = {
  open:   { show: ['open', 'lecture', 'meadow'] },
  walls:  { show: ['walkdeck', 'photo', 'lift'], path: true },
  monast: { show: ['mich', 'voz', 'trace'] },
  domes:  { show: ['pavilion', 'dig'], hide: ['lawnpatch'] },
  memory: { show: ['memory', 'hall', 'people'] },
  lenin:  { },                                   // здание Мавзолея остаётся: меняется только содержание
  graves: { hide: ['mem0', 'mem1', 'mem2', 'mem3', 'mem4', 'mem5', 'mem6', 'mem7', 'mem8', 'mem9', 'mem10', 'mem11'], show: ['steles'] },
  eagles: { eagles: true },
  fair:   { show: ['fairsob', 'fairiv'] },
  alex:   { show: ['alexmon'] }
};
const FEATURE_ORDER = ['open', 'walls', 'monast', 'domes', 'memory', 'lenin', 'graves', 'eagles', 'fair', 'alex'];
const ALWAYS_HIDDEN = ['voices'];

let meta = {};
const state = {
  epoch: null, features: new Set(FEATURE_ORDER), user: new Set(FEATURE_ORDER),
  chapter: null, explore: false
};

THREE.ColorManagement.enabled = false;

/* ---------- Рендер ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('nogl');
  $('ldtxt').textContent = 'Этот браузер не показывает 3D. Откройте страницу в Safari или Chrome — текст ниже читается и так.';
  throw e;
}
// Чёткость: до 2 точек на пиксель; если устройство не успевает рисовать, tune() снижает её по шагам
let dpr = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr);
// Цвета считаем так же, как атлас: прямо в sRGB, без тонмаппинга — иначе картинка выбеливается
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.localClippingEnabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe4e8e4, 640, 1300);

const camera = new THREE.PerspectiveCamera(30, 1, 2, 2000);
const controls = new OrbitControls(camera, cv);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enableZoom = false;
controls.enablePan = false;
controls.minDistance = 1.2;
controls.maxDistance = 560;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minPolarAngle = Math.PI * 0.08;
controls.rotateSpeed = 0.7;

// Солнце — там же, где в атласе (азимут −0,77, высота 0,93 рад). Свет белый силой π: тогда в шейдере
// reflectedLight.directDiffuse = N·L × тень, а цвет собирается по формуле атласа.
const SUN_DIR = new THREE.Vector3(Math.sin(-0.77) * Math.cos(0.93), Math.sin(0.93), Math.cos(-0.77) * Math.cos(0.93));
const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
sun.target.position.set(14, 3, -2);
sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 260);
sun.castShadow = true;
sun.shadow.mapSize.set(lite ? 2048 : 4096, lite ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 60, far: 460 });
sun.shadow.camera.updateProjectionMatrix(); // без этого тень считается только в квадрате 10×10
sun.shadow.bias = -0.0009;
sun.shadow.radius = 1.6;
scene.add(sun, sun.target);

// Мягкая тень макета на «столе»
const table = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShadowMaterial({ opacity: 0.16 }));
table.rotation.x = -Math.PI / 2;
table.position.y = -0.66;
table.receiveShadow = true;
scene.add(table);

/* ---------- Загрузка моделей ---------- */
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = {};
const loading = {};
const progress = {};

// Материал атласа. В альфе цвета вершины записан «вид» поверхности (кирпич, побелка, мостовая, газон, золото…).
// Узоры и освещение — перенос шейдера атласа DGC.Interactive один в один, тень — из карты теней three.js.
const SHARED = { uPx: { value: 600 }, uSun: { value: SUN_DIR } };
const GLSL_FN = `
varying vec3 vWPos;
uniform float uPx;
uniform float uHi;
uniform vec3 uSun;
float kHash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float kNoise(vec2 p){vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(kHash(b),kHash(b+vec2(1.,0.)),f.x),mix(kHash(b+vec2(0.,1.)),kHash(b+1.),f.x),f.y);}
`;
const GLSL_COLOR = `
 float kKind=floor(vColor.a*255.+.5);
 vec3 kP=vWPos;
 vec3 kEye=normalize(cameraPosition-kP);
 vec3 kWn=normalize(cross(dFdx(kP),dFdy(kP)));
 if(dot(kWn,kEye)<0.)kWn=-kWn;
 float kScale=uPx/max(.01,length(cameraPosition-kP));
 vec2 kUv=abs(kWn.y)>.78?kP.xz:vec2(kP.x*kWn.z-kP.z*kWn.x,kP.y);
 float kRough=kHash(floor(kUv*63.)),kFine=kNoise(kUv*12.),kPig=kNoise(kUv*2.);
 vec3 kC=vColor.rgb;
 if(kKind>=20.||(kC.r>kC.g*1.41&&kC.r>.54&&kC.b<.4&&kKind==0.)){
  float white=kKind>=20.?clamp((kKind-20.)*.01,0.,1.):0.;
  float t=clamp((white-.5)*2.65+.5+(.74*kNoise(kUv*.74)+.3*kFine-.5)*1.95,0.,1.);
  kC=mix(kC,vec3(.948,.910,.823),t);
  float rhy=kKind>10.?.018:.014;
  vec2 b=kUv/vec2(rhy*2.7,rhy);
  b.x+=mod(floor(b.y),2.)*.5;
  float seam=min(min(fract(b.y),1.-fract(b.y)),min(fract(b.x),1.-fract(b.x))*2.7);
  float fade=smoothstep(.8,5.,kScale*rhy);
  kC*=1.+(kHash(floor(b))-.5)*.12*fade;
  kC=mix(kC,vec3(.9,.793,.672),fade*(1.-smoothstep(.017,.068,seam))*(1.-.89*t)*.59);
  kC*=.93+kPig*.09+kFine*.047;
 }
 if(kKind==8.||kKind==13.){
  vec2 q=vec2(kUv.x*.743+kUv.y*.669,kUv.y*.743-kUv.x*.669)*vec2(41.,71.);
  if(kKind==13.)q+=vec2(kNoise(q*.75),kNoise(q*.32))*.19;
  q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5);
  float tt=smoothstep(39.,225.,kScale),joint=smoothstep(.419,.494,max(f.x,f.y));
  kC*=(.961+.039*kNoise(kUv*5.))*(1.+(kHash(floor(q))-.5)*tt*.25);
  kC*=1.-.51*tt*joint+.13*tt*step(.33,f.y)*(1.-joint);
 }
 if(kKind==9.){
  vec2 st=(kP.xz+kP.y*vec2(.72,.67))*8.;
  float l=kNoise(st*1.35)*.7+kNoise(st*4.6)*.3;
  kC*=.77+.39*l+.12*kWn.y;
  kC+=smoothstep(20.,134.,kScale)*vec3(.09,.112,.053)*(kNoise(st*15.)+1.6*l+kRough-1.6);
 }
 if(kKind==15.){kC*=.895+.137*kFine+.091*kNoise(kUv*173.);kC+=.032*pow(kHash(floor(kUv*791.)),9.);}
 if(kKind==16.){float q=fract(kP.y*8./.271);kC*=.69+.38*sqrt(max(0.,q*(1.-q)*4.))+.082*kNoise(kUv*vec2(4.,270.));}
 if(kKind==10.)kC*=.76+.36*kNoise(kUv*vec2(4.,134.));
 if(kKind==11.){vec2 q=kUv*vec2(9.,19.);q.x+=mod(floor(q.y),2.)*.5;kC*=.94+kFine*.063+.07*kHash(floor(q));kC*=1.-.15*step(.977,max(fract(q.y),fract(q.x)))*smoothstep(42.,251.,kScale);}
 if(kKind==12.){vec2 q=kUv*39.;q.x+=mod(floor(q.y),2.)*.5;kC*=.84+.21*kHash(floor(q));kC*=1.-.17*step(.93,fract(q.y))*smoothstep(62.,217.,kScale);}
 if(kKind==3.){float rip=kNoise(kUv*vec2(.57,8.35));kC+=vec3(.048)*smoothstep(.58,.8,rip);}
 if(kKind==4.){kC+=.07*vec3(.8,1.,1.)*sin(kP.y*1.8+1.7*kNoise(kP.xz*1.61));}
 if(kKind==0.&&kC.g>kC.r*1.03&&kC.g>kC.b*1.08)kC*=.85+kFine*.157+kPig*.134;
 diffuseColor.rgb=vec3(1.);
`;
const GLSL_LIGHT = `
 float kNs=clamp(dot(kWn,uSun),0.,1.);
 float kVis=kNs>.03?clamp(reflectedLight.directDiffuse.r/kNs,0.,1.):1.;
 float kSunL=kNs*(1.-(1.-kVis)*.91);
 float kAo=kWn.y>.76?1.:.86+.14*smoothstep(-.1,1.43,kP.y);
 vec3 kAmb=vec3(.605,.655,.718)+vec3(.097,.098,.092)*kWn.y;
 vec3 kRgb=kC*(kAmb+vec3(.443,.391,.308)*kSunL)*kAo;
 if(kKind==18.)kRgb=mix(kRgb,kC,.89);
 if(kKind==2.||kKind==5.||kKind==4.||kKind==6.){
  float kSpec=max(dot(kWn,normalize(kEye+uSun)),0.);
  vec3 refl=reflect(-kEye,kWn);
  float cloud=.5+.5*refl.y,band=exp(-abs(refl.y-.024)*9.);
  kRgb*=.86+cloud*.243-.26*band;
  kRgb+=vec3(1.,.921,.73)*(.35*pow(kSpec,12.)+.56*pow(kSpec,67.))*kVis;
  kRgb+=vec3(.20,.20,.17)*pow(1.-clamp(dot(kEye,kWn),0.,1.),4.);
 }
 if(kKind==14.)kRgb=kC*(.887+.115*kNs);
 kRgb+=(kRough-.5)*.019+(kFine-.5)*.023;
 if(uHi>0.)kRgb=mix(kRgb,vec3(.99,.625,.234),uHi);
 vec3 outgoingLight=clamp(kRgb,0.,1.);
`;
const LIGHT_LINE = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';
function atlasMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  m.userData.uHi = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPx = SHARED.uPx; sh.uniforms.uSun = SHARED.uSun; sh.uniforms.uHi = m.userData.uHi;
    // В моделях нет нормалей (грани плоские, нормаль берём из производных). Штатный расчёт координат тени
    // нормализует нулевую нормаль и получает NaN — тени пропадают. Считаем координаты сами.
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader
      .replace('#include <project_vertex>', '#include <project_vertex>\n vWPos=(modelMatrix*vec4(transformed,1.0)).xyz;')
      .replace('#include <shadowmap_vertex>', '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*worldPosition;\n#endif');
    if (!sh.fragmentShader.includes(LIGHT_LINE)) console.warn('Шейдер three.js изменился: освещение атласа не подключено');
    sh.fragmentShader = GLSL_FN + sh.fragmentShader.replace('#include <color_fragment>', GLSL_COLOR).replace(LIGHT_LINE, GLSL_LIGHT);
  };
  m.customProgramCacheKey = () => 'atlas3';
  return m;
}
// Стекло: настоящая прозрачность вместо «сеточки» атласа. Прозрачность записана в альфе вершины.
function glassMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}

function prepare(year, gltf) {
  const root = gltf.scene;
  const nodes = new Map();
  const mat = { std: atlasMaterial(), hl: atlasMaterial(), glass: glassMaterial() };
  root.traverse((o) => {
    if (o.name && !nodes.has(o.name)) nodes.set(o.name, o);
    if (o.isMesh) {
      const glass = o.material.name === 'glass';
      o.material = glass ? mat.glass : mat.std;
      o.castShadow = !glass;
      o.receiveShadow = !glass;
      o.userData.glass = glass;
      if (glass) o.renderOrder = 2;
    }
  });
  ALWAYS_HIDDEN.forEach((n) => { const o = nodes.get(n); if (o) o.visible = false; });
  const model = { year, root, nodes, mat };
  models[year] = model;
  return model;
}

// Скачивание отделено от распаковки: сжатые файлы держим в памяти, а распакованные модели
// на телефонах — не больше двух сразу, чтобы встроенным браузерам хватало памяти.
const files = {};
function getFile(year) {
  if (!files[year]) {
    files[year] = new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open('GET', EPOCHS[year].file);
      x.responseType = 'arraybuffer';
      x.onprogress = (e) => { progress[year] = e.loaded / (e.lengthComputable && e.total ? e.total : EPOCHS[year].mb * 1e6); showProgress(year); };
      x.onload = () => (x.status >= 200 && x.status < 300 && x.response ? res(x.response) : rej(new Error('HTTP ' + x.status)));
      x.onerror = () => rej(new Error('сеть'));
      x.send();
    }).then(unpack);
    files[year].catch(() => { delete files[year]; });
  }
  return files[year];
}
async function unpack(ab) {
  const h = new Uint8Array(ab, 0, 2);
  if (h[0] !== 0x1f || h[1] !== 0x8b) return ab; // уже распаковано сервером или обычный .glb
  if (window.DecompressionStream) {
    try { return await new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch (e) { /* ниже — запасной путь */ }
  }
  return gunzipSync(new Uint8Array(ab)).buffer;
}

function load(year) {
  if (models[year]) return Promise.resolve(models[year]);
  if (!loading[year]) {
    loading[year] = getFile(year)
      .then((ab) => loader.parseAsync(ab, ''))
      .then((g) => prepare(year, g))
      .finally(() => { delete loading[year]; });
  }
  return loading[year];
}

// Телефон: в памяти остаются текущая эпоха и та, что понадобится следующей
function trim() {
  if (!lite) return;
  const keep = new Set([state.epoch, want, nextEpoch()]);
  if (wipe) keep.add(wipe.old.year);
  for (const y in models) {
    if (keep.has(+y)) continue;
    const m = models[y];
    if (m.root.parent) continue;
    m.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const k in m.mat) m.mat[k].dispose();
    delete models[y];
  }
}
function nextEpoch() {
  if (!state.chapter) return null;
  for (let c = state.chapter.nextElementSibling; c; c = c.nextElementSibling) if (+c.dataset.epoch !== state.epoch) return +c.dataset.epoch;
  return null;
}
// После первой модели остальные файлы скачиваются по одному, в порядке рассказа
async function prefetch() {
  const c = navigator.connection;
  if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return;
  for (const y of [1913, 1938, 2030]) { try { await getFile(y); if (!lite) await load(y); } catch (e) { /* загрузится, когда понадобится */ } }
}

function showProgress(year) {
  if (year !== want) return;
  const p = Math.min(1, progress[year] || 0);
  $('ldbar').style.width = Math.round(p * 100) + '%';
  $('ldtxt').textContent = p >= 1 ? `Строим модель «${EPOCHS[year].name}»…` : `Загружаем 3D-модель «${EPOCHS[year].name}» — ${Math.round(p * 100)}%`;
}

/* ---------- Смена эпохи: «шторка» плоскостью сечения ---------- */
let want = null;
let wipe = null;
const planeNew = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
const planeOld = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
const seam = new THREE.Mesh(
  new THREE.BoxGeometry(0.35, 60, 260),
  new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
);
seam.visible = false;
scene.add(seam);

function setClip(model, planes) {
  for (const k in model.mat) { model.mat[k].clippingPlanes = planes; model.mat[k].needsUpdate = true; }
}

async function setEpoch(year, quick) {
  year = +year;
  want = year;
  markEpoch(year);
  if (state.epoch === year && models[year] && models[year].root.parent) { applyFeatures(); return; }
  if (!models[year]) { $('ld').hidden = false; showProgress(year); }
  let m;
  try { m = await load(year); } catch (e) { $('ldtxt').textContent = 'Не удалось загрузить модель. Проверьте соединение и обновите страницу.'; return; }
  if (want !== year) return;
  $('ld').hidden = true;
  stage.classList.add('ready');
  const old = state.epoch ? models[state.epoch] : null;
  state.epoch = year;
  scene.add(m.root);
  applyFeatures();
  applyHighlight();
  if (wipe) finishWipe();
  if (!old || old === m || quick || reduce) {
    if (old && old !== m) scene.remove(old.root);
    setClip(m, null);
    invalidate(true);
    trim();
    return;
  }
  const x0 = -75, x1 = 118;
  setClip(m, [planeNew]);
  setClip(old, [planeOld]);
  seam.visible = true;
  wipe = { old, m, t0: performance.now(), dur: 1500, x0, x1 };
  invalidate(true);
}

function finishWipe() {
  const { old, m } = wipe;
  if (old !== models[state.epoch]) scene.remove(old.root);
  setClip(m, null);
  setClip(old, null);
  seam.visible = false;
  wipe = null;
  invalidate(true);
  trim();
}

function stepWipe(now) {
  if (!wipe) return;
  const k = Math.min(1, (now - wipe.t0) / wipe.dur);
  const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const x = wipe.x0 + (wipe.x1 - wipe.x0) * e;
  planeNew.constant = x;
  planeOld.constant = -x;
  seam.position.set(x, 10, 0);
  shadowDirty = true;
  if (k >= 1) finishWipe();
}

function markEpoch(year) {
  document.querySelectorAll('#eras button').forEach((b) => {
    const on = +b.dataset.y === year;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

/* ---------- Проектные слои ---------- */
let wallLine = null;
let wallTex = null;
let wallCurve = null;

function makeWallLine(points) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1] + 0.05, p[2])), true, 'centripetal');
  wallCurve = curve;
  const len = curve.getLength();
  const c = document.createElement('canvas');
  c.width = 64; c.height = 8;
  const g = c.getContext('2d');
  g.fillStyle = '#ffcf5a'; g.fillRect(0, 0, 64, 8);
  g.fillStyle = '#fff6d6'; g.fillRect(0, 0, 22, 8);
  wallTex = new THREE.CanvasTexture(c);
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.repeat.set(len / 3.2, 1);
  wallTex.colorSpace = THREE.NoColorSpace;
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(800, points.length * 2), 0.07, 6, true), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }));
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

function applyFeatures() {
  const m = models[state.epoch];
  if (!m) return;
  const on = state.epoch === 2030;
  const f = on ? state.features : new Set();
  for (const key of FEATURE_ORDER) {
    const F = FEATURES[key];
    const active = f.has(key);
    (F.show || []).forEach((n) => { const o = m.nodes.get(n); if (o) o.visible = active; });
    (F.hide || []).forEach((n) => { const o = m.nodes.get(n); if (o) o.visible = !active; });
    if (F.eagles) {
      m.nodes.forEach((o, n) => {
        if (n.startsWith('top_eagle_')) o.visible = active;
        if (n.startsWith('top_star_')) o.visible = !active;
      });
    }
    if (F.path && wallLine) wallLine.visible = on && active && !walk;
  }
  invalidate(true);
}

/* ---------- Подсветка и подписи ---------- */
let hlIds = new Set();
let labels = [];
// раскладка: размеры сцены, левый край свободного места, поправка расстояния камеры
const lay = { w: 0, h: 0, side: true, left: 0, top: 66, fit: 1 };

function applyHighlight() {
  const m = models[state.epoch];
  if (!m) return;
  m.root.traverse((o) => {
    if (!o.isMesh || o.userData.glass) return;
    let p = o, id = 0;
    while (p && !id) { id = p.userData && p.userData.id; p = p.parent; }
    o.material = id && hlIds.has(id) ? m.mat.hl : m.mat.std;
  });
  invalidate(true);
}

function centerOf(id) {
  const c = meta[id] && meta[id].c;
  if (!c) return null;
  const v = c[state.epoch] || c[2030] || c[2026] || c[1913] || c[1938];
  return v ? new THREE.Vector3(v[0], v[1] + 0.6, v[2]) : null;
}

function setLabels(list) {
  const box = $('labels');
  box.textContent = '';
  labels = list.map(([id, text]) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lb';
    el.textContent = text;
    el.addEventListener('click', () => openInfo(id));
    box.appendChild(el);
    return { id, el };
  });
  invalidate();
}

const tmp = new THREE.Vector3();
function placeLabels() {
  if (!labels.length || document.body.classList.contains('walking') || tour) return;
  const w = lay.w, h = lay.h;
  // свободное место: справа от карточки или над ней
  let l = 8, r = w - 8, t = lay.top, b = h - 8;
  const top0 = stage.getBoundingClientRect().top;
  const cards = [];
  if (!state.explore && state.chapter) {
    for (const c of [state.chapter.previousElementSibling, state.chapter, state.chapter.nextElementSibling]) {
      if (!c || (!lay.side && c !== state.chapter)) continue; // снизу видна только карточка текущей главы
      const q = c.firstElementChild.getBoundingClientRect();
      if (q.bottom > top0 && q.top < top0 + h) cards.push({ l: q.left - 6, r: q.right + 6, t: q.top - top0 - 6, b: q.bottom - top0 + 6 });
    }
    if (lay.side) l = Math.max(l, lay.left + 10);
  }
  const tb = $('explore').parentElement.getBoundingClientRect(); // кнопка «Покрутить модель»
  const placed = tb.width && !toolsUnder ? [{ l: tb.left - 6, r: tb.right + 6, t: tb.top - top0 - 6, b: tb.bottom - top0 + 6 }] : [];
  const list = labels.map((q) => {
    const p = centerOf(q.id);
    if (!p) return null;
    tmp.copy(p).project(camera);
    return { q, x: ((tmp.x + 1) / 2) * w, y: ((1 - tmp.y) / 2) * h, ok: tmp.z < 1 };
  });
  labels.forEach((q, i) => { if (!list[i] || !list[i].ok) q.el.style.visibility = 'hidden'; });
  list.filter((o) => o && o.ok).sort((a, c) => c.y - a.y).forEach((o) => {
    const el = o.q.el;
    if (!o.q.w) { o.q.w = el.offsetWidth; o.q.h = el.offsetHeight; }
    const W = o.q.w, H = o.q.h;
    let ok = o.x > l && o.x < r && o.y > t + 6 && o.y < b + 4 && r - l > W;
    let x = 0, y = 0;
    if (ok) {
      x = Math.min(Math.max(o.x, l + W / 2), r - W / 2);
      y = Math.min(o.y - 8, b); // нижний край подписи
      for (let n = 0; n < 8; n++) {
        const hit = placed.find((p) => x - W / 2 < p.r && x + W / 2 > p.l && y - H < p.b && y > p.t);
        if (!hit) break;
        y = hit.t - 5;
      }
      ok = y - H >= t && o.y - y < h * 0.3 && !cards.some((c) => x - W / 2 < c.r && x + W / 2 > c.l && y - H < c.b && Math.max(y, o.y) > c.t);
    }
    el.style.visibility = ok ? 'visible' : 'hidden';
    if (!ok) return;
    placed.push({ l: x - W / 2 - 4, r: x + W / 2 + 4, t: y - H, b: y });
    el.style.setProperty('--st', Math.max(0, o.y - y - 1).toFixed(1) + 'px');
    el.style.setProperty('--sx', Math.min(Math.max(o.x - x + W / 2, 8), W - 8).toFixed(1) + 'px');
    el.style.transform = `translate(${(x - W / 2).toFixed(1)}px, ${(y - H).toFixed(1)}px)`;
  });
}

/* ---------- Камера ---------- */
let fly = null;
function camPose(name) {
  const c = CAMS[name] || CAMS.overview;
  const az = (c.az * Math.PI) / 180, el = (c.el * Math.PI) / 180;
  const t = new THREE.Vector3(...c.t), d = c.d * lay.fit;
  const p = new THREE.Vector3(t.x + d * Math.cos(el) * Math.sin(az), t.y + d * Math.sin(el), t.z + d * Math.cos(el) * Math.cos(az));
  return { p, t };
}
function flyTo(name, quick) {
  const { p, t } = camPose(name);
  flyPose(p, t, quick);
}
function flyPose(p, t, quick) {
  if (quick || reduce) {
    camera.position.copy(p); controls.target.copy(t); controls.update(); invalidate(); return;
  }
  fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: p, t1: t, s: performance.now(), dur: 1700 };
}
function stepFly(now) {
  if (!fly) return;
  const k = Math.min(1, (now - fly.s) / fly.dur);
  const e = 1 - Math.pow(1 - k, 3);
  // дуга: подъём камеры в середине пути — меньше «проходов сквозь стены»
  const lift = Math.sin(Math.PI * e) * fly.p0.distanceTo(fly.p1) * 0.12;
  camera.position.lerpVectors(fly.p0, fly.p1, e).y += lift;
  controls.target.lerpVectors(fly.t0, fly.t1, e);
  if (k >= 1) fly = null;
}

/* ---------- Прогулка по стене: камера идёт по боевому ходу ---------- */
let walk = null;
let towersHidden = false;
let spots = [];
const ahead = new THREE.Vector3();
function startWalk() {
  if (!wallCurve) return;
  fly = null;
  state.features.add('walls');
  if (state.epoch !== 2030) setEpoch(2030); else applyFeatures();
  walk = { s: performance.now(), dur: 140000, u0: 0.0 };
  if (wallLine) wallLine.visible = false;
  document.documentElement.classList.add('lock');
  document.body.classList.add('walking');
  $('walkstop').hidden = false;
  $('labels').hidden = true;
  camera.near = 0.05; camera.far = 700;
  resize(true);
}
function stopWalk(back) {
  if (!walk) return;
  walk = null;
  if (towersHidden) { const m = models[state.epoch]; if (m) for (let id = 3; id <= 21; id++) { const o = meta[id] && m.nodes.get(meta[id].k); if (o) o.visible = true; } towersHidden = false; }
  applyFeatures();
  document.documentElement.classList.remove('lock');
  document.body.classList.remove('walking');
  $('walkstop').hidden = true;
  $('labels').hidden = false;
  camera.near = 2; camera.far = 2000;
  resize(true);
  if (back !== false && state.chapter) aim();
}
function stepWalk(now) {
  if (!walk) return;
  const u = (walk.u0 + Math.max(0, now - walk.s) / walk.dur) % 1;
  const p = wallCurve.getPointAt(u);
  wallCurve.getPointAt((u + 0.006) % 1, ahead);
  camera.position.set(p.x, p.y + 0.2, p.z);
  ahead.y += 0.17;
  controls.target.copy(ahead);
  camera.lookAt(ahead);
  // Маршрут проходит сквозь башни: ту, в которой сейчас камера, на время прячем
  const m = models[state.epoch];
  if (m) for (let id = 3; id <= 21; id++) {
    const x = meta[id]; const c = x && x.c && x.c[2030]; if (!c) continue;
    const inside = Math.hypot(p.x - c[0], p.z - c[2]) < c[3] * 0.75 + 0.5;
    const o = m.nodes.get(x.k); if (o && o.visible === inside) { o.visible = !inside; towersHidden = true; }
    for (const pre of ['top_star_', 'top_eagle_']) { const t = m.nodes.get(pre + id); if (t && inside) t.visible = false; }
  }
  $('walkbar').style.width = (u * 100).toFixed(1) + '%';
  const near = spots.find((sp) => sp.p.distanceTo(p) < 1.6);
  const cap = near ? 'Точка для фото: ' + near.t : 'Прогулка по стене · 2,2 км';
  if ($('walkcap').textContent !== cap) $('walkcap').textContent = cap;
}

/* ---------- Навершия башен крупным планом ---------- */
let topsInfo = null;
let tower = 13;
function towerPose(id) {
  const t = topsInfo && topsInfo[id];
  if (!t) return null;
  const eag = state.epoch === 2030 && state.features.has('eagles') && t.eagle;
  const c = new THREE.Vector3(...(eag ? t.eagle : t.star));
  const d = 2.5 * lay.fit;
  const a = Math.atan2(t.n[0], t.n[1]) + 0.45, el = 0.13;
  const p = new THREE.Vector3(c.x + d * Math.cos(el) * Math.sin(a), c.y + d * Math.sin(el), c.z + d * Math.cos(el) * Math.cos(a));
  return { p, t: c };
}
function focusTower(id, quick) {
  tower = id;
  document.querySelectorAll('#towers button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.tower === id ? 'true' : 'false'));
  const pose = towerPose(id);
  if (pose) flyPose(pose.p, pose.t, quick); else flyTo('eagle', quick);
}
function markTop() {
  const eag = state.features.has('eagles');
  document.querySelectorAll('#topsw button').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.top === 'eagle') === eag ? 'true' : 'false'));
}
document.querySelectorAll('#towers button').forEach((b) => b.addEventListener('click', () => { if (state.explore) setExplore(false); focusTower(+b.dataset.tower); }));
document.querySelectorAll('#topsw button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.top === 'eagle') state.features.add('eagles'); else state.features.delete('eagles');
  markTop();
  if (state.epoch !== 2030) setEpoch(2030); else applyFeatures();
}));

/* ---------- Музей в Арсенале: проход по залам ---------- */
// Система двора из атласа: x — вдоль двора с юга на север, z — поперёк, в метрах от центра; высота — от пола двора
const ATR = { o: [-9.625, 3.09625, -29.5], ex: [0.34202, -0.93969], ez: [0.93969, 0.34202] };
const aw = (p) => new THREE.Vector3(ATR.o[0] + (p[0] * ATR.ex[0] + p[2] * ATR.ez[0]) / 8, ATR.o[1] + p[1] / 8, ATR.o[2] + (p[0] * ATR.ex[1] + p[2] * ATR.ez[1]) / 8);
const HALLX = [-86.1, -77.26, -68.42, -59.58, -50.74, -41.9];
const HALLS = [
  ['Зал 1. Имя', 'Экспозиция начинается с одного человека. Варлама Шаламова арестовали в 1929 году и снова в 1937-м, с Колымы он смог уехать только в 1953-м, реабилитирован в 1956-м. О лагерях он написал «Колымские рассказы».'],
  ['Зал 2. Решение', 'Картотека и стол с документами. 30 июля 1937 года вышел приказ НКВД № 00447, на следующий день его утвердило Политбюро. За 1937–1938 годы осудили 1 344 923 человека, 681 692 из них расстреляли.'],
  ['Зал 3. Этап', 'Дорога в лагерь. Семь постаментов поднимаются ступенями, по сторонам — дощатые стены со светом в щелях. Главное управление лагерей, ГУЛАГ, работало с 1930 по 1960 год.'],
  ['Зал 4. Письмо', 'Пять писем на тонких подвесах и скамья, чтобы читать не спеша. Письма были единственной связью с домом, и каждое проходило лагерную цензуру.'],
  ['Зал 5. Пересмотр', 'Две даты и две витрины с делами. 1956 год — XX съезд и начало массовой реабилитации. 1991 год — закон о реабилитации: в нём сказано, что миллионы людей стали жертвами произвола тоталитарного государства.'],
  ['Зал 6. Поиск', 'Стеллажи с папками и стол с лампами. По статье 11 закона 1991 года реабилитированные, а после их смерти родственники вправе знакомиться с материалами дел. Здесь помогают найти своё.']
];
const TOUR = [
  { p: [-99, 1.7, 0.5], t: [-64, 2.4, 1.5], h: 'Двор Арсенала', d: 'Музей истории ГУЛАГа и политических репрессий «Право на имя». Двор Арсенала накрыт стеклянной кровлей, под ней стоит павильон на шесть залов. Дальше идут галерея предметов, лекторий и читальня.' },
  ...HALLS.map(([h, d], i) => ({ p: [HALLX[i], 1.65, 4.6], t: [HALLX[i], 1.5, -7], h, d })),
  { p: [-31, 1.9, 0], t: [0, 1.1, 0], h: 'Галерея предметов', d: 'Посреди двора стоят семь витрин с личными вещами и пояснениями к ним. Вдоль стен Арсенала по полу идёт бронзовая линия маршрута.' },
  { p: [55.4, 4.9, 5.6], t: [42, 1.7, -1.6], h: 'Лекторий', d: 'Семь рядов амфитеатра перед экраном: лекции, показы фильмов, встречи с историками и семьями.' },
  { p: [60, 1.9, 0], t: [92, 1.3, 0], h: 'Читальня', d: 'Восемь длинных столов и стеллажи вдоль стен. Сюда приходят работать с документами о своей семье.' }
];
// промежуточные точки пути между остановкой i и i+1: двери павильона, обход экрана лектория
const VIA = { 0: [[-92, 1.65, 3.8]], 6: [[-36, 1.7, 3.8]], 7: [[28, 1.9, 0], [38, 1.9, 7.4], [46, 2.6, 7.4]], 8: [[57.5, 3, 0.3]] };
TOUR.forEach((s) => {
  s.P = aw(s.p);
  const d = aw(s.t).sub(s.P).normalize();
  s.yaw = Math.atan2(d.x, d.z); s.pitch = Math.asin(d.y);
});
let tour = null;
const tDir = new THREE.Vector3(), tTgt = new THREE.Vector3();
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SHADOW_CITY = { left: -150, right: 150, top: 150, bottom: -150, near: 60, far: 460 };
function setShadowArea(center, box, bias) {
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(SUN_DIR, 260);
  sun.target.updateMatrixWorld();
  Object.assign(sun.shadow.camera, box);
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = bias;
  shadowDirty = true;
}
function showStop(i) {
  const s = TOUR[i];
  $('tourn').textContent = `${i + 1} / ${TOUR.length}`;
  $('tourt').textContent = s.h;
  $('tourd').textContent = s.d;
  $('tourp').disabled = i === 0;
  $('tournx').textContent = i === TOUR.length - 1 ? 'Выйти' : 'Дальше →';
  const dots = $('tourdots');
  if (dots.children.length !== TOUR.length) { dots.textContent = ''; TOUR.forEach(() => dots.appendChild(document.createElement('i'))); }
  [...dots.children].forEach((el, k) => el.classList.toggle('on', k <= i));
}
async function startTour() {
  if (tour) return;
  stopWalk(false);
  if (state.explore) setExplore(false);
  fly = null;
  state.features.add('memory');
  if (state.epoch !== 2030) await setEpoch(2030, true); else applyFeatures();
  if (!models[2030] || state.epoch !== 2030) return;
  hlIds = new Set(); applyHighlight();
  controls.enabled = false; controls.autoRotate = false;
  document.documentElement.classList.add('lock');
  document.body.classList.add('touring');
  $('tour').hidden = false; $('labels').hidden = true; $('info').hidden = true;
  setShadowArea(aw([0, 0, 0]), { left: -15, right: 15, top: 15, bottom: -15, near: 225, far: 300 }, -0.0004);
  const s0 = TOUR[0];
  tour = { i: 0, offY: 0, offP: 0, auto: false, arrived: 0,
    seg: { curve: new THREE.CatmullRomCurve3([camera.position.clone(), aw([-106, 34, 5]), s0.P.clone()], false, 'centripetal'), s: performance.now(), dur: reduce ? 1 : 3800, entry: true, t0: controls.target.clone(), t1: aw(s0.t), to: 0 } };
  $('tourauto').setAttribute('aria-pressed', 'false');
  showStop(0);
  resize(true);
}
function tourGo(dn) {
  if (!tour || tour.seg) return;
  const a = tour.i, b = a + dn;
  if (b < 0) return;
  if (b >= TOUR.length) { stopTour(); return; }
  const via = (dn > 0 ? VIA[a] || [] : (VIA[b] || []).slice().reverse()).map(aw);
  const curve = new THREE.CatmullRomCurve3([TOUR[a].P.clone(), ...via, TOUR[b].P.clone()], false, 'centripetal');
  const dur = reduce ? 1 : THREE.MathUtils.clamp(1500 + curve.getLength() * 620, 2200, 6800);
  tour.seg = { curve, s: performance.now(), dur, to: b, ya: TOUR[a].yaw, pa: TOUR[a].pitch, yb: TOUR[b].yaw, pb: TOUR[b].pitch };
  showStop(b);
}
function stopTour(back) {
  if (!tour) return;
  tour = null;
  document.documentElement.classList.remove('lock');
  document.body.classList.remove('touring');
  $('tour').hidden = true; $('labels').hidden = false;
  controls.enabled = true;
  setShadowArea(new THREE.Vector3(14, 3, -2), SHADOW_CITY, -0.0009);
  camera.near = 2; camera.far = 2000;
  resize(true);
  if (state.chapter) { hlIds = new Set((state.chapter.dataset.hl || '').split(',').filter(Boolean).map(Number)); applyHighlight(); }
  if (back !== false && state.chapter) aim();
}
function stepTour(now) {
  if (!tour) return;
  const sg = tour.seg;
  let pos, yaw, pitch, near = 0.05;
  if (sg) {
    const k = Math.min(1, (now - sg.s) / sg.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    pos = sg.curve.getPoint(e);
    if (sg.entry) {
      tTgt.lerpVectors(sg.t0, sg.t1, smooth(0, 0.7, e));
      tDir.copy(tTgt).sub(pos).normalize();
      yaw = Math.atan2(tDir.x, tDir.z); pitch = Math.asin(tDir.y);
      near = THREE.MathUtils.clamp(pos.distanceTo(TOUR[0].P) * 0.2, 0.05, 2);
    } else {
      sg.curve.getTangent(THREE.MathUtils.clamp(e, 0.001, 0.999), tDir);
      const yt = Math.atan2(tDir.x, tDir.z), pt = Math.asin(THREE.MathUtils.clamp(tDir.y, -1, 1)) * 0.5;
      const wa = 1 - smooth(0, 0.34, e), wb = smooth(0.6, 1, e);
      yaw = yt + wa * wrapA(sg.ya - yt) + wb * wrapA(sg.yb - yt);
      pitch = pt + wa * (sg.pa - pt) + wb * (sg.pb - pt);
    }
    tour.offY *= 0.9; tour.offP *= 0.9;
    if (k >= 1) { tour.i = sg.to; tour.seg = null; tour.arrived = now; }
  } else {
    const s = TOUR[tour.i];
    pos = s.P; yaw = s.yaw + (reduce ? 0 : 0.02 * Math.sin(now / 2600)); pitch = s.pitch;
    if (tour.auto && now - tour.arrived > 6500) tourGo(1);
  }
  camera.position.copy(pos);
  const y = yaw + tour.offY, p = THREE.MathUtils.clamp(pitch + tour.offP, -1.2, 1.2);
  tTgt.set(pos.x + Math.sin(y) * Math.cos(p), pos.y + Math.sin(p), pos.z + Math.cos(y) * Math.cos(p));
  camera.up.set(0, 1, 0);
  camera.lookAt(tTgt);
  controls.target.copy(tTgt);
  if (Math.abs(near - camera.near) > camera.near * 0.1) { camera.near = near; camera.far = near < 0.3 ? 420 : 2000; camera.updateProjectionMatrix(); }
}
// осмотреться в зале: тянем сцену мышью или пальцем
let look = null;
cv.addEventListener('pointerdown', (e) => { if (tour) { look = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* не страшно */ } } });
cv.addEventListener('pointermove', (e) => {
  if (!tour || !look) return;
  tour.offY = THREE.MathUtils.clamp(tour.offY + (e.clientX - look[0]) * 0.004, -1.4, 1.4);
  tour.offP = THREE.MathUtils.clamp(tour.offP + (e.clientY - look[1]) * 0.003, -0.6, 0.6);
  look = [e.clientX, e.clientY];
});
addEventListener('pointerup', () => { look = null; });
addEventListener('pointercancel', () => { look = null; });
$('tourbtn').addEventListener('click', startTour);
$('tourx').addEventListener('click', () => stopTour());
$('tournx').addEventListener('click', () => tourGo(1));
$('tourp').addEventListener('click', () => tourGo(-1));
$('tourauto').addEventListener('click', () => {
  if (!tour) return;
  tour.auto = !tour.auto; tour.arrived = performance.now() - 5000;
  $('tourauto').setAttribute('aria-pressed', tour.auto ? 'true' : 'false');
});

/* ---------- Раскладка: размер кадра, свободное место рядом с карточкой ---------- */
// Те же условия, что в стилях страницы: «сбоку» — от 900 px или экран шире, чем выше; иначе карточка снизу
const SIDE = matchMedia('(min-width: 900px), (min-width: 560px) and (min-aspect-ratio: 1/1)');
const T15 = Math.tan(THREE.MathUtils.degToRad(15));
function resize(force) {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  const same = lay.w === w && lay.h === h;
  if (same && force !== true) return;
  const side = SIDE.matches;
  lay.w = w; lay.h = h; lay.side = side;
  lay.top = h <= 520 ? 50 : side ? 66 : 62;
  // свободный прямоугольник рядом с карточкой: в него вписываем модель
  lay.left = side ? parseFloat(getComputedStyle(chapters[1]).paddingLeft) + chapters[1].firstElementChild.offsetWidth : 0;
  const fw = w - lay.left - (side ? 28 : 0), fh = (side ? h : h * 0.56) - lay.top;
  const fov = side ? 30 : 38;
  const m = Math.min(fh, fw * 0.9);
  // 1 — это экран 1440×900, на котором подобраны ракурсы
  const ratio = (h / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * m)) / (900 / (T15 * 814));
  lay.fit = THREE.MathUtils.clamp(Math.pow(ratio, 0.75), 0.9, 1.9);

  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const byWidth = (deg, lo, hi) => THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(deg / 2)) / camera.aspect)), lo, hi);
  camera.clearViewOffset();
  if (tour) {
    camera.fov = byWidth(70, 60, 82);
    if (!side) camera.setViewOffset(w, h, 0, h * 0.15, w, h);
    else if (w < 1200) camera.setViewOffset(w, h, -lay.left * 0.36, 0, w, h);
  } else if (walk) {
    camera.fov = byWidth(62, 56, 72);
  } else {
    camera.fov = fov;
    if (!state.explore) {
      if (side) camera.setViewOffset(w, h, -(lay.left / 2), h <= 520 ? -lay.top / 2 : 0, w, h);
      else camera.setViewOffset(w, h, 0, h / 2 - (lay.top + h * 0.56) / 2, w, h);
    }
  }
  camera.updateProjectionMatrix();
  SHARED.uPx.value = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  labels.forEach((q) => { q.w = 0; });
  // экран повернули или окно изменили: ракурс главы подбираем заново
  if (!same && state.chapter && !state.explore && !walk && !tour) aim(true);
  invalidate(true);
}
addEventListener('resize', () => resize());
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { labels.forEach((q) => { q.w = 0; }); invalidate(); });

// Кнопка «Покрутить модель» уходит, когда на неё наезжает карточка
let toolsUnder = false;
function checkTools() {
  const box = $('explore').parentElement;
  let under = false;
  if (!lay.side && !state.explore && state.chapter) {
    const b = box.getBoundingClientRect(), c = state.chapter.firstElementChild.getBoundingClientRect();
    under = c.top < b.bottom + 8 && c.bottom > b.top - 8;
  }
  if (under !== toolsUnder) { toolsUnder = under; box.classList.toggle('under', under); }
}
let scrollTick = false;
addEventListener('scroll', () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => { scrollTick = false; if (visible) { checkTools(); placeLabels(); } });
}, { passive: true });

// Если кадры идут медленно, снижаем чёткость по шагам — плавность важнее
let slow = 0, prev = 0;
function tune(now, moving) {
  const dt = now - prev;
  prev = now;
  if (debug || !moving) return;
  slow = dt > 42 ? slow + Math.min(dt, 250) : Math.max(0, slow - dt); // сколько миллисекунд подряд картинка дёргается
  if (slow > 1300 && dpr > 1) {
    slow = 0;
    dpr = Math.max(1, dpr - (dpr > 1.4 ? 0.4 : 0.2));
    renderer.setPixelRatio(dpr);
    SHARED.uPx.value = (lay.h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
}
// Браузер телефона может отключить 3D, экономя память: предлагаем обновить страницу
cv.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  setTimeout(() => { if (renderer.getContext().isContextLost()) { $('ld').hidden = false; $('ldtxt').textContent = 'Браузер выключил 3D, чтобы сберечь память. Обновите страницу.'; } }, 2500);
});
cv.addEventListener('webglcontextrestored', () => { $('ld').hidden = true; invalidate(true); });

// Встроенный браузер Telegram на iPhone закрывает страницу горизонтальным свайпом. Он отменяет свой жест,
// если под пальцем что-то сдвигается или страница сама шлёт событие cancellingTouch (как в «Нашем районе»).
{
  let flip = false;
  const hold = () => {
    flip = !flip; cv.style.left = flip ? '0.1px' : '0px';
    try { const p = window.TelegramWebviewProxy; if (p && typeof p.postEvent === 'function') p.postEvent('cancellingTouch', {}); } catch (e) { /* не Telegram */ }
  };
  const free = () => { flip = false; cv.style.left = '0px'; };
  cv.addEventListener('touchstart', hold, { passive: true });
  cv.addEventListener('touchmove', hold, { passive: true });
  cv.addEventListener('touchend', free, { passive: true });
  cv.addEventListener('touchcancel', free, { passive: true });
}

/* ---------- Цикл ---------- */
let dirty = true, shadowDirty = true, visible = true, last = 0, fxUntil = 0;
function invalidate(shadow) { dirty = true; if (shadow) shadowDirty = true; }
controls.addEventListener('change', () => invalidate());

function frame(now) {
  requestAnimationFrame(frame);
  if (!visible) return;
  stepWipe(now);
  stepFly(now);
  stepWalk(now);
  stepTour(now);
  const moving = walk || tour ? true : controls.update() || fly || wipe;
  tune(now, moving);
  if (isTouch && controls.autoRotate && !fly && now - last < 33) return; // медленный облёт башни: на телефоне хватит 30 кадров
  if (tour && !tour.seg && now - last < 33) return; // в зале камера почти стоит: хватит 30 кадров
  if (!walk && !tour) {
    // ближняя плоскость следует за расстоянием: вблизи шпилей ничего не срезается, издалека не рябят слои мостовой
    const nn = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.25, 0.3, 2);
    if (Math.abs(nn - camera.near) > camera.near * 0.12) { camera.near = nn; camera.updateProjectionMatrix(); }
  }
  // подсветка мигает первые секунды главы, потом горит ровно: батарея не тратится на стоячую картинку
  const live = !reduce && !walk && !tour && now < fxUntil;
  const pulse = live && hlIds.size;
  const wall = live && wallLine && wallLine.visible;
  if (pulse || wall) {
    if (now - last < 33) return; // 30 кадров для «живых» эффектов
    if (pulse && models[state.epoch]) models[state.epoch].mat.hl.userData.uHi.value = 0.2 + 0.12 * Math.sin(now / 420);
    if (wall) wallTex.offset.x -= 0.03;
    dirty = true;
  }
  if (!dirty && !moving) return;
  last = now;
  if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  renderer.render(scene, camera);
  checkTools();
  placeLabels();
  dirty = false;
}

new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) invalidate(); }).observe(stage);

/* ---------- Справка по клику на здание ---------- */
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
let down = null;
cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
cv.addEventListener('pointerup', (e) => {
  if (tour) return;
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = cv.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const m = models[state.epoch];
  if (!m) return;
  const hit = ray.intersectObject(m.root, true).find((h) => {
    let o = h.object; while (o && !o.visible) return false;
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  });
  if (!hit) return;
  let id = 0;
  for (let p = hit.object; p && !id; p = p.parent) id = p.userData && p.userData.id;
  if (id && meta[id]) openInfo(id);
});

function openInfo(id) {
  const x = meta[id];
  if (!x) return;
  $('infot').textContent = x.t;
  $('infod').textContent = [x.d, x.s].filter(Boolean).join(' · ');
  $('infoh').textContent = x.h || '';
  $('info').hidden = false;
  $('infox').focus({ preventScroll: true });
}
$('infox').addEventListener('click', () => { $('info').hidden = true; });

/* ---------- Главы ---------- */
const chapters = [...document.querySelectorAll('.ch')];
function activate(ch) {
  if (state.chapter === ch) return;
  stopWalk(false);
  stopTour(false);
  state.chapter = ch;
  fxUntil = performance.now() + 7000;
  $('info').hidden = true;
  chapters.forEach((c) => c.classList.toggle('on', c === ch));
  const d = ch.dataset;
  const ft = d.ft || '';
  if (ft === 'user') state.features = new Set(state.user);
  else if (ft === 'all') state.features = new Set(FEATURE_ORDER);
  else if (ft) {
    const upto = FEATURE_ORDER.indexOf(ft.split(',').pop());
    state.features = new Set(FEATURE_ORDER.slice(0, upto + 1));
  } else state.features = new Set(FEATURE_ORDER);
  hlIds = new Set((d.hl || '').split(',').filter(Boolean).map(Number));
  for (const y in models) models[y].mat.hl.userData.uHi.value = 0.22;
  setEpoch(d.epoch || 2026);
  applyHighlight();
  setLabels((d.lb || '').split(';').filter(Boolean).map((s) => { const i = s.indexOf(':'); return [+s.slice(0, i), s.slice(i + 1)]; }));
  const tops = d.cam === 'eagle';
  controls.autoRotate = tops && !reduce && !state.explore;
  controls.autoRotateSpeed = -0.7;
  if (tops) markTop();
  if (!state.explore) aim();
  $('build').hidden = ft !== 'user';
}

function aim(quick) {
  const cam = state.chapter.dataset.cam || 'overview';
  if (cam === 'eagle' && topsInfo) focusTower(tower, quick); else flyTo(cam, quick);
}

const io = new IntersectionObserver(() => {
  // активна глава, пересекающая середину экрана
  const mid = innerHeight * 0.55;
  let best = null, bd = 1e9;
  chapters.forEach((c) => {
    const r = c.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const dd = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
    if (dd < bd) { bd = dd; best = c; }
  });
  if (best) activate(best);
}, { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: '-20% 0px -20% 0px' });

/* ---------- Кнопки эпох ---------- */
document.querySelectorAll('#eras button').forEach((b) => b.addEventListener('click', () => {
  const y = +b.dataset.y;
  if (y === 2030 && state.chapter && !state.chapter.dataset.ft) state.features = new Set(FEATURE_ORDER);
  setEpoch(y);
}));

/* ---------- Режим «покрутить» ---------- */
function setExplore(on) {
  state.explore = on;
  document.body.classList.toggle('explore', on);
  controls.enableZoom = on;
  controls.enablePan = on;
  if (on) controls.autoRotate = false;
  $('explore').setAttribute('aria-pressed', on ? 'true' : 'false');
  $('explore').textContent = on ? 'Вернуться к рассказу' : 'Покрутить модель';
  resize(true);
  if (!on && state.chapter) aim();
}
$('explore').addEventListener('click', () => { stopWalk(false); stopTour(false); setExplore(!state.explore); });
$('walkbtn').addEventListener('click', startWalk);
$('walkstop').addEventListener('click', () => stopWalk());
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('info').hidden) $('info').hidden = true; else if (tour) stopTour(); else if (walk) stopWalk(); else if (state.explore) setExplore(false); }
  if (tour && (e.key === 'ArrowRight' || e.key === ' ')) { e.preventDefault(); tourGo(1); }
  if (tour && e.key === 'ArrowLeft') { e.preventDefault(); tourGo(-1); }
});
$('zin').addEventListener('click', () => zoom(0.8));
$('zout').addEventListener('click', () => zoom(1.25));
function zoom(k) {
  const d = camera.position.clone().sub(controls.target);
  const len = THREE.MathUtils.clamp(d.length() * k, controls.minDistance, controls.maxDistance);
  camera.position.copy(controls.target).add(d.setLength(len));
  controls.update(); invalidate();
}

/* ---------- Конструктор «Соберите свой Кремль» ---------- */
const ideas = [...document.querySelectorAll('#ideas input')];
function readIdeas() {
  state.user = new Set(ideas.filter((i) => i.checked).map((i) => i.value));
  const n = state.user.size;
  $('count').textContent = `${n} из ${ideas.length}`;
  if (state.chapter && state.chapter.dataset.ft === 'user') { state.features = new Set(state.user); if (state.epoch === 2030) applyFeatures(); else setEpoch(2030); }
  try { localStorage.setItem('kreml-ideas', [...state.user].join(',')); } catch (e) { /* хранилище недоступно */ }
  window.claude?.hot?.snapshot?.(() => ({ ideas: [...state.user] }));
}
function restoreIdeas(list) {
  if (!list) return;
  const s = new Set(list);
  ideas.forEach((i) => { i.checked = s.has(i.value); });
}
try { const v = localStorage.getItem('kreml-ideas'); if (v !== null) restoreIdeas(v ? v.split(',') : []); } catch (e) { /* нет */ }
if (window.claude?.hot?.ready) window.claude.hot.ready((d) => { if (d && d.ideas) { restoreIdeas(d.ideas); readIdeas(); } });
ideas.forEach((i) => i.addEventListener('change', readIdeas));
$('all').addEventListener('click', () => { ideas.forEach((i) => { i.checked = true; }); readIdeas(); });
$('none').addEventListener('click', () => { ideas.forEach((i) => { i.checked = false; }); readIdeas(); });

function shareUrl() {
  const p = new URLSearchParams(location.search).get('share');
  if (p) return p;
  return location.href.split('#')[0];
}
function shareText() {
  const picked = ideas.filter((i) => i.checked).map((i) => '— ' + i.dataset.short);
  return picked.length
    ? `Мой Кремль для всех — ${picked.length} из ${ideas.length} идей:\n${picked.join('\n')}\nСоберите свой:`
    : 'Каким может стать Кремль, если сделать его открытым музеем? Соберите свой вариант:';
}
$('copy').addEventListener('click', async () => {
  const t = shareText() + ' ' + shareUrl();
  try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Скопировано'; }
  catch (e) { $('sharebox').hidden = false; $('sharebox').value = t; $('sharebox').select(); $('copy').textContent = 'Выделите и скопируйте'; }
  setTimeout(() => { $('copy').textContent = 'Скопировать текст и ссылку'; }, 2400);
});
function openShare(base) {
  const url = base + encodeURIComponent(shareUrl()) + '&text=' + encodeURIComponent(shareText());
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click();
}
$('tg').addEventListener('click', () => openShare('https://t.me/share/url?url='));
$('vk').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = 'https://vk.com/share.php?url=' + encodeURIComponent(shareUrl()) + '&title=' + encodeURIComponent('Кремль для всех');
  a.target = '_blank'; a.rel = 'noopener'; a.click();
});

/* ---------- Старт ---------- */
const json = (u, or) => fetch(u).then((r) => (r.ok ? r.json() : or)).catch(() => or);
async function start() {
  document.documentElement.classList.add('app');
  resize(true);
  flyTo('hero', true);
  const first = load(2026); // модель качается сразу, справки — параллельно
  first.catch(() => {});
  const [mt, tp, sp, pts] = await Promise.all([json('models/meta.json', {}), json('models/tops.json', null), json('models/spots.json', []), json('models/wallpath.json', null)]);
  meta = mt; topsInfo = tp;
  spots = sp.map((q) => ({ t: q.t, p: new THREE.Vector3(...q.p) }));
  if (pts) wallLine = makeWallLine(pts);
  readIdeas();
  activate(chapters[0]);
  chapters.forEach((c) => io.observe(c));
  requestAnimationFrame(frame);
  if (debug) window.__view = async (y, t, a, e, w, feats) => {
    document.body.classList.add('explore'); document.querySelector('.hud').style.display = 'none'; document.querySelector('.chs').style.display = 'none'; $('labels').style.display = 'none';
    hlIds = new Set(); if (feats) state.features = new Set(feats);
    await setEpoch(y, true); applyHighlight(); fly = null; state.explore = true;
    camera.clearViewOffset(); camera.fov = 6; camera.aspect = stage.clientWidth / stage.clientHeight;
    const d = w / (2 * Math.tan(THREE.MathUtils.degToRad(3)) * camera.aspect), ar = a * Math.PI / 180, er = e * Math.PI / 180;
    controls.maxDistance = 1e5; controls.target.set(t[0], t[1], t[2]);
    camera.position.set(t[0] + d * Math.cos(er) * Math.sin(ar), t[1] + d * Math.sin(er), t[2] + d * Math.cos(er) * Math.cos(ar));
    camera.near = 5; camera.far = d + 600; camera.updateProjectionMatrix(); camera.lookAt(controls.target);
    scene.fog = null;
    SHARED.uPx.value = (stage.clientHeight * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(3)));
    renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); renderer.render(scene, camera);
  };
  if (debug) window.__k = { camera, controls, flyTo, setEpoch, state, CAMS, invalidate, startWalk, stopWalk, models, applyFeatures, resize, scene, renderer, sun, THREE, startTour, stopTour, tourGo, focusTower, getTour: () => tour };
  // Остальные эпохи — когда первая уже на экране и браузер свободен
  first.then(() => setTimeout(prefetch, 1500), () => {});
}
start();
