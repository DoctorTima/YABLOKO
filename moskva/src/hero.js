// Обложка «Москва. Новый взгляд»: изометрический двор, семь принципов программы.
// Сборка: npx esbuild src/hero.js --bundle --minify --format=iife --target=es2019,safari13 --outfile=hero.js
import {
  WebGLRenderer, Scene, OrthographicCamera, HemisphereLight, DirectionalLight, Mesh, Group,
  BoxGeometry, CylinderGeometry, SphereGeometry, IcosahedronGeometry, PlaneGeometry, RingGeometry, CircleGeometry,
  MeshLambertMaterial, MeshBasicMaterial, ShadowMaterial, CanvasTexture, SRGBColorSpace, Vector3,
  PCFSoftShadowMap, PCFShadowMap, EdgesGeometry, LineSegments, LineBasicMaterial
} from 'three';

(function () {
  var stage = document.getElementById('stage');
  var canvas = document.getElementById('c3d');
  var pinsBox = document.getElementById('pins');
  if (!stage || !canvas || !pinsBox) return;

  var UA = navigator.userAgent || '';
  var IS_IOS = /iP(hone|ad|od)/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var COARSE = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
  var MOBILE = COARSE || IS_IOS || /Android|Mobi/i.test(UA);
  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var renderer = null;
  try { renderer = new WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
  if (!renderer) { try { renderer = new WebGLRenderer({ canvas: canvas, antialias: false, alpha: true }); } catch (e) { renderer = null; } }
  if (!renderer) { stage.className += ' nogl'; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = MOBILE ? PCFShadowMap : PCFSoftShadowMap;

  var scene = new Scene();
  var camera = new OrthographicCamera(-10, 10, 10, -10, 1, 400);

  var hemi = new HemisphereLight('#ffffff', '#b9b2a4', 1.35); scene.add(hemi);
  var sun = new DirectionalLight('#ffffff', 2.15);
  sun.position.set(-34, 62, 30); sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  var SH = MOBILE ? 1536 : 2048;
  sun.shadow.mapSize.set(SH, SH);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 10, far: 160 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;

  /* ---------- материалы и заготовки ---------- */
  var matCache = {};
  function mat(c) { if (!matCache[c]) matCache[c] = new MeshLambertMaterial({ color: c }); return matCache[c]; }
  var geoCache = {};
  function boxGeo(w, h, d) { var k = w + '|' + h + '|' + d; if (!geoCache[k]) { var g = new BoxGeometry(w, h, d); g.translate(0, h / 2, 0); geoCache[k] = g; } return geoCache[k]; }
  function box(w, h, d, c, x, y, z, cast) {
    var m = new Mesh(boxGeo(w, h, d), (c && c.isMaterial) ? c : mat(c));
    m.position.set(x || 0, y || 0, z || 0); m.castShadow = cast !== false; m.receiveShadow = true; return m;
  }
  function flat(x1, z1, x2, z2, c, y) { var m = box(x2 - x1, 0.04, z2 - z1, c, (x1 + x2) / 2, y || 0.12, (z1 + z2) / 2, false); return m; }
  function grp() { var g = new Group(); for (var i = 0; i < arguments.length; i++) g.add(arguments[i]); return g; }

  var WALL = '#ECEAE5', WIN = '#9DB3B9', ROOF = '#F2F1ED', INK = '#2C332F', DKG = '#3F4F45';

  var texCache = {};
  function facadeTex(cols, rows, wall, win, door) {
    var key = [cols, rows, wall, win, door].join('|'); if (texCache[key]) return texCache[key];
    var cw = 16, ch = 18, cv = document.createElement('canvas');
    cv.width = Math.max(16, cols * cw); cv.height = Math.max(18, rows * ch);
    var g = cv.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, cv.width, cv.height);
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      g.fillStyle = win; g.fillRect(x * cw + 4, y * ch + 4, cw - 8, ch - 8);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x * cw + 4, y * ch + 4, cw - 8, 2);
    }
    var t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
    texCache[key] = t; return t;
  }
  function building(o) {
    var w = o.w, d = o.d, fh = o.fh || 0.9, h = o.floors * fh, colW = o.colW || 1.1;
    var mL = new MeshLambertMaterial({ map: facadeTex(Math.max(1, Math.round((o.longX ? w : d) / colW)), o.floors, o.wall || WALL, o.win || WIN) });
    var mE = mat(o.wall || WALL), mR = mat(o.roof || ROOF);
    // порядок граней: +x, -x, +y, -y, +z, -z
    var mats = o.longX ? [mE, mE, mR, mR, mL, mL] : [mL, mL, mR, mR, mE, mE];
    var m = new Mesh(boxGeo(w, h, d), mats); m.castShadow = true; m.receiveShadow = true;
    var g = grp(m, box(w + 0.2, 0.25, d + 0.2, o.roof || ROOF, 0, h, 0));
    g.position.set(o.x || 0, 0.12, o.z || 0);
    return g;
  }

  var trunkGeo = new CylinderGeometry(0.1, 0.14, 1, 6); trunkGeo.translate(0, 0.5, 0);
  var crownGeo = new IcosahedronGeometry(1, 0);
  var GREENS = ['#8DBC8B', '#7FB07F', '#9CC69A', '#86B786'];
  var seed = 7; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
  function tree(x, z, s) {
    s = s || 1; var g = new Group();
    var t = new Mesh(trunkGeo, mat('#9A7B5C')); t.scale.set(s, 1.1 * s, s); t.castShadow = true; g.add(t);
    var c = new Mesh(crownGeo, mat(GREENS[Math.floor(rnd() * GREENS.length)])); c.position.y = 1.75 * s; c.scale.set(0.95 * s, 1.05 * s, 0.95 * s); c.rotation.set(rnd(), rnd() * 3, 0); c.castShadow = true; c.receiveShadow = true; g.add(c);
    g.position.set(x, 0.12, z); return g;
  }
  var pBody = new CylinderGeometry(0.17, 0.2, 0.7, 8); pBody.translate(0, 0.35, 0);
  var pHead = new SphereGeometry(0.16, 10, 8); pHead.translate(0, 0.9, 0);
  var SKIN = '#EED3BC';
  function person(x, z, c, s, y) {
    s = s || 1; var g = new Group();
    var b = new Mesh(pBody, mat(c)); var h = new Mesh(pHead, mat(SKIN)); b.castShadow = h.castShadow = true;
    g.add(b, h); g.scale.setScalar(s); g.position.set(x, y == null ? 0.14 : y, z); return g;
  }
  function bench(x, z, rotY) {
    var g = grp(box(1.3, 0.08, 0.42, '#D6B485', 0, 0.38, 0), box(0.08, 0.38, 0.36, INK, -0.55, 0, 0), box(0.08, 0.38, 0.36, INK, 0.55, 0, 0));
    g.position.set(x, 0.12, z); g.rotation.y = rotY || 0; return g;
  }
  function lamp(x, z) {
    var head = new Mesh(new SphereGeometry(0.2, 10, 8), new MeshBasicMaterial({ color: '#FFE7A8' })); head.position.y = 2.6;
    return grp(box(0.08, 2.5, 0.08, INK, 0, 0, 0), head).translateX(x).translateZ(z).translateY(0.12);
  }
  function labelTex(draw, w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); var t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; }

  /* ---------- участок и улица ---------- */
  var shadowPlane = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ opacity: 0.12 }));
  shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.receiveShadow = true; scene.add(shadowPlane);
  scene.add(box(50, 0.12, 40, '#EAE7DE', 0, 0, 0.5, false));          // квартал
  scene.add(flat(-25, 12.6, 25, 14.6, '#F6F4EF'));                     // тротуар
  scene.add(flat(-25, 14.6, 25, 15.9, '#A9CDB4'));                     // велополоса
  scene.add(flat(-25, 15.9, 25, 20.5, '#DEDAD0'));                     // проезжая часть
  for (var dx = -24; dx < 24; dx += 4) if (dx < 4 || dx > 10) scene.add(flat(dx, 18.1, dx + 2, 18.3, '#F6F4EF', 0.125));
  for (var sx = 5.2; sx < 9; sx += 0.8) scene.add(box(0.45, 0.12, 4.6, '#FFFFFF', sx, 0.12, 18.2, false)); // приподнятый переход

  // зелень двора и дорожки
  scene.add(flat(-15, -10, -4.5, -1, '#DCE7D4'));
  scene.add(flat(-15, 1.5, -4.5, 8.5, '#DCE7D4'));
  scene.add(flat(6, -10.5, 20, -2, '#DCE7D4'));
  scene.add(flat(10, 2, 22, 11.5, '#E4ECDD'));
  scene.add(flat(-4.5, -10.5, -2.5, 12.6, '#F6F4EF', 0.125));
  scene.add(flat(-15, -1, 22, 1.5, '#F6F4EF', 0.125));

  /* ---------- дома ---------- */
  scene.add(building({ w: 38, d: 7, floors: 9, x: -1, z: -15.2, longX: true }));     // новый дом
  scene.add(building({ w: 7, d: 21, floors: 5, x: -20.6, z: 1, longX: false, wall: '#F1EEE7' })); // пятиэтажка после реконструкции
  // подъезды
  [[-11, -11.6], [-1, -11.6], [9, -11.6]].forEach(function (p) {
    scene.add(box(1.2, 1.7, 0.2, INK, p[0], 0.12, p[1] + 0.05));
    scene.add(box(1.9, 0.14, 1.0, '#FFFFFF', p[0], 2.0, p[1] + 0.45));
  });
  [[-17.0, -5], [-17.0, 2], [-17.0, 9]].forEach(function (p) {
    scene.add(box(0.2, 1.7, 1.2, INK, p[0] + 0.05, 0.12, p[1]));
    scene.add(box(1.0, 0.14, 1.9, '#FFFFFF', p[0] + 0.45, 2.0, p[1]));
    scene.add(box(1.4, 0.3, 1.4, '#E4E0D6', p[0] + 0.8, 0.12, p[1] + 1.4, false)); // пандус
  });

  // деревья
  [[-13, -8, 1.1], [-9, -9, 0.9], [-6.5, -4, 1], [-14, 3.5, 1], [-7.5, 7, 0.9], [7.5, -9, 1.1], [18.6, -9.6, 1], [19.5, -4, 0.9],
   [10.6, 10.2, 1], [21.6, 9.6, 1.1], [-22, 13.6, 0.9], [-4, 13.6, 0.9], [11, 13.6, 1], [21.5, 13.6, 0.9], [2.5, -9.5, 0.8], [-23, -12, 1.1], [23, -12, 1]]
    .forEach(function (t) { scene.add(tree(t[0], t[1], t[2])); });
  scene.add(bench(-6.6, 4.5, Math.PI / 2), bench(-6.6, -6.5, Math.PI / 2), bench(1, 13.1, 0), bench(15.5, 13.1, 0));

  /* ---------- 1. Свобода: площадка для собраний ---------- */
  var A = [];
  (function () {
    var g = new Group();
    g.add(box(4.2, 0.45, 2.8, '#DDD7C9', 0, 0, 0));
    g.add(person(0.2, -0.3, '#08803D', 1, 0.45));
    g.add(box(0.05, 1.0, 0.05, INK, 0.8, 0.45, 0.2));
    var crowd = [[-1.6, 2.6, '#18251E'], [-0.4, 2.9, '#8B1D3F'], [0.8, 2.7, '#C9A33B'], [1.9, 3.1, '#18251E'], [-1.0, 3.9, '#AFC2C7'], [0.3, 4.1, '#08803D'], [1.5, 4.2, '#8B1D3F'], [2.7, 3.9, '#FFFFFF']];
    crowd.forEach(function (p) { g.add(person(p[0], p[1], p[2])); });
    // плакаты
    [[-1.9, 4.6, '#08803D'], [2.4, 4.8, '#8B1D3F']].forEach(function (p) {
      g.add(box(0.05, 1.7, 0.05, '#9A7B5C', p[0], 0.12, p[1]));
      g.add(box(0.95, 0.55, 0.06, '#FFFFFF', p[0], 1.6, p[1]));
      g.add(box(0.95, 0.14, 0.07, p[2], p[0], 2.0, p[1]));
    });
    g.position.set(-10.5, 0.12, -6.6); scene.add(g);
    A.push({ p: new Vector3(-10.5, 3.6, -5.2), r: 4.2, c: new Vector3(-10.5, 0, -4.8) });
  })();

  /* ---------- 2. Человекоцентричность: улица для людей ---------- */
  var movers = [];
  (function () {
    // знак «Пешеходный переход»
    var sign = new Mesh(new PlaneGeometry(1.05, 1.05), new MeshLambertMaterial({ map: labelTex(function (c, w, h) {
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2F6E9E'; c.fillRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(w * 0.5, h * 0.14); c.lineTo(w * 0.88, h * 0.84); c.lineTo(w * 0.12, h * 0.84); c.closePath(); c.fill();
      c.fillStyle = '#18251E'; c.beginPath(); c.arc(w * 0.5, h * 0.36, w * 0.05, 0, 7); c.fill();
      c.strokeStyle = '#18251E'; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = w * 0.06;
      c.beginPath(); c.moveTo(w * 0.5, h * 0.45); c.lineTo(w * 0.49, h * 0.6); c.lineTo(w * 0.39, h * 0.75); c.moveTo(w * 0.49, h * 0.6); c.lineTo(w * 0.6, h * 0.75); c.stroke();
      c.lineWidth = w * 0.045; c.beginPath(); c.moveTo(w * 0.4, h * 0.56); c.lineTo(w * 0.5, h * 0.46); c.lineTo(w * 0.6, h * 0.55); c.stroke();
    }, 128, 128) }));
    sign.position.set(0, 2.35, 0.06);
    var post = grp(box(0.07, 2.3, 0.07, INK, 0, 0, 0), sign);
    post.position.set(4.2, 0.12, 14.2); post.rotation.y = 0.6; scene.add(post);
    // люди на переходе, коляска, кресло
    scene.add(person(6.2, 16.6, '#18251E'), person(7.3, 17.6, '#8B1D3F'), person(6.8, 19.3, '#AFC2C7'));
    var stroller = grp(box(0.45, 0.45, 0.75, '#08803D', 0, 0.12, 0), box(0.5, 0.06, 0.8, INK, 0, 0.06, 0));
    stroller.position.set(7.0, 0.12, 15.2); scene.add(stroller, person(7.0, 14.4, '#C9A33B'));
    var chair = grp(box(0.55, 0.35, 0.55, INK, 0, 0.15, 0), new Mesh(new CylinderGeometry(0.28, 0.28, 0.06, 14), mat(INK)));
    chair.children[1].rotation.z = Math.PI / 2; chair.children[1].position.set(0.3, 0.3, 0);
    var rider = person(0, 0, '#FFFFFF', 0.85, 0.35); chair.add(rider);
    chair.position.set(1.5, 0.12, 13.4); scene.add(chair);
    // велосипедист — движется
    var bike = grp(box(1.1, 0.06, 0.12, INK, 0, 0.35, 0), new Mesh(new CylinderGeometry(0.3, 0.3, 0.06, 14), mat(INK)), new Mesh(new CylinderGeometry(0.3, 0.3, 0.06, 14), mat(INK)), person(0, 0, '#08803D', 0.95, 0.4));
    bike.children[1].rotation.x = Math.PI / 2; bike.children[1].position.set(-0.5, 0.3, 0);
    bike.children[2].rotation.x = Math.PI / 2; bike.children[2].position.set(0.5, 0.3, 0);
    bike.position.set(-20, 0.13, 15.25); scene.add(bike); movers.push({ o: bike, v: 2.4, a: -24, b: 24 });
    var walker = person(-15, 13.4, '#8B1D3F'); scene.add(walker); movers.push({ o: walker, v: 0.9, a: -24, b: 24 });
    var walker2 = person(14, 13.9, '#18251E'); scene.add(walker2); movers.push({ o: walker2, v: -0.8, a: -24, b: 24 });
    A.push({ p: new Vector3(6.5, 2.6, 17.2), r: 3.6, c: new Vector3(6.2, 0, 16.2) });
  })();

  /* ---------- 3. Вовлечённость: решают жители ---------- */
  (function () {
    var board = new Mesh(boxGeo(3.4, 1.8, 0.12), [mat('#FFFFFF'), mat('#FFFFFF'), mat('#FFFFFF'), mat('#FFFFFF'), new MeshLambertMaterial({ map: labelTex(function (c, w, h) {
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#08803D'; c.fillRect(0, 0, w, h * 0.2);
      var cols = ['#E3F1E7', '#F6E9EE', '#F4E7BF', '#E3F1E7', '#DDE7EA', '#F6E9EE'];
      for (var i = 0; i < 6; i++) { c.fillStyle = cols[i]; c.fillRect(16 + (i % 3) * (w - 32) / 3, h * 0.3 + Math.floor(i / 3) * h * 0.34, (w - 32) / 3 - 12, h * 0.26); }
      c.fillStyle = '#08803D'; for (var j = 0; j < 4; j++) c.fillRect(22 + j * 40, h * 0.37, 26, 6);
    }, 256, 136) }), mat('#FFFFFF')]);
    board.position.y = 0.8; board.castShadow = true;
    var g = grp(box(0.1, 2.6, 0.1, INK, -1.6, 0, 0), box(0.1, 2.6, 0.1, INK, 1.6, 0, 0), board);
    var ballot = grp(box(0.8, 0.8, 0.8, '#FFFFFF', 0, 0, 0), box(0.82, 0.16, 0.82, '#8B1D3F', 0, 0.55, 0), box(0.4, 0.05, 0.08, INK, 0, 0.8, 0));
    ballot.position.set(2.6, 0, 1.2); g.add(ballot);
    [[-1.2, 1.6, '#C9A33B'], [0, 1.9, '#18251E'], [1.1, 1.6, '#08803D'], [3.3, 2.3, '#8B1D3F'], [3.9, 3.0, '#AFC2C7'], [-0.6, 2.9, '#FFFFFF']].forEach(function (p) { g.add(person(p[0], p[1], p[2])); });
    g.position.set(1.2, 0.12, -9.2); scene.add(g);
    A.push({ p: new Vector3(1.8, 4.0, -8.6), r: 3.8, c: new Vector3(2.2, 0, -7.8) });
  })();

  /* ---------- 4. Демонополизация: малый бизнес ---------- */
  (function () {
    var g = new Group();
    var aw = ['#08803D', '#8B1D3F', '#C9A33B', '#7E9AA2'];
    for (var i = 0; i < 4; i++) {
      var x = i * 2.6;
      g.add(box(2.3, 1.9, 1.8, '#FBFAF7', x, 0, 0));
      g.add(box(1.5, 1.1, 0.05, '#C7D8DC', x, 0.35, 0.92, false));
      var a = box(2.5, 0.12, 1.0, aw[i], x, 1.95, 1.25); a.rotation.x = 0.28; g.add(a);
      g.add(box(2.4, 0.12, 1.9, '#E7E3DA', x, 1.9, 0));
    }
    [[0.4, 2.2, '#18251E'], [3.0, 2.4, '#AFC2C7'], [5.4, 2.1, '#08803D'], [8.0, 2.5, '#FFFFFF'], [6.3, 3.0, '#8B1D3F']].forEach(function (p) { g.add(person(p[0], p[1], p[2])); });
    g.position.set(-13.6, 0.12, 9.6); scene.add(g);
    A.push({ p: new Vector3(-9.7, 3.6, 10), r: 5.2, c: new Vector3(-9.7, 0, 10.6) });
  })();

  /* ---------- 5. Жизнь без страха: двор и площадка ---------- */
  (function () {
    var g = new Group();
    g.add(box(7.0, 0.05, 5.4, '#F0D7DC', 0, 0, 0, false));
    // горка
    g.add(box(1.0, 1.4, 1.0, '#C9A33B', -1.8, 0, -1.2));
    var ramp = box(0.8, 0.08, 2.2, '#C9A33B', -1.8, 0.65, 0.05); ramp.rotation.x = 0.62; g.add(ramp);
    // качели
    g.add(box(0.1, 1.9, 0.1, DKG, 1.0, 0, -1.6), box(0.1, 1.9, 0.1, DKG, 2.8, 0, -1.6), box(1.95, 0.1, 0.1, DKG, 1.9, 1.85, -1.6));
    g.add(box(0.5, 0.06, 0.3, '#8B1D3F', 1.9, 0.6, -1.6));
    // песочница
    g.add(box(1.8, 0.25, 1.8, '#E9DCC0', 1.6, 0, 1.2));
    g.add(person(1.3, 1.2, '#08803D', 0.65), person(2.0, 1.5, '#C9A33B', 0.65), person(-0.6, 0.6, '#8B1D3F', 0.65), person(1.9, -0.9, '#FFFFFF', 0.65));
    g.add(person(-3.0, 2.0, '#18251E'), person(3.9, 2.2, '#AFC2C7'));
    g.add(lamp(-3.6, -2.6), lamp(3.6, -2.6), lamp(3.6, 2.8));
    g.position.set(3.2, 0.12, 5.4); scene.add(g);
    A.push({ p: new Vector3(3.2, 3.2, 5.4), r: 4.6, c: new Vector3(3.2, 0, 5.4) });
  })();

  /* ---------- 6. Медиация разногласий: общий стол ---------- */
  (function () {
    var g = new Group();
    for (var sl = 0; sl < 7; sl++) g.add(box(6.2, 0.14, 0.22, DKG, 0, 2.45, -2.1 + sl * 0.7));
    g.add(box(0.2, 0.18, 4.6, DKG, -2.8, 2.4, 0), box(0.2, 0.18, 4.6, DKG, 2.8, 2.4, 0));
    [[-2.8, -2], [2.8, -2], [-2.8, 2], [2.8, 2]].forEach(function (p) { g.add(box(0.12, 2.45, 0.12, INK, p[0], 0, p[1])); });
    var table = new Mesh(new CylinderGeometry(1.25, 1.25, 0.08, 24), mat('#FFFFFF')); table.position.y = 0.72; table.castShadow = true; table.receiveShadow = true; g.add(table);
    var leg = new Mesh(new CylinderGeometry(0.12, 0.12, 0.72, 8), mat(INK)); leg.position.y = 0.36; g.add(leg);
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * Math.PI * 2 + 0.3;
      g.add(person(Math.cos(a) * 1.75, Math.sin(a) * 1.75, i < 3 ? '#08803D' : '#8B1D3F'));
    }
    g.position.set(13.2, 0.12, -6.2); scene.add(g);
    A.push({ p: new Vector3(13.2, 4.2, -6.2), r: 4.2, c: new Vector3(13.2, 0, -6.2) });
  })();

  /* ---------- 7. Прозрачность: стеклянная управа ---------- */
  (function () {
    var g = new Group();
    var W = 7.2, H = 3.2, D = 5.2;
    var glass = new Mesh(boxGeo(W, H, D), new MeshLambertMaterial({ color: '#BFD7DD', transparent: true, opacity: 0.38, depthWrite: false }));
    glass.renderOrder = 2; g.add(glass);
    var edges = new LineSegments(new EdgesGeometry(boxGeo(W, H, D)), new LineBasicMaterial({ color: DKG }));
    g.add(edges);
    for (var i = 1; i < 4; i++) { g.add(box(0.06, H, 0.06, DKG, -W / 2 + i * W / 4, 0, D / 2, false)); }
    var roofG = new Mesh(boxGeo(W + 0.4, 0.12, D + 0.4), new MeshLambertMaterial({ color: '#D3E4E8', transparent: true, opacity: 0.45, depthWrite: false })); roofG.position.y = H; roofG.renderOrder = 2; g.add(roofG);
    g.add(box(W + 0.4, 0.2, 0.2, '#FFFFFF', 0, H, D / 2 + 0.1), box(W + 0.4, 0.2, 0.2, '#FFFFFF', 0, H, -D / 2 - 0.1), box(0.2, 0.2, D + 0.4, '#FFFFFF', W / 2 + 0.1, H, 0), box(0.2, 0.2, D + 0.4, '#FFFFFF', -W / 2 - 0.1, H, 0));
    g.add(box(W, 0.06, D, '#E9E5DC', 0, 0.01, 0, false));
    // внутри: стол, люди, экран с отчётом
    g.add(box(2.6, 0.7, 1.1, '#FFFFFF', 0.4, 0, -0.4));
    g.add(person(-1.4, -0.4, '#18251E'), person(0.4, 0.6, '#08803D'), person(2.2, -0.4, '#C9A33B'));
    var scr = new Mesh(new PlaneGeometry(2.4, 1.3), new MeshBasicMaterial({ map: labelTex(function (c, w, h) {
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
      var bars = [0.42, 0.7, 0.55, 0.85, 0.35];
      for (var k = 0; k < bars.length; k++) { c.fillStyle = k === 3 ? '#8B1D3F' : '#08803D'; c.fillRect(20 + k * 46, h - 14 - bars[k] * (h - 30), 32, bars[k] * (h - 30)); }
    }, 256, 140) }));
    scr.position.set(0.4, 1.9, -D / 2 + 0.08); g.add(scr);
    // крыльцо и пандус
    g.add(box(2.4, 0.2, 1.2, '#E4E0D6', -1.2, 0, D / 2 + 0.6, false));
    var rmp = box(1.3, 0.08, 2.2, '#E4E0D6', 2.0, 0.05, D / 2 + 1.0, false); rmp.rotation.x = -0.09; g.add(rmp);
    g.add(person(-0.8, D / 2 + 1.8, '#8B1D3F'), person(-2.0, D / 2 + 2.3, '#AFC2C7'));
    g.position.set(16.2, 0.12, 4.6); scene.add(g);
    A.push({ p: new Vector3(16.2, 4.6, 4.6), r: 5.0, c: new Vector3(16.2, 0, 5.6) });
  })();

  /* ---------- кольцо подсветки ---------- */
  var ring = new Mesh(new RingGeometry(0.9, 1, 48), new MeshBasicMaterial({ color: '#08803D', transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.2; ring.renderOrder = 3; scene.add(ring);

  /* ---------- метки ---------- */
  var NAMES = (window.HERO_PRINCIPLES || []).map(function (p) { return p.t; });
  var pins = [];
  for (var i = 0; i < A.length; i++) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pin'; b.setAttribute('data-i', i);
    b.innerHTML = '<i><b>' + (i + 1) + '</b></i><span>' + (NAMES[i] || '') + '</span>';
    b.setAttribute('aria-label', (i + 1) + '. ' + (NAMES[i] || ''));
    b.addEventListener('click', function () { if (window.heroSetPrinciple) window.heroSetPrinciple(+this.getAttribute('data-i'), true); });
    pinsBox.appendChild(b); pins.push(b);
  }

  /* ---------- раскладка меток ---------- */
  var PX = [], PY = [], LW = [], placed = [];
  function measure() { pinsBox.classList.add('m'); for (var i = 0; i < pins.length; i++) { var s = pins[i].lastChild; LW[i] = s.offsetWidth || 0; } pinsBox.classList.remove('m'); }
  function hit(r) {
    for (var j = 0; j < placed.length; j++) { var q = placed[j]; if (r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) return true; }
    return r[0] < 4 || r[2] > W - 4;
  }
  function layoutPins() {
    var order = [], i;
    for (i = 0; i < pins.length; i++) {
      v.copy(A[i].p).project(camera);
      PX[i] = (v.x + 1) / 2 * W; PY[i] = (1 - v.y) / 2 * H;
      var out = PX[i] < 14 || PX[i] > W - 14 || PY[i] < 14 || PY[i] > H - 14;
      pins[i].style.transform = 'translate(' + PX[i].toFixed(1) + 'px,' + PY[i].toFixed(1) + 'px)';
      pins[i].style.visibility = out ? 'hidden' : 'visible';
      if (i !== active) order.push(i);
    }
    if (active >= 0) order.unshift(active);
    placed = [];
    for (i = 0; i < pins.length; i++) placed.push([PX[i] - 20, PY[i] - 20, PX[i] + 20, PY[i] + 20]);
    var labels = window.innerWidth >= 720;
    for (var n = 0; n < order.length; n++) {
      var k = order[n], w = LW[k] + 4, h = 30, x = PX[k], y = PY[k];
      var showLabel = labels || k === active, side = '';
      if (showLabel && w > 4) {
        var R = [x + 24, y - h / 2, x + 24 + w, y + h / 2], L = [x - 24 - w, y - h / 2, x - 24, y + h / 2];
        var T = [x - w / 2, y - 24 - h, x + w / 2, y - 24], B = [x - w / 2, y + 24, x + w / 2, y + 24 + h];
        if (!hit(R)) { side = 'r'; placed.push(R); }
        else if (!hit(L)) { side = 'l'; placed.push(L); }
        else if (!hit(T)) { side = 't'; placed.push(T); }
        else if (!hit(B)) { side = 'b'; placed.push(B); }
        else if (k === active) { side = x > W / 2 ? 'l' : 'r'; }
      }
      pins[k].classList.toggle('l', side === 'l');
      pins[k].classList.toggle('t', side === 't');
      pins[k].classList.toggle('b', side === 'b');
      pins[k].classList.toggle('nl', side === '');
    }
  }

  /* ---------- камера ---------- */
  var EL = 0.62, BASE_AZ = Math.PI / 4;
  var az = BASE_AZ, azDrag = 0;
  var target = new Vector3(0, 0, 0), targetGoal = new Vector3(0, 0, 0);
  var BASEZ = 1.06, zoom = BASEZ, zoomGoal = BASEZ, active = -1;
  var W = 1, H = 1, halfH = 20;
  function fit() {
    var r = stage.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    renderer.setSize(W, H, false);
    var aspect = W / H;
    // ширина сцены на экране ≈ 58, высота ≈ 40
    halfH = Math.max(42 / 2, 60 / (2 * aspect)) * 1.0;
    camera.left = -halfH * aspect; camera.right = halfH * aspect; camera.top = halfH; camera.bottom = -halfH;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function placeCamera() {
    var a = az + azDrag, d = 120;
    camera.position.set(target.x + Math.sin(a) * Math.cos(EL) * d, target.y + Math.sin(EL) * d, target.z + Math.cos(a) * Math.cos(EL) * d);
    camera.lookAt(target);
    camera.zoom = zoom; camera.updateProjectionMatrix();
  }

  window.HERO3D = {
    focus: function (i) {
      active = i;
      if (i < 0) { targetGoal.set(0, 0, 0); zoomGoal = BASEZ; }
      else { var c = A[i].c; targetGoal.set(c.x * 0.55, 0, c.z * 0.55); zoomGoal = W / H < 1.1 ? 1.45 : 1.18; }
      for (var k = 0; k < pins.length; k++) pins[k].classList.toggle('on', k === i);
      if (i >= 0) { ring.position.x = A[i].c.x; ring.position.z = A[i].c.z; ringR = A[i].r; }
      ring.visible = i >= 0;
      dirty = true;
    }
  };
  var ringR = 3;
  ring.visible = false;

  // мышью можно повернуть двор (на телефоне не трогаем жесты, чтобы не мешать прокрутке и Telegram)
  var dragX = null;
  canvas.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; dragX = e.clientX; canvas.setPointerCapture(e.pointerId); stage.className += ' drag'; });
  canvas.addEventListener('pointermove', function (e) { if (dragX == null) return; azDrag = Math.max(-0.9, Math.min(0.9, azDrag + (e.clientX - dragX) * -0.006)); dragX = e.clientX; dirty = true; });
  function endDrag() { dragX = null; stage.className = stage.className.replace(' drag', ''); }
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

  /* ---------- цикл ---------- */
  var visible = true, dirty = true, last = performance.now(), t0 = last, v = new Vector3(), raf = 0;
  function loop() { if (!raf) raf = requestAnimationFrame(frame); }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) { last = performance.now(); loop(); } }, {}).observe(stage);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { last = performance.now(); loop(); } });
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    var t = (now - t0) / 1000;
    if (!REDUCED) {
      az = BASE_AZ + Math.sin(t * 0.18) * 0.09;
      for (var m = 0; m < movers.length; m++) {
        var o = movers[m].o; o.position.x += movers[m].v * dt;
        if (o.position.x > movers[m].b) o.position.x = movers[m].a;
        if (o.position.x < movers[m].a) o.position.x = movers[m].b;
      }
      if (ring.visible) { var s = ringR * (1 + 0.06 * Math.sin(t * 3)); ring.scale.set(s, s, 1); }
      dirty = true;
    } else if (ring.visible) { ring.scale.set(ringR, ringR, 1); }
    var k = REDUCED ? 1 : 1 - Math.pow(0.03, dt);
    if (target.distanceToSquared(targetGoal) > 1e-6 || Math.abs(zoomGoal - zoom) > 1e-4) dirty = true;
    target.lerp(targetGoal, k); zoom += (zoomGoal - zoom) * k;
    if (dirty) {
      dirty = false;
      placeCamera();
      renderer.render(scene, camera);
      layoutPins();
    }
    loop();
  }
  window.addEventListener('resize', function () { fit(); measure(); loop(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); dirty = true; loop(); });
  fit();
  measure();
  placeCamera();
  stage.className += ' ready';
  if (window.heroReady) window.heroReady();
  loop();
})();
