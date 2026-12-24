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
const EPOCHS = { 1913: { name: '1913' }, 1938: { name: '1938' }, 2026: { name: 'Сегодня' }, 2030: { name: 'Проект' } };
// Размер и отпечаток каждого файла подставляет сборка (build.mjs): {k2026: [байт, 'отпечаток'], 'lite/k2026': […]}.
// Отпечаток в адресе не даёт браузеру смешать новую страницу со старой моделью, размер нужен для докачки.
const FILES = typeof __FILES__ === 'undefined' ? {} : __FILES__;
// Запасной адрес тех же файлов: если GitHub Pages отвечает плохо, вторая половина качается отсюда.
const MIRROR = typeof __MIRROR__ !== 'undefined' && /github\.io$/.test(location.hostname) ? __MIRROR__ : '';
// Если модели лежат не рядом со страницей, их адреса задаёт window.KREML_MODELS = {2026: '…', lite: {2026: '…'}}
const URLS = window.KREML_MODELS ? (lite && window.KREML_MODELS.lite) || window.KREML_MODELS : null;
for (const y in EPOCHS) {
  const e = EPOCHS[y], k = (lite ? 'lite/' : '') + 'k' + y, f = FILES[k];
  if (URLS && URLS[y]) { e.urls = [URLS[y]]; e.size = 0; e.key = URLS[y]; } else {
    const path = `models/${k}.glb.gz`;
    e.urls = [path + (f ? '?v=' + f[1] : '')]; e.size = f ? f[0] : 0; e.key = path + '?v=' + (f ? f[1] : '0');
    if (MIRROR && f) e.urls.push(MIRROR + path);
  }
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
sun.shadow.mapSize.setScalar(lite ? 2048 : isTouch ? 3072 : 4096);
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
// Геометрию распаковываем в фоновых потоках, чтобы страница не замирала. Если потоки запрещены — в основном.
const decoder = new Promise((res) => {
  try {
    const u = URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' })), w = new Worker(u), end = (ok) => { w.terminate(); URL.revokeObjectURL(u); if (ok && MeshoptDecoder.useWorkers) MeshoptDecoder.useWorkers(2); res(); };
    const t = setTimeout(() => end(false), 1200);
    w.onmessage = () => { clearTimeout(t); end(true); }; w.onerror = () => { clearTimeout(t); end(false); };
  } catch (e) { res(); }
});
const models = {};
const loading = {};
const progress = {};

// Материал атласа. В альфе цвета вершины записан «вид» поверхности (кирпич, побелка, мостовая, газон, золото…).
// Узоры и освещение — перенос шейдера атласа DGC.Interactive один в один, тень — из карты теней three.js.
const SHARED = { uPx: { value: 600 }, uSun: { value: SUN_DIR } };
const GLSL_FN = `
varying vec3 vWPos;
varying vec3 vRel;
#ifdef KTREE
varying vec3 vTn;
#endif
uniform float uPx;
uniform float uHi;
uniform vec3 uSun;
float kHash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float kNoise(vec2 p){vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(kHash(b),kHash(b+vec2(1.,0.)),f.x),mix(kHash(b+vec2(0.,1.)),kHash(b+1.),f.x),f.y);}
#ifdef KTREE
float kHash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float kNoise3(vec3 p){vec3 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);
 return mix(mix(mix(kHash3(b),kHash3(b+e.yxx),f.x),mix(kHash3(b+e.xyx),kHash3(b+e.yyx),f.x),f.y),mix(mix(kHash3(b+e.xxy),kHash3(b+e.yxy),f.x),mix(kHash3(b+e.xyy),kHash3(b+e.yyy),f.x),f.y),f.z);}
#endif
// Узор виден, пока его ячейка крупнее пикселя; f — ширина пикселя в ячейках. Дальше он плавно гаснет и не мерцает.
float kSee(float f){return 1.-smoothstep(.22,.62,f);}
// Сглаженная линия сетки шириной w: тоньше пикселя — бледнеет, а не рвётся на искры
float kLine(float x,float w,float f){float d=1.-abs(fract(x)*2.-1.),g=clamp(w,f,.5);return mix(smoothstep(g+f*1.5,g-f*1.5,d)*min(1.,w/g),w,clamp(f*2.-1.,0.,1.));}
`;
const GLSL_COLOR = `
 float kKind=floor(vColor.a*255.+.5);
 vec3 kP=vWPos;
 vec3 kEye=normalize(cameraPosition-kP);
 // производные берём от координат относительно камеры, а узор стены отсчитываем от ближайшего угла сетки 16 м:
 // при больших числах точности не хватает, и швы кирпича рассыпались на белые точки
 vec3 kDx=dFdx(vRel),kDy=dFdy(vRel);
 #ifdef KTREE
 vec3 kWn=normalize(vTn);
 #else
 vec3 kWn=normalize(cross(kDx,kDy));
 if(dot(kWn,kEye)<0.)kWn=-kWn;
 #endif
 float kScale=uPx/max(.01,length(cameraPosition-kP));
 vec2 kUv,kFw,kGv; // kUv — для кладки, от ближайшего угла сетки; kGv — сквозная координата для крупных пятен
 if(abs(kWn.y)>.78){kUv=kGv=kP.xz;kFw=vec2(length(vec2(kDx.x,kDy.x)),length(vec2(kDx.z,kDy.z)));}
 else{vec2 o=kP.xz-floor(kP.xz*.5)*2.-1.,t=vec2(kWn.z,-kWn.x);kUv=vec2(dot(o,t),kP.y);kGv=vec2(dot(kP.xz,t),kP.y);kFw=vec2(length(vec2(dot(kDx.xz,t),dot(kDy.xz,t))),length(vec2(kDx.y,kDy.y)));}
 float kF=max(kFw.x,kFw.y);
 float kRough=mix(.5,kHash(floor(kUv*63.)),kSee(kF*63.)*smoothstep(.1,.35,kF*63.)),kFine=mix(.5,kNoise(kGv*12.),kSee(kF*12.)),kPig=mix(.5,kNoise(kGv*2.),kSee(kF*2.));
 vec3 kC=vColor.rgb;
 if(kKind>=20.||(kC.r>kC.g*1.41&&kC.r>.54&&kC.b<.4&&kKind==0.)){
  float white=kKind>=20.?clamp((kKind-20.)*.01,0.,1.):0.;
  float t=clamp((white-.5)*2.65+.5+(.74*kNoise(kGv*.74)+.3*kFine-.5)*1.95,0.,1.);
  kC=mix(kC,vec3(.948,.910,.823),t);
  float rhy=kKind>10.?.018:.014;
  vec2 cell=vec2(rhy*2.7,rhy),b=kUv/cell,f=kFw/cell;
  b.x+=mod(floor(b.y),2.)*.5;
  float see=kSee(max(f.x,f.y)*.8);
  kC*=1.+(kHash(floor(b))-.5)*.12*see;
  float seam=max(kLine(b.y,.1,f.y),kLine(b.x,.04,f.x)*(1.-smoothstep(.3,.7,f.y)));
  kC=mix(kC,vec3(.9,.793,.672),seam*(1.-.89*t)*(.5-.3*smoothstep(25.,95.,1./max(f.y,1e-4)))*(1.-smoothstep(.5,1.6,f.y))); // вплотную шов мягче: в движении он не рябит
  kC*=.93+kPig*.09+kFine*.047;
 }
 if(kKind==8.||kKind==13.){
  vec2 q=vec2(kUv.x*.743+kUv.y*.669,kUv.y*.743-kUv.x*.669)*vec2(41.,71.);
  if(kKind==13.)q+=vec2(kNoise(q*.75),kNoise(q*.32))*.19;
  q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5);
  float tt=1.-smoothstep(.1,.42,kF*71.),joint=smoothstep(.419,.494,max(f.x,f.y));
  kC*=(.961+.039*kNoise(kUv*5.))*(1.+(kHash(floor(q))-.5)*tt*.25);
  kC*=1.-.51*tt*joint+.13*tt*step(.33,f.y)*(1.-joint);
 }
 if(kKind==9.){
  vec2 st=(kP.xz+kP.y*vec2(.72,.67))*8.;
  float l=mix(.5,kNoise(st*1.35),kSee(kF*10.8))*.7+mix(.5,kNoise(st*4.6),kSee(kF*37.))*.3;
  kC*=.77+.39*l+.12*kWn.y;
  kC+=kSee(kF*120.)*vec3(.09,.112,.053)*(kNoise(st*15.)+1.6*l+kRough-1.6);
 }
 if(kKind==15.){kC*=.895+.137*kFine+.091*mix(.5,kNoise(kUv*173.),kSee(kF*173.));kC+=.032*pow(kHash(floor(kUv*791.)),9.)*kSee(kF*791.);}
 if(kKind==16.){float q=fract(kP.y*8./.271);kC*=.69+.38*mix(.785,sqrt(max(0.,q*(1.-q)*4.)),kSee(kFw.y*29.5))+.082*mix(.5,kNoise(kUv*vec2(4.,270.)),kSee(kFw.y*270.));}
 if(kKind==10.)kC*=.76+.36*mix(.5,kNoise(kUv*vec2(4.,134.)),kSee(kFw.y*134.));
 if(kKind==11.){vec2 q=kUv*vec2(9.,19.),f=kFw*vec2(9.,19.);q.x+=mod(floor(q.y),2.)*.5;kC*=.95+kFine*.063+.05*mix(.5,kHash(floor(q)),kSee(max(f.x,f.y)));kC*=1.-.17*max(kLine(q.y,.035,f.y),kLine(q.x,.02,f.x)*kSee(f.y));}
 if(kKind==12.){vec2 q=kUv*39.;q.x+=mod(floor(q.y),2.)*.5;kC*=.84+.21*mix(.5,kHash(floor(q)),kSee(kF*39.));kC*=1.-.17*kLine(q.y,.07,kFw.y*39.);}
 if(kKind==3.){ // вода: спокойная, со слабым отражением неба
  float a=kNoise(kP.xz*vec2(.16,.42)),r=mix(.5,kNoise(kP.xz*vec2(1.5,5.2)+a*3.),kSee(kF*5.2)),s=mix(.5,kNoise(kP.xz*vec2(7.,23.)+a*5.),kSee(kF*23.));
  kC*=.97+.03*a+.04*(r-.5)+.045*(s-.5);
  kC=mix(kC,vec3(.80,.865,.875),.12+.5*pow(1.-clamp(kEye.y,0.,1.),3.));
 }
 if(kKind==4.){kC+=.07*vec3(.8,1.,1.)*sin(kP.y*1.8+1.7*kNoise(kP.xz*1.61));}
 #ifdef KTREE
 if(kKind==19.){ // листва: мягкие «шапки» света, вблизи — мелкая рябь листьев
  float f=length(fwidth(vRel)),l=mix(.5,kNoise3(kP*7.),kSee(f*7.))-.5,q=mix(.5,kNoise3(kP*19.),kSee(f*19.))-.5,w=mix(.5,kNoise3(kP*58.),kSee(f*58.))-.5;
  kC*=1.+.26*l+.2*q+.2*w;
  kWn=normalize(kWn+.5*vec3(l+q,.6*(l-q),q-l));
 }
 #endif
 if(kKind==0.&&kC.g>kC.r*1.03&&kC.g>kC.b*1.08)kC*=.85+kFine*.157+kPig*.134;
 diffuseColor.rgb=vec3(1.);
`;
const GLSL_LIGHT = `
 float kNs=clamp(dot(kWn,uSun),0.,1.);
 float kVis=kNs>.03?clamp(reflectedLight.directDiffuse.r/kNs,0.,1.):1.;
 #ifdef KTREE
 kNs=clamp(dot(kWn,uSun)*.62+.38,0.,1.);
 #endif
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
function atlasMaterial(tree) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !tree, side: tree ? THREE.FrontSide : THREE.DoubleSide });
  if (tree) m.defines = { KTREE: '' };
  m.userData.uHi = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPx = SHARED.uPx; sh.uniforms.uSun = SHARED.uSun; sh.uniforms.uHi = m.userData.uHi;
    // В моделях нет нормалей (грани плоские, нормаль берём из производных). Штатный расчёт координат тени
    // нормализует нулевую нормаль и получает NaN — тени пропадают. Считаем координаты сами.
    sh.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vRel;\nuniform vec3 uSun;\n' + (tree ? 'varying vec3 vTn;\n' : '') + sh.vertexShader
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + (tree
        ? ' vWPos=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;\n mat3 kIm=mat3(instanceMatrix);\n vTn=normalize(kIm*(normal/vec3(dot(kIm[0],kIm[0]),dot(kIm[1],kIm[1]),dot(kIm[2],kIm[2]))));\n'
        : ' vWPos=(modelMatrix*vec4(transformed,1.0)).xyz;\n') + ' vRel=vWPos-cameraPosition;')
      // дерево само на себя тень не бросает: точку, где проверяем тень, сдвигаем к солнцу на радиус кроны
      .replace('#include <shadowmap_vertex>', '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*' + (tree ? '(worldPosition+vec4(uSun*length(instanceMatrix[1].xyz)*1.05,0.))' : 'worldPosition') + ';\n#endif');
    if (!sh.fragmentShader.includes(LIGHT_LINE)) console.warn('Шейдер three.js изменился: освещение атласа не подключено');
    sh.fragmentShader = GLSL_FN + sh.fragmentShader.replace('#include <color_fragment>', GLSL_COLOR).replace(LIGHT_LINE, GLSL_LIGHT);
  };
  m.customProgramCacheKey = () => 'atlas7' + (tree ? 't' : '');
  return m;
}
// Стекло: настоящая прозрачность вместо «сеточки» атласа. Прозрачность записана в альфе вершины.
function glassMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}

/* ---------- Деревья ---------- */
// Места, высота и ширина деревьев — из атласа, форма своя: ровные кроны вращения с гладкой нормалью.
// Дерево в списке: [x, y, z, радиус, высота, хвойное, тон] в дециметрах. Рисуются одним вызовом на вид.
const LEAF = [0x7f9c5e, 0x6d8e55, 0x779656, 0x92a766, 0x7c9553, 0x67895a, 0x5e8152, 0x86a062].map((c) => new THREE.Color(c));
const FIR = [0x416b56, 0x4a7560].map((c) => new THREE.Color(c));
function lathe(profile, seg, shade, kind = 19) { // профиль [[радиус, высота], …] снизу вверх; излом — точка, повторённая дважды
  const pos = [], nor = [], col = [], idx = [], n = profile.length;
  const sl = (i, j) => { const a = profile[i], b = profile[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 1e-6 ? null : [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  for (let i = 0; i < n; i++) {
    const p = i ? sl(i - 1, i) : null, q = i < n - 1 ? sl(i, i + 1) : null;
    const m = p && q ? [p[0] + q[0], p[1] + q[1]] : p || q;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(profile[i][0] * c, profile[i][1], profile[i][0] * s);
      nor.push(m[0] * c, m[1], m[0] * s);
      const v = shade(profile[i][1]); col.push(v, v, v, kind / 255);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (!sl(i, i + 1)) continue;
    for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; if (profile[i][0] > 1e-6) idx.push(a, b, a + 1); if (profile[i + 1][0] > 1e-6) idx.push(a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}
let treeGeo = null;
function treeShapes() {
  if (treeGeo) return treeGeo;
  const seg = lite ? 10 : 14, ring = lite ? 6 : 8, crown = [], fir = [];
  for (let i = 0; i <= ring; i++) { // крона: ровная, чуть шире внизу; высота от 0 до 1
    const a = (i / ring) * Math.PI, y = 0.5 - 0.5 * Math.cos(a);
    crown.push([i === 0 || i === ring ? 0 : Math.sin(a) * (1.07 - 0.17 * y), y]);
  }
  for (const [r0, y0, r1, y1] of [[1, 0.1, 0.42, 0.42], [0.8, 0.33, 0.3, 0.64], [0.58, 0.55, 0.16, 0.83], [0.36, 0.75, 0, 1]]) fir.push([0, y0], [r0, y0], [r0, y0], [r1, y1]);
  treeGeo = {
    crown: lathe(crown, seg, (y) => 0.8 + 0.28 * smooth(0, 0.92, y)),
    fir: lathe(fir, lite ? 8 : 11, (y) => 0.86 + 0.22 * y),
    trunk: lathe([[1, 0], [0.68, 1]], 5, () => 1)
  };
  return treeGeo;
}
function plant(list, mat) {
  const g = treeShapes(), out = [], n = list.length / 7;
  const M = new THREE.Matrix4(), c = new THREE.Color();
  const kinds = [['crown', (i) => !list[i * 7 + 5]], ['fir', (i) => !!list[i * 7 + 5]], ['trunk', () => true]];
  for (const [name, take] of kinds) {
    const ids = []; for (let i = 0; i < n; i++) if (take(i)) ids.push(i);
    if (!ids.length) continue;
    const mesh = new THREE.InstancedMesh(g[name], mat, ids.length);
    ids.forEach((i, k) => {
      const o = i * 7, r = list[o + 3] / 80, tone = list[o + 6], fir = list[o + 5];
      // у лиственных крона не вытягивается в столб: её высота — не больше 2,3 радиуса
      const ch = fir ? 0 : Math.min(list[o + 4] / 80 * 0.74, r * 2.3), h = fir ? list[o + 4] / 80 : Math.min(list[o + 4] / 80, ch * 1.42);
      let w = r, y = 0, H = h;
      if (name === 'crown') { y = h - ch; H = ch; w = Math.min(r, ch * 0.58); } else if (name === 'trunk') { w = 0.012 + h * 0.013; y = -0.06; H = (fir ? 0.2 : 1) * h - ch * 0.75 + 0.06; }
      M.makeScale(w, H, w).setPosition(list[o] / 80, list[o + 1] / 80 + y, list[o + 2] / 80);
      mesh.setMatrixAt(k, M);
      mesh.setColorAt(k, name === 'trunk' ? c.set(0x7a6248) : name === 'fir' ? FIR[tone % 2] : LEAF[tone % 8]);
    });
    mesh.name = 'trees_' + name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.tree = true;
    mesh.raycast = () => {};
    out.push(mesh);
  }
  return out;
}

// Фонари: места из OpenStreetMap, [x, y, z] в дециметрах. Стойка с двумя светильниками — как на набережной.
let lampGeo = null;
function lampShapes() {
  if (lampGeo) return lampGeo;
  const m = 1 / 8, seg = lite ? 4 : 6, move = (g, x) => { g.translate(x * m, 0, 0); return g; };
  const pr = (a) => a.map(([r, y]) => [r * m, y * m]);
  const join = (list) => { const g = new THREE.BufferGeometry(); let n = 0; const idx = []; for (const q of list) { const c = q.attributes.position.count; for (const i of q.index.array) idx.push(i + n); n += c; }
    for (const k of ['position', 'normal', 'color']) { const it = list[0].attributes[k].itemSize, A = new Float32Array(n * it); let o = 0; for (const q of list) { A.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(A, it)); } g.setIndex(idx); return g; };
  const one = () => 1, arm = new THREE.BoxGeometry(2 * m, 0.09 * m, 0.09 * m); arm.translate(0, 5.75 * m, 0);
  arm.setAttribute('color', new THREE.Float32BufferAttribute(new Array(24).fill([1, 1, 1, 0]).flat(), 4)); arm.deleteAttribute('uv');
  const post = [lathe(pr([[0.26, 0], [0.26, 0.7], [0.13, 0.75], [0.07, 6.3], [0, 6.5]]), seg, one, 0), arm];
  const glass = [];
  for (const s of [-1, 1]) { post.push(move(lathe(pr([[0.33, 6.12], [0, 6.5]]), seg, one, 0), s)); glass.push(move(lathe(pr([[0.13, 5.5], [0.28, 6.12]]), seg, one, 18), s)); }
  lampGeo = { post: join(post), glass: join(glass) };
  return lampGeo;
}
function light(list, mat) {
  const g = lampShapes(), n = list.length / 3, M = new THREE.Matrix4(), R = new THREE.Matrix4(), c = new THREE.Color();
  return ['post', 'glass'].map((name) => {
    const mesh = new THREE.InstancedMesh(g[name], mat, n);
    for (let i = 0; i < n; i++) { M.makeTranslation(list[i * 3] / 80, list[i * 3 + 1] / 80, list[i * 3 + 2] / 80).multiply(R.makeRotationY((i * 37 % 8) * 0.785)); mesh.setMatrixAt(i, M); mesh.setColorAt(i, c.set(name === 'post' ? 0x39474a : 0xfff0cf)); }
    mesh.name = 'lamps_' + name; mesh.castShadow = name === 'post'; mesh.receiveShadow = true; mesh.userData.tree = true; mesh.raycast = () => {};
    return mesh;
  });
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
  if (root.userData.trees) { mat.tree = atlasMaterial(true); plant(root.userData.trees, mat.tree).forEach((o) => root.add(o)); if ((root.userData.lamps || []).length) light(root.userData.lamps, mat.tree).forEach((o) => root.add(o)); }
  const model = { year, root, nodes, mat };
  models[year] = model;
  return model;
}

// Скачивание отделено от распаковки. Файл собирается из кусков: если связь оборвалась или замолчала, докачиваем
// с того же места, а не заново. Когда основной адрес медлит, вторую половину параллельно отдаёт запасной.
// Скачанное хранится в Cache Storage: при следующем заходе модель берётся с устройства, без сети.
const files = {};
const STORE = 'kreml-models';
async function fromCache(key) {
  try { const r = await (await caches.open(STORE)).match(key); return r ? await r.arrayBuffer() : null; } catch (e) { return null; }
}
async function toCache(key, ab) {
  try {
    const c = await caches.open(STORE), base = key.split('?')[0];
    for (const q of await c.keys()) if (new URL(q.url).pathname.endsWith(base) && !q.url.endsWith(key)) c.delete(q); // прошлая версия больше не нужна
    await c.put(key, new Response(ab, { headers: { 'content-type': 'application/octet-stream' } }));
  } catch (e) { /* места нет или хранилище запрещено — просто качаем каждый раз */ }
}
const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function download(urls, size, tick) {
  // размер неизвестен (модели лежат на другом адресе) — один поток, перезапуск при обрыве
  const parts = [{ p: 0, end: size || Infinity, run: 0 }];
  let buf = new Uint8Array(size || 4e6), got = 0, fails = 0, whole = 0;
  const bad = urls.map(() => 0);
  const grow = (n) => { if (n > buf.length) { const b = new Uint8Array(Math.max(n, buf.length * 1.6 | 0)); b.set(buf); buf = b; } };
  async function pull(part, h) {
    part.run++;
    const ac = new AbortController();
    let quiet = setTimeout(() => ac.abort(), 9000);
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => ac.abort(), 5000); };
    try {
      const last = part.end === Infinity ? '' : part.end - 1, ranged = part.p > 0 || parts.length > 1;
      const r = await fetch(urls[h], ranged ? { signal: ac.signal, headers: { Range: `bytes=${part.p}-${last}` } } : { signal: ac.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      let skip = ranged && r.status !== 206 ? part.p : 0; // сервер не умеет отдавать кусок: пропускаем то, что уже есть
      if (!size && !whole) whole = r.headers.get('content-encoding') ? 0 : +r.headers.get('content-length') || 0;
      if (!r.body || !r.body.getReader) { // старый браузер без потокового чтения
        const u = new Uint8Array(await r.arrayBuffer()).subarray(skip); grow(part.p + u.length); buf.set(u, part.p); part.p += u.length; got += u.length; if (!size) part.end = part.p; tick(1); return;
      }
      const rd = r.body.getReader();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) { if (!size) part.end = part.p; else if (part.p < part.end) throw new Error('обрыв'); return; }
        alive();
        let v = value;
        if (skip) { const s = Math.min(skip, v.length); skip -= s; v = v.subarray(s); if (!v.length) continue; }
        if (part.p + v.length > part.end) v = v.subarray(0, part.end - part.p); // конец части мог сдвинуться: её хвост взял второй поток
        grow(part.p + v.length); buf.set(v, part.p); part.p += v.length; got += v.length;
        tick(size || whole ? got / (size || whole) : Math.min(0.95, got / 4e6));
        if (part.p >= part.end) { ac.abort(); return; }
      }
    } finally { clearTimeout(quiet); part.run--; }
  }
  // одна «линия» работает с одним адресом и сама находит, что докачать
  async function line(h, wait) {
    if (wait) await nap(wait);
    for (;;) {
      let part = parts.find((q) => !q.run && q.p < q.end);
      if (!part) {
        const big = parts.filter((q) => q.p < q.end && q.end !== Infinity).sort((a, b) => (b.end - b.p) - (a.end - a.p))[0];
        if (!big || big.end - big.p < 4e5) return;
        const mid = (big.p + big.end) >> 1; part = { p: mid, end: big.end, run: 0 }; big.end = mid; parts.push(part);
      }
      const from = got;
      try { await pull(part, h); bad[h] = 0; } catch (e) {
        if (part.p >= part.end) continue;
        if (got > from) { bad[h] = 1; fails = 1; } else { bad[h]++; fails++; } // пока что-то приходит — не сдаёмся
        if (fails > 24) throw e;
        weak = true; tick(-1);
        for (let w = Math.min(6000, 400 * bad[h] * bad[h]); w > 0 && parts.some((q) => q.p < q.end); w -= 100) await nap(100);
        if (urls.length > 1 && bad[h] > 2 && bad[1 - h] < bad[h]) h = 1 - h;
      }
    }
  }
  const lines = [line(0)];
  if (size && urls.length > 1) lines.push(line(1, 2600).catch(() => {})); // быстрый интернет успевает раньше, чем понадобится запасной адрес
  await lines[0];
  while (parts.some((q) => q.p < q.end)) { if (parts.some((q) => q.run)) await nap(60); else await line(0); }
  return buf.buffer.byteLength === (size || parts[0].p) ? buf.buffer : buf.slice(0, size || parts[0].p).buffer;
}
let weak = false;
function getFile(year) {
  if (!files[year]) {
    const e = EPOCHS[year];
    files[year] = (async () => {
      const hit = await fromCache(e.key);
      if (hit) { try { return await unpack(hit); } catch (x) { /* испорчено — качаем заново */ } }
      for (let k = 0; ; k++) {
        const ab = await download(e.urls, e.size, (q) => { if (q >= 0) progress[year] = q; showProgress(year); });
        try { const out = await unpack(ab); weak = false; setTimeout(() => toCache(e.key, ab), 1500); return out; } catch (x) { if (k) throw x; }
      }
    })();
    files[year].catch(() => { delete files[year]; });
  }
  return files[year];
}
async function unpack(ab) {
  const h = new Uint8Array(ab, 0, 2);
  if (h[0] !== 0x1f || h[1] !== 0x8b) return ab; // уже распаковано сервером или обычный .glb
  if (window.DecompressionStream) {
    try { return await new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch (e) { /* ниже — запасной путь, он же проверит целость файла */ }
  }
  return gunzipSync(new Uint8Array(ab)).buffer;
}

function load(year) {
  if (models[year]) return Promise.resolve(models[year]);
  if (!loading[year]) {
    loading[year] = Promise.all([getFile(year), decoder])
      .then(([ab]) => loader.parseAsync(ab, ''))
      .then((g) => prepare(year, g))
      .finally(() => { delete loading[year]; });
  }
  return loading[year];
}

// Телефон и планшет: в памяти остаются текущая эпоха и та, что понадобится следующей
function trim() {
  if (!isTouch) return;
  const keep = new Set([state.epoch, want, nextEpoch()]);
  if (wipe) keep.add(wipe.old.year);
  for (const y in models) {
    if (keep.has(+y)) continue;
    const m = models[y];
    if (m.root.parent) continue;
    m.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    for (const k in m.mat) m.mat[k].dispose();
    delete models[y];
  }
}
function nextEpoch() {
  if (!state.chapter) return null;
  for (let c = state.chapter.nextElementSibling; c; c = c.nextElementSibling) if (+c.dataset.epoch !== state.epoch) return +c.dataset.epoch;
  return null;
}
// После первой модели остальные файлы скачиваются по одному, в порядке рассказа. Распаковываем их заранее только
// на компьютерах; на телефоне и планшете — лишь ту эпоху, что следующая по рассказу, и когда человек остановился.
const idle = () => new Promise((r) => { if (window.requestIdleCallback) requestIdleCallback(() => r(), { timeout: 4000 }); else setTimeout(r, 600); });
async function prefetch() {
  const c = navigator.connection;
  if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return;
  for (const y of [1913, 1938, 2030]) {
    try { while (document.hidden) await nap(1500); await getFile(y); if (!isTouch) { await idle(); await load(y); } } catch (e) { /* загрузится, когда понадобится */ }
  }
  readyNext();
}
let nextT = 0;
function readyNext() {
  clearTimeout(nextT);
  if (!isTouch) return;
  nextT = setTimeout(async () => {
    const y = nextEpoch();
    if (!y || models[y] || !files[y] || fly || walk || tour || wipe) return;
    try { await files[y]; await idle(); if (nextEpoch() === y) await load(y); trim(); } catch (e) { /* не страшно */ }
  }, 1400);
}

function showProgress(year) {
  if (year !== want) return;
  const p = Math.min(1, progress[year] || 0);
  $('ldbar').style.width = Math.round(p * 100) + '%';
  $('ldtxt').textContent = p >= 1 ? `Строим модель «${EPOCHS[year].name}»…` : weak ? `Связь слабая, докачиваем модель — ${Math.round(p * 100)}%` : `Загружаем 3D-модель «${EPOCHS[year].name}» — ${Math.round(p * 100)}%`;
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

// Не вышло совсем: оставляем кнопку и пробуем сами, как только появится сеть
function failed(year) {
  $('ldtxt').textContent = 'Модель не загрузилась: нет связи с сервером. Текст можно читать и без неё.';
  const b = $('ldagain'), go = () => { window.removeEventListener('online', go); b.hidden = true; weak = false; if (want === year) { state.epoch = models[state.epoch] ? state.epoch : null; setEpoch(year, true); } };
  b.hidden = false; b.onclick = go; window.addEventListener('online', go);
}

async function setEpoch(year, quick) {
  year = +year;
  want = year;
  markEpoch(year);
  if (state.epoch === year && models[year] && models[year].root.parent) { applyFeatures(); return; }
  if (!models[year]) { $('ld').hidden = false; showProgress(year); }
  let m;
  try { m = await load(year); } catch (e) { if (want === year) failed(year); return; }
  $('ldagain').hidden = true;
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
    // в 1913 году Чудов и Вознесенский монастыри и памятник Александру II стоят на самом деле: слои проекта их не выключают
    (F.show || []).forEach((n) => { const o = m.nodes.get(n); if (o) o.visible = active || !on; });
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
    if (!o.isMesh || o.userData.glass || o.userData.tree) return;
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
let spots = [];
const ahead = new THREE.Vector3();
function startWalk() {
  if (!wallCurve) return;
  fly = null;
  state.features.add('walls');
  if (state.epoch !== 2030) setEpoch(2030); else applyFeatures();
  walk = { s: performance.now(), u0: 0.009 };
  hlIds = new Set(); applyHighlight(); // подсветка главы на прогулке не нужна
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
  if (state.chapter) { hlIds = new Set((state.chapter.dataset.hl || '').split(',').filter(Boolean).map(Number)); applyHighlight(); }
  applyFeatures();
  document.documentElement.classList.remove('lock');
  document.body.classList.remove('walking');
  $('walkstop').hidden = true;
  $('labels').hidden = false;
  camera.near = 2; camera.far = 2000;
  resize(true);
  if (back !== false && state.chapter) aim();
}
// План прогулки: взгляд — по сглаженному направлению пути, в поворотах башен шаг медленнее, без рывков
let plan = null;
function makePlan() {
  const N = 6600, len = wallCurve.getLength() * 8, ds = len / N, P = [], raw = new Float64Array(N), rp = new Float64Array(N);
  for (let i = 0; i <= N; i++) P.push(wallCurve.getPointAt(Math.min(1, i / N)));
  for (let i = 0; i < N; i++) { const a = P[i], c = P[i + 1]; raw[i] = Math.atan2(c.x - a.x, c.z - a.z); if (i) raw[i] = raw[i - 1] + Math.atan2(Math.sin(raw[i] - raw[i - 1]), Math.cos(raw[i] - raw[i - 1])); rp[i] = (c.y - a.y) / Math.max(1e-6, Math.hypot(c.x - a.x, c.z - a.z)); }
  const loop = Math.round((raw[N - 1] - raw[0]) / (2 * Math.PI)) * 2 * Math.PI; // за круг направление набирает полный оборот
  const at = (v, i, per) => { const k = Math.floor(i / N); return v[i - k * N] + k * per; };
  const soft = (v, sig, shift, per) => { const n = Math.ceil(sig * 3 / ds), o = new Float64Array(N); for (let i = 0; i < N; i++) { let s = 0, w = 0; for (let j = -n; j <= n; j++) { const q = Math.exp(-0.5 * (j * ds / sig) ** 2); s += q * at(v, i + j + Math.round(shift / ds), per); w += q; } o[i] = s / w; } return o; };
  const yaw = soft(soft(raw, 2.4, 2.2, loop), 2.4, 0, loop), pit = soft(rp, 6, 3, 0);
  const v = new Float64Array(N), T = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) v[i] = Math.min(7.6, 0.62 / Math.max(1e-4, Math.abs(at(yaw, i + 1, loop) - yaw[i]) / ds)); // не быстрее 7,6 м/с и 35° в секунду
  for (let r = 0; r < 2; r++) { for (let i = 1; i < 2 * N; i++) v[i % N] = Math.min(v[i % N], Math.sqrt(v[(i - 1) % N] ** 2 + 5 * ds)); for (let i = 2 * N - 2; i >= 0; i--) v[i % N] = Math.min(v[i % N], Math.sqrt(v[(i + 1) % N] ** 2 + 5 * ds)); }
  const sv = soft(soft(v, 1.4, 0, 0), 1.4, 0, 0);
  for (let i = 0; i < N; i++) T[i + 1] = T[i] + ds / sv[i];
  return { N, yaw, pit, T, loop };
}
function stepWalk(now) {
  if (!walk) return;
  if (!plan) plan = makePlan();
  const { N, yaw, pit, T, loop } = plan, t0 = walk.u0 * N, i0 = Math.floor(t0), all = T[N];
  const t = (T[i0] + (T[i0 + 1] - T[i0]) * (t0 - i0) + Math.max(0, now - walk.s) / 1000) % all;
  let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; }
  const f = (t - T[a]) / (T[a + 1] - T[a]), u = (a + f) / N, p = wallCurve.getPointAt(Math.min(1, u));
  const y1 = a + 1 < N ? yaw[a + 1] : yaw[0] + loop, h = yaw[a] + (y1 - yaw[a]) * f, k = pit[a] + (pit[(a + 1) % N] - pit[a]) * f;
  camera.position.set(p.x, p.y + 0.165, p.z); // глаза — в 1,7 м над настилом
  ahead.set(p.x + Math.sin(h) * 1.6, p.y + 0.145 + k * 1.6, p.z + Math.cos(h) * 1.6);
  controls.target.copy(ahead);
  camera.lookAt(ahead);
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
    const cd = camera.position.distanceTo(controls.target), nn = Math.max(THREE.MathUtils.clamp(cd * 0.25, 0.3, 2), cd - 145);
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
  // место памяти на мосту маленькое: пальцем попадают рядом, на тротуар — открываем его карточку
  for (const k of [109]) { const n = meta[k] && m.nodes.get(meta[k].k), c = meta[k] && meta[k].c[state.epoch]; if (n && n.visible && c && Math.hypot(hit.point.x - c[0], hit.point.y - c[1], hit.point.z - c[2]) < 1.1) id = k; }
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
  readyNext();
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
const json = (u, or) => fetch(u + (FILES[u] ? '?v=' + FILES[u] : '')).then((r) => (r.ok ? r.json() : or)).catch(() => or);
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
  if (debug) window.__hold = (h) => { visible = !h; };
  if (debug) window.__walkAt2 = (sec) => { walk.u0 = 0; walk.s = performance.now() - sec * 1000; stepWalk(performance.now()); };
  if (debug) window.__planTotal = () => plan.T[plan.N];
  if (debug) window.__walkAt = (u) => { walk.u0 = u; walk.s = Infinity; stepWalk(performance.now()); placeLabels(); if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; } renderer.render(scene, camera); };
  if (debug) window.__k = { camera, controls, flyTo, setEpoch, state, CAMS, invalidate, startWalk, stopWalk, models, applyFeatures, resize, scene, renderer, sun, THREE, startTour, stopTour, tourGo, focusTower, getTour: () => tour };
  // Остальные эпохи — когда первая уже на экране и браузер свободен
  first.then(() => setTimeout(prefetch, 1500), () => {});
}
start();
