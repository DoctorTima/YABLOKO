import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/* ================= УСТРОЙСТВО И КАЧЕСТВО ================= */
const UA = navigator.userAgent || '';
const IS_IOS = /iP(hone|ad|od)/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const COARSE = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
const MOBILE = COARSE || IS_IOS || /Android|Mobi/i.test(UA);
const SHADOW = MOBILE ? 1536 : 2048;
const CTA_URL = 'https://t.me/Moscow_Yabloko2027bot';
const NO_GL = 'Браузер не смог включить 3D-графику. Откройте страницу в свежей версии Safari, Chrome, Яндекс Браузера или Firefox.';

function glFail(msg) {
  window.__glfail = true;
  const el = document.getElementById('loading');
  if (!el) return;
  el.classList.add('err');
  const b = el.querySelector('b'); if (b) b.textContent = 'Не получилось показать район';
  const m = document.getElementById('loadMsg'); if (m) m.textContent = msg;
  if (!el.querySelector('.btn')) {
    const a = document.createElement('a'); a.className = 'btn white'; a.href = CTA_URL; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'Хочу стать кандидатом'; el.appendChild(a);
  }
}
function makeRenderer(canvas) {
  let r = null;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { r = null; }
  if (!r) { try { r = new THREE.WebGLRenderer({ canvas, antialias: false }); } catch (e) { r = null; } }
  if (!r) { glFail(NO_GL); throw new Error('WebGL недоступен'); }
  return r;
}

/* =========================================================
   ДАННЫЕ ИГРЫ — сценарий легко править: тексты, эффекты, сцена
   ========================================================= */
const START = { green:55, transport:40, social:50, trust:40, budget:50 };
const STAT_DEF = [
  {k:'green', l:'Зелень и воздух'},
  {k:'transport', l:'Транспорт'},
  {k:'social', l:'Школы и поликлиники'},
  {k:'trust', l:'Доверие жителей'},
];

const TURNS = [
 { year:2027, tag:'Застройка', view:'yard', title:'Башня во дворе',
   text:'Застройщик хочет поставить 25-этажный дом прямо во дворе между пятиэтажками — на месте сквера и детской площадки. Обещает квартиры, налоги в бюджет и новую площадку по соседству.',
   options:[
    { kind:'bad', label:'Согласовать: району нужны квартиры и налоги', short:'башня во дворе',
      fx:{budget:15, green:-15, trust:-8}, act:['-yardTreesCenter','-playground','+towerYard'],
      result:'Стройка началась. Бюджет пополнился — а двора больше нет.',
      later:[{year:2029, news:'schoolOverload'}] },
    { kind:'good', label:'Провести слушания и предложить застройщику промзону — со школой в придачу', short:'квартал на промзоне',
      fx:{budget:5, social:5, trust:10}, act:['-industrial','+newQuarter'], view:'industrial',
      result:'Жители пришли на слушания, застройщик согласился на промзону. Квартир столько же — а двор цел.',
      why:'Жильё нужно, вопрос — где. Бывшие промзоны — главный резерв для стройки без потери дворов. А слушания, на которых мнение жителей реально учитывают, снимают конфликт ещё до начала работ.',
      later:[{year:2029, news:'newSchool'}] },
   ]},
 { year:2028, tag:'Транспорт', view:'prospect', title:'Утренние пробки',
   text:'Каждое утро проспект стоит. Дорожники предлагают расширить его до восьми полос — для этого придётся вырубить бульвар.',
   options:[
    { kind:'good', label:'Пустить трамвай и выделить полосы для автобусов', short:'трамвай',
      fx:{budget:-20, transport:10}, act:['+tram'],
      result:'По проспекту пошёл трамвай. Дорого — зато бульвар на месте.',
      why:'Один трамвай везёт столько же людей, сколько несколько десятков машин. Когда без машины удобно, машин на дорогах становится меньше.',
      later:[{year:2030, news:'tramWorks'}] },
    { kind:'bad', label:'Расширить проспект и вырубить бульвар', short:'восемь полос',
      fx:{budget:-15, transport:15, green:-15}, act:['-boulevard','+wideRoad'],
      result:'Полос стало больше, и первые месяцы ехать действительно легче.',
      later:[{year:2030, news:'jamReturn'}] },
   ]},
 { year:2029, tag:'Благоустройство', view:'plaza', title:'Деньги на благоустройство',
   text:'В бюджете района есть деньги на благоустройство. Подрядчик предлагает в третий раз за шесть лет переложить плитку на площади и поставить светящуюся арку с сердцем.',
   options:[
    { kind:'bad', label:'Плитка и арка — красиво и быстро', short:'плитка и арка',
      fx:{budget:-15, trust:-5}, act:['+arch'],
      result:'Площадь блестит. Жители спрашивают: чем была плоха старая плитка?',
      why:'Перекладка исправной плитки — классический пример трат, которые не делают жизнь удобнее. Жители хотели другого, но их никто не спросил.' },
    { kind:'good', label:'Бюджет участия: пусть жители сами решат, на что потратить', short:'бюджет участия',
      fx:{budget:-15, green:10, social:10, trust:10}, act:['+square','+clinicNew'], view:'center',
      result:'Жители проголосовали: сквер на месте голой площади и ремонт поликлиники.',
      why:'Бюджет участия — это когда часть денег района распределяют сами жители, голосованием. Такие программы уже работают во многих регионах России.' },
   ]},
 { year:2030, tag:'Облик улиц', view:'prospect', title:'Реклама на проспекте',
   text:'Рекламная компания предлагает поставить 30 щитов вдоль проспекта и медиаэкран на фасаде школы. Деньги — в бюджет района.',
   options:[
    { kind:'good', label:'Ввести дизайн-код и продавать рекламные места на открытых торгах', short:'дизайн-код',
      fx:{budget:5, green:5, trust:5}, act:['-adsInitial'],
      result:'Щитов меньше, вывески — по единым правилам. Места продали на открытых торгах: денег меньше, зато всё прозрачно.',
      why:'Дизайн-код даёт бизнесу понятные правила, а улицам — спокойный вид. Открытые торги защищают бюджет от серых схем.' },
    { kind:'bad', label:'Согласиться: деньги лишними не бывают', short:'щиты и экран',
      fx:{budget:15, green:-5, trust:-5}, act:['+adsMany','+mediaFacade'], view:'center',
      result:'Проспект засиял экранами, бюджет вырос.',
      why:'Визуальный шум — тоже экология: улицы становятся тревожнее и неуютнее, а экран на школе мешает и детям, и соседям.' },
   ]},
 { year:2031, tag:'Жильё', view:'five', title:'Судьба пятиэтажек',
   text:'Пятиэтажкам 60 лет. Сверху предлагают снести весь квартал и поставить на его месте 30-этажные дома. Куда переселят жителей — решат потом.',
   options:[
    { kind:'bad', label:'Снести и застроить плотнее', short:'снос и 30 этажей',
      fx:{budget:10, green:-10, social:-10, trust:-12}, act:['-five','-yardTrees','-yardTreesCenter','-playground','-yardCars','+highRises','+denseParking'],
      result:'Квартал снесли. На его месте растут 30-этажные башни.',
      later:[{year:2033, news:'resettle'}] },
    { kind:'good', label:'Реконструкция: лифты, утепление, новый этаж — если за это проголосует собрание жильцов', short:'реконструкция',
      fx:{budget:-10, green:5, trust:5}, act:['+fiveRecon'],
      result:'Жильцы проголосовали «за». Дома получили лифты, новые фасады и мансарды — и остались своими.',
      why:'Стены и перекрытия многих пятиэтажек ещё крепкие. Их можно не сносить, а обновить: добавить лифты, этаж и новые фасады. Решают собственники — это их дома.' },
   ]},
 { year:2032, pick: s => s.stats.trust < 45 ? 'protest' : 'initiative', variants:{
   protest:{ tag:'Голос жителей', view:'uprava', title:'Митинг у управы', pre:['+protest'],
     text:'Несколько сотен жителей пришли к управе: «Хватит решать за нас» Журналисты ждут вашей реакции.',
     options:[
      { kind:'good', label:'Выйти к людям и создать совет жителей с реальным правом голоса', short:'совет жителей',
        fx:{budget:-5, trust:15}, act:['-protest','+community'],
        result:'Вы вышли к людям. Совет жителей теперь собирается в бывшем пустующем здании — там открылся соседский центр.',
        why:'Диалог дешевле конфликта. Когда у жителей есть законный способ влиять на решения, им не нужно выходить на улицу.' },
      { kind:'bad', label:'Не замечать — само утихнет', short:'игнорировать протест',
        fx:{trust:-8}, act:[],
        result:'Люди не расходятся. Митинги у управы становятся регулярными.',
        why:'Протест — сигнал, что у людей нет других способов повлиять на решения. Если его игнорировать, проблема не исчезает — растёт недоверие.' },
     ]},
   initiative:{ tag:'Голос жителей', view:'uprava', title:'Инициатива снизу',
     text:'Жители сами пришли с проектом: превратить пустующее здание у площади в соседский центр — кружки, коворкинг, клуб для пенсионеров.',
     options:[
      { kind:'bad', label:'Сдать здание под склад — это доход', short:'склад',
        fx:{budget:10, trust:-5}, act:[],
        result:'Здание сдали под склад. Бюджету плюс, жителям — минус.' },
      { kind:'good', label:'Поддержать: здание — жителям, район помогает с ремонтом', short:'соседский центр',
        fx:{budget:-5, social:5, trust:10}, act:['+community'],
        result:'Соседский центр открылся. Вечерами там светло и людно.',
        why:'Лучшие идеи для района часто приходят от самих жителей. Задача власти — не мешать и помочь.' },
     ]},
 }},
 { year:2033, tag:'Общественные пространства', view:'river', title:'Берег реки',
   text:'Пустырь у реки — последнее большое свободное место в районе. Инвестор хочет построить торговый центр с парковкой на тысячу машин. Жители давно просят парк и набережную.',
   options:[
    { kind:'bad', label:'Торговый центр с парковкой', short:'ТЦ и парковка',
      fx:{budget:20, green:-10, transport:-10}, act:['-wasteland','+mall'],
      result:'ТЦ открылся. По выходным к нему стоит пробка.',
      why:'ТЦ с огромной парковкой притягивает машины со всего города. А берег, который мог стать местом для всех, уходит под асфальт.' },
    { kind:'good', label:'Парк и набережная за счёт района', short:'парк и набережная',
      fx:{budget:-15, green:20, trust:10}, act:['-wasteland','+park'],
      result:'У реки появился парк: здесь гуляют, бегают, сидят у воды.',
      why:'Парки и набережные — то, за что люди любят свои районы. Это место, куда хочется выйти из дома.' },
    { kind:'good', label:'Парк с павильонами: инвестор строит кафе, район — набережную', short:'парк и кафе',
      fx:{budget:-5, green:15, trust:5}, act:['-wasteland','+park','+pavilions'],
      result:'Набережная с парком и кафе в павильонах. Инвестор зарабатывает, район получает берег.',
      why:'Хорошее решение часто компромиссное: бизнес может зарабатывать, не отнимая у жителей общественное пространство.' },
   ]},
];

const NEWS = {
  schoolOverload:{ good:false, view:'yard', title:'Школа переполнена',
    text:'В башне во дворе поселились полторы тысячи человек. Школа перешла на две смены, во дворе — парковка, утром не выехать.',
    why:'Уплотнительная застройка добавляет жителей, но не добавляет школ, поликлиник и дорог — нагрузка ложится на старый район.',
    fx:{social:-15, transport:-5}, act:['+yardCars'] },
  newSchool:{ good:true, view:'industrial', title:'Новый квартал и новая школа',
    text:'На месте промзоны открылась школа на 800 мест. Старая школа снова учится в одну смену, а новые жители платят налоги.',
    fx:{social:10, budget:10}, act:['+newSchool'] },
  jamReturn:{ good:false, view:'prospect', title:'Пробки вернулись',
    text:'Прошло два года — и все восемь полос снова стоят. Машин в районе стало заметно больше, воздух — хуже.',
    why:'Это индуцированный спрос: новая дорожная ёмкость рождает новые поездки, и через несколько лет пробка возвращается — только шире. Эффект подтверждён исследованиями во многих странах.',
    fx:{transport:-20, green:-5}, act:[] },
  tramWorks:{ good:true, view:'prospect', title:'Трамвай прижился',
    text:'Трамваем каждый день ездят тысячи жителей. Автобусы по выделенным полосам больше не стоят в пробке.',
    fx:{transport:10, trust:5}, act:[] },
  resettle:{ good:false, view:'five', title:'Переселение',
    text:'Многие бывшие жители пятиэтажек получили квартиры на окраине, далеко от метро. Во дворах новых башен — сплошная парковка.',
    fx:{trust:-5, transport:-5}, act:[] },
};

const PRINCIPLES = [
  'Строить на промзонах, а не во дворах.',
  'Развивать общественный транспорт, а не расширять дороги.',
  'Тратить деньги на то, что выбрали сами жители.',
  'Наводить порядок на улицах понятными правилами и открытыми торгами.',
  'Обновлять дома, а не сносить — по решению собственников.',
  'Слышать жителей до того, как они выйдут на улицу.',
  'Оставлять берега и пустыри для парков и общественных пространств.',
];

/* ================= ДВИЖОК ПРАВИЛ ================= */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function newState(){ return {stats:{...START}, pending:[]}; }
function applyFx(s,fx){ for(const k in fx){ s.stats[k] = k==='budget' ? clamp(s.stats[k]+fx[k],0,200) : clamp(s.stats[k]+fx[k],0,100); } }
function takeNews(s,year){ const out=s.pending.filter(p=>p.year<=year).map(p=>p.news); s.pending=s.pending.filter(p=>p.year>year); return out; }
function turnAt(i,s){ const T=TURNS[i]; if(!T.pick) return T; const v=T.variants[T.pick(s)]; return {...v, year:T.year}; }
function affordable(s,o){ const b=o.fx.budget||0; return b>=0 || s.stats.budget+b>=0; }
function simulate(policy){
  const s=newState(), acts=[];
  for(let i=0;i<TURNS.length;i++){
    for(const id of takeNews(s,TURNS[i].year)){ const n=NEWS[id]; applyFx(s,n.fx); acts.push(...n.act); }
    const t=turnAt(i,s); if(t.pre) acts.push(...t.pre);
    const o=policy(t,s); applyFx(s,o.fx); acts.push(...o.act); (o.later||[]).forEach(l=>s.pending.push(l));
  }
  for(const id of takeNews(s,2034)){ const n=NEWS[id]; applyFx(s,n.fx); acts.push(...n.act); }
  return {stats:s.stats, acts};
}
const byKind = kinds => (t,s) => { for(const k of kinds){ const o=t.options.find(o=>o.kind===k && affordable(s,o)); if(o) return o; } return t.options.find(o=>affordable(s,o)); };
function verdictOf(st){
  const avg=(st.green+st.transport+st.social+st.trust)/4;
  if(avg>=65) return {t:'Район для людей', c:'g', d:'Здесь хочется жить: зелёные дворы, удобный транспорт, работающие школы и поликлиники. И главное — жители доверяют решениям, потому что участвуют в них.', avg};
  if(avg>=40) return {t:'Район компромиссов', c:'y', d:'Что-то получилось, что-то нет. Так выглядит большинство районов: продуманные решения соседствуют с поспешными.', avg};
  return {t:'Район по инерции', c:'r', d:'Бюджет пополнялся, стройки шли — а жить становилось хуже. Так выглядит район, где решения принимают без жителей.', avg};
}

/* ================= 3D: СЦЕНА ================= */
const $=s=>document.querySelector(s);
const canvas=$('#c');
const renderer=makeRenderer(canvas);
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=MOBILE?THREE.PCFShadowMap:THREE.PCFSoftShadowMap;
const MAXANISO=Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene=new THREE.Scene();
const SKY=new THREE.Color('#d3e8f1'), SMOG=new THREE.Color('#c9bca3');
scene.background=SKY.clone();
scene.fog=new THREE.Fog(SKY.clone(),150,500);

const camera=new THREE.PerspectiveCamera(32, innerWidth/innerHeight, 1, 1400);
const controls=new OrbitControls(camera, canvas);
controls.enableDamping=true; controls.dampingFactor=0.08;
controls.minDistance=22; controls.maxDistance=280;
controls.minPolarAngle=0.2; controls.maxPolarAngle=1.3;
controls.rotateSpeed=0.7; controls.zoomSpeed=0.9; controls.panSpeed=0.9;
controls.screenSpacePanning=false;
controls.autoRotateSpeed=0.35;

const hemi=new THREE.HemisphereLight('#ffffff','#cdbfa6',1.75); scene.add(hemi);
const sun=new THREE.DirectionalLight('#fff0da',2.7);
sun.position.set(-55,100,45); sun.target.position.set(0,0,-6);
scene.add(sun, sun.target);
sun.castShadow=true; sun.shadow.mapSize.set(SHADOW,SHADOW);
Object.assign(sun.shadow.camera,{left:-88,right:88,top:88,bottom:-88,near:10,far:320});
sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.04;

function rng(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const pick=(arr,r)=>arr[Math.floor(r()*arr.length)];

const matCache=new Map();
function mat(c){ if(!matCache.has(c)) matCache.set(c,new THREE.MeshLambertMaterial({color:c})); return matCache.get(c); }
const basicCache=new Map();
function glow(c){ if(!basicCache.has(c)) basicCache.set(c,new THREE.MeshBasicMaterial({color:c})); return basicCache.get(c); }
const geoCache=new Map();
function boxGeo(w,h,d){ const k=w+'|'+h+'|'+d; if(!geoCache.has(k)){ const g=new THREE.BoxGeometry(w,h,d); g.translate(0,h/2,0); geoCache.set(k,g);} return geoCache.get(k); }
function box(w,h,d,c,x=0,y=0,z=0,shadow=true){ const m=new THREE.Mesh(boxGeo(w,h,d), (c&&c.isMaterial)?c:mat(c)); m.position.set(x,y,z); m.castShadow=shadow; m.receiveShadow=true; return m; }
function rect(x1,z1,x2,z2,c,top=0.04){ return box(x2-x1,top,z2-z1,c,(x1+x2)/2,0,(z1+z2)/2,false); }
function group(...items){ const g=new THREE.Group(); items.flat().forEach(i=>g.add(i)); return g; }
function recenter(g){ g.updateMatrixWorld(true); const b=new THREE.Box3().setFromObject(g); const c=b.getCenter(new THREE.Vector3()); c.y=0; g.children.forEach(ch=>ch.position.sub(c)); g.position.add(c); return g; }

const texCache=new Map();
function facadeTex(cols,rows,wall,win,lit=0.15,band=null){
  const key=[cols,rows,wall,win,lit,band].join('|'); if(texCache.has(key)) return texCache.get(key);
  const cw=16,ch=16,cv=document.createElement('canvas'); cv.width=Math.max(16,cols*cw); cv.height=Math.max(16,rows*ch);
  const g=cv.getContext('2d'); g.fillStyle=wall; g.fillRect(0,0,cv.width,cv.height);
  const r=rng(cols*131+rows*17+wall.charCodeAt(2)*7+win.charCodeAt(3));
  if(band){ g.fillStyle=band; for(let i=1;i<rows;i++) g.fillRect(0,i*ch-1,cv.width,2); }
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++){
    const on=r()<lit; g.fillStyle=on?'#f8e6ab':win; g.fillRect(x*cw+4,y*ch+4,cw-8,ch-7);
    if(!on){ g.fillStyle='rgba(255,255,255,.16)'; g.fillRect(x*cw+4,y*ch+4,cw-8,2); }
  }
  const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=MAXANISO;
  texCache.set(key,t); return t;
}
const texMatCache=new Map();
function texMat(t){ if(!texMatCache.has(t.uuid)) texMatCache.set(t.uuid,new THREE.MeshLambertMaterial({map:t})); return texMatCache.get(t.uuid); }

function building(o){
  const {w,d,floors,x=0,z=0,rot=0,wall='#e2d5bf',win='#7a8a98',roof='#9c968d',fh=0.6,lit=0.14,band=null,colW=0.75,details=true}=o;
  const h=floors*fh, g=new THREE.Group();
  const mW=texMat(facadeTex(Math.max(1,Math.round(w/colW)),floors,wall,win,lit,band));
  const mD=texMat(facadeTex(Math.max(1,Math.round(d/colW)),floors,wall,win,lit,band));
  const mR=mat(roof);
  const m=new THREE.Mesh(boxGeo(w,h,d),[mD,mD,mR,mR,mW,mW]); m.castShadow=true; m.receiveShadow=true; g.add(m);
  if(details){ const c=new THREE.Color(roof); c.offsetHSL(0,0,-0.07); g.add(box(Math.min(2.2,w*0.28),0.5,Math.min(1.6,d*0.45),'#'+c.getHexString(),w*0.22,h,0)); }
  g.position.set(x,0,z); g.rotation.y=rot; return g;
}

const trunkGeo=new THREE.CylinderGeometry(0.13,0.18,1,6); trunkGeo.translate(0,0.5,0);
const crownGeo=new THREE.IcosahedronGeometry(1,0);
const GREENS=['#6aa84f','#79b75a','#5d9c47','#88c167','#6fae55'];
function tree(x,z,s=1,r=Math.random){
  const g=new THREE.Group();
  const t=new THREE.Mesh(trunkGeo,mat('#8a6a4f')); t.scale.set(s,1.2*s,s); t.castShadow=true; g.add(t);
  const c=new THREE.Mesh(crownGeo,mat(pick(GREENS,r))); c.position.y=1.95*s; c.scale.set(1.05*s,1.15*s,1.05*s); c.rotation.y=r()*3; c.castShadow=true; c.receiveShadow=true; g.add(c);
  g.position.set(x,0,z); return g;
}
const bushGeo=new THREE.IcosahedronGeometry(0.6,0);
function bush(x,z,c='#8f9a5a'){ const m=new THREE.Mesh(bushGeo,mat(c)); m.position.set(x,0.3,z); m.scale.y=0.7; m.castShadow=true; return m; }

const carBodyGeo=new THREE.BoxGeometry(1.7,0.5,0.85); carBodyGeo.translate(0,0.37,0);
const carCabGeo=new THREE.BoxGeometry(0.95,0.4,0.76); carCabGeo.translate(-0.12,0.82,0);
const CARCOL=['#e8e8e3','#2f3640','#c0392b','#2e6fb7','#9aa4ad','#f0c419','#1e8c6e','#e8e8e3','#7b8794','#b8442f'];
function parkedCar(x,z,rot,r){ const g=new THREE.Group(); const b=new THREE.Mesh(carBodyGeo,mat(pick(CARCOL,r))); const c=new THREE.Mesh(carCabGeo,mat('#2b333c')); b.castShadow=c.castShadow=true; g.add(b,c); g.position.set(x,0.06,z); g.rotation.y=rot; return g; }

const pBodyGeo=new THREE.CylinderGeometry(0.16,0.2,0.62,6); pBodyGeo.translate(0,0.37,0);
const pHeadGeo=new THREE.SphereGeometry(0.15,7,5); pHeadGeo.translate(0,0.84,0);
const PCOL=['#e15b4f','#3d74c5','#f2b134','#2f9a6b','#8e5bb5','#efefef','#2b2f36','#e98fb0','#5bb5c9','#d9773b'];
function person(x,z,c,y=0.06){ const g=new THREE.Group(); const b=new THREE.Mesh(pBodyGeo,mat(c)); const h=new THREE.Mesh(pHeadGeo,mat('#eecbaa')); b.castShadow=true; g.add(b,h); g.position.set(x,y,z); return g; }

/* ---------- фичи сцены: то, что появляется и исчезает ---------- */
const FEAT=new Map(), ANIMS=[];
function addF(name,obj,{mode='grow',on=false,dust=false,speed}={}){
  scene.add(obj); obj.updateMatrixWorld(true);
  const bb=new THREE.Box3().setFromObject(obj), size=bb.getSize(new THREE.Vector3()), center=bb.getCenter(new THREE.Vector3());
  const it={name,obj,mode,init:on?1:0,t:on?1:0,target:on?1:0,delay:0,dust,size,center,base:obj.scale.clone(),speed:speed||(mode==='grow'?0.7:(mode==='sz'?0.55:1.7)),started:true};
  if(!FEAT.has(name)) FEAT.set(name,[]); FEAT.get(name).push(it); ANIMS.push(it); applyT(it); return obj;
}
const easeIO=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const easeBack=x=>{const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);};
function applyT(it){
  const k=Math.max(it.mode==='pop'?easeBack(it.t):easeIO(it.t),0.0001);
  const b=it.base;
  if(it.mode==='grow') it.obj.scale.set(b.x,b.y*k,b.z);
  else if(it.mode==='sz') it.obj.scale.set(b.x,b.y,b.z*k);
  else it.obj.scale.set(b.x*k,b.y*k,b.z*k);
  it.obj.visible=it.t>0.002;
}
function setF(name,on,{instant=false,stagger=null}={}){
  const list=FEAT.get(name); if(!list){ console.warn('no feature',name); return; }
  const tg=on?1:0, st=stagger??(list.length>8?0.035:0.14); let k=0;
  for(const it of list){
    if(instant){ it.t=it.target=tg; it.delay=0; it.started=true; applyT(it); continue; }
    if(it.target!==tg){ it.target=tg; it.delay=k*st; it.started=false; k++; }
  }
}
const featOn=name=>{ const l=FEAT.get(name); return !!l&&l.some(i=>i.target===1); };
function applyActs(acts,instant=false){ for(const a of acts) setF(a.slice(1), a[0]==='+', {instant}); }
function goToActs(acts,instant=false){
  const m=new Map(); for(const [n,l] of FEAT) m.set(n,l[0].init);
  for(const a of acts) m.set(a.slice(1), a[0]==='+'?1:0);
  for(const [n,v] of m) setF(n,!!v,{instant});
}
function updateAnims(dt){
  for(const it of ANIMS){
    if(it.t===it.target) continue;
    if(it.delay>0){ it.delay-=dt; continue; }
    if(!it.started){ it.started=true; if(it.dust) puff(it.center.x,it.center.z,Math.max(it.size.x,it.size.z)); }
    const st=dt*it.speed; it.t=it.target>it.t?Math.min(it.target,it.t+st):Math.max(it.target,it.t-st); applyT(it);
  }
}
const puffs=[], puffGeo=new THREE.IcosahedronGeometry(1,1);
function puff(x,z,size){
  if(puffs.length>90) return;
  const n=7, s=clamp(size*0.22,0.9,3.6);
  for(let i=0;i<n;i++){
    const m=new THREE.MeshLambertMaterial({color:'#e7e0d1',transparent:true,opacity:.75,depthWrite:false});
    const mesh=new THREE.Mesh(puffGeo,m); const a=Math.random()*Math.PI*2, r=Math.random()*size*0.4;
    mesh.position.set(x+Math.cos(a)*r,0.6,z+Math.sin(a)*r); scene.add(mesh);
    puffs.push({mesh,t:0,life:1.4+Math.random()*.7,s:s*(0.6+Math.random()*0.7),vy:0.7+Math.random()*1.1});
  }
}
function updatePuffs(dt){
  for(let i=puffs.length-1;i>=0;i--){ const p=puffs[i]; p.t+=dt; const k=p.t/p.life;
    if(k>=1){ scene.remove(p.mesh); p.mesh.material.dispose(); puffs.splice(i,1); continue; }
    p.mesh.scale.setScalar(p.s*(0.4+k*1.5)); p.mesh.position.y+=p.vy*dt; p.mesh.material.opacity=0.75*(1-k); }
}

/* ---------- построение района ---------- */
const ROAD='#686d74', SIDE='#d4cec0', MARK='#f3efe4', BLVD='#a8c886';
const SEGS=[[-90,-5.5],[1.5,19.5]];
let protest=null, trams=[], mediaCtx=null, mediaTex=null;

function adTex(text,bg,fg){
  const cv=document.createElement('canvas'); cv.width=256; cv.height=128; const g=cv.getContext('2d');
  g.fillStyle=bg; g.fillRect(0,0,256,128); g.fillStyle='rgba(255,255,255,.18)'; g.fillRect(0,96,256,32);
  let fs=44; g.font=`800 ${fs}px Gilroy, Arial, sans-serif`; while(g.measureText(text).width>232&&fs>14){ fs-=2; g.font=`800 ${fs}px Gilroy, Arial, sans-serif`; }
  g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle'; g.fillText(text,128,56);
  const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=MAXANISO; return t;
}
const ADS=[['КРЕДИТ 0%','#e23b3b','#fff'],['ЖК «ПРЕМИУМ»','#1b1f2a','#f5c542'],['СКИДКИ −70%','#ffd21f','#d11a1a'],['ЗАЙМ ЗА 5 МИНУТ','#16a34a','#fff'],['ШАУРМА 24/7','#ff7a00','#fff'],['ОКНА ПВХ','#2563eb','#fff'],['ДОСТАВКА 15 МИН','#c026d3','#fff'],['МЕБЕЛЬ','#0ea5e9','#fff']];
const adMats=ADS.map(a=>new THREE.MeshLambertMaterial({map:adTex(...a)}));
function billboard(x,z,rot,i){
  const fr=mat('#3b4047'), am=adMats[i%adMats.length];
  const m=new THREE.Mesh(boxGeo(3.4,1.7,0.16),[fr,fr,fr,fr,am,am]); m.position.y=2.9; m.castShadow=true;
  const g=group(box(0.22,3.0,0.22,'#7f858c'),m); g.position.set(x,0,z); g.rotation.y=rot; return g;
}

function buildWorld(){
  const R=rng(42);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(800,800),mat('#e6e1d4')); ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);
  // река, набережная, мост
  scene.add(rect(-400,36,400,82,'#8cc5df',0.02));
  scene.add(rect(-400,82,400,400,'#dfe1cf',0.03));
  scene.add(box(396,0.45,0.8,'#bdb6a8',-202.2,0,35.9,false), box(396,0.45,0.8,'#bdb6a8',202.2,0,35.9,false));
  scene.add(box(396,0.45,0.8,'#bdb6a8',-202.2,0,82.1,false), box(396,0.45,0.8,'#bdb6a8',202.2,0,82.1,false));
  scene.add(rect(-4.2,35.5,4.2,82.5,'#b3ada3',0.05), rect(-3,35.5,3,82.5,ROAD,0.07));
  scene.add(box(0.2,0.6,47,'#8a8f96',-4.05,0.05,59), box(0.2,0.6,47,'#8a8f96',4.05,0.05,59));
  // дороги
  scene.add(rect(-3,-90,3,36,ROAD,0.03), rect(-0.09,-90,0.09,36,MARK,0.04));
  scene.add(rect(-90,-4,90,0,ROAD,0.08), rect(-90,21,90,25,ROAD,0.08));
  for(let x=-88;x<88;x+=4){ if(Math.abs(x+1)<5) continue; scene.add(rect(x,-2.08,x+2,-1.92,MARK,0.09), rect(x,22.92,x+2,23.08,MARK,0.09)); }
  for(const [a,b] of [[-5.5,-4],[0,1.5],[19.5,21],[25,26.3]]){ scene.add(rect(-90,a,-3,b,SIDE,0.12), rect(3,a,90,b,SIDE,0.12)); for(let x=-2.6;x<2.6;x+=0.9) scene.add(rect(x,a+0.15,x+0.45,b-0.15,MARK,0.045)); }
  for(const [a,b] of SEGS){ scene.add(rect(-8.6,a,-7,b,SIDE,0.12), rect(7,a,8.6,b,SIDE,0.12), rect(-7,a,-3,b,BLVD,0.05), rect(3,a,7,b,BLVD,0.05)); }
  // кварталы (подложки)
  scene.add(rect(9.4,-48.5,48.5,-6,'#b6d18e',0.05));
  scene.add(rect(-48.5,-48.5,-9.4,-6,'#c8c5bc',0.05));
  scene.add(rect(-48.5,1.5,-9.4,19.5,'#c9d8a9',0.05));
  scene.add(rect(9.4,1.5,48.5,19.5,'#ddd6c6',0.05));
  scene.add(rect(-48.5,26.3,-4.2,35.5,'#c3d7a0',0.05));
  scene.add(rect(4.2,26.3,48.5,35.5,'#d9d3c3',0.045));

  // контекст: город вокруг
  const CTX=['#dcd6ca','#d2d6d8','#e2dccf','#cfd3cc','#d8d1c6'];
  for(let i=0;i<120;i++){ const x=(R()*2-1)*140, z=-150+R()*185, w=6+R()*10, d=6+R()*10;
    if(Math.abs(x)<55&&z>-55) continue; if(Math.abs(x)<10+w/2||Math.abs(z+2)<5+d/2||Math.abs(z-23)<5+d/2||z+d/2>34) continue;
    scene.add(building({w,d,floors:2+Math.floor(R()*13),x,z,wall:pick(CTX,R),win:'#97a3ae',roof:'#aaa69f',lit:0.04,details:false})); }
  for(let i=0;i<90;i++){ const x=(R()*2-1)*140, z=-150+R()*230; if(Math.abs(x)<52&&z>-52&&z<36) continue; if(z>35&&z<84) continue; if(Math.abs(x)<9) continue; scene.add(tree(x,z,0.9+R()*0.5,R)); }

  // ---- пятиэтажки (СВ) ----
  const FIVE={wall:'#ebe1cd',win:'#7a8a98',roof:'#a39d94',band:'#ddd1ba',lit:0.12};
  const RECON=['#d98c6a','#e8c48f','#a9c3a6','#d9a6a0','#9fbfd3','#e6d3a3'];
  const slabs=[[19.5,-44,0,15,1],[38.5,-44,0,15,1],[19.5,-10,0,15,-1],[38.5,-10,0,15,-1],[12.2,-27,Math.PI/2,13,1],[46,-27,Math.PI/2,13,-1]];
  slabs.forEach(([x,z,rot,w,inner],i)=>{
    addF('five',building({w,d:3.6,floors:5,x,z,rot,...FIVE}),{on:true,dust:true});
    const g=new THREE.Group();
    g.add(building({w:w+0.25,d:3.85,floors:5,wall:RECON[i],win:'#58788f',roof:'#7b8590',lit:0.22,details:false}));
    g.add(box(w-0.5,0.66,3.2,'#56606b',0,3.0,0));
    for(let k=-1;k<=1;k++) g.add(box(1.3,3.75,1.3,'#a9d4e2',k*w/3.2,0,inner*2.55));
    g.position.set(x,0,z); g.rotation.y=rot; addF('fiveRecon',g,{dust:true});
  });
  for(let i=0;i<46;i++){ const x=16+R()*26, z=-39.5+R()*25, dc=Math.hypot(x-29,z+27); if(dc<4.8) continue;
    addF(dc<10.5?'yardTreesCenter':'yardTrees',tree(x,z,0.85+R()*0.5,R),{on:true,mode:'pop'}); }
  const pg=group(box(4.4,0.09,4.4,'#e9d9a6'),box(0.9,1.2,0.9,'#e5533f',1.3,0,-1.2),box(0.12,1.5,0.12,'#3d7cc9',-1.5,0,-1.2),box(0.12,1.5,0.12,'#3d7cc9',-1.5,0,1.2),box(0.12,0.12,2.5,'#3d7cc9',-1.5,1.45,-1.25),box(1,0.9,1,'#f2c230',-0.9,0,1.3));
  const slide=box(0.7,0.12,2.0,'#f39c33',1.3,0.55,0.15); slide.rotation.x=0.5; pg.add(slide); pg.position.set(29,0,-27);
  addF('playground',pg,{on:true,mode:'pop'});
  addF('towerYard',building({w:7,d:7,floors:25,x:29,z:-27,wall:'#c4ccd6',win:'#6e8499',roof:'#8f979f',lit:0.12}),{dust:true});
  { const g=group(rect(21,-34.3,37,-31.7,'#6e737a',0.08),rect(21,-22.3,37,-19.7,'#6e737a',0.08)); for(let x=21.8;x<36.5;x+=1.9){ g.add(parkedCar(x,-33,Math.PI/2,R),parkedCar(x,-21,Math.PI/2,R)); } addF('yardCars',recenter(g),{mode:'pop'}); }
  [[19.5,-44],[38.5,-44],[19.5,-10],[38.5,-10]].forEach(([x,z])=>addF('highRises',building({w:8,d:8,floors:30,x,z,wall:'#c9ced4',win:'#7e93a6',roof:'#8c939a',lit:0.1}),{dust:true}));
  { const g=group(rect(14,-35,44,-30.8,'#6e737a',0.08),rect(14,-23.2,44,-19,'#6e737a',0.08),rect(10.5,-34,14,-20,'#6e737a',0.08),rect(44,-34,47.8,-20,'#6e737a',0.08));
    for(let x=14.8;x<43.5;x+=1.9){ g.add(parkedCar(x,-33.9,Math.PI/2,R),parkedCar(x,-31.9,Math.PI/2,R),parkedCar(x,-22.1,Math.PI/2,R),parkedCar(x,-20.1,Math.PI/2,R)); }
    for(let z=-33;z<-20.5;z+=1.9){ g.add(parkedCar(12.2,z,0,R),parkedCar(45.9,z,0,R)); }
    addF('denseParking',recenter(g),{mode:'pop'}); }

  // ---- промзона (СЗ) и новый квартал ----
  const wh=(x,z,w,h,d)=>{ const g=group(box(w,h,d,'#a9b2b9'),box(w+0.3,0.35,d+0.3,'#b06d4c',0,h,0),box(2.4,2.2,0.1,'#6d757c',-w*0.25,0,d/2+0.02),box(2.4,2.2,0.1,'#6d757c',w*0.2,0,d/2+0.02)); g.position.set(x,0,z); return g; };
  addF('industrial',wh(-37,-38,15,3.6,9),{on:true,dust:true});
  addF('industrial',wh(-19.5,-36,10,4.6,8),{on:true,dust:true});
  addF('industrial',wh(-30,-16.5,18,3,6),{on:true,dust:true});
  { const ch=new THREE.Mesh(new THREE.CylinderGeometry(0.8,1.1,15,10),mat('#c9c3ba')); ch.geometry.translate(0,7.5,0); ch.castShadow=true; const band=new THREE.Mesh(new THREE.CylinderGeometry(0.84,0.84,1,10),mat('#c9533f')); band.position.y=13.6; const g=group(ch,band); g.position.set(-45,0,-23); addF('industrial',g,{on:true,dust:true}); }
  { const g=group(box(37,0.9,0.12,'#8d939a',-28.5,0,-47.5),box(37,0.9,0.12,'#8d939a',-28.5,0,-6.8),box(0.12,0.9,40.6,'#8d939a',-10.2,0,-27.2)); addF('industrial',recenter(g),{on:true}); }
  { const truck=(x,z)=>group(box(1.5,1.2,1.5,'#d8d2c2',x+2.6,0.2,z),box(4,1.5,1.6,'#e8e4dc',x,0.2,z)); const g=group(truck(-24,-27),truck(-39,-27.5)); addF('industrial',recenter(g),{on:true,mode:'pop'}); }
  addF('newQuarter',rect(-44,-41.5,-13.5,-13.5,'#b8d394',0.07),{mode:'pop'});
  const Q=[{w:20,d:3.6,f:9,x:-36,z:-44,wall:'#efe0c6',band:'#e2cfae'},{w:9,d:6,f:13,x:-18,z:-43.5,wall:'#d98a6b',band:null},{w:22,d:3.6,f:8,x:-45.3,z:-27,rot:Math.PI/2,wall:'#e9d6b9',band:'#dcc6a5'},{w:18,d:3.6,f:7,x:-35,z:-10.3,wall:'#f1e4cf',band:'#e3d3b8'}];
  for(const q of Q){ const g=new THREE.Group(); g.add(building({w:q.w,d:q.d,floors:q.f,wall:q.wall,win:'#6f879b',roof:'#7e7a74',band:q.band,lit:0.2})); g.add(box(q.w+0.08,0.62,q.d+0.08,'#9fc6d2')); g.position.set(q.x,0,q.z); g.rotation.y=q.rot||0; addF('newQuarter',g,{dust:true}); }
  for(const [x,z] of [[-40,-37],[-38,-17],[-28,-38],[-14.8,-31],[-41,-31],[-26.5,-17.2],[-15,-16.5],[-30,-31]]) addF('newQuarter',tree(x,z,0.9+R()*0.4,R),{mode:'pop'});
  { const g=group(building({w:13,d:8,floors:3,fh:0.8,wall:'#f4f1ea',win:'#5d87a5',roof:'#8d8d8d',colW:1.1,lit:0.25}),box(13.1,0.45,8.1,'#ec8b3a',0,2.15,0)); g.position.set(-19.5,0,-24.5); addF('newSchool',g,{dust:true}); }
  addF('newSchool',group(rect(-39,-35,-28,-25,'#c9805f',0.08),rect(-38.2,-34.2,-28.8,-25.8,'#7db36a',0.09)),{mode:'pop'});
  { const l=FEAT.get('newSchool'); recenter(l[1].obj); l[1].base=l[1].obj.scale.clone(); }

  // ---- школа и поликлиника (З) ----
  scene.add(building({w:16,d:6,floors:3,fh:0.8,x:-37,z:8.5,wall:'#e8c9a0',win:'#6f8597',roof:'#8e8b85',colW:1.05,lit:0.18}));
  scene.add(building({w:5,d:7,floors:3,fh:0.8,x:-44,z:13,wall:'#e8c9a0',win:'#6f8597',roof:'#8e8b85',colW:1.05,details:false}));
  scene.add(rect(-38.5,13.8,-25.5,19,'#c9805f',0.07), rect(-37.8,14.4,-26.2,18.4,'#86b46a',0.08));
  scene.add(building({w:12,d:7,floors:4,fh:0.75,x:-19,z:9,wall:'#c9c3b7',win:'#6c747c',roof:'#8e8a83',lit:0.06}));
  { const g=new THREE.Group(); g.add(building({w:12.3,d:7.3,floors:4,fh:0.75,wall:'#f5f7f3',win:'#5fa6b3',roof:'#9aa3a6',lit:0.2,details:false}), box(12.4,0.4,7.4,'#2a9d8f',0,2.8,0), box(2.6,0.35,0.75,'#2a9d8f',0,3.0,0), box(0.75,0.35,2.6,'#2a9d8f',0,3.0,0)); g.position.set(-19,0,9); addF('clinicNew',g,{dust:true}); }
  for(const [x,z] of [[-47,3],[-46.5,18],[-12,3.5],[-12,18],[-29,3],[-24,18.5],[-31,12]]) scene.add(tree(x,z,0.95+R()*0.4,R));
  { const cv=document.createElement('canvas'); cv.width=256; cv.height=64; mediaCtx=cv.getContext('2d'); mediaTex=new THREE.CanvasTexture(cv); mediaTex.colorSpace=THREE.SRGBColorSpace;
    const scr=new THREE.Mesh(new THREE.PlaneGeometry(9,2.2),new THREE.MeshBasicMaterial({map:mediaTex})); scr.position.set(0,1.1,0);
    const g=group(box(9.3,2.5,0.12,'#22262b',0,-0.15,-0.08),scr); g.position.set(-37,0.4,11.62); addF('mediaFacade',g,{mode:'pop'}); }

  // ---- площадь, управа (В) ----
  scene.add(building({w:16,d:7,floors:5,fh:0.7,x:35,z:6,wall:'#ece5d6',win:'#768696',roof:'#9a958c',colW:0.95,lit:0.1}));
  for(let i=0;i<4;i++){ const c=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.28,2.4,10),mat('#f6f2e8')); c.geometry.translate(0,1.2,0); c.position.set(31.5+i*2.33,0.05,10.4); c.castShadow=true; scene.add(c); }
  scene.add(box(9.2,0.55,1.7,'#f1ece0',35,2.4,10.1));
  scene.add(building({w:10,d:5,floors:2,fh:0.8,x:41,z:16.5,wall:'#aaa69e',win:'#4a4c4f',roof:'#86837d',lit:0,colW:1}));
  for(const [z,c] of [[3.6,'#e2574c'],[6.2,'#3d8fd1'],[8.8,'#f0b429']]) scene.add(box(1.5,1.3,1.8,c,11.1,0.05,z));
  addF('adsInitial',billboard(9.4,-22,Math.PI/2,1),{on:true,mode:'pop'});
  addF('adsInitial',billboard(-9.4,-34,Math.PI/2,0),{on:true,mode:'pop'});
  addF('adsInitial',billboard(9.4,14,Math.PI/2,4),{on:true,mode:'pop'});
  { let i=2; for(let z=-46;z<=18;z+=5.2){ if(z>-7&&z<3) continue; addF('adsMany',billboard(((i%2)?9.4:-9.4),z,Math.PI/2,i),{mode:'pop'}); i++; } }
  // арка и плитка
  { const cv=document.createElement('canvas'); cv.width=cv.height=64; const tc=cv.getContext('2d'); for(let y=0;y<4;y++) for(let x=0;x<4;x++){ tc.fillStyle=(x+y)%2?'#efe7f0':'#f8d7e3'; tc.fillRect(x*16,y*16,16,16); tc.strokeStyle='#fff'; tc.strokeRect(x*16,y*16,16,16); }
    const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(8,10);
    addF('arch',box(13,0.09,15.5,new THREE.MeshLambertMaterial({map:t}),19.5,0,11.5,false),{mode:'pop'});
    const arc=new THREE.Mesh(new THREE.TorusGeometry(3.3,0.26,8,28,Math.PI),glow('#ff4fa3'));
    const hs=new THREE.Shape(); hs.moveTo(5,5); hs.bezierCurveTo(5,5,4,0,0,0); hs.bezierCurveTo(-6,0,-6,7,-6,7); hs.bezierCurveTo(-6,11,-3,15.4,5,19); hs.bezierCurveTo(12,15.4,16,11,16,7); hs.bezierCurveTo(16,7,16,0,10,0); hs.bezierCurveTo(7,0,5,5,5,5);
    const hg=new THREE.ExtrudeGeometry(hs,{depth:3,bevelEnabled:false}); hg.translate(-5,-9.5,-1.5);
    const heart=new THREE.Mesh(hg,glow('#ff2d55')); heart.scale.setScalar(0.085); heart.rotation.z=Math.PI; heart.position.y=4.1;
    const g=group(arc,heart,box(0.5,0.3,0.6,'#555',-3.3,0,0),box(0.5,0.3,0.6,'#555',3.3,0,0)); g.position.set(19.5,0.09,12); addF('arch',g,{mode:'pop'}); }
  // сквер
  addF('square',group(rect(13.4,4,25.6,19.2,'#a9cf7e',0.085),rect(18.8,4,20.2,19.2,'#e8dfcd',0.095),rect(13.4,10.9,25.6,12.3,'#e8dfcd',0.095)),{mode:'pop'});
  { const l=FEAT.get('square'); recenter(l[0].obj); l[0].base=l[0].obj.scale.clone(); }
  { const f=group(new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.6,0.4,16),mat('#cfd6d8')),new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.25,0.42,16),mat('#7fc3dd'))); f.children.forEach(m=>m.geometry.translate(0,0.2,0)); f.position.set(19.5,0.09,11.6); addF('square',f,{mode:'pop'}); }
  for(const [x,z] of [[15.3,6],[17.2,8.6],[22.3,6.3],[24.2,8.8],[15.6,14.6],[17.5,17.4],[22.2,14.9],[24,17.6],[15,9.4],[24.4,14.3]]) addF('square',tree(x,z,0.8+R()*0.3,R),{mode:'pop'});
  // соседский центр
  { const g=new THREE.Group(); g.add(building({w:10.3,d:5.3,floors:2,fh:0.8,wall:'#f0b46a',win:'#ffe6a3',roof:'#8a6f55',lit:0.9,colW:1,details:false})); g.position.set(41,0,16.5); addF('community',g,{dust:true}); }
  { const g=group(box(0.12,2.2,0.12,'#555',36,0,19.6),box(0.12,2.2,0.12,'#555',46,0,19.6)); for(let i=0;i<9;i++){ const s=new THREE.Mesh(new THREE.SphereGeometry(0.13,6,4),glow('#ffd36b')); s.position.set(36.6+i*1.1,2.05-Math.sin(i/8*Math.PI)*0.4,19.6); g.add(s); }
    for(let i=0;i<7;i++) g.add(person(36.5+R()*9,19.9+R()*0.6-0.3+(i%2)*0.2,pick(PCOL,R),0)); addF('community',recenter(g),{mode:'pop'}); }
  // митинг
  protest=buildProtest(); addF('protest',protest.group,{mode:'pop'});

  // ---- бульвар, широкая дорога, трамвай ----
  for(const [a,b] of SEGS){ for(let z=a+1.8;z<b-1;z+=3.6){ addF('boulevard',tree(-5,z+(R()-.5)*0.6,0.85+R()*0.3,R),{on:true,mode:'pop'}); addF('boulevard',tree(5,z+(R()-.5)*0.6,0.85+R()*0.3,R),{on:true,mode:'pop'}); } }
  for(const [a,b] of [[-90,-4],[0,19.5]]){ for(const side of [-1,1]){ const g=new THREE.Group(); const p=rect(side<0?-7.05:3,0,side<0?-3:7.05,b-a,ROAD,0.13); g.add(p); for(let z=1;z<b-a-1;z+=4) g.add(rect(side*5.05-0.07,z,side*5.05+0.07,z+2,MARK,0.14)); g.position.set(0,0,a); addF('wideRoad',g,{mode:'sz'}); } }
  { const g=new THREE.Group(); g.add(rect(-1.35,0,-0.2,170,'#575b61',0.045), rect(0.2,0,1.35,170,'#575b61',0.045)); for(const x of [-1.05,-0.5,0.5,1.05]) g.add(rect(x-0.05,0,x+0.05,170,'#a7abb0',0.05)); g.position.set(0,0,-90); addF('tram',g,{mode:'sz'}); }
  for(const z of [-30,-15,10]){ for(const side of [-1,1]){ const g=group(box(0.9,0.16,6,'#d7d1c3'),box(0.08,1.5,0.08,'#3a4048',0,0.16,-1.1),box(0.08,1.5,0.08,'#3a4048',0,0.16,1.1),box(0.95,0.08,2.6,'#3a4048',0,1.62,0)); g.position.set(side*1.85,0,z+side*2); addF('tram',g,{mode:'pop'}); } }
  for(const [x,z,dir] of [[-0.75,-60,1],[0.75,10,-1],[-0.75,40,1]]){ const g=new THREE.Group(); for(let k=0;k<3;k++){ const zz=(k-1)*2.75; g.add(box(1.0,1.05,2.6,'#d9473a',0,0.1,zz),box(1.03,0.36,2.4,'#2e3a44',0,0.55,zz),box(1.04,0.18,2.62,'#f4f1ea',0,0.98,zz),box(0.6,0.12,1.6,'#8b8f96',0,1.15,zz)); } g.position.set(x,0.05,z); g.userData.dir=dir; trams.push(g); addF('tram',g,{mode:'pop'}); }

  // ---- берег ----
  scene.add(building({w:13,d:4,floors:9,x:-38,z:30.6,wall:'#dcd8cf',win:'#7a8896',roof:'#9a958e',lit:0.14}));
  scene.add(building({w:13,d:4,floors:9,x:-21,z:30.6,wall:'#e1d9cb',win:'#7a8896',roof:'#9a958e',lit:0.14}));
  for(const [x,z] of [[-46.5,28],[-29.5,28],[-29.5,33.5],[-12,28.5],[-8,33],[-45,34]]) scene.add(tree(x,z,0.95+R()*0.35,R));
  { const g=group(rect(4.6,26.6,48,35.2,'#cdbf9f',0.055)); for(let i=0;i<16;i++) g.add(bush(6+R()*41,27.5+R()*7,pick(['#8f9a5a','#a0a463','#7f8f52'],R))); for(let i=0;i<9;i++){ const j=box(0.6+R(),0.3+R()*0.4,0.5+R()*0.6,pick(['#6b6259','#8a7f71','#5a5f66'],R),6+R()*41,0.05,27.5+R()*7); j.rotation.y=R()*3; g.add(j); } g.add(box(14,1,0.1,'#8d939a',30,0.05,26.8)); addF('wasteland',recenter(g),{on:true,mode:'pop'}); }
  { const g=new THREE.Group(); g.add(building({w:17,d:7,floors:3,fh:1.1,wall:'#e3e4e9',win:'#8fb3c9',roof:'#a2a5ab',colW:1.4,lit:0.3}), box(17.2,0.65,7.2,'#e0433a',0,3.0,0));
    const cv=document.createElement('canvas'); cv.width=256; cv.height=64; const c=cv.getContext('2d'); c.fillStyle='#e0433a'; c.fillRect(0,0,256,64); c.fillStyle='#fff'; c.font='800 38px Gilroy, Arial, sans-serif'; c.textAlign='center'; c.textBaseline='middle'; c.fillText('ТЦ «БЕРЕГ»',128,34);
    const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; const sgn=new THREE.Mesh(new THREE.PlaneGeometry(6,1.5),new THREE.MeshBasicMaterial({map:t})); sgn.position.set(0,2.4,3.62); g.add(sgn);
    g.position.set(38.5,0,30.8); addF('mall',g,{dust:true});
    const pk=group(rect(4.8,26.8,29.5,35,'#6e737a',0.07)); for(let x=6;x<29;x+=1.9){ for(const z of [28,31,34]) if(R()<0.85) pk.add(parkedCar(x,z,Math.PI/2,R)); }
    addF('mall',recenter(pk),{mode:'pop'}); }
  { const g=group(rect(4.6,26.6,48,35.3,'#a8d07c',0.07)); for(let i=0;i<22;i++){ const x=6+i*1.95, z=30.9+Math.sin(i*0.55)*2.3, p=rect(-1.25,-0.6,1.25,0.6,'#eadfca',0.085); p.position.set(x,0,z); p.rotation.y=-Math.atan(Math.cos(i*0.55)*2.3*0.55/1.95); g.add(p); }
    g.add(box(3.4,0.3,7,'#a77d58',27.5,0.05,39.2)); g.add(box(3.4,0.6,0.12,'#7b5a3e',27.5,0.3,42.7));
    addF('park',recenter(g),{mode:'pop'});
    for(let i=0;i<24;i++){ const x=6+R()*41, zc=30.9+Math.sin((x-6)/1.95*0.55)*2.3; let z=27.4+R()*7.4; if(Math.abs(z-zc)<1.4) z=zc+(z<zc?-1.8:1.8); addF('park',tree(x,z,0.85+R()*0.45,R),{mode:'pop'}); }
    for(const [x,z] of [[12,28.4],[22,33.6],[33,28.2],[42,33.4]]) addF('park',box(1.6,0.45,0.5,'#8a6a4f',x,0.07,z),{mode:'pop'}); }
  for(const [x,z] of [[16.5,33.8],[36.5,27.6]]){ const g=group(building({w:3.6,d:2.4,floors:1,fh:1.4,wall:'#f6efe2',win:'#8fc1d1',roof:'#c86b4a',colW:0.9,lit:0.4,details:false})); for(const dx of [-2.6,2.6]){ const u=new THREE.Mesh(new THREE.ConeGeometry(1.1,0.5,8),mat('#f2f0ea')); u.position.set(dx,1.7,0.3); u.castShadow=true; g.add(u, box(0.06,1.5,0.06,'#666',dx,0,0.3)); } g.position.set(x,0.07,z); addF('pavilions',g,{mode:'pop'}); }
}

function buildProtest(){
  const n=64, g=new THREE.Group(); g.position.set(34.5,0.06,12.6);
  const R=rng(9), ppl=[];
  for(let i=0;i<n;i++){ let x,z; do{ x=(R()*2-1)*6.2; z=(R()*2-1)*1.55; }while((x*x)/38+(z*z)/2.4>1); ppl.push({x,z,ph:R()*6,sign:R()<0.45}); }
  const bodies=new THREE.InstancedMesh(pBodyGeo,new THREE.MeshLambertMaterial({color:'#fff'}),n);
  const heads=new THREE.InstancedMesh(pHeadGeo,mat('#eecbaa'),n);
  const ns=ppl.filter(p=>p.sign).length;
  const bg=new THREE.BoxGeometry(0.85,0.5,0.05); bg.translate(0,1.55,0); const pg=new THREE.BoxGeometry(0.05,0.75,0.05); pg.translate(0,1.05,0);
  const boards=new THREE.InstancedMesh(bg,new THREE.MeshLambertMaterial({color:'#fff'}),ns), poles=new THREE.InstancedMesh(pg,mat('#6b5a48'),ns);
  ppl.forEach((p,i)=>bodies.setColorAt(i,new THREE.Color(pick(PCOL,R))));
  let j=0; ppl.forEach(p=>{ if(p.sign){ boards.setColorAt(j,new THREE.Color(R()<0.35?'#e8473b':'#ffffff')); p.j=j++; } });
  [bodies,heads,boards,poles].forEach(m=>{ m.castShadow=true; m.frustumCulled=false; g.add(m); });
  const d=new THREE.Object3D();
  function update(T){ for(let i=0;i<n;i++){ const p=ppl[i]; d.position.set(p.x,Math.abs(Math.sin(T*3.4+p.ph))*0.14,p.z); d.updateMatrix(); bodies.setMatrixAt(i,d.matrix); heads.setMatrixAt(i,d.matrix); if(p.sign){ d.position.y+=Math.sin(T*2+p.ph)*0.05; d.updateMatrix(); boards.setMatrixAt(p.j,d.matrix); poles.setMatrixAt(p.j,d.matrix);} }
    for(const m of [bodies,heads,boards,poles]) m.instanceMatrix.needsUpdate=true; }
  update(0); return {group:g, update};
}

/* ---------- движение: машины, трамваи, пешеходы ---------- */
const LANES=[]; const SLOTS=36;
const tramOn=()=>featOn('tram'), wideOn=()=>featOn('wideRoad');
function lane(axis,c,dir,a,b,y,when){ LANES.push({axis,c,dir,a,b,y,when,phase:Math.random()*30}); }
lane('z',-2.25,1,-90,82,0.03,()=>true); lane('z',-0.75,1,-90,82,0.03,()=>!tramOn());
lane('z',0.75,-1,-90,82,0.03,()=>!tramOn()); lane('z',2.25,-1,-90,82,0.03,()=>true);
lane('z',-4.1,1,-90,19.5,0.13,wideOn); lane('z',-5.95,1,-90,19.5,0.13,wideOn);
lane('z',4.1,-1,-90,19.5,0.13,wideOn); lane('z',5.95,-1,-90,19.5,0.13,wideOn);
lane('x',-3,1,-90,90,0.08,()=>true); lane('x',-1,-1,-90,90,0.08,()=>true);
lane('x',22,1,-90,90,0.08,()=>true); lane('x',24,-1,-90,90,0.08,()=>true);
const carBodies=new THREE.InstancedMesh(carBodyGeo,new THREE.MeshLambertMaterial({color:'#fff'}),LANES.length*SLOTS);
const carCabs=new THREE.InstancedMesh(carCabGeo,mat('#2b333c'),LANES.length*SLOTS);
{ const r=rng(5); for(let i=0;i<LANES.length*SLOTS;i++) carBodies.setColorAt(i,new THREE.Color(pick(CARCOL,r))); }
[carBodies,carCabs].forEach(m=>{ m.castShadow=true; m.frustumCulled=false; scene.add(m); });
const dummy=new THREE.Object3D(), ZERO=new THREE.Matrix4().makeScale(0,0,0);
let VS={...START}, curT=START.transport, curLive=(START.green+START.trust)/2, curG=START.green;
function updateCars(dt){
  curT+=(VS.transport-curT)*Math.min(1,dt*1.2);
  const q=curT/100, spacing=5.6+q*12, speed=1.3+q*8.2;
  LANES.forEach((L,li)=>{
    const len=L.b-L.a, n=L.when()?Math.min(SLOTS,Math.floor(len/spacing)):0;
    L.phase=(L.phase+speed*dt)%len;
    for(let i=0;i<SLOTS;i++){ const slot=li*SLOTS+i;
      if(i>=n){ carBodies.setMatrixAt(slot,ZERO); carCabs.setMatrixAt(slot,ZERO); continue; }
      const s=(L.phase+i*len/n+((i*7.3)%1.4))%len, p=L.dir>0?L.a+s:L.b-s;
      if(L.axis==='z'){ dummy.position.set(L.c,L.y,p); dummy.rotation.set(0,L.dir>0?-Math.PI/2:Math.PI/2,0); }
      else { dummy.position.set(p,L.y,L.c); dummy.rotation.set(0,L.dir>0?0:Math.PI,0); }
      dummy.updateMatrix(); carBodies.setMatrixAt(slot,dummy.matrix); carCabs.setMatrixAt(slot,dummy.matrix);
    }
  });
  carBodies.instanceMatrix.needsUpdate=carCabs.instanceMatrix.needsUpdate=true;
}
function updateTrams(dt){ for(const t of trams){ if(!t.visible) continue; t.position.z+=t.userData.dir*6.5*dt; if(t.position.z>82) t.position.z=-90; if(t.position.z<-90) t.position.z=82; } }

const PED=[{axis:'z',c:-7.8,a:-60,b:19.5},{axis:'z',c:7.8,a:-60,b:19.5},{axis:'x',c:-4.75,a:-60,b:60},{axis:'x',c:0.75,a:-60,b:60},{axis:'x',c:25.65,a:-48,b:48},{axis:'x',c:20.25,a:-48,b:48}];
const WSL=84, walkers=[];
{ const r=rng(77); for(let i=0;i<WSL;i++){ const P=PED[i%PED.length]; walkers.push({P,s:r()*(P.b-P.a),dir:r()<.5?1:-1,v:0.6+r()*0.7,ph:r()*6}); } }
const wBodies=new THREE.InstancedMesh(pBodyGeo,new THREE.MeshLambertMaterial({color:'#fff'}),WSL), wHeads=new THREE.InstancedMesh(pHeadGeo,mat('#eecbaa'),WSL);
{ const r=rng(3); for(let i=0;i<WSL;i++) wBodies.setColorAt(i,new THREE.Color(pick(PCOL,r))); }
[wBodies,wHeads].forEach(m=>{ m.castShadow=true; m.frustumCulled=false; scene.add(m); });
function updateWalkers(dt,T){
  curLive+=(((VS.green+VS.trust)/2)-curLive)*Math.min(1,dt);
  const n=Math.round(8+curLive*0.55), park=featOn('park');
  for(let i=0;i<WSL;i++){ const w=walkers[i];
    if(i>=WSL-14){ if(!park){ wBodies.setMatrixAt(i,ZERO); wHeads.setMatrixAt(i,ZERO); continue; }
      const a=w.ph+T*0.03*w.v*w.dir; dummy.position.set(27+Math.cos(a)*19,0.08+Math.abs(Math.sin(T*7*w.v+w.ph))*0.05,30.9+Math.sin(a)*2.9); }
    else { if(i>=n){ wBodies.setMatrixAt(i,ZERO); wHeads.setMatrixAt(i,ZERO); continue; }
      const len=w.P.b-w.P.a; w.s=(w.s+w.dir*w.v*dt+len)%len; const p=w.P.a+w.s, y=0.12+Math.abs(Math.sin(T*7*w.v+w.ph))*0.05;
      if(w.P.axis==='z') dummy.position.set(w.P.c+(i%3-1)*0.25,y,p); else dummy.position.set(p,y,w.P.c+(i%3-1)*0.25); }
    dummy.rotation.set(0,0,0); dummy.updateMatrix(); wBodies.setMatrixAt(i,dummy.matrix); wHeads.setMatrixAt(i,dummy.matrix);
  }
  wBodies.instanceMatrix.needsUpdate=wHeads.instanceMatrix.needsUpdate=true;
}
let mediaT=0;
function updateMedia(dt,T){
  const l=FEAT.get('mediaFacade'); if(!l||!l[0].obj.visible) return; mediaT+=dt; if(mediaT<0.09) return; mediaT=0;
  const g=mediaCtx; const grd=g.createLinearGradient(0,0,256,0); const h=(T*60)%360;
  grd.addColorStop(0,`hsl(${h},90%,55%)`); grd.addColorStop(0.5,`hsl(${(h+80)%360},95%,55%)`); grd.addColorStop(1,`hsl(${(h+160)%360},90%,55%)`);
  g.fillStyle=grd; g.fillRect(0,0,256,64); g.fillStyle='#fff'; g.font='800 30px Gilroy, Arial, sans-serif'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(['РАСПРОДАЖА','КРЕДИТ 0%','ЖК «ПРЕМИУМ»'][Math.floor(T/2.5)%3],128+Math.sin(T*2)*10,34); mediaTex.needsUpdate=true;
}
const tmpC=new THREE.Color();
function updateAtmos(dt){
  curG+=(VS.green-curG)*Math.min(1,dt*0.8); const g=clamp(curG/100,0,1), k=Math.pow(g,0.8);
  tmpC.copy(SMOG).lerp(SKY,k); scene.background.copy(tmpC); scene.fog.color.copy(tmpC);
  const cd=camera.position.distanceTo(controls.target); scene.fog.near=cd*(0.5+0.45*k); scene.fog.far=cd*(1.9+1.6*k)+60*k; hemi.intensity=1.5+0.3*k;
}


/* ---------- камера ---------- */
const VIEWS = { overview:{t:[3,0,-6],d:150}, yard:{t:[29,0,-27],d:74}, industrial:{t:[-29,0,-27],d:82}, prospect:{t:[0,0,-16],d:100},
  plaza:{t:[23,0,10],d:66}, center:{t:[0,0,4],d:100}, five:{t:[29,0,-27],d:92}, uprava:{t:[34,0,11],d:56}, river:{t:[25,0,30],d:74} };
const VIEW_DIR = new THREE.Vector3(0.6,0.66,0.46).normalize();
const docEl = document.documentElement;
const hudEl = $('#hud'), panelEl = $('#panel'), finalEl = $('#final'), grabEl = $('#grab');
const layoutOf = () => docEl.getAttribute('data-layout') || 'wide';
let tween = null, curView = 'overview';
let fullFrame = false;
function free(){
  const w = innerWidth, h = innerHeight;
  if (fullFrame) return {cx:w/2, cy:h/2, fw:w, fh:h};
  const p = panelEl.getBoundingClientRect();
  const hb = hudEl.classList.contains('hidden') ? null : hudEl.getBoundingClientRect();
  if (layoutOf() === 'tall'){ const top = hb ? hb.bottom : 0, bot = Math.min(h, p.top); return {cx:w/2, cy:(top+bot)/2, fw:w, fh:Math.max(120, bot-top)}; }
  const left = hb ? hb.right : 0, right = Math.min(w, p.left);
  return {cx:(left+right)/2, cy:h/2, fw:Math.max(200, right-left), fh:h};
}
function focus(name, dur=1.7){
  curView = name in VIEWS ? name : 'overview';
  const v = VIEWS[curView], f = free(), w = innerWidth, h = innerHeight;
  const sc = clamp(Math.max(h/f.fh*0.78, (w/h<1.2 ? (w/f.fw)*0.95 : (w/f.fw)*0.6)), 1, 1.7) * (w/h<0.85 ? 1.25 : 1);
  const t = new THREE.Vector3(...v.t), pos = t.clone().add(VIEW_DIR.clone().multiplyScalar(v.d*sc));
  tween = {p0:camera.position.clone(), t0:controls.target.clone(), p1:pos, t1:t, k:0, dur};
}
controls.addEventListener('start', () => { tween = null; });
let offX = 0, offY = 0;
const toolsEl = $('#tools'); let toolsPos = '';
let lastFree = null;
function updateOffset(k=0.12){ const f = free(), w = innerWidth, h = innerHeight; lastFree = f; offX += ((w/2-f.cx)-offX)*k; offY += ((h/2-f.cy)-offY)*k; camera.setViewOffset(w,h,offX,offY,w,h);
  /* кнопки «Подписи» и «Обзор» — в нижнем левом углу свободной части экрана */
  const L = layoutOf(), pad = L === 'wide' ? 16 : 10;
  const x = Math.round(L === 'tall' ? pad : Math.max(pad, f.cx - f.fw/2 + pad)), y = Math.round(f.cy + f.fh/2 - toolsEl.offsetHeight - pad);
  const pos = x + ',' + y; if (pos !== toolsPos){ toolsPos = pos; toolsEl.style.transform = `translate(${x}px,${y}px)`; } }

/* ---------- подписи ---------- */
const LABELS = [['Пятиэтажки и двор',29,8,-27],['Промзона',-30,8,-28],['Проспект и бульвар',0,4,-38],['Школа',-37,4.5,8.5],['Поликлиника',-19,5,9],['Управа',35,6.5,6],['Площадь',19,2.5,11],['Пустырь у реки',27,3,30.6],['Река',-20,1,50]];
const lblEls = LABELS.map(l => { const d = document.createElement('div'); d.className = 'lbl'; d.textContent = l[0]; $('#labels').appendChild(d); return d; });
let labelsOn = false; const pv = new THREE.Vector3();
function updateLabels(){ if (!labelsOn) return; LABELS.forEach((l,i) => { pv.set(l[1],l[2],l[3]).project(camera); const el = lblEls[i];
  if (pv.z > 1){ el.style.opacity = 0; return; }
  const x = (pv.x*.5+.5)*innerWidth, y = (-pv.y*.5+.5)*innerHeight, f = lastFree;
  /* подпись видна, только если точка в свободной части экрана — не под шапкой и не под карточкой */
  const hw = el._hw || (el._hw = el.offsetWidth/2 || 40);
  const inside = !f || (x - hw > f.cx - f.fw/2 + 6 && x + hw < f.cx + f.fw/2 - 6 && y > f.cy - f.fh/2 + 30 && y < f.cy + f.fh/2 - 4);
  el.style.opacity = inside ? 1 : 0; el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; }); }
function setLabels(on){ labelsOn = on; $('#labels').classList.toggle('off', !on); const b = $('#btnLabels'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }

/* ================= ИНТЕРФЕЙС ================= */
const inner = $('#inner');
const sgn = v => (v>0 ? '+' : '−') + Math.abs(v);
const colOf = v => v>=60 ? '#08803D' : v>=35 ? '#C9A33B' : '#8B1D3F';
const NAME = Object.fromEntries(STAT_DEF.map(d => [d.k, d.l]));
const IND = [
  ['Зелень и воздух','деревья, дворы, парки и чистый воздух'],
  ['Транспорт','как быстро добраться: пробки, трамвай, автобусы'],
  ['Школы и поликлиники','хватает ли мест в школах и приёма у врачей'],
  ['Доверие жителей','верят ли люди, что их слышат'],
  ['Бюджет района','деньги на решения: хорошие решения часто стоят денег, плохие приносят их сразу'],
];
const IND_HTML = `<ul class="ind">${IND.map(([a,b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>`;
const SCALE_HINT = 'Полоса зелёная от 60 баллов, жёлтая — от 35 до 59, бордовая — ниже 35.';
$('#stats').innerHTML = STAT_DEF.map(d => `<div class="stat" data-k="${d.k}"><div class="stat-top"><span class="nm">${d.l}</span><span class="dv"><i class="d"></i><b>0</b></span></div><div class="trk"><i></i></div></div>`).join('');
$('#legend').innerHTML = IND_HTML + `<p class="hint">${SCALE_HINT}</p>`;
const shown = {};
function countTo(el, key, v, suffix=''){ const from = shown[key] ?? v; shown[key] = v; const t0 = performance.now();
  (function step(now){ const k = Math.min(1, (now-t0)/800); el.textContent = Math.round(from+(v-from)*easeIO(k)) + suffix; if (k<1) requestAnimationFrame(step); })(t0); }
function showDl(el, v, cls){ el.className = 'd ' + cls; el.textContent = sgn(v); void el.offsetWidth; el.classList.add('show'); }
/* после вспышки изменение исчезает и не занимает место рядом с названием */
document.querySelectorAll('.d').forEach(el => el.addEventListener('animationend', () => { el.className = 'd'; el.textContent = ''; }));
function setHUD(stats, fx){
  for (const d of STAT_DEF){ const el = $(`.stat[data-k="${d.k}"]`), v = stats[d.k]; countTo(el.querySelector('b'), d.k, v); const bar = el.querySelector('.trk i'); bar.style.width = v + '%'; bar.style.backgroundColor = colOf(v);
    if (fx && fx[d.k]) showDl(el.querySelector('.d'), fx[d.k], fx[d.k]>0 ? 'up' : 'down'); }
  countTo($('#budget'), 'budget', stats.budget, ' млн ₽');
  if (fx && fx.budget) showDl($('#budgetDl'), fx.budget, 'money');
  VS = {...stats};
}
function fxChips(fx){ const order = ['green','transport','social','trust','budget'];
  return '<div class="chips">' + order.filter(k => fx[k]).map(k => { const v = fx[k]; return k==='budget' ? `<span class="chip money">Бюджет ${sgn(v)} млн ₽</span>` : `<span class="chip ${v>0?'up':'down'}">${NAME[k]} ${sgn(v)}</span>`; }).join('') + '</div>'; }

/* полоса шапки: решение без жителей — графит, вместе с жителями — зелёный с логотипом (как в ролике) */
const INK = '#202123', GREEN = '#08803D';
let themeNow = '', modeNow = 'neutral';
const themeMeta = document.querySelector('meta[name="theme-color"]');
function setTheme(c){
  if (c === themeNow) return; themeNow = c;
  if (themeMeta) themeMeta.setAttribute('content', c);
  try { if (window.parent !== window) window.parent.postMessage({yd:'theme', color:c}, '*'); } catch (e) {}
}
function setMode(m, txt){
  modeNow = m; hudEl.setAttribute('data-m', m);
  if (m === 'good') $('#hbarGt').textContent = txt || 'Вместе с жителями';
  else $('#hbarN').textContent = txt || 'Наш район';
  hudEl.querySelector('.hbar').setAttribute('aria-label', m === 'good' ? 'Яблоко: ' + (txt || 'Вместе с жителями') : (txt || 'Наш район'));
  if (finalEl.hidden) setTheme(m === 'good' ? GREEN : INK);
}

let curTitle = '';
function panel(html, {dark=false}={}){
  inner.innerHTML = `<div class="fadein">${html}</div>`; inner.scrollTop = 0;
  panelEl.classList.toggle('dark-head', dark); panelEl.classList.toggle('intro', dark);
  const h = inner.querySelector('h1,h2'); curTitle = h ? h.textContent : '';
  $('#peek').textContent = curTitle;
  setCollapsed(false, false);
}
function setCollapsed(on, refocus=true){
  if (panelEl.classList.contains('collapsed') === on) return;
  panelEl.classList.toggle('collapsed', on);
  grabEl.setAttribute('aria-expanded', on ? 'false' : 'true');
  grabEl.setAttribute('aria-label', on ? 'Развернуть карточку' : 'Свернуть карточку, чтобы посмотреть на район');
  if (refocus) focus(curView, 0.9);
}
grabEl.addEventListener('click', () => setCollapsed(!panelEl.classList.contains('collapsed')));
function flash(year){ const f = $('#flash'), fr = free(); f.querySelector('.fy').textContent = year; f.style.left = fr.cx + 'px'; f.style.top = (fr.cy - fr.fh*0.12) + 'px'; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function setYear(y, turnHtml){ $('#year').textContent = y; $('#turn').innerHTML = turnHtml; }

let G = null, tutStep = 0;
function renderIntro(){
  setMode('neutral', 'Наш район');
  panel(`<div class="phead"><img src="assets/yabloko-logo.png" alt="Яблоко" width="95" height="26"><span>Игра</span></div>
  <h1>Наш район</h1>
  <p class="lead">Семь лет, семь решений — и район, который меняется у вас на глазах.</p>
  <p>Вы решаете, каким будет обычный район большого города: пятиэтажки с зелёными дворами, проспект с бульваром, школа, поликлиника, промзона и пустырь у реки. Город отреагирует сразу, а некоторые последствия придут через пару лет.</p>
  <button class="btn primary" type="button" data-act="tut">Начать</button>
  <button class="link" type="button" data-act="skip">Пропустить обучение</button>`, {dark:true});
}
const TUT = [
  {t:'Это ваш район', html:() => `<p>${COARSE ? 'Крутите город пальцем, приближайте двумя.' : 'Крутите город мышью, колесо — приближение, правая кнопка — сдвиг.'} Подписи показывают, где что: пятиэтажки, промзона, школа и поликлиника, площадь с управой, пустырь у реки.</p>`, view:'overview', labels:true},
  {t:'Жизнь в районе', html:() => `<p>${layoutOf()==='tall' ? 'Сверху' : 'Слева'} — четыре показателя в баллах от 0 до 100 и бюджет района:</p>${IND_HTML}<p class="hint">${SCALE_HINT}</p>`, view:'overview', hud:true},
  {t:'Последствия приходят не сразу', html:() => `<p>Некоторые решения выгодны сегодня, а через пару лет приходят новости. Следите за городом: машины, воздух, люди на улицах — всё реагирует на ваши решения.</p>`, view:'center'},
];
function renderTut(){
  const s = TUT[tutStep]; hudEl.classList.remove('hidden'); toolsEl.classList.remove('hidden'); setHUD(START); setYear(2027, 'Обучение');
  controls.autoRotate = false; setLabels(!!s.labels); setMode('neutral', 'Наш район · как играть');
  panel(`<div class="eyebrow"><span class="kick k">Как играть</span><span class="when">${tutStep+1} из ${TUT.length}</span></div><h2>${s.t}</h2>${s.html()}
   <div class="dots" aria-hidden="true">${TUT.map((_,i) => `<i class="${i===tutStep?'on':''}"></i>`).join('')}</div>
   <button class="btn primary" type="button" data-act="tnext">${tutStep<TUT.length-1 ? 'Дальше' : 'Начать — 2027 год'}</button>`);
  focus(s.view);
  if (s.hud){ hudEl.classList.remove('pulse'); void hudEl.offsetWidth; hudEl.classList.add('pulse'); }
}
function startGame(){
  closeFinal(false);
  controls.autoRotate = false; setLabels(false); hudEl.classList.remove('hidden'); toolsEl.classList.remove('hidden');
  goToActs([], false);
  G = {s:newState(), i:0, acts:[], picks:[], queue:[]};
  finalData = null; setHUD(G.s.stats); nextYear();
}
const turnTxt = i => `<span class="tl">Решение </span>${i+1} из ${TURNS.length}`;
function nextYear(){
  if (G.i >= TURNS.length) return finish();
  const year = TURNS[G.i].year; setYear(year, turnTxt(G.i));
  G.queue = takeNews(G.s, year); showNext(); flash(year);
}
function showNext(){
  if (G.queue.length){ const n = NEWS[G.queue.shift()]; applyFx(G.s, n.fx); applyActs(n.act); G.acts.push(...n.act); setHUD(G.s.stats, n.fx);
    setMode(n.good ? 'good' : 'bad', n.good ? 'Хорошие новости' : 'Последствия');
    panel(`<div class="eyebrow"><span class="kick ${n.good?'':'r'}">${n.good ? 'Хорошие новости' : 'Последствия'}</span><span class="when">${TURNS[G.i].year}</span></div>
      <h2>${n.title}</h2><p>${n.text}</p>${fxChips(n.fx)}${n.why ? `<div class="why"><h4>Почему так</h4><p>${n.why}</p></div>` : ''}
      <button class="btn primary" type="button" data-act="newsok">Дальше</button>`);
    focus(n.view); return; }
  const t = turnAt(G.i, G.s); G.cur = t;
  if (t.pre){ applyActs(t.pre); G.acts.push(...t.pre); }
  setMode('neutral', 'Наш район · решение ' + (G.i+1));
  panel(`<div class="eyebrow"><span class="kick">${t.tag}</span><span class="when">${t.year}</span></div><h2>${t.title}</h2><p>${t.text}</p>
    <div class="opts">${t.options.map((o,i) => { const b = o.fx.budget || 0, ok = affordable(G.s, o);
      const m = !ok ? `Не хватает бюджета: нужно ${-b} млн ₽` : b>0 ? `Доход: +${b} млн ₽` : b<0 ? `Стоимость: ${-b} млн ₽` : 'Без затрат';
      return `<button class="opt" type="button" data-act="choose" data-i="${i}" ${ok?'':'disabled'}><span class="n">${i+1}</span><span class="tx"><span class="l">${o.label}</span><span class="m">${m}</span></span></button>`; }).join('')}</div>
    <p class="hint">Деньги видны сразу. Остальные последствия — только после решения.</p>`);
  focus(t.view);
}
function choose(i){
  const t = G.cur, o = t.options[i]; if (!o || !affordable(G.s, o)) return;
  applyFx(G.s, o.fx); applyActs(o.act); G.acts.push(...o.act); (o.later || []).forEach(l => G.s.pending.push(l));
  G.picks.push({year:t.year, title:t.title, short:o.short, kind:o.kind});
  setHUD(G.s.stats, o.fx);
  const good = o.kind === 'good';
  setMode(good ? 'good' : 'bad', good ? 'Вместе с жителями' : 'Быстро и «выгодно»');
  const last = G.i === TURNS.length-1;
  panel(`<div class="eyebrow"><span class="when">${t.tag} · ${t.year}</span></div><h2>${t.title}</h2>
    <div class="chosen"><span class="kick ${good?'':'r'}">${good ? 'Вместе с жителями' : 'Быстро и «выгодно»'}</span><span>Ваше решение: <b>${o.short}</b></span></div><p>${o.result}</p>${fxChips(o.fx)}
    ${o.why ? `<div class="why"><h4>Почему так</h4><p>${o.why}</p></div>` : ''}
    <button class="btn primary" type="button" data-act="next">${last ? 'Подвести итоги →' : 'Следующий год →'}</button>`);
  if (o.view) focus(o.view);
}
let finalData = null;
const CAPS = {
  mine:'Ваш район после семи решений. Переключайте, чтобы сравнить с другими сценариями.',
  inertia:'Так выглядел бы район, если всегда выбирать быстрое и «выгодное»: согласовывать, сносить, расширять — не спрашивая жителей.',
  ideal:'Так выглядел бы район, если решать вместе с жителями — даже когда это дороже.'
};
const MODE_OF = { mine:['neutral','Ваш район в 2034 году'], inertia:['bad','Без жителей'], ideal:['good','С жителями'] };
function finish(){
  for (const id of takeNews(G.s, 2034)){ const n = NEWS[id]; applyFx(G.s, n.fx); applyActs(n.act); G.acts.push(...n.act); }
  setYear(2034, 'Итоги'); setHUD(G.s.stats); setMode('neutral', 'Ваш район в 2034 году');
  const v = verdictOf(G.s.stats), st = G.s.stats;
  finalData = { mine:{stats:{...st}, acts:[...G.acts]}, inertia:simulate(byKind(['bad'])), ideal:simulate(byKind(['good','bad'])) };
  const note = st.budget>=60 && v.avg<40 ? ' Деньги в казне есть — а жить всё труднее.' : st.budget<=10 ? ' Казна почти пуста: хорошие решения стоят денег, поэтому так важно, чтобы бюджет тратили прозрачно.' : '';
  panel(`<div class="eyebrow"><span class="kick k">Итоги</span><span class="when">2034 · прошло семь лет</span></div>
    <h2 class="verdict ${v.c}">${v.t}</h2><p>${v.d}${note}</p>
    <div class="seg" id="seg" role="group" aria-label="Сравнить сценарии"><button type="button" class="on" data-act="variant" data-v="mine" aria-pressed="true">Ваш район</button><button type="button" data-act="variant" data-v="inertia" aria-pressed="false">Без жителей</button><button type="button" data-act="variant" data-v="ideal" aria-pressed="false">С жителями</button></div>
    <p class="seg-cap" id="segcap">${CAPS.mine}</p>
    <button class="btn primary" type="button" data-act="final">Как изменить свой район →</button>
    <h3>Ваши решения</h3>
    <ul class="picks">${G.picks.map(p => `<li><span class="y">${p.year}</span><span class="dt ${p.kind==='good'?'g':'r'}"></span><span class="t"><b>${p.title}:</b> ${p.short}</span></li>`).join('')}</ul>
    <div class="legend"><span><i class="dt g"></i>вместе с жителями</span><span><i class="dt r"></i>быстро и «выгодно»</span></div>
    <h3>Что работает в реальных городах</h3>
    <ol class="princ">${PRINCIPLES.map(p => `<li>${p}</li>`).join('')}</ol>
    <div class="note">Это игра-модель, а не схема полномочий. В Москве такие решения делят между собой город, управа и совет депутатов. Что решает именно совет — в интерактиве <a href="http://yabloko-interactive.ru/deputat" target="_blank" rel="noopener">«Что может муниципальный депутат?»</a></div>
    <div class="row2"><button class="btn sec" type="button" data-act="restart">Сыграть ещё раз</button><button class="btn sec" type="button" data-act="share" data-label="Поделиться">Поделиться</button></div>`);
  focus('overview', 2.2); flash(2034);
}
function variant(v){ const d = finalData && finalData[v]; if (!d) return; goToActs(d.acts, false); setHUD(d.stats); focus('overview', 1.6);
  document.querySelectorAll('#seg button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  $('#segcap').textContent = CAPS[v]; setMode(MODE_OF[v][0], MODE_OF[v][1]); }

/* ---------- финал: зелёная концовка ---------- */
let paused = false;
function openFinal(){
  finalEl.hidden = false; finalEl.scrollTop = 0; paused = true; setTheme(GREEN);
  requestAnimationFrame(() => { finalEl.classList.add('in'); const h = $('#fTitle'); try { h.focus({preventScroll:true}); } catch (e) {} });
  try { if (window.parent !== window) window.parent.postMessage({yd:'screen', name:'final'}, '*'); } catch (e) {}
}
function closeFinal(refocus=true){
  if (finalEl.hidden) return;
  finalEl.classList.remove('in'); finalEl.hidden = true; paused = false;
  setTheme(modeNow === 'good' ? GREEN : INK);
  if (refocus) focus(curView, 0.01);
}

/* ---------- поделиться ---------- */
const SHARE_URL = (() => { try { const q = new URLSearchParams(location.search).get('share'); if (q && /^https?:\/\//.test(q)) return q; } catch (e) {} return location.origin + location.pathname; })();
function legacyCopy(t){ try { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'; document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok; } catch (e) { return false; } }
function copyText(t){ return new Promise(res => { try { if (navigator.clipboard && window.isSecureContext){ navigator.clipboard.writeText(t).then(() => res(true), () => res(legacyCopy(t))); return; } } catch (e) {} res(legacyCopy(t)); }); }
async function share(btn){
  const st = G ? G.s.stats : START, v = verdictOf(st);
  const text = G && finalData
    ? `Мой район в 2034 году — «${v.t}»: зелень и воздух ${st.green}, транспорт ${st.transport}, школы и поликлиники ${st.social}, доверие жителей ${st.trust}. Сыграйте в «Наш район» — игру Московского Яблока.`
    : 'Сыграйте в «Наш район» — игру Московского Яблока о том, как решают за город.';
  if (navigator.share && COARSE){
    try { await navigator.share({title:'Наш район', text, url:SHARE_URL}); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const ok = await copyText(text + ' ' + SHARE_URL);
  const label = btn.dataset.label || btn.textContent;
  btn.textContent = ok ? 'Ссылка скопирована' : 'Не получилось скопировать';
  setTimeout(() => { btn.textContent = label; }, 2200);
}

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act]'); if (!b || b.disabled) return; const a = b.dataset.act;
  if (a === 'tut'){ tutStep = 0; renderTut(); }
  else if (a === 'skip') startGame();
  else if (a === 'tnext'){ if (tutStep < TUT.length-1){ tutStep++; renderTut(); } else startGame(); }
  else if (a === 'newsok') showNext();
  else if (a === 'choose') choose(+b.dataset.i);
  else if (a === 'next'){ G.i++; nextYear(); }
  else if (a === 'variant') variant(b.dataset.v);
  else if (a === 'final') openFinal();
  else if (a === 'back') closeFinal();
  else if (a === 'restart') startGame();
  else if (a === 'share') share(b);
});
$('#btnLabels').addEventListener('click', () => setLabels(!labelsOn));
$('#btnView').addEventListener('click', () => focus('overview', 1.4));
$('#btnInfo').addEventListener('click', e => { const b = e.currentTarget, open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', open ? 'true' : 'false'); $('#legend').hidden = !open; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !finalEl.hidden) closeFinal(); });

/* ================= ЗАПУСК ================= */
let PR_MAX = Math.min(window.devicePixelRatio || 1, 2), PR = PR_MAX, lastLayout = layoutOf();
function resize(){
  if (window.__layout) window.__layout();
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w/h; camera.updateProjectionMatrix();
  docEl.style.setProperty('--hw', hudEl.offsetWidth + 'px');
  const L = layoutOf(); if (L !== lastLayout){ lastLayout = L; if (started) focus(curView, 0.6); }
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 300));
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (Math.abs(window.visualViewport.height - innerHeight) < 2) resize(); });

/* качество подстраивается под устройство: если кадры тяжёлые, снижаем разрешение */
let qAcc = 0, qN = 0, qSkip = 90;
function adapt(raw){
  if (qSkip > 0){ qSkip--; return; }
  qAcc += raw; qN++;
  if (qAcc < 2) return;
  const avg = qAcc / qN; qAcc = 0; qN = 0;
  if (avg > 1/38 && PR > 1){ PR = Math.max(1, Math.round((PR - 0.25)*4)/4); renderer.setPixelRatio(PR); resize(); qSkip = 30; }
}

/* Встроенный браузер Telegram на iPhone закрывает страницу горизонтальным свайпом в любом месте.
   Он отменяет свой жест, если под пальцем что-то сдвигается (transform, top или left элемента),
   или если страница сама шлёт ему событие cancellingTouch. Поэтому, пока палец крутит город,
   холст сдвигается на доли пикселя (на экране этого не видно) и, где есть мост Telegram, шлёт событие. */
(function(){
  const c = renderer.domElement; let flip = false;
  const tell = () => { try { const p = window.TelegramWebviewProxy; if (p && typeof p.postEvent === 'function') p.postEvent('cancellingTouch', {}); } catch (e) {} };
  const nudge = () => { flip = !flip; c.style.left = flip ? '0.1px' : '0px'; };
  c.addEventListener('touchstart', () => { nudge(); tell(); }, {passive:true});
  c.addEventListener('touchmove', () => { nudge(); tell(); }, {passive:true});
  const reset = () => { flip = false; c.style.left = '0px'; };
  c.addEventListener('touchend', reset, {passive:true});
  c.addEventListener('touchcancel', reset, {passive:true});
})();

renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  setTimeout(() => { if (renderer.getContext().isContextLost() && !$('#gone')){ const d = document.createElement('div'); d.id = 'gone'; d.innerHTML = '<p>3D-графика выключилась — так бывает, когда браузер экономит память.</p><button class="btn primary" type="button">Обновить страницу</button>'; d.querySelector('button').onclick = () => location.reload(); document.body.appendChild(d); } }, 2500);
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => { const g = $('#gone'); if (g) g.remove(); }, false);

let last = performance.now(), T = 0, started = false;
function frame(now){
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  if (paused) return;
  const dt = Math.min(0.05, raw); T += dt;
  if (tween){ tween.k = Math.min(1, tween.k + dt/tween.dur); const e = easeIO(tween.k); camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.t0, tween.t1, e); if (tween.k >= 1) tween = null; }
  controls.update();
  const tg = controls.target; const cx = clamp(tg.x,-70,70), cz = clamp(tg.z,-70,55); if (cx !== tg.x || cz !== tg.z || tg.y !== 0){ const d = new THREE.Vector3(cx-tg.x, -tg.y, cz-tg.z); tg.add(d); camera.position.add(d); }
  updateAnims(dt); updateCars(dt); updateTrams(dt); updateWalkers(dt, T); if (protest && protest.group.visible) protest.update(T);
  updatePuffs(dt); updateAtmos(dt); updateMedia(dt, T); updateOffset(); updateLabels();
  renderer.render(scene, camera);
  if (!started){ started = true; window.__started = true; setTimeout(() => $('#loading').classList.add('done'), 150); }
  else adapt(raw);
}
(async function boot(){
  try { await Promise.race([Promise.all([document.fonts.load('800 40px Gilroy'), document.fonts.load('300 16px Gilroy')]), new Promise(r => setTimeout(r, 2500))]); } catch (_) {}
  buildWorld(); resize();
  const v = VIEWS.overview; controls.target.set(...v.t); camera.position.copy(new THREE.Vector3(...v.t).add(VIEW_DIR.clone().multiplyScalar(v.d*1.15)));
  controls.autoRotate = true; renderIntro(); setHUD(START); updateOffset(1);
  requestAnimationFrame(t => { last = t; frame(t); });
  window.__dbg = { get G(){ return G; }, startGame, choose, next:() => { G.i++; nextYear(); }, newsok:showNext, variant, focus, setLabels, renderTut, openFinal, closeFinal, setCollapsed,
    setTut:i => { tutStep = i; renderTut(); }, get PR(){ return PR; }, renderer,
    preview:(k, az=0, dist=1) => { const d = k === 'ideal' ? simulate(byKind(['good','bad'])) : k === 'inertia' ? simulate(byKind(['bad'])) : {acts:[], stats:{...START}};
      fullFrame = true; goToActs(d.acts, true); setHUD(d.stats); controls.autoRotate = false; tween = null;
      ['#hud','#panel','#tools','#labels','#flash'].forEach(q => { $(q).style.display = 'none'; });
      const v = VIEWS.overview, dir = VIEW_DIR.clone().applyAxisAngle(new THREE.Vector3(0,1,0), az);
      controls.target.set(...v.t); camera.position.copy(new THREE.Vector3(...v.t).add(dir.multiplyScalar(v.d*dist))); updateOffset(1); } };
})();
