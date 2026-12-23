// Поиск «дерущихся» поверхностей: один и тот же кадр с разной ближней плоскостью. ROOT=… node zf.mjs out год…
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root=process.env.ROOT, out=process.argv[2], years=process.argv.slice(3).map(Number);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.woff2':'font/woff2','.png':'image/png','.json':'application/json'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const p=path.join(root,u);fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'});r.end(d)})}).listen(0);
await new Promise(r=>srv.once('listening',r)); const port=srv.address().port;
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:1300,height:860}});
pg.on('pageerror',e=>console.log('ERR',String(e).slice(0,300)));
await pg.route(/^(?!http:\/\/127\.0\.0\.1).*/, r=>r.abort());
await pg.goto(`http://127.0.0.1:${port}/?debug`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__k&&document.getElementById('stage').classList.contains('ready'),null,{timeout:240000});
const V=JSON.parse(process.env.VIEWS||'null')||[[6,2,4,170,-28,36],[8,2,0,150,60,32],[4,2,-10,150,150,34],[-10,2,0,140,-100,30],[-4,3,20,40,-20,24],[10,3,4,40,40,28],[18,3,-26,45,70,24],[-12,3,-26,45,150,30],[-30,2,40,45,-30,30],[60,1,0,60,20,30],[30,1,40,60,0,30],[0,4,-60,70,180,30]];
for(const y of years){
  await pg.evaluate(()=>window.__hold(false)); await pg.evaluate(y=>window.__k.setEpoch(y,true),y); await pg.waitForFunction(y=>window.__k.state.epoch===y,y,{timeout:240000}); await pg.waitForTimeout(700); await pg.evaluate(()=>window.__hold(true)); await pg.waitForTimeout(200);
  for(const [i,v] of V.entries()) for(const k of [0,1]){
    const f=await pg.evaluate(({v,k})=>{const K=window.__k,c=K.camera,R=Math.PI/180,[x,Y,z,d,az,el]=v;c.clearViewOffset();c.fov=34;c.aspect=cv.width/cv.height;const n=Math.max(Math.min(2,Math.max(.3,d*.25)),d-145);c.near=k?n*.8:n;c.far=2000;c.position.set(x+d*Math.cos(el*R)*Math.sin(az*R),Y+d*Math.sin(el*R),z+d*Math.cos(el*R)*Math.cos(az*R));c.up.set(0,1,0);c.lookAt(x,Y,z);c.updateProjectionMatrix();c.updateMatrixWorld();if(!k)K.renderer.shadowMap.needsUpdate=true;K.renderer.render(K.scene,c);return cv.toDataURL('image/png')},{v,k});
    fs.writeFileSync(`${out}${y}_${i}_${k}.png`,Buffer.from(f.split(',')[1],'base64'));
  }
}
await b.close(); srv.close(); process.exit(0);
