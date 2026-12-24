// Проверка загрузки на плохой связи: node net.mjs <режим> [touch] — режимы: fast, slow, stall, cut, dead, norange
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const mode=process.argv[2]||'fast',touch=process.argv[3]==='touch',root='/home/claude/kreml-build/kreml'; let reqs=[],served=0,n=0;
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png'};
function serve(port,main){return http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const p=path.join(root,u.replace(/^\/m\//,'/'));if(!fs.existsSync(p)){r.writeHead(404);r.end();return}
 let d=fs.readFileSync(p),code=200;const H={'content-type':T[path.extname(p)]||'application/octet-stream','access-control-allow-origin':'*','access-control-allow-headers':'range'};
 const big=/\.gz$/.test(p),m=/bytes=(\d+)-(\d*)/.exec(q.headers.range||'');if(q.method==='OPTIONS'){r.writeHead(204,H);r.end();return}
 if(big){reqs.push([port,u.split('/').pop(),q.headers.range||'-']);n++}
 if(m&&mode!=='norange'){const a=+m[1],b=m[2]?+m[2]:d.length-1;H['content-range']=`bytes ${a}-${b}/${d.length}`;d=d.subarray(a,b+1);code=206}
 H['content-length']=d.length;
 if(!big||mode==='fast'){r.writeHead(code,H);r.end(d);return}
 if(mode==='dead'){return}                                     // соединение молчит
 r.writeHead(code,H);let i=0;const lim=mode==='stall'||mode==='cut'||mode==='norange'?(main?500e3:9e9):9e9,rate=mode==='slow'?(main?9000:60000):120000; // байт за 60 мс
 const t=setInterval(()=>{if(r.destroyed){clearInterval(t);return}if(i>=lim&&i<d.length){if(mode==='stall')return;clearInterval(t);r.destroy();return}const e=Math.min(d.length,i+rate);r.write(d.subarray(i,e));served+=e-i;i=e;if(i>=d.length){clearInterval(t);r.end()}},60)
}).listen(port)}
const a=serve(8801,true),z=serve(8802,false);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const cx=await b.newContext(touch?{viewport:{width:1180,height:820},hasTouch:true,isMobile:true}:{viewport:{width:1000,height:700}}); const pg=await cx.newPage(); let ne=0;pg.on('pageerror',e=>{if(ne++<3)console.log('ERR',String(e.stack).slice(0,300))});
await pg.route(/accounts\.google|cdn\.jsdelivr/,r=>r.abort());
let js=fs.readFileSync(root+'/app.js','utf8'); if(process.env.MIRROR!=='0')await pg.route(/app\.js/,r=>r.fulfill({contentType:'text/javascript',body:js.replace(/https:\/\/cdn\.jsdelivr\.net\/gh\/DoctorTima\/YABLOKO@\w+\/kreml\//,'http://127.0.0.1:8802/').replace(/\/github\\\.io\$\//,'/./')}));
const t0=Date.now(); await pg.goto('http://127.0.0.1:8801/?debug',{waitUntil:'load'}); let txt=[];const iv=setInterval(async()=>{try{txt.push(((Date.now()-t0)/1e3).toFixed(0)+'s '+await pg.evaluate(()=>document.getElementById('ld').hidden?'—':document.getElementById('ldtxt').textContent))}catch{}},3000);
try{await pg.waitForFunction(()=>document.getElementById('stage').classList.contains('ready'),null,{timeout:+(process.env.TO||60000)});console.log(mode,'первая модель через',(Date.now()-t0)/1e3,'с')}catch(e){console.log(mode,'не дождались')}
clearInterval(iv); console.log(txt.slice(0,9).join(' | ')); console.log('запросов',n,JSON.stringify(reqs.slice(0,14)));
if(mode==='fast'){await pg.waitForTimeout(16000);console.log('в памяти',await pg.evaluate(()=>Object.keys(window.__k.models)),'кэш',await pg.evaluate(async()=>(await (await caches.open('kreml-models')).keys()).map(k=>k.url.split('/').pop())));reqs.length=0;n=0;const t1=Date.now();await pg.reload();await pg.waitForFunction(()=>document.getElementById('stage').classList.contains('ready'),null,{timeout:60000});console.log('повторный заход',(Date.now()-t1)/1e3,'с, запросов моделей',n)}
await b.close();a.close();z.close();process.exit(0);
