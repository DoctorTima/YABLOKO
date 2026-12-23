import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root='/home/claude/atlas_src/Atlas';
const srv=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}if(p.endsWith('studio.html')){let t=d.toString('utf8');const n0=t.length;t=t.replace("s<0?'1956':'2000'","s<0?'1956':'1991'").replace('let close=Y>=3400||isolated>0','let close=true');if(t.length===n0&&!t.includes("'1991'"))console.log('PATCH FAILED');d=Buffer.from(t,'utf8')}r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream'});r.end(d)})}).listen(8765);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:1200,height:800}});
await pg.route(/^(?!http:\/\/127\.0\.0\.1).*/, r=>r.abort());
await pg.goto('http://127.0.0.1:8765/studio.html?zone=project',{waitUntil:'load',timeout:120000});
await pg.waitForTimeout(1500);
const years=process.argv.slice(2).map(Number);
fs.mkdirSync('raw',{recursive:true});
for(const y of years){
  const b64=await pg.evaluate((y)=>{const m=makeModel(y);const a=m.array;const u8=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return {b:btoa(s),bounds:m.bounds,keys:Object.keys(m)}},y);
  fs.writeFileSync(`raw/${y}.bin`,Buffer.from(b64.b,'base64'));
  fs.writeFileSync(`raw/${y}.json`,JSON.stringify({bounds:b64.bounds,keys:b64.keys}));
  console.log(y, Buffer.from(b64.b,'base64').length/32,'verts', b64.keys.join(','));
}
const book=await pg.evaluate(()=>{const o={};for(const [k,v] of Object.entries(BOOK))o[k]={i:v.i,n:v.n||v.name||v.t||null,keys:Object.keys(v)};return o});
if(process.env.BOOK)fs.writeFileSync('raw/book.json',JSON.stringify(book,null,1));
await b.close(); srv.close();
