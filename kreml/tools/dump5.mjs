// Выгрузка сцены атласа с правками v5: ровная набережная, дороги без разрывов, деревья — списком (их рисует страница).
// node dump5.mjs 1913 1938 2026 2030 → raw5/<год>.bin (земля помечена id 250) и raw5/<год>.trees.json
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root='/home/claude/atlas_src/Atlas';
const RIV=JSON.parse(fs.readFileSync('raw/river.json','utf8'));
let html=fs.readFileSync(path.join(root,'studio.html'),'utf8');
const rep=(a,b,n=1)=>{const c=html.split(a).length-1;if(c!==n)throw new Error(`замена: ожидал ${n}, нашёл ${c}: ${a.slice(0,90)}`);html=html.split(a).join(b)};
rep("s<0?'1956':'2000'","s<0?'1956':'1991'"); rep('let close=Y>=3400||isolated>0','let close=true');
// рельеф: у воды ровная площадка набережной
rep('function level(x,z){if(z>552)return 6.13;',`const RG=window.RIV5;
function bankD(x,z){let a=(x-RG.x0)/RG.step,b=(z-RG.z0)/RG.step;if(a<0||b<0||a>=RG.nx-1||b>=RG.nz-1)return 999;let i=a|0,j=b|0,u=a-i,v=b-j,n=RG.nx,D=RG.D;
 return ((D[j*n+i]*(1-u)+D[j*n+i+1]*u)*(1-v)+(D[j*n+n+i]*(1-u)+D[j*n+n+i+1]*u)*v)/100}
function level(x,z){let h=level0(x,z),d=bankD(x,z);if(d>=90)return h;if(d>0)h=max(h,5.3-1.8*sm((d-60)/30));return RG.QL+(h-RG.QL)*sm((d-13)/17)}
function level0(x,z){if(z>552)return 6.13;`);
// земля — отдельным номером 250, чуть ниже дорог и газонов, чтобы не протыкала их
rep("let pp=(i,j,b=false)=>{let x=X[0]+(X[1]-X[0])*i/nx,z=Z[0]+(Z[1]-Z[0])*j/nz;return P(x,b?-5:level(x,z),z)}",
    "entries[250]??=[1e6,1e6,1e6,-1e6,-1e6,-1e6];id=250;let pp=(i,j,b=false)=>{let x=X[0]+(X[1]-X[0])*i/nx,z=Z[0]+(Z[1]-Z[0])*j/nz;return P(x,b?-5:level(x,z)-.1,z)}");
rep("for(let i=0;i<nx;i++)for(let j of [0,nz])quad(pp(i,j),pp(i,j,1),pp(i+1,j,1),pp(i+1,j),base)","for(let i=0;i<nx;i++)for(let j of [0])quad(pp(i,j),pp(i,j,1),pp(i+1,j,1),pp(i+1,j),base)");
rep("for(let j=0;j<nz;j++)for(let i of [0,nx])quad(pp(i,j),pp(i,j,1),pp(i,j+1,1),pp(i,j+1),base)","for(let j=0;j<nz;j++)for(let i of Y>=1975?[0]:[0,nx])quad(pp(i,j),pp(i,j,1),pp(i,j+1,1),pp(i,j+1),base);id=0;");
rep("for(let p of A.bg)strata(p,()=>6.13,-5,base,","entries[250]??=[1e6,1e6,1e6,-1e6,-1e6,-1e6];id=250;for(let p of A.bg)strata(p,()=>6.03,-5,base,");
rep("for(let [i,p]of A.water.entries())obj(i&&Y<1795?'':'river',()=>strata(p,()=>i&&Y<1795?6.13:4.11,-5,stonegray,i&&Y<1795?mat(0xb1b082):water))","id=0;");
rep("obj('river',()=>F('river').forEach(p=>strata(p,()=>4.11,0,water,water)))","");
rep("if(has('emb'))obj('emb',()=>{for(let q of M.banks){linePath(q,Y>=1795?5:3,.62,pre?soil:paving);if(!pre)linePath(q,1,.76,stonegray)}if(!modern)linePath(M.banks[0].map(([x,z])=>[x,z-10]),7,.31,pre?soil:base)})","");
rep("   for(let p of A.banks)linePath(p,4,.34,Y<1795?soil:paving,h)\n","");
// Зарядье: полосы земли заходят под набережную, воду и старую кромку не берём
rep("let z=(x,j)=>[sample?-157:-176,bankZ6(x,0),bankZ6(x,1),sample?334:401][j]","if(v===water)continue;let z=(x,j)=>[-176,bankZ6(x,0)+9,bankZ6(x,1)-9,401][j]");
rep("return P(x,down?-5:v===water?4.11:y(x,zz),zz)}","return P(x,down?-5:y(x,zz)-.1,zz)};id=250;entries[250]??=[1e6,1e6,1e6,-1e6,-1e6,-1e6]");
rep("for(let i of [0,n])if(v!==water)quad(f(x,i),f(X,i),f(X,i,true),f(x,i,true),stonegray)","for(let i of [a?n:0])quad(f(x,i),f(X,i),f(X,i,true),f(x,i,true),stonegray);id=0");
rep(" for(let side of [0,1]){\n  linePath(zline6(side,side?3:-3),5.83,.42,paving)\n  linePath(zline6(side,side?.31:-.31),.83,.85,stonegray)\n }\n","");
// опоры мостов — глубже: вода теперь ниже набережной
rep("box(u,3.76,0,4.19,height(u)-4,W*2+.6,stone)","box(u,1.76,0,4.19,height(u)-2,W*2+.6,stone)");
rep("cy(u,3.87,s*19.67,3.48,t-8.67,stone,14,2.38)","cy(u,1.87,s*19.67,3.48,t-6.67,stone,14,2.38)");
rep("box(t,3.8,0,mos?2.45:3.34,Yd-3.85,12.79,m)","box(t,1.8,0,mos?2.45:3.34,Yd-1.85,12.79,m)");
// дороги и дорожки: мелкий шаг по рельефу и скруглённые стыки вместо разрывов
rep("let n=Math.ceil(l/10),u=-dz/l*w/2,v=dx/l*w/2\nlet p=(i,t)=>","let n=Math.ceil(l/5),u=-dz/l*w/2,v=dx/l*w/2\nif(i>1&&w>.9){let [a0,b0]=a[i-2],e=Math.atan2(z-b0,x-a0),g=Math.atan2(dz,dx),t=((g-e+3*PI)%(2*PI))-PI;if(abs(t)>.02&&abs(t)<2.9&&hypot(x-a0,z-b0)>.01){let s=t>0?-1:1,k=Math.ceil(abs(t)/.3),c=P(x,f(x,z)+off,z),pt=q=>{let h=e+t*q/k+s*PI/2,X1=x+cos(h)*w/2,Z1=z+sin(h)*w/2;return P(X1,f(X1,Z1)+off,Z1)};for(let q=0;q<k;q++)s>0?tri(c,pt(q+1),pt(q),m):tri(c,pt(q),pt(q+1),m)}}\nlet p=(i,t)=>");
rep("if(n<17&&s>14&&max(p[1],q[1],r[1])>-799&&min(p[1],q[1],r[1])<439){","if(n<17&&s>8&&max(p[1],q[1],r[1])>-799&&min(p[1],q[1],r[1])<439){");
// деревья — списком
rep(" obj(k==='garden'&&has('garden')||k==='nec'&&has('nec')?k:'',()=>at(x,level(x,z)+.39,z,q*TAU,()=>{\n cy(0,-.52,0,.165,h*.59,bark,5,.075)",
    " window.TREES.push([x,level(x,z),z,r,h,fir?1:0,ri%8,k==='garden'&&has('garden')?1:k==='nec'&&has('nec')?2:0]);continue;\n obj('',()=>at(x,level(x,z)+.39,z,q*TAU,()=>{\n cy(0,-.52,0,.165,h*.59,bark,5,.075)");
rep("cy(x,6.13,z,.16,3.8,hazel5,5)\n","window.TREES.push([x,6.13,z,1.31+i%7*.25,6.9+i%3,0,i%8,0]);continue;\n");
rep("  cy(x,y(x,z),z,.12,h*.61,bark,5,.07)\n","  window.TREES.push([x,y(x,z),z,max(1.1,h*.33),h*1.12,0,i%8,0]);continue;\n");
// газоны без «гребёнки»
const PARK=JSON.parse(fs.readFileSync('raw/park5.json','utf8'));
rep("function world(){south6();town7()","function world(){if(!M.park5){M.park5=1;for(let k in window.PARK5)M.park[k][0]=[...window.PARK5[k],...M.park[k][0].slice(2)]}south6();town7()");
// перекрёстки: тротуар и бортик одной улицы не перечёркивают проезжую часть другой
rep("function street6(){\n let roads=routes6(Y)\n",`function street6(){
 let roads=routes6(Y),RT=[]
 const AV=modern?[['bmos',441.41,269.26,86.45,-209,250],['bkam',-366.37,447.54,65.13,-125,350]].filter(q=>has(q[0])):[]
 const cross=(me,x,z,y)=>{
  for(let [,X,Z,a,L,R]of AV){let c=cos(a*D),s=sin(a*D),t=(x-X)*c+(z-Z)*s,b=(z-Z)*c-(x-X)*s;if(t>L+.5&&t<R-.5&&abs(b)<15&&(t<L+42||t>R-42))return true}
  for(let r of RT){if(r.i===me)continue;for(let q=1;q<r.S.length;q++){let [ax,az,ah]=r.S[q-1],[bx,bz,bh]=r.S[q],ux=bx-ax,uz=bz-az,l2=ux*ux+uz*uz;if(l2<.01)continue;let f=max(0,min(1,((x-ax)*ux+(z-az)*uz)/l2));if(hypot(x-ax-ux*f,z-az-uz*f)<(ah+(bh-ah)*f)-.25&&abs(r.y(x,z)-y)<.7)return true}}
  return false}
 for(let pass of [0,1])
`);
rep(" for(let {p,w,t,k}of roads){\n if(t===9)continue\n obj(k,()=>{"," for(let [ri,{p,w,t,k}]of roads.entries()){\n if(t===9)continue\n obj(k,()=>{");
rep(" let last,n=p.length\n for(let i=0;i<n;i++){\n let [x,z]=p[i],q=p[max(0,i-1)]"," let last,n=p.length\n if(!pass)RT.push({i:ri,S:[],y:base6});const S=RT.find(r=>r.i===ri).S\n for(let i=0;i<n;i++){\n let [x,z]=p[i],q=p[max(0,i-1)]");
rep(" let X=[x,z,dx,dz,hw,tw]\n if(last){"," let X=[x,z,dx,dz,hw,tw]\n if(!pass){S.push([x,z,hw]);continue}\n if(last){");
rep("let N=Math.ceil(hypot(last[0]-x,last[1]-z)/3)","let N=Math.ceil(hypot(last[0]-x,last[1]-z)/1.5)");
rep(" if(w>=10){quad(b(j,0,.17)"," let mid=atp(j+.5,s,.5),bar=cross(ri,mid[0]*8,mid[2]*8,mid[1]*8)\n if(w>=10&&!bar){quad(b(j,0,.17)");
rep("[.012,.97,...(j%3===0?[.25,.5,.75]:[])]","[.012,.97,...(j%6<2?[.25,.5,.75]:[])]");
rep(" if(t===1||t===3||t===4||t===5){\n let q=w>=10?1:0"," if(!bar&&(t===1||t===3||t===4||t===5)){\n let q=w>=10?1:0");
// цоколи лежали в одной плоскости со стеной и мерцали: выносим их на 12 см наружу и закрываем полочкой
rep(" for(let a of rings){let up=a.map(([x,z])=>P(x,fn(x,z),z));arr.push(...up)\n",` for(let [ri,a]of rings.entries()){let wl=null
 if(top===null&&(sd===stonegray||sd===cream)){
  let A=0;for(let i=0;i<a.length;i++){let [x,z]=a[i],[X,Z]=a[(i+1)%a.length];A+=x*Z-X*z}
  let sg=(A>0?1:-1)*(ri?-1:1),nn=(p,q)=>{let dx=q[0]-p[0],dz=q[1]-p[1],l=hypot(dx,dz)||1;return [dz/l*sg,-dx/l*sg]}
  wl=a;a=a.map((p,i)=>{let u=nn(a[(i+a.length-1)%a.length],p),v=nn(p,a[(i+1)%a.length]);if(hypot(u[0],u[1])<.5)u=v;if(hypot(v[0],v[1])<.5)v=u;let mx=u[0]+v[0],mz=u[1]+v[1],l=hypot(mx,mz);if(l<.3)return p;let k=.12*min(2.2,2/l)/l;return [p[0]+mx*k,p[1]+mz*k]})}
 let up=a.map(([x,z])=>P(x,fn(x,z),z));arr.push(...up)
 if(wl){let iu=wl.map(([x,z])=>P(x,fn(x,z),z));for(let i=0;i<a.length;i++){let j=(i+1)%a.length;quad(up[i],up[j],iu[j],iu[i],sd)}}
`);
// улицы 1938, 2026 и 2030 годов собирает streets.py по данным OpenStreetMap: здесь их не рисуем, оставляем только дороги внутри Кремля
const LINE=JSON.parse(fs.readFileSync('raw/wall_line.json','utf8')).line;
rep("function inside6(x,z,poly){",`function inK(q){let P=window.KR,x=0,z=0;for(let [a,b]of q){x+=a/q.length;z+=b/q.length}return inside6(x,z,P)}
function inside6(x,z,poly){`);
rep("if(Y>=2026)for(let q of M.roads)drape(q,.245,asphalt)","if(Y>=2026)for(let q of M.roads)if(inK(q[0][0]))drape(q,.245,asphalt)");
rep("obj(k,()=>linePath(q,w,.27,asphalt))","if(inK(q))obj(k,()=>linePath(q,w,.27,asphalt))");
rep(" if(t===9)continue\n obj(k,()=>{"," if(t===9||modern&&![3,4,5].includes(t))continue\n obj(k,()=>{");
rep("   if(n==='Кремлёвская набережная')continue\n","   continue\n");
rep("obj('tver',()=>{linePath(p,Y<1938?17","if(!modern)obj('tver',()=>{linePath(p,Y<1938?17");
rep("if(k!=='okhot'||!has('okhot'))obj(k,()=>linePath(p,w,Y<1860","if(k!=='okhot'||!has('okhot'))if(!modern&&Y!==1913||inK(p)||k==='garden')obj(k,()=>linePath(p,w,Y<1860");
rep("for(let [p,w]of A.streets)linePath(p,w,.28,asphalt,h)","");
rep(" for(let [p,w]of A.street)linePath(p,w,.53,asphalt)\n","");
rep("function land7(x0,z0,x1,z1){","function land7(x0,z0,x1,z1){id=250;entries[250]??=[1e6,1e6,1e6,-1e6,-1e6,-1e6];");
rep(" for(let j=0;j<m;j++)for(let i of [0,n])quad(f(i,j),f(i,j+1),f(i,j+1,true),f(i,j,true),base)\n}"," for(let j=0;j<m;j++)for(let i of [0,n])quad(f(i,j),f(i,j+1),f(i,j+1,true),f(i,j,true),base);id=0\n}");
rep("let x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*j/m;return P(x,out?-5:level(x,z),z)","let x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*j/m;return P(x,out?-5:level(x,z)-.1,z)");
rep("facade(poly,0,h,max(1,round(h/4.7)),4.27,white,'simple',7)","facade(poly,0,h,max(1,round(h/4.7)),4.27,white,'simple',4.2)");
// обычные дома: окна и на торцах, а не только на двух длинных сторонах
rep("face(-q,i*3.1+.97,-edge,1.35,1.81,win)}\n box(0,h-.43","face(-q,i*3.1+.97,-edge,1.35,1.81,win)}\n at(0,0,0,H,()=>{let N=Math.max(1,round(b/4.3)),E=w/2+.026;for(let i=0;i<m;i++)for(let j=0;j<N;j++){let q=((j+.5)/N-.5)*b;face(q,i*3.1+.97,E,1.35,1.81,win);face(-q,i*3.1+.97,-E,1.35,1.81,win)}})\n box(0,h-.43");
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/studio.html'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});r.end(html);return}
 fs.readFile(path.join(root,u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':'application/octet-stream'});r.end(d)})}).listen(8765);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:1200,height:800}});
pg.on('pageerror',e=>console.log('ERR',String(e.stack||e).split('\n').slice(0,4).join(' | ')));
await pg.route(/^(?!http:\/\/127\.0\.0\.1).*/, r=>r.abort());
await pg.addInitScript(({g,QL,WL,park,kr})=>{const s=atob(g.b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);window.PARK5=park;window.KR=kr;window.RIV5={...g,D:new Int16Array(u.buffer),QL,WL};window.TREES=[]},{g:RIV.grid,QL:RIV.QL,WL:RIV.WL,park:PARK,kr:LINE});
await pg.goto('http://127.0.0.1:8765/studio.html?zone=project',{waitUntil:'load',timeout:120000});
await pg.waitForTimeout(1500);
fs.mkdirSync('raw5',{recursive:true});
for(const y of process.argv.slice(2).map(Number)){
  const o=await pg.evaluate((y)=>{window.TREES=[];const m=makeModel(y);const a=m.array;const u8=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return {b:btoa(s),trees:window.TREES}},y);
  fs.writeFileSync(`raw5/${y}.bin`,Buffer.from(o.b,'base64'));
  fs.writeFileSync(`raw5/${y}.trees.json`,JSON.stringify(o.trees));
  console.log(y,Buffer.from(o.b,'base64').length/96|0,'треугольников; деревьев',o.trees.length);
}
await b.close(); srv.close();
