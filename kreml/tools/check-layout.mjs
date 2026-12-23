// Проверка раскладки. node resp.mjs audit [WxH,...]  |  node resp.mjs shot /tmp/pre WxH,... ch,ch,... [touch]
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root=process.env.ROOT||'/home/claude/kreml-build/kreml';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.gz':'application/gzip','.glb':'model/gltf-binary','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.json':'application/json','.jpg':'image/jpeg'};
const port=8700+Math.floor(Math.random()*200);
const miss=[];
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const p=path.join(root,u);fs.readFile(p,(e,d)=>{if(e){miss.push(u);r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'});r.end(d)})}).listen(port);
const mode=process.argv[2];
const ALL='320x568,344x882,360x640,375x667,390x844,430x932,568x320,667x375,844x390,932x430,600x600,720x720,884x1104,900x900,1080x1080,744x1133,768x1024,820x1180,1024x1366,1024x768,1180x820,1366x1024,700x900,860x900,1280x600,1280x720,1440x900,1920x1080,2560x1080,2560x1440';
const sizes=((mode==='audit'?process.argv[3]:process.argv[4])||ALL).split(',').map(s=>s.split('x').map(Number));
const touch=process.argv.includes('touch');
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ctx=await b.newContext({viewport:{width:sizes[0][0],height:sizes[0][1]},reducedMotion:'reduce',hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
const pg=await ctx.newPage();
pg.on('pageerror',e=>console.log('ERR',String(e.stack||e).split('\n').slice(0,3).join(' | ')));
pg.on('console',m=>{if(['error','warning'].includes(m.type())&&!/GPU stall|ERR_FAILED|net::|404/.test(m.text()))console.log('CONSOLE',m.text().slice(0,300))});
await pg.route(/^(?!http:\/\/127\.0\.0\.1).*/, r=>r.abort());
await pg.goto(`http://127.0.0.1:${port}/?debug`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__k&&document.getElementById('stage').classList.contains('ready'),null,{timeout:240000});
const place=async(i,off)=>{await pg.evaluate(([i,off])=>{const c=document.querySelectorAll('.ch')[i];const y=c.getBoundingClientRect().top+scrollY;scrollTo({top:Math.max(0,y+off*innerHeight),behavior:'instant'})},[i,off]);};
const wait=async(i)=>{await pg.waitForFunction(i=>{const c=document.querySelectorAll('.ch')[i];return window.__k.state.chapter===c&&window.__k.state.epoch===+c.dataset.epoch},i,{timeout:120000}).catch(()=>console.log('   глава',i,'не стала активной'));await pg.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))))};
const check=()=>pg.evaluate(()=>{
  const out=[];const V=e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return{l:r.left,t:r.top,r:r.right,b:r.bottom,vis:r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.opacity!=='0'&&s.display!=='none'}};
  const hit=(a,b,p=1)=>a.vis&&b.vis&&a.l<b.r-p&&a.r>b.l+p&&a.t<b.b-p&&a.b>b.t+p;
  const W=innerWidth,H=innerHeight,q=s=>[...document.querySelectorAll(s)];
  if(document.scrollingElement.scrollWidth>W+1)out.push('горизонтальная прокрутка '+document.scrollingElement.scrollWidth);
  const body=document.body.classList,mode=body.contains('touring')?'tour':body.contains('walking')?'walk':'story';
  const logo=V(q('.logo')[0]),eras=V(q('#eras')[0]),tools=V(q('.tools')[0]),tour=V(q('#tour')[0]),walk=V(q('#walkstop')[0]),info=V(q('#info')[0]);
  const hud=[['лого',logo],['эпохи',eras],['кнопка',tools],['музей',tour],['прогулка',walk]];
  for(const [n,r] of hud)if(r.vis&&r.b>0&&r.t<H&&(r.l<-1||r.r>W+1||r.b>H+1||r.t<-1)&&scrollY<document.querySelector('.story').offsetHeight-H)out.push(n+' за краем '+[r.l,r.t,r.r,r.b].map(Math.round));
  for(let i=0;i<hud.length;i++)for(let j=i+1;j<hud.length;j++)if(hit(hud[i][1],hud[j][1]))out.push(hud[i][0]+' × '+hud[j][0]);
  const cards=mode==='story'?q('.ch .card').map(V).filter(r=>r.b>0&&r.t<H):[];
  for(const c of cards){if(hit(c,tools))out.push('карточка × кнопка');}
  const lbs=mode==='story'?q('.lb').map(e=>[e.textContent,V(e)]).filter(x=>x[1].vis):[];
  lbs.forEach(([n,r],i)=>{for(const c of cards)if(hit(c,r))out.push('подпись под карточкой: '+n);if(hit(r,tools))out.push('подпись × кнопка: '+n);if(r.t<eras.b-1&&eras.vis)out.push('подпись × шапка: '+n);if(r.l<0||r.r>W)out.push('подпись за краем: '+n);lbs.slice(i+1).forEach(([m,s])=>{if(hit(r,s))out.push('подписи: '+n+' × '+m)})});
  for(const e of q('button,.tag,h1,h2,h3,.card p,.card li,blockquote,.nums b')){const r=e.getBoundingClientRect();if(!r.width)continue;if(e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).display!=='inline')out.push('не влезает текст: '+(e.id||e.textContent.trim().slice(0,30)));}
  const p=q('#tourd')[0];if(tour.vis&&p.scrollHeight>p.clientHeight+2)out.push('текст зала с прокруткой '+p.scrollHeight+'>'+p.clientHeight);
  return {out,labels:lbs.length,fit:0,wide:0};
});
if(mode==='audit'){
  await pg.evaluate(()=>{const k=window.__k;k.renderer.render=()=>{k.scene.updateMatrixWorld();k.camera.updateMatrixWorld()};});
  let bad=0;
  for(const [w,h] of sizes){
    await pg.setViewportSize({width:w,height:h});await pg.waitForTimeout(150);
    const res={};let lab=[];const add=(k,o)=>o.forEach(x=>{(res[x]=res[x]||new Set()).add(k)});
    for(let i=0;i<12;i++){ await place(i,0);await wait(i);const c=await check();add('гл'+i,c.out);lab.push(c.labels);
      for(const off of [-.5,-.25,.12,.3]){await place(i,off);await pg.waitForTimeout(60);const d=await check();add('гл'+i+(off>0?'+':'')+off,d.out)} }
    // конец истории и нижние разделы
    for(const s of ['#necro','#world','#history','#program']){await pg.evaluate(s=>document.querySelector(s).scrollIntoView({behavior:'instant'}),s);await pg.waitForTimeout(60);const r=await pg.evaluate(()=>{const h=document.querySelector('.hud').getBoundingClientRect();const n=document.querySelector('#necro').getBoundingClientRect();return h.bottom>n.top+1?['шапка поверх раздела']:[]});add(s,[...r,...(await check()).out])}
    // музей
    await place(7,0);await wait(7);await pg.evaluate(()=>window.__k.startTour());await pg.waitForTimeout(150);
    for(let i=0;i<10;i++){await pg.waitForFunction(()=>window.__k.getTour()&&!window.__k.getTour().seg,null,{timeout:20000});add('зал'+i,(await check()).out);if(i<9)await pg.evaluate(()=>window.__k.tourGo(1));}
    await pg.evaluate(()=>window.__k.stopTour());
    await place(5,0);await wait(5);await pg.evaluate(()=>window.__k.startWalk());await pg.waitForTimeout(150);add('стена',(await check()).out);await pg.evaluate(()=>window.__k.stopWalk());
    // справка о здании
    await place(1,0);await wait(1);await pg.evaluate(()=>{const l=[...document.querySelectorAll('.lb')].find(e=>e.style.visibility!=='hidden');l&&l.click()});
    add('справка',await pg.evaluate(()=>{const r=document.querySelector('#info').getBoundingClientRect();return r.width&&(r.top<0||r.left<0||r.right>innerWidth||r.bottom>innerHeight)?['справка за краем']:[]}));await pg.evaluate(()=>document.querySelector('#infox').click());
    const ks=Object.keys(res);bad+=ks.length;
    console.log(`${w}x${h}`,ks.length?'':'чисто','подписей',lab.join(''));for(const k of ks)console.log('   ',k,'—',[...res[k]].slice(0,8).join(' '));
  }
  console.log('ИТОГО замечаний',bad,'404:',[...new Set(miss)].join(' '));
}else{
  const pre=process.argv[3],chs=process.argv[5].split(',');
  for(const [w,h] of sizes){await pg.setViewportSize({width:w,height:h});await pg.waitForTimeout(200);
    for(const c of chs){
      if(c[0]==='t'){await place(7,0);await wait(7);await pg.evaluate(()=>window.__k.startTour());await pg.waitForFunction(()=>window.__k.getTour()&&!window.__k.getTour().seg,null,{timeout:60000});for(let i=0;i<+c.slice(1);i++){await pg.evaluate(()=>window.__k.tourGo(1));await pg.waitForFunction(()=>!window.__k.getTour().seg,null,{timeout:60000})}}
      else if(c==='w'){await place(5,0);await wait(5);await pg.evaluate(()=>window.__k.startWalk())}
      else if(c[0]==='#'){await pg.evaluate(s=>document.querySelector(s).scrollIntoView({behavior:'instant'}),c)}
      else{const [i,o]=c.split(':');await place(+i,+(o||0));await wait(+i)}
      await pg.waitForTimeout(500);await pg.screenshot({path:`${pre}_${w}x${h}_${c.replace(/[#:.]/g,'')}.jpg`,type:'jpeg',quality:82});
      if(c[0]==='t')await pg.evaluate(()=>window.__k.stopTour());if(c==='w')await pg.evaluate(()=>window.__k.stopWalk());
    }}
  if(miss.length)console.log('404',[...new Set(miss)]);
}
await b.close();srv.close();
