// Сборка GLB эпохи из выгрузки атласа: node convert3.mjs <год> <out.glb> [full|lite]
// Геометрия Кремля в режиме full не упрощается вовсе. Цвет вершины: RGB атласа, в альфе — «вид» поверхности.
import fs from 'fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const [,, year, out, mode='full'] = process.argv;
const book=JSON.parse(fs.readFileSync('raw/book.json','utf8'));
const names={}; for(const [k,v] of Object.entries(book)) names[v.i]=k;
const extra=JSON.parse(fs.readFileSync('raw/extra.json','utf8'));
for(const [k,i] of Object.entries(extra.ids)) names[i]=k;
function load(file){const b=fs.readFileSync(file);const ab=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);return {F:new Float32Array(ab),U:new Uint32Array(ab)}}
const A=load(`raw5/${year}.fin.bin`);
const project=+year>2026;
const core=new Set([...Array(72).keys()].slice(1).concat([91,92,93,94,95,96,103,104,106,107,108,109,114,115,116,117,118,132],[...Array(12).keys()].map(i=>119+i)));
const mid=new Set([72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,97,98,99,100,101,102]);
// Полная модель не упрощается вовсе: упрощение съедало окна, балконы и перила (у «Националя» терялось 94 % деталей).
// Для телефонов: Кремль чуть упрощаем, а в городе выбрасываем целиком мелочь (детали меньше LITE_MIN) — стены и окна остаются все.
const errFor=id=>mode==='full'||id>=200||id===95||id===117?0:SOFT.has(id)?0.012:core.has(id)?0.004:0;
const LITE_MIN={def:+(process.env.LM||1.2),big:+(process.env.LB||2.2)}; // м; big — для домов вне Кремля
// у этих объектов горизонтальные слои (мостовая, газоны, вода) лежат в тысячных долях друг от друга — их не упрощаем
const GROUND=new Set([0,34,59,72,76,77,80,81,82,83,84,100,103]);
const SOFT=new Set([63,64,65,66]); // торговые ряды и ГУМ — за стеной, можно чуть упростить
const GA={17:0.30,240:0.36,241:0.15};
const DROP=project?new Set([115,116,94]):new Set();
const TOW=[3,13,15,18,21];
function tops(D){const t={};const n=D.F.length/8;for(let v=0;v<n;v++){const id=D.F[v*8+7]|0;if(TOW.includes(id)){const y=D.F[v*8+1];if(!(t[id]>y))t[id]=y}}return t}
const tA=tops(A);
const TOPCUT=0.62; // выше этой отметки от макушки — звезда или орёл атласа; их заменяют подробные из tops.py
const minY=(b,F)=>Math.min(F[b+1],F[b+9],F[b+17]);
// группы: узел|id|класс → массивы позиций и цветов (по три вершины на треугольник)
const groups=new Map();
function push(node,id,kind,p,col,dy=0){
  const cls=GA[kind]!==undefined?'glass':'std';
  const ux=p[1][0]-p[0][0],uy=p[1][1]-p[0][1],uz=p[1][2]-p[0][2],vx=p[2][0]-p[0][0],vy=p[2][1]-p[0][1],vz=p[2][2]-p[0][2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,nl=Math.hypot(nx,ny,nz);
  const flat=GROUND.has(id)&&nl>0&&Math.abs(ny)/nl>0.95?'f':'s';
  const key=node+'|'+id+'|'+cls+'|'+flat; let g=groups.get(key); if(!g){g={pos:[],col:[]};groups.set(key,g)}
  const a=cls==='glass'?Math.round(GA[kind]*255):kind;
  for(let v=0;v<3;v++){g.pos.push(p[v][0],p[v][1]+dy,p[v][2]);const c=col.length?col[v]:col;g.col.push(c&255,(c>>>8)&255,(c>>>16)&255,a)}
}
// вырез рельефа под павильоном
const CL=project?extra.clip:null, cs=CL?Math.cos(CL.yaw):0, sn=CL?Math.sin(CL.yaw):0;
const loc=p=>{const dx=p[0]-CL.c[0],dz=p[2]-CL.c[1];return [dx*cs+dz*sn,-dx*sn+dz*cs]};
function clipHalf(poly,g,keepPos){ // оставить часть, где g(p) >= 0 (keepPos) или <= 0
  const outp=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];const ga=g(a),gb=g(b);const ia=keepPos?ga>=0:ga<=0,ib=keepPos?gb>=0:gb<=0;
    if(ia)outp.push(a); if(ia!==ib){const t=ga/(ga-gb);outp.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t])}}
  return outp}
function outside(tri){
  const L=tri.map(loc);
  if(L.every(l=>l[0]<CL.x0)||L.every(l=>l[0]>CL.x1)||L.every(l=>l[1]<-CL.hz)||L.every(l=>l[1]>CL.hz))return [tri];
  const gs=[p=>CL.x0-loc(p)[0],p=>loc(p)[0]-CL.x1,p=>-CL.hz-loc(p)[1],p=>loc(p)[1]-CL.hz]; // >0 — снаружи
  let poly=tri;const res=[];
  for(const g of gs){const o=clipHalf(poly,g,true);for(let i=2;i<o.length;i++)res.push([o[0],o[i-1],o[i]]);poly=clipHalf(poly,g,false);if(poly.length<3)break}
  return res}
// проёмы в башнях для прогулки по стене: вычитаем из треугольников башен и стены объём прохода (raw/tunnels.json)
const TUN=project?JSON.parse(fs.readFileSync('raw/tunnels.json','utf8')):[];
const VOL=TUN.map(t=>{const n=t.seg.length,b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];const segs=t.seg.map(([x,z,y,dx,dz,len,k],j)=>{
    const a=j?.4:1.1,e=j<n-1?.4:1.1,w=t.w,P=[];                       // каждая плоскость: g(p)>0 — снаружи
    const U=p=>(p[0]*8-x)*dx+(p[2]*8-z)*dz,W=p=>-(p[0]*8-x)*dz+(p[2]*8-z)*dx,Y=p=>p[1]*8-y-k*U(p);
    P.push(p=>-a-U(p),p=>U(p)-len-e,p=>-w-W(p),p=>W(p)-w,p=>-.05-Y(p));
    for(let q=1;q<10;q++){const c=Math.cos(Math.PI*q/10),s=Math.sin(Math.PI*q/10);P.push(p=>W(p)*c+(Y(p)-t.h)*s-w*.99)}
    for(const u of[-a-.1,len+e+.1])for(const v of[-w,w]){const X=(x+dx*u-dz*v)/8,Z=(z+dz*u+dx*v)/8;b[0]=Math.min(b[0],X);b[2]=Math.min(b[2],Z);b[3]=Math.max(b[3],X);b[5]=Math.max(b[5],Z)}
    b[1]=Math.min(b[1],(y-.4)/8);b[4]=Math.max(b[4],(y+k*len+t.h+w+.4)/8);return P});return {id:t.id,segs,b}});
let bored=0;
function bore(tris,id){
  for(const V of VOL){ if(V.id!==id&&id!==2&&!(id===105&&V.id===18))continue;
    for(const P of V.segs){const next=[];for(const t of tris){
      if(Math.max(t[0][0],t[1][0],t[2][0])<V.b[0]||Math.min(t[0][0],t[1][0],t[2][0])>V.b[3]||Math.max(t[0][1],t[1][1],t[2][1])<V.b[1]||Math.min(t[0][1],t[1][1],t[2][1])>V.b[4]||Math.max(t[0][2],t[1][2],t[2][2])<V.b[2]||Math.min(t[0][2],t[1][2],t[2][2])>V.b[5]||P.some(g=>t.every(p=>g(p)>=0))){next.push(t);continue}
      let poly=t;const res=[];for(const g of P){const o=clipHalf(poly,g,true);for(let i=2;i<o.length;i++)res.push([o[0],o[i-1],o[i]]);poly=clipHalf(poly,g,false);if(poly.length<3)break}
      if(poly.length<3)next.push(t);else{bored++;next.push(...res)}}
     tris=next}}
  return tris}
let cut=0;
function feed(D,filter){
  const {F,U}=D,N=F.length/8;
  for(let t=0;t<N;t+=3){
    const b=t*8,id=F[b+7]|0;
    const r=filter(id,b,F); if(!r)continue;
    const col=U[b+6],kind=col>>>24;
    const tri=[[F[b],F[b+1],F[b+2]],[F[b+8],F[b+9],F[b+10]],[F[b+16],F[b+17],F[b+18]]];
    if(CL&&id<200&&id!==46&&id!==48&&id!==105&&!(id>=2&&id<22)&&!r.noclip){const parts=outside(tri);if(parts.length!==1||parts[0]!==tri)cut++;for(const p of parts)push(r.node,id,kind,p,p===tri?[col,U[b+14],U[b+22]]:col,r.dy||0)}
    else if(VOL.length&&(id>=2&&id<22||id===105)&&!r.noclip){const q=bore([tri],id);if(q.length===1&&q[0]===tri)push(r.node,id,kind,tri,[col,U[b+14],U[b+22]],0);else for(const p of q)push(r.node,id,kind,p,col,0)}
    else push(r.node,id,kind,tri,[col,U[b+14],U[b+22]],r.dy||0);
  }
}
feed(A,(id,b,F)=>{
  if(mode==='lite'&&id===0&&(A.U[b+6]&0xffffff)===0x9aa5aa)return null;
  if(DROP.has(id))return null;
  if(TOW.includes(id)&&minY(b,F)>tA[id]-TOPCUT&&!(+year===1913&&id===3))return null;
  // город и земля — плитками 245 м: то, что за кадром, видеокарта не рисует
  if(id===0||id===105)return {node:(names[id]||'ctx')+'~'+Math.floor(((F[b]+F[b+8]+F[b+16])/3+70)/30.6)+'_'+Math.floor(((F[b+2]+F[b+10]+F[b+18])/3+112)/30.6)};
  return {node:names[id]||'ctx'};
});
{ // подробные навершия
  const Tp=load('raw/tops.bin');
  feed(Tp,id=>{const t=id%100,g=Math.floor(id/100);
    if(g===3)return +year===1913?null:{node:'top_star_'+t,noclip:true};
    if(g===4)return +year===1913?{node:'crown_'+t,noclip:true}:null;
    if(g===5)return project?{node:'top_eagle_'+t,noclip:true}:null;
    return null});
}
if(project){
  const E=load('raw/1913.bin'),tE=tops(E);
  // на Водовзводной орла не было: в проекте возвращается простой шпиль 1913 года
  feed(E,(id,b,F)=>id===3&&minY(b,F)>tE[3]-TOPCUT?{node:'top_eagle_3',dy:(tA[3]-0.55)-(tE[3]-0.40),noclip:true}:null);
  feed(load('raw/extra.bin'),id=>({node:names[id]}));
}
const doc=new Document();const bufG=doc.createBuffer();const scene=doc.createScene(String(year));
{ // деревья: список лежит в самой модели, рисует их страница
  const T=JSON.parse(fs.readFileSync(`raw5/${year}.t.json`,'utf8'));const L=JSON.parse(fs.readFileSync(`raw5/${year}.l.json`,'utf8'));const TT=mode==='lite'&&T.length>2000?T.filter((t,i)=>t[7]<3||i%2):T;scene.setExtras({trees:TT.flatMap(t=>t.slice(0,7)),lamps:L.flat()});
}
const mStd=doc.createMaterial('std').setRoughnessFactor(1).setMetallicFactor(0);
const mGlass=doc.createMaterial('glass').setRoughnessFactor(.1).setMetallicFactor(0).setAlphaMode('BLEND');
const nodes=new Map();const merged=new Map();let triIn=0,triOut=0;
for(const [key,g] of groups){
  const [node,idS,cls,flat]=key.split('|');const id=+idS;
  const map=new Map();const pos=[],colr=[],idx=[];const n3=g.pos.length/3;
  for(let v=0;v<n3;v++){const x=g.pos[v*3],y=g.pos[v*3+1],z=g.pos[v*3+2];const c=g.col[v*4]|(g.col[v*4+1]<<8)|(g.col[v*4+2]<<16)|(g.col[v*4+3]<<24);
    const k=Math.round(x*20000)+','+Math.round(y*20000)+','+Math.round(z*20000)+','+c;
    let i=map.get(k);if(i===undefined){i=pos.length/3;map.set(k,i);pos.push(x,y,z);colr.push(g.col[v*4],g.col[v*4+1],g.col[v*4+2],g.col[v*4+3])}idx.push(i)}
  triIn+=idx.length/3;
  let P=new Float32Array(pos),I=new Uint32Array(idx);
  if(mode==='lite'&&!node.startsWith('top_')&&id<200&&!core.has(id)&&!GROUND.has(id)&&I.length>240){ // связные детали: меньше порога — долой
    const N=P.length/3,par=new Int32Array(N).map((_,k)=>k),f=a=>{while(par[a]!==a){par[a]=par[par[a]];a=par[a]}return a};
    const pk=new Map();for(let v=0;v<N;v++){const k=Math.round(P[v*3]*4000)+','+Math.round(P[v*3+1]*4000)+','+Math.round(P[v*3+2]*4000);const o=pk.get(k);if(o===undefined)pk.set(k,v);else par[f(v)]=f(o)}
    for(let t=0;t<I.length;t+=3){const a=f(I[t]),b=f(I[t+1]),c=f(I[t+2]);par[b]=a;par[f(c)]=a}
    const bb=new Map();for(let v=0;v<N;v++){const r=f(v);let b=bb.get(r);if(!b){b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];bb.set(r,b)}for(let k=0;k<3;k++){const q=P[v*3+k];if(q<b[k])b[k]=q;if(q>b[k+3])b[k+3]=q}}
    const lim=(id===105||id>=60&&id<=70||mid.has(id)?LITE_MIN.big:LITE_MIN.def)/8,keep=[];
    for(let t=0;t<I.length;t+=3){const wv=I[t]*4,win=(colr[wv]===0x43&&colr[wv+1]===0x53)||(colr[wv]===0x50&&colr[wv+1]===0x59),L=win?Math.min(lim,.9/8):lim;const b=bb.get(f(I[t])),d=[b[3]-b[0],b[4]-b[1],b[5]-b[2]].sort((x,y)=>y-x);if(d[0]>=L&&d[1]>=L*.3)keep.push(I[t],I[t+1],I[t+2])}
    I=new Uint32Array(keep);
  }
  const err=node.startsWith('top_')||cls==='glass'||flat==='f'?0:errFor(id);
  if(!I.length)continue;
  if(err>0&&I.length>240){const [si]=MeshoptSimplifier.simplify(I,P,3,0,err,['ErrorAbsolute']);if(si.length>=3)I=si}
  const remap=new Int32Array(P.length/3).fill(-1);let n=0;const P2=[],C2=[];const I2=new Uint32Array(I.length);
  for(let j=0;j<I.length;j++){const v=I[j];if(remap[v]<0){remap[v]=n++;P2.push(P[v*3],P[v*3+1],P[v*3+2]);C2.push(colr[v*4],colr[v*4+1],colr[v*4+2],colr[v*4+3])}I2[j]=remap[v]}
  if(!I2.length)continue;triOut+=I2.length/3;
  const nk=node+'|'+cls;let acc=merged.get(nk);if(!acc){acc={node,id,cls,P:[],C:[],I:[]};merged.set(nk,acc)}
  const base=acc.P.length/3;for(let q=0;q<P2.length;q++)acc.P.push(P2[q]);for(let q=0;q<C2.length;q++)acc.C.push(C2[q]);for(let q=0;q<I2.length;q++)acc.I.push(I2[q]+base);
}
const byNode=new Map();for(const acc of merged.values()){if(!byNode.has(acc.node))byNode.set(acc.node,[]);byNode.get(acc.node).push(acc)}
for(const [node,list] of byNode){
  const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
  for(const a of list)for(let q=0;q<a.P.length;q+=3)for(let k=0;k<3;k++){const v=a.P[q+k];if(v<mn[k])mn[k]=v;if(v>mx[k])mx[k]=v}
  const c=mn.map((v,k)=>(v+mx[k])/2),h=mn.map((v,k)=>Math.max((mx[k]-v)/2,1e-4));
  const m=doc.createMesh(node);scene.addChild(doc.createNode(node).setMesh(m).setExtras({id:list[0].id>=300?list[0].id%100:list[0].id}).setTranslation(c).setScale(h));nodes.set(node,1);
  for(const a of list){
    const n=a.P.length/3,Q=new Int16Array(n*3);
    for(let q=0;q<a.P.length;q+=3)for(let k=0;k<3;k++)Q[q+k]=Math.round((a.P[q+k]-c[k])/h[k]*32767);
    m.addPrimitive(doc.createPrimitive()
      .setAttribute('POSITION',doc.createAccessor().setType('VEC3').setArray(Q).setNormalized(true).setBuffer(bufG))
      .setAttribute('COLOR_0',doc.createAccessor().setType('VEC4').setArray(new Uint8Array(a.C)).setNormalized(true).setBuffer(bufG))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(n<65535?new Uint16Array(a.I):new Uint32Array(a.I)).setBuffer(bufG))
      .setMaterial(a.cls==='glass'?mGlass:mStd));
  }
}
await doc.transform(prune(),reorder({encoder:MeshoptEncoder}));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
doc.createExtension(KHRMeshQuantization).setRequired(true);
const io=new NodeIO().registerExtensions([EXTMeshoptCompression,KHRMeshQuantization]).registerDependencies({'meshopt.encoder':MeshoptEncoder});
await io.write(out,doc);
console.log(year,mode,'tris',triIn,'->',triOut,'nodes',nodes.size,'clipped',cut,'проёмы',bored,'size',(fs.statSync(out).size/1e6).toFixed(2)+'MB');
