// Плавность прогулки: длительность круга, скорость поворота взгляда, рывки; плюс видимость утраченных зданий в 1913 году
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root=process.env.ROOT,types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';fs.readFile(path.join(root,u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(u)]||'application/octet-stream'});r.end(d)})}).listen(8801);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:1194,height:834}}); pg.on('pageerror',e=>console.log('ERR',String(e.stack).slice(0,400)));
await pg.route(/^(?!http:\/\/127\.0\.0\.1).*/, r=>r.abort()); await pg.goto('http://127.0.0.1:8801/?debug'); await pg.waitForFunction(()=>window.__k&&document.getElementById('stage').classList.contains('ready'),null,{timeout:240000});
await pg.evaluate(()=>document.querySelector('.ch[data-epoch="1913"]').scrollIntoView({block:'center'})); await pg.waitForTimeout(6000); await pg.waitForFunction(()=>window.__k.state.epoch==1913,null,{timeout:120000}); await pg.waitForTimeout(4000);
console.log('1913:',await pg.evaluate(()=>['alexmon','mich','voz','chud','niko'].map(n=>{const o=window.__k.models[1913].nodes.get(n);return n+' '+(o?o.visible:'нет узла')}).join(', ')));
await pg.screenshot({path:'/tmp/c1913.png'});
await pg.evaluate(()=>{window.__k.setEpoch(2030,true)}); await pg.waitForFunction(()=>window.__k.state.epoch==2030,null,{timeout:240000});
await pg.evaluate(()=>window.__k.startWalk()); await pg.waitForTimeout(1200); await pg.evaluate(()=>window.__hold(true));
console.log(await pg.evaluate(()=>{const real=performance.now.bind(performance),t0=real();const out=[];let prev=null,maxR=0,maxJ=0,lastR=0,w0=null,dur=0;const c=window.__k.camera;
 window.__walkAt(0);const start=window.__k.controls.target.clone();
 // круг по времени: сдвигаем начало прогулки
 let u=0;const N=6000,Y=[];for(let i=0;i<N;i++){window.__walkAt2(i*0.06);const d=window.__k.controls.target.clone().sub(c.position);Y.push([Math.atan2(d.x,d.z),c.position.x,c.position.y,c.position.z])}
 let vmax=0,vmin=9e9,rm=0,jm=0,pr=null;for(let i=1;i<N;i++){const a=Y[i],b=Y[i-1];let dy=Math.atan2(Math.sin(a[0]-b[0]),Math.cos(a[0]-b[0]))/.06*57.3;const v=Math.hypot(a[1]-b[1],a[2]-b[2],a[3]-b[3])*8/.06;vmax=Math.max(vmax,v);vmin=Math.min(vmin,v);rm=Math.max(rm,Math.abs(dy));if(pr!==null)jm=Math.max(jm,Math.abs(dy-pr));pr=dy}
 return {скорость:[+vmin.toFixed(1),+vmax.toFixed(1)],поворот_град_с:+rm.toFixed(1),скачок:+jm.toFixed(2),круг_с:+window.__planTotal().toFixed(0)}}));
await b.close(); srv.close(); process.exit(0);
