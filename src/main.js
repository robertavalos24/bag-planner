import * as THREE_CORE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { downloadBlob, buildDXF, printTiles } from './exports.js';
import { STYLES, STYLE_NAMES, SL, LT, LCOL, EDGE, THICK, PITCH, SEAM_TIPS, LNAME, DEFAULTS, hasFlap as flapStyle, chainStyles, sliderFor, PARTS, partName, partsFor, leatherOf, isMixed, MIXES } from './data.js';
import { roundPoly, offsetPoly, subPath } from './geometry.js';
import { sanitize } from './design.js';
import { rnd, heightOf, grainCanvas } from './grain.js';
import { leatherThumbs, initLeathers, syncLeathers } from './leather-view.js';
import { setupInstall, keepOffline } from './app-shell.js';
import { geo, buildPattern, flapOutline, flapStitch, frontStitch, logoPlace, hasChain as chainOn, formats } from './pattern.js';

const THREE = { ...THREE_CORE, OrbitControls, RoomEnvironment };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- the design ---------- */
const STORE_KEY='hc-bag-planner';
let st={...DEFAULTS};
try{const s=JSON.parse(localStorage.getItem(STORE_KEY)||'null');if(s&&s.style)st=sanitize(s)}catch(e){}

/* ---------- helpers ---------- */
const fmt=(cm,d)=>formats(st.units).fmt(cm,d);
const fmtL=cm=>formats(st.units).fmtL(cm);
const mm=v=>formats(st.units).mm(v);
const toast=(t,ms=2400)=>{const e=$('toast');e.textContent=t;e.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.opacity=0,ms)};
const hasFlap=()=>flapStyle(st.style);
const hasChain=()=>chainOn(st);

/* ---------- 3D ---------- */
let R3=null;
function init3D(){
 try{
  const view=$('view'),renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputEncoding=THREE.sRGBEncoding;
  view.prepend(renderer.domElement);
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(35,1,1,2000);
  scene.add(new THREE.HemisphereLight(0xfff3e0,0x3a281c,0.45));
  const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new THREE.RoomEnvironment(),0.04).texture;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=0.72;
  const sun=new THREE.DirectionalLight(0xffffff,0.85);sun.position.set(40,90,60);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-120,right:120,top:120,bottom:-120,far:400});scene.add(sun);
  const fill=new THREE.DirectionalLight(0xffd9b0,0.35);fill.position.set(-60,30,-40);scene.add(fill);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(600,600),new THREE.ShadowMaterial({opacity:.35}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const ctr=new THREE.OrbitControls(cam,renderer.domElement);ctr.enableDamping=true;ctr.maxPolarAngle=Math.PI*0.52;ctr.minDistance=20;ctr.maxDistance=500;
  const group=new THREE.Group();scene.add(group);
  const hg=new THREE.Group();scene.add(hg);
  R3={renderer,scene,cam,ctr,group,hg,refit:true,view:'three'};
  const ro3=new ResizeObserver(()=>{const w=view.clientWidth,h=view.clientHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()});ro3.observe(view);
  // paused while the leather samples are open over it
  const loop=()=>{ctr.update();if(!R3.paused)renderer.render(scene,cam);requestAnimationFrame(loop)};loop();
 }catch(e){console.error(e);$('err').style.display='grid';R3=null}
}
// Free everything a rebuilt model no longer uses: geometry, materials and their textures.
const TEX_KEYS=['map','bumpMap','alphaMap','normalMap','roughnessMap','emissiveMap'];
function disposeTree(root){
 root.traverse(o=>{
  if(o.geometry)o.geometry.dispose();
  for(const m of o.material?[].concat(o.material):[]){for(const k of TEX_KEYS)if(m[k])m[k].dispose();m.dispose()}
 });
 root.clear();
}
const texCache={};
function leatherTex(type,col){
 const key=type+col;if(texCache[key])return texCache[key];
 const c=grainCanvas(type,col,512),map=new THREE.CanvasTexture(c),bump=new THREE.CanvasTexture(heightOf(type));
 for(const t of[map,bump]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8}map.encoding=THREE.sRGBEncoding;
 return texCache[key]={map,bump};
}
function quiltTex(col){
 const key='quilt'+col;if(texCache[key])return texCache[key];
 const c=document.createElement('canvas'),x=c.getContext('2d');
 c.width=c.height=256;x.fillStyle=col;x.fillRect(0,0,256,256);
 for(const [cx,cy] of[[128,128],[0,0],[256,0],[0,256],[256,256]]){const gr=x.createRadialGradient(cx,cy,10,cx,cy,128);gr.addColorStop(0,'rgba(255,255,255,.16)');gr.addColorStop(.75,'rgba(0,0,0,.05)');gr.addColorStop(1,'rgba(0,0,0,.38)');x.fillStyle=gr;x.beginPath();x.moveTo(cx,cy-128);x.lineTo(cx+128,cy);x.lineTo(cx,cy+128);x.lineTo(cx-128,cy);x.fill()}
 const R=rnd(3);for(let i=0;i<2500;i++){x.fillStyle=R()>.5?'rgba(255,255,255,.05)':'rgba(0,0,0,.08)';x.beginPath();x.arc(R()*256,R()*256,R()*1.4+.3,0,7);x.fill()}
 const ln=[[0,128,128,0],[128,0,256,128],[256,128,128,256],[128,256,0,128]];
 x.strokeStyle='rgba(0,0,0,.55)';x.lineWidth=5;for(const l of ln){x.beginPath();x.moveTo(l[0],l[1]);x.lineTo(l[2],l[3]);x.stroke()}
 x.strokeStyle=shade(col,.55);x.lineWidth=2;x.setLineDash([7,5]);for(const l of ln){x.beginPath();x.moveTo(l[0],l[1]);x.lineTo(l[2],l[3]);x.stroke()}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=THREE.sRGBEncoding;t.anisotropy=8;
 return texCache[key]=t;
}
function shade(hex,amt){const n=parseInt(hex.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;const f=v=>Math.max(0,Math.min(255,Math.round(amt<0?v*(1+amt):v+(255-v)*amt)));return`rgb(${f(r)},${f(g)},${f(b)})`}
// every material gets its own copies of the shared textures, so disposing a model never frees the cache
function mat(rx,ry,quilted,part='body'){
 const L=leatherOf(st,part);
 if(quilted&&st.quilt>0){const t=quiltTex(L.c).clone();t.needsUpdate=true;t.repeat.set(1/st.quilt,1/st.quilt);return new THREE.MeshStandardMaterial({map:t,bumpMap:t,bumpScale:0.35,roughness:0.45,side:THREE.DoubleSide})}
 const lt=LT[L.t],T=leatherTex(L.t,L.c),map=T.map.clone(),bump=T.bump.clone();map.needsUpdate=bump.needsUpdate=true;
 for(const t of[map,bump])t.repeat.set(rx*0.1,ry*0.1);
 return new THREE.MeshPhysicalMaterial({map,bumpMap:bump,bumpScale:lt.bump,roughness:lt.rough,clearcoat:lt.clear,clearcoatRoughness:.25,metalness:0,side:THREE.DoubleSide,envMapIntensity:L.t==='suede'?.3:1});
}
const LOGOS=[['none','None','Outfit'],['serif','H&amp;C','Playfair Display'],['script','H&amp;C','Great Vibes'],['block','H&amp;C','Bebas Neue'],['mono','HC','Cinzel'],['badge','◯','Cinzel'],['word','HOOK &amp; CHAIN','Cinzel']];
// logo artwork, drawn once per style (and again once the web fonts have loaded)
const logoCache={};
function logoCanvas(style){
 if(logoCache[style])return logoCache[style];
 const wide=style==='word',c=document.createElement('canvas');c.width=wide?1536:512;c.height=wide?256:512;const x=c.getContext('2d'),W=c.width,H=c.height;
 x.fillStyle='#000';x.fillRect(0,0,W,H);x.fillStyle=x.strokeStyle='#fff';x.textAlign='center';x.textBaseline='middle';
 const t=(txt,font,y=H/2)=>{x.font=font;x.fillText(txt,W/2,y)};
 if(style==='serif')t('H&C','italic 700 250px "Playfair Display", Georgia, serif',H*0.53);
 else if(style==='script')t('H&C','300px "Great Vibes", cursive',H*0.55);
 else if(style==='block'){x.letterSpacing='8px';t('H&C','340px "Bebas Neue", Impact, sans-serif',H*0.55)}
 else if(style==='mono'){x.lineWidth=46;x.beginPath();x.arc(W/2,H/2,190,0.55,Math.PI*2-0.55);x.stroke();t('H','700 290px Cinzel, Georgia, serif',H*0.54)}
 else if(style==='badge'){x.lineWidth=16;x.beginPath();x.arc(W/2,H/2,235,0,7);x.stroke();x.lineWidth=5;x.beginPath();x.arc(W/2,H/2,160,0,7);x.stroke();
  t('H&C','700 150px Cinzel, Georgia, serif',H*0.53);x.font='700 48px Cinzel, Georgia, serif';
  const ring=(txt,start,dir)=>{const r=198,step=0.155,a0=start-dir*step*(txt.length-1)/2;[...txt].forEach((ch,i)=>{const a=a0+dir*step*i;x.save();x.translate(W/2+r*Math.cos(a),H/2+r*Math.sin(a));x.rotate(a+dir*Math.PI/2);x.fillText(ch,0,0);x.restore()})};
  ring('HOOK & CHAIN',-Math.PI/2,1);ring('HANDMADE',Math.PI/2,-1)}
 else if(style==='word'){x.letterSpacing='22px';t('HOOK & CHAIN','700 170px Cinzel, Georgia, serif',H*0.54)}
 return logoCache[style]={c,asp:W/H};
}
function addLogo(g,group,leatherCol){
 if(st.logo==='none')return;
 const pl=logoPlace(st,g),{c}=logoCanvas(st.logo),am=new THREE.CanvasTexture(c),thick=st.thick/10;
 let z=pl.pos==='flap'?g.D/2+thick*1.5+0.08:g.D/2+0.08;if(g.s==='bucket')z=(g.W+g.Wt)/4+0.1;
 const flip=pl.pos==='back'?-1:1;z*=flip;
 const decal=(w,h,m,zz)=>{const me=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);me.position.set(pl.x,pl.y,zz);if(flip<0)me.rotation.y=Math.PI;group.add(me);return me};
 const fin=st.finish;
 if(fin==='plate'){
  const pw=pl.w*1.25,ph=pl.h*1.25+(pl.h<pl.w/2?0.8:0.6);
  const base=new THREE.Mesh(new THREE.BoxGeometry(pw,ph,0.3),gold());
  base.position.set(pl.x,pl.y,z+flip*0.1);group.add(base);
  decal(pl.w,pl.h,new THREE.MeshStandardMaterial({color:0x4a3410,alphaMap:am,transparent:true,alphaTest:.3,roughness:.6}),z+flip*0.27);
 }else if(fin==='foil')decal(pl.w,pl.h,new THREE.MeshStandardMaterial({color:new THREE.Color(0xe3c063).convertSRGBToLinear(),metalness:.8,roughness:.25,emissive:new THREE.Color(0x4a3608),alphaMap:am,transparent:true,alphaTest:.3}),z);
 else decal(pl.w,pl.h,new THREE.MeshStandardMaterial({color:new THREE.Color(shade(leatherCol,-.45)).convertSRGBToLinear(),roughness:.7,alphaMap:am,bumpMap:am,bumpScale:-0.3,transparent:true,opacity:.8,alphaTest:.3}),z);
}
const HWC={gold:[0xd8b45a,0x3a2a08],silver:[0xd9dbde,0x2a2a2c],gunmetal:[0x5a5c61,0x101012],rose:[0xe0a58c,0x3a1e14]};
const gold=()=>{const [c,e]=HWC[st.hwFinish]||HWC.gold;return new THREE.MeshStandardMaterial({color:new THREE.Color(c).convertSRGBToLinear(),metalness:.75,roughness:.28,emissive:new THREE.Color(e)})};
const brandStyle=()=>st.logo==='none'?'mono':st.logo;
function engraveDecal(group,w,h,pos,flip=1){const {c,asp}=logoCanvas(brandStyle());const ww=asp>2?w:Math.min(w,h),hh=ww/asp;const m=new THREE.Mesh(new THREE.PlaneGeometry(ww,hh),new THREE.MeshStandardMaterial({color:0x1d1406,alphaMap:new THREE.CanvasTexture(c),transparent:true,alphaTest:.3,roughness:.7}));m.position.copy(pos);if(flip<0)m.rotation.y=Math.PI;group.add(m)}
function addCharm(g,group){
 if(st.charm==='none')return;
 const x=-g.Wt/2+1.2,y=g.H-0.5,z=g.D/2+0.6;
 const ring=new THREE.Mesh(new THREE.TorusGeometry(0.7,0.13,8,24),gold());ring.position.set(x,y,z);ring.rotation.y=Math.PI/2;group.add(ring);
 const link=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.08,1.6,6),gold());link.position.set(x,y-1.4,z);group.add(link);
 if(st.charm==='disc'){const d=new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.6,0.22,36),gold());d.rotation.x=Math.PI/2;d.position.set(x,y-3.6,z);d.castShadow=true;group.add(d);engraveDecal(group,2.4,2.4,new THREE.Vector3(x,y-3.6,z+0.13))}
 else{const sh=new THREE.Shape(roundPoly([[-1.6,0],[1.6,0],[1.6,-5],[-1.6,-5]],[0,0,0.8,0.8]).map(p=>new THREE.Vector2(p[0],p[1])));const tg=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:0.2,bevelEnabled:false}),new THREE.MeshStandardMaterial({color:new THREE.Color(st.lcol).convertSRGBToLinear(),roughness:.55}));tg.position.set(x,y-2.1,z-0.1);tg.castShadow=true;group.add(tg);
  const {c}=logoCanvas(brandStyle());const dm=new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.4),new THREE.MeshStandardMaterial({color:new THREE.Color(shade(st.lcol,-.5)).convertSRGBToLinear(),alphaMap:new THREE.CanvasTexture(c),transparent:true,alphaTest:.3}));dm.position.set(x,y-4.4,z+0.12);group.add(dm);
  const eye=new THREE.Mesh(new THREE.TorusGeometry(0.35,0.1,8,20),gold());eye.position.set(x,y-2.6,z+0.12);group.add(eye)}
}
function edgeM(){return st.edgeCol?new THREE.MeshStandardMaterial({color:new THREE.Color(st.edgeCol).convertSRGBToLinear(),roughness:.35}):mat(1,1)}
function chainAlong(c,group){
 const len=c.getLength(),pitch=1.5,n=Math.floor(len/pitch),tor=new THREE.TorusGeometry(0.62,0.15,8,20);tor.scale(1.35,1,1);
 const im=new THREE.InstancedMesh(tor,gold(),n),m4=new THREE.Matrix4(),q=new THREE.Quaternion(),q2=new THREE.Quaternion(),X=new THREE.Vector3(1,0,0),one=new THREE.Vector3(1,1,1);
 for(let i=0;i<n;i++){const u=(i+0.5)/n,p=c.getPointAt(u),t=c.getTangentAt(u);q.setFromUnitVectors(X,t);q2.setFromAxisAngle(t,i%2?Math.PI/2:0);q.premultiply(q2);m4.compose(p,q,one);im.setMatrixAt(i,m4)}
 im.castShadow=true;group.add(im);
}
function build3D(){
 if(!R3)return;
 const {group}=R3;
 disposeTree(group);
 const g=geo(st),add=(geom,m)=>{const me=new THREE.Mesh(geom,m);me.castShadow=me.receiveShadow=true;group.add(me);return me};
 const thick=st.thick/10,unit=mat(1,1,0,'sides'),e=st.edge/10;
 const stitchLines=[];
 if(g.s==='bucket'){
  const N=120,R1=g.W/2,R2=g.Wt/2,pos=[],uv=[],idx=[];
  for(let j=0;j<=1;j++)for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,rr=j?R2:R1;pos.push(Math.sin(a)*rr,j*g.H,Math.cos(a)*rr);uv.push(a*R1,j*g.sideLen)}
  for(let i=0;i<N;i++){const a=i,b=i+1,c=i+N+1,d=i+N+2;idx.push(a,b,d,a,d,c)}
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));gg.setIndex(idx);gg.computeVertexNormals();
  add(gg,mat(1,1,1));
  const base=new THREE.CircleGeometry(R1,N);base.rotateX(Math.PI/2);base.translate(0,0.05,0);
  const bu=base.attributes.uv;for(let i=0;i<bu.count;i++)bu.setXY(i,(bu.getX(i)-.5)*g.W,(bu.getY(i)-.5)*g.W);add(base,unit);
  const ring=(rr,y,n)=>{const p=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2;p.push(new THREE.Vector3(Math.sin(a)*rr,y,Math.cos(a)*rr))}return p};
  const rim=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring(R2,g.H,64),true),128,thick,8,true);add(rim,edgeM());
  const rb=R1+(R2-R1)*e/g.H,rt=R1+(R2-R1)*(g.H-e)/g.H;
  stitchLines.push({pts:ring(rb+0.04,e,240),closed:true,n:'radial'});stitchLines.push({pts:ring(rt+0.04,g.H-e,240),closed:true,n:'radial'});
  stitchLines.push({pts:[new THREE.Vector3(0,e,-(rb+0.04)),new THREE.Vector3(0,g.H-e,-(rt+0.04))],closed:false,n:'radial'});
 }else{
  const D=g.D,shp=new THREE.Shape(g.prof.map(p=>new THREE.Vector2(p[0],p[1])));
  for(const z of[D/2,-D/2]){const fg=new THREE.ShapeGeometry(shp,16);fg.translate(0,0,z);add(fg,mat(1,1,1,z<0&&hasFlap()?'flap':'body'))}
  if(g.s!=='pouch'){
   const U=g.prof,pos=[],uv=[],idx=[];let acc=0;
   U.forEach((p,i)=>{if(i)acc+=Math.hypot(p[0]-U[i-1][0],p[1]-U[i-1][1]);pos.push(p[0],p[1],-D/2,p[0],p[1],D/2);uv.push(acc,0,acc,D)});
   for(let i=0;i<U.length-1;i++){const a=2*i;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
   const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));gg.setIndex(idx);gg.computeVertexNormals();add(gg,unit);
  }else{
   // pouch: puffed sides closed by a rolled seam
   const c=new THREE.CatmullRomCurve3(g.prof.map(p=>new THREE.Vector3(p[0],p[1],0)));add(new THREE.TubeGeometry(c,160,0.65,10,false),mat(1,1));
  }
  const W2=g.Wt/2,top=[[-W2,D/2],[W2,D/2],[W2,-D/2],[-W2,-D/2]].map(p=>new THREE.Vector3(p[0],g.H,p[1]));
  const cp=new THREE.CurvePath();for(let i=0;i<4;i++)cp.add(new THREE.LineCurve3(top[i],top[(i+1)%4]));
  add(new THREE.TubeGeometry(cp,200,thick,6,true),edgeM());
  if(g.s==='pouch'){const zip=new THREE.Mesh(new THREE.BoxGeometry(g.Wt-1,0.5,0.8),gold());zip.position.set(0,g.H+0.1,0);group.add(zip)}
  // the panels' stitch line, the same line the pattern punches
  const fs=frontStitch(g,e);
  for(const z of[D/2+0.03,-D/2-0.03])stitchLines.push({pts:fs.map(p=>new THREE.Vector3(p[0],p[1],z)),closed:true,n:new THREE.Vector3(0,0,Math.sign(z))});
  if(g.s!=='pouch'){const out=offsetPoly(g.prof,0.03,false);for(const z of[D/2-e,-D/2+e])stitchLines.push({pts:out.map(p=>new THREE.Vector3(p[0],p[1],z)),n:'path'})}
  if(hasFlap()){
   const tp=new THREE.PlaneGeometry(g.Wt,D);tp.rotateX(-Math.PI/2);tp.translate(0,g.H+thick*1.2,0);add(tp,mat(g.Wt,D,0,'flap'));
   // the flap is the same outline as the flap end of the back + flap pattern piece
   const fsh=new THREE.Shape(flapOutline(g).map(p=>new THREE.Vector2(p[0],p[1])));const fg=new THREE.ShapeGeometry(fsh,16);fg.translate(0,g.H,D/2+thick*1.5);add(fg,mat(1,1,1,'flap'));
   const hinge=new THREE.Mesh(new THREE.CylinderGeometry(thick*1.6,thick*1.6,g.Wt,16,1,false),mat(1,1,0,'flap'));hinge.rotation.z=Math.PI/2;hinge.position.set(0,g.H+thick*.4,D/2+thick*.4);group.add(hinge);
   // flap stitching: down one side, round the corners and back up the other side
   const fl=flapStitch(g,e),edge=subPath(fl,fl[1],fl[0]);
   stitchLines.push({pts:edge.map(p=>new THREE.Vector3(p[0],g.H+p[1],D/2+thick*1.5+0.03)),n:new THREE.Vector3(0,0,1)});
  }
 }
 // straps / handles
 const sw=g.S,tr=Math.max(0.25,sw*0.22);
 const fitCurve=(mk,len)=>{let lo=0.5,hi=300;for(let i=0;i<28;i++){const m=(lo+hi)/2;mk(m).getLength()<len?lo=m:hi=m}return mk((lo+hi)/2)};
 let strapTop=null;
 const strapM=len=>{const m=mat(1,1,0,'strap');const rx=len*0.1,ry=0.2;m.map.repeat.set(rx,ry);if(m.bumpMap)m.bumpMap.repeat.set(rx,ry);return m};
 const strapAdd=(c,len,rad,seg)=>{if(hasChain()){chainAlong(c,group);if(st.chain==='woven')add(new THREE.TubeGeometry(c,seg,0.28,8,false),strapM(len))}else add(new THREE.TubeGeometry(c,seg,rad,10,false),strapM(len))};
 if(g.s==='tote'||g.s==='box'){
  const a=g.Wt*0.22;
  for(const z of[g.D/2+tr,-g.D/2-tr]){
   const c=fitCurve(h=>new THREE.CatmullRomCurve3([[-a,g.H-4],[-a,g.H],[-a*0.85,g.H+h*0.6],[0,g.H+h],[a*0.85,g.H+h*0.6],[a,g.H],[a,g.H-4]].map(p=>new THREE.Vector3(p[0],p[1],z))),g.L);
   strapAdd(c,g.L,tr,120);
   if(z>0)strapTop=c.getPoint(0.5);
  }
 }else if(g.s==='twohandle'){
  const a=g.Wt*0.21,y0=g.H+thick*2,tr2=Math.max(0.45,sw*0.42);
  for(const z of[g.D/2-1.2,-g.D/2+1.2]){
   const c=fitCurve(h=>new THREE.CatmullRomCurve3([[-a,y0-1],[-a,y0],[-a*0.95,y0+h*0.6],[-a*0.5,y0+h*0.95],[0,y0+h],[a*0.5,y0+h*0.95],[a*0.95,y0+h*0.6],[a,y0],[a,y0-1]].map(p=>new THREE.Vector3(p[0],p[1],z))),g.L);
   add(new THREE.TubeGeometry(c,120,tr2,12,false),strapM(g.L));if(z>0)strapTop=c.getPoint(0.5);
   for(const x of[-a,a]){const tab=new THREE.Mesh(new THREE.BoxGeometry(tr2*3,0.4,1.6),mat(1,1,0,'strap'));tab.position.set(x,y0-0.5,z);tab.castShadow=true;group.add(tab)}
  }
 }else if(g.s==='tophandle'){
  const a=g.Wt*0.2,y0=g.H+thick*2.5,tr2=Math.max(0.45,sw*0.45);
  const c=fitCurve(h=>new THREE.CatmullRomCurve3([[-a,y0-1],[-a,y0],[-a*0.95,y0+h*0.6],[-a*0.5,y0+h*0.95],[0,y0+h],[a*0.5,y0+h*0.95],[a*0.95,y0+h*0.6],[a,y0],[a,y0-1]].map(p=>new THREE.Vector3(p[0],p[1],0))),g.L);
  add(new THREE.TubeGeometry(c,120,tr2,12,false),strapM(g.L));strapTop=c.getPoint(0.5);
  for(const x of[-a,a]){const tab=new THREE.Mesh(new THREE.BoxGeometry(tr2*3,0.4,g.D*0.5),mat(1,1,0,'strap'));tab.position.set(x,y0-0.6,0);tab.castShadow=true;group.add(tab)}
 }else if(g.s==='crossbody'||g.s==='bucket'){
  const x=g.Wt/2+tr;
  const c=fitCurve(h=>new THREE.CatmullRomCurve3([[-x,g.H-3],[-x,g.H],[-x*0.9,g.H+h*0.55],[-x*0.4,g.H+h*0.93],[0,g.H+h],[x*0.4,g.H+h*0.93],[x*0.9,g.H+h*0.55],[x,g.H],[x,g.H-3]].map(p=>new THREE.Vector3(p[0],p[1],0))),g.L);
  strapAdd(c,g.L,tr,200);strapTop=c.getPoint(0.5);
 }
 {const lp=logoPlace(st,g).pos;addLogo(g,group,leatherOf(st,hasFlap()&&(lp==='flap'||lp==='back')?'flap':'body').c)}addCharm(g,group);
 if(st.engrave&&(g.s==='tote'||g.s==='box')){const rv=new THREE.CylinderGeometry(0.42,0.42,0.18,24),pts=[[-g.Wt*0.22,g.H-3],[g.Wt*0.22,g.H-3]];
  for(const [x,y] of pts)for(const zs of[1,-1]){const r=new THREE.Mesh(rv,gold());r.rotation.x=Math.PI/2;r.position.set(x,y,zs*(g.D/2+0.7));group.add(r)}}
 if(hasFlap()&&st.clasp!=='none'){
  const zf=g.D/2+thick*1.5,yb=g.H-g.F;
  if(st.clasp==='turnlock'){
   const plate=new THREE.Mesh(new THREE.BoxGeometry(3.4,2.4,0.35),gold());plate.position.set(0,yb-0.2,g.D/2+0.2);group.add(plate);
   if(st.engrave)engraveDecal(group,2.6,1.0,new THREE.Vector3(0,yb-0.85,g.D/2+0.39));
   const ring=new THREE.Mesh(new THREE.TorusGeometry(1.1,0.22,10,28),gold());ring.scale.set(1.25,0.8,1);ring.position.set(0,yb+0.5,zf+0.15);group.add(ring);
   const bar=new THREE.Mesh(new THREE.BoxGeometry(0.55,1.7,0.55),gold());bar.position.set(0,yb+0.5,zf+0.5);group.add(bar);
  }else{const d=new THREE.Mesh(new THREE.CylinderGeometry(0.9,0.9,0.25,28),gold());d.rotation.x=Math.PI/2;d.position.set(0,yb+1.4,zf+0.12);group.add(d)}
 }
 R3.strap=strapTop;
 // saddle stitches
 if(stitchLines.length){
  const pitch=st.pitch/10,items=[];
  for(const sl of stitchLines){
   const pts=sl.closed?[...sl.pts,sl.pts[0]]:sl.pts;let carry=pitch/2;
   for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],seg=b.clone().sub(a),len=seg.length();if(!len)continue;const dir=seg.clone().normalize();
    let t=carry;while(t<len){const p=a.clone().addScaledVector(dir,t);let n;
     if(sl.n==='radial')n=new THREE.Vector3(p.x,0,p.z).normalize();else if(sl.n==='path')n=new THREE.Vector3(dir.y,-dir.x,0);else n=sl.n;
     items.push([p,dir,n]);t+=pitch}carry=t-len}
  }
  const cyl=new THREE.CylinderGeometry(0.055,0.055,pitch*0.8,5);
  const im=new THREE.InstancedMesh(cyl,new THREE.MeshStandardMaterial({color:['#d9b48a','#e6ded0'].includes(st.lcol)?0x8a5a2b:0xf1e6d0,roughness:.7}),items.length);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),sc=new THREE.Vector3(1,1,1);
  items.forEach(([p,dir,n],i)=>{const d=dir.clone().applyAxisAngle(n.clone().normalize(),0.45);q.setFromUnitVectors(up,d);m4.compose(p,q,sc);im.setMatrixAt(i,m4)});
  group.add(im);
 }
 // fit camera when the size changes much
 const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3()),cen=box.getCenter(new THREE.Vector3());
 R3.box={size,cen};
 if(R3.refit){R3.refit=false;camTo(R3.view)}
 buildHandles(g);
}
function camTo(v){
 if(!R3||!R3.box)return;R3.view=v;const {size,cen}=R3.box,r=Math.max(size.x,size.y,size.z)*0.5,dist=r/Math.tan(Math.PI*35/360)*1.3+10;
 const dir={front:[0,0.12,1],side:[1,0.12,0],three:[0.55,0.3,0.8],top:[0.001,1,0.25]}[v];const d=new THREE.Vector3(...dir).normalize();
 R3.ctr.target.copy(cen);R3.cam.position.copy(cen).addScaledVector(d,dist);R3.ctr.update();
 for(const b of document.querySelectorAll('#vbar [data-cam]'))b.setAttribute('aria-pressed',b.dataset.cam===v);
}
/* ---------- drag handles ---------- */
const NAMES={W:'Width',H:'Height',D:'Depth',T:'Top taper',R:'Corner radius',F:'Flap',FR:'Flap corners',L:'Strap'};
function handleDefs(g){
 const V=(x,y,z)=>new THREE.Vector3(x,y,z),hs=[],fz=g.D/2;
 if(g.s==='bucket'){
  hs.push({k:'W',p:V(g.W/2,0,0),a:V(1,0,0),f:p=>2*p.x});
  hs.push({k:'T',p:V(g.Wt/2,g.H,0),a:V(1,0,0),f:p=>(1-2*p.x/g.W)*100});
  hs.push({k:'H',p:V(0,g.H,g.Wt/2),a:V(0,1,0),f:p=>p.y});
 }else{
  hs.push({k:'W',p:V(g.W/2,0,0),a:V(1,0,0),f:p=>2*p.x});
  hs.push({k:'H',p:V(0,g.H,fz),a:V(0,1,0),f:p=>p.y});
  hs.push({k:'T',p:V(g.Wt/2,g.H,fz),a:V(1,0,0),f:p=>(1-2*p.x/g.W)*100});
  if(g.s!=='pouch')hs.push({k:'D',p:V(0,0,fz),a:V(0,0,1),f:p=>2*p.z});
  hs.push({k:'R',p:V(g.W/2-g.R,0,fz),a:V(-1,0,0),f:p=>g.W/2-p.x});
  if(hasFlap()){hs.push({k:'F',p:V(0,g.H-g.F,fz+0.5),a:V(0,-1,0),f:p=>g.H-p.y});hs.push({k:'FR',p:V(g.Wt/2-g.flapR,g.H-g.F,fz+0.6),a:V(-1,0,0),f:p=>g.Wt/2-p.x})}
 }
 if(R3.strap)hs.push({k:'L',p:R3.strap.clone(),a:V(0,1,0),rel:1,f:(p,p0)=>g.L+(p.y-p0.y)*2.2});
 return hs;
}
const rangeOf=k=>sliderFor(k,st.style)||{min:0,max:100,st:1};
function buildHandles(g){
 disposeTree(R3.hg);
 if(!R3.showH)return;
 const rad=Math.max(0.7,Math.max(g.W,g.H)*0.028);
 for(const h of handleDefs(g)){
  const m=new THREE.Mesh(new THREE.SphereGeometry(rad,20,14),new THREE.MeshBasicMaterial({color:new THREE.Color(0xf2c14e).convertSRGBToLinear(),depthTest:false,transparent:true}));
  m.position.copy(h.p);m.renderOrder=10;m.userData=h;R3.hg.add(m);
  const ring=new THREE.Mesh(new THREE.SphereGeometry(rad*1.35,20,14),new THREE.MeshBasicMaterial({color:0x2b1d14,depthTest:false,transparent:true,opacity:.55}));
  ring.position.copy(h.p);ring.renderOrder=9;R3.hg.add(ring);
  const arr=new THREE.Mesh(new THREE.ConeGeometry(rad*0.55,rad*1.4,12),new THREE.MeshBasicMaterial({color:new THREE.Color(0xf2c14e).convertSRGBToLinear(),depthTest:false,transparent:true}));
  arr.position.copy(h.p).addScaledVector(h.a,rad*2.3);arr.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),h.a);arr.renderOrder=10;R3.hg.add(arr);
 }
}

/* ---------- pattern sheet (SVG, mm) ---------- */
// Where a piece's labels go, as [x, y, width, height] in sheet mm: the middle of the piece, or,
// when it carries a logo marker, the biggest clear band beside the marker.
function labelSpot(o,L,ox,oy){
 const x0=o.ox+o.x0,y0=o.oy+o.y0,x1=x0+o.w,y1=y0+o.h,mid=[x0+o.w/2,y0+o.h/2,o.w,o.h];
 if(!L)return mid;
 const lx0=L.x*10+ox-L.w*5-2,lx1=L.x*10+ox+L.w*5+2,ly0=-L.y*10+oy-L.h*5-2,ly1=-L.y*10+oy+L.h*5+2;
 const bands=[[x0,y0,x1,ly0],[x0,ly1,x1,y1],[x0,y0,lx0,y1],[lx1,y0,x1,y1]].filter(([a,b,c,d])=>c>a&&d>b);
 if(!bands.length)return mid;
 const size=q=>(q[2]-q[0])*(q[3]-q[1]),[a,b,c,d]=bands.reduce((best,q)=>size(q)>size(best)?q:best);
 return[(a+c)/2,(b+d)/2,c-a,d-b];
}
// raw=true returns the inner markup and its mm viewBox, for tiled printing.
// paper lightly coloured by a piece's leather, so mixed pieces are easy to tell apart on screen
const tint=hex=>{const n=parseInt(hex.slice(1),16),m=(v,w)=>Math.round(v*0.2+w*0.8);return`rgb(${m(n>>16,246)},${m(n>>8&255,239)},${m(n&255,228)})`};
function sheetSVG(P,print,raw){
 const SH=60;
 // long straps are drawn shortened (cut them with a ruler); the DXF keeps full lengths
 P=P.map(p=>{const xs=p.poly.map(q=>q[0]),ys=p.poly.map(q=>q[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
  if(!p.spine||w<=SH+10)return p;
  const x0=Math.min(...xs),y0=Math.min(...ys),a=x0+SH/2,cut=w-SH,b=a+cut,mv=x=>x<=a?x:x>=b?x-cut:a,cl=q=>q.map(([x,y])=>[mv(x),y]);
  return{...p,cut:cl(p.cut),poly:cl(p.poly),stitch:p.stitch&&cl(p.stitch),holes:p.holes.filter(hh=>hh[0]<a-0.1||hh[0]>b+0.1).map(hh=>hh[0]>b?[hh[0]-cut,hh[1],hh[2],hh[3]]:hh),brk:[a,y0,h]}});
 const gap=12,pieces=P.map(p=>{const xs=p.cut.map(q=>q[0]*10),ys=p.cut.map(q=>-q[1]*10);return{p,x0:Math.min(...xs),y0:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}});
 const maxW=Math.max(print?560:700,...pieces.map(o=>o.w));
 const head=print?95:0;let x=0,y=head,rowH=0,W=print?60:0;
 for(const o of [...pieces].sort((a,b)=>b.h-a.h)){if(x>0&&x+o.w>maxW){x=0;y+=rowH+gap;rowH=0}o.ox=x-o.x0;o.oy=y-o.y0;x+=o.w+gap;rowH=Math.max(rowH,o.h);W=Math.max(W,x)}
 const H=y+rowH,fs=print?5:Math.max(8,maxW/60);
 const path=(pts,ox,oy,closed=true)=>'M'+pts.map(q=>(q[0]*10+ox).toFixed(1)+' '+(-q[1]*10+oy).toFixed(1)).join('L')+(closed?'Z':'');
 let out='';
 if(print){
  out+=`<text x="0" y="10" font-size="9" font-weight="700">Hook &amp; Chain bag pattern · ${esc(STYLE_NAMES[st.style])}, ${esc(fmt(st.W))} wide</text><text x="0" y="20" font-size="4.5">Print at 100% scale (no "fit to page"). Check the square below measures 50 mm. Solid line: cut. Teal dashed: stitch line. Ticks: holes, about ${st.pitch} mm apart, spaced evenly between corners. Cut the number of copies shown on each piece.</text><rect x="0" y="30" width="50" height="50" fill="none" stroke="#000" stroke-width="0.4"/><text x="25" y="57" font-size="5" text-anchor="middle">50 mm</text>`;
 }
 let qid=0;
 for(const o of pieces){
  const {p,ox,oy}=o;
  out+=`<path d="${path(p.cut,ox,oy)}" fill="${print?'none':p.lining?'#e8f0ee':p.mat?tint(p.leather.c):'#f6efe4'}" stroke="${p.lining?'#3f6f68':'#261a12'}" stroke-width="${print?0.5:1.2}"${p.lining?' stroke-dasharray="6 2"':''}/>`;
  if(st.sa>0)out+=`<path d="${path(p.poly,ox,oy)}" fill="none" stroke="#261a12" stroke-width="0.4" stroke-dasharray="4 3"/>`;
  if(p.quilt&&st.quilt>0&&p.stitch){const id='q'+(print?'p':'s')+(qid++),q=st.quilt*10;let d='';
   const x0=o.ox+o.x0,y0=o.oy+o.y0,span=o.w+o.h;
   for(let t=-span;t<=span;t+=q){d+=`M${(x0+t).toFixed(1)} ${y0}l${o.h} ${o.h}M${(x0+o.w-t).toFixed(1)} ${y0}l${-o.h} ${o.h}`}
   out+=`<clipPath id="${id}"><path d="${path(p.stitch,ox,oy)}"/></clipPath><path d="${d}" clip-path="url(#${id})" stroke="#8a5a2b" stroke-width="${print?0.3:0.7}" stroke-dasharray="2 1.5" fill="none"/>`}
  if(!p.nostitch&&p.stitch)out+=`<path d="${path(p.stitch,ox,oy,!p.stitchOpen)}" fill="none" stroke="#1f9e8f" stroke-width="${print?0.3:0.8}" stroke-dasharray="3 2"/>`;
  let hd='';const hl=print?0.9:1.3;
  for(const h of p.holes){const cx=h[0]*10+ox,cy=-h[1]*10+oy,a=Math.atan2(-h[3],h[2])+0.8;hd+=`M${(cx-Math.cos(a)*hl).toFixed(1)} ${(cy-Math.sin(a)*hl).toFixed(1)}L${(cx+Math.cos(a)*hl).toFixed(1)} ${(cy+Math.sin(a)*hl).toFixed(1)}`}
  if(hd)out+=`<path d="${hd}" stroke="#261a12" stroke-width="${print?0.3:0.6}"/>`;
  if(p.folds)for(const fy of p.folds){const xs=[-p.foldW,p.foldW];const yy=-fy*10+oy;out+=`<line x1="${(Math.min(...xs)*10+ox).toFixed(1)}" x2="${(Math.max(...xs)*10+ox).toFixed(1)}" y1="${yy}" y2="${yy}" stroke="#c0613f" stroke-width="${print?0.4:1}" stroke-dasharray="8 4"/>`}
  if(p.logo){
   // the box is already turned with its piece; the label turns with it, reading the way the logo does
   const L=p.logo,rot=L.rot||0,lx=L.x*10+ox,ly=-L.y*10+oy,lw=L.w*10,lh=L.h*10,across=rot%180?lw:lh;
   out+=`<rect x="${(lx-lw/2).toFixed(1)}" y="${(ly-lh/2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" fill="none" stroke="#c0613f" stroke-width="${print?0.4:1}" stroke-dasharray="3 2"/><text x="${lx.toFixed(1)}" y="${(ly+Math.min(across*0.2,4)).toFixed(1)}" font-size="${Math.min(across*0.5,print?5:fs)}" text-anchor="middle" fill="#c0613f" font-weight="700"${rot?` transform="rotate(${rot} ${lx.toFixed(1)} ${ly.toFixed(1)})"`:''}>H&amp;C logo</text>`}
  if(p.brk){const bx=p.brk[0]*10+ox,by=-(p.brk[1])*10+oy,bh=p.brk[2]*10;out+=`<path d="M${bx-4} ${by+3}l4 ${-(bh+6)/2}l-4 ${-(bh+6)/2}h8l4 ${(bh+6)/2}l-4 ${(bh+6)/2}z" fill="#fff" stroke="#261a12" stroke-width="${print?0.3:0.6}"/>`}
  const [cx,cy,bw,bh]=labelSpot(o,p.logo,ox,oy),small=bh<fs*4.5,fit=(t,ff)=>Math.min(ff,bw/(t.length*0.56)),lab1=`${p.name} · cut ${p.count} · ${p.mat?p.mat+' · ':''}${p.dims}${p.brk?' full length, shortened here':''}${p.spine?' · ↔ along the spine':''}`,f=small?fit(lab1,Math.min(fs,bh*0.42)):fit('Cut '+p.count+' · '+(p.mat?p.mat+' · ':'')+p.dims,fs);
  // on a shortened strap the label crosses the break mark, so it gets a paper-coloured outline
  const halo=p.brk?` paint-order="stroke" stroke="${print?'#fff':'#f6efe4'}" stroke-width="${(f*0.35).toFixed(2)}" stroke-linejoin="round"`:'';
  if(small)out+=`<text x="${cx}" y="${cy+f*0.35}" font-size="${f}" text-anchor="middle" font-weight="600"${halo}>${esc(lab1)}</text>`;
  else out+=`<text x="${cx}" y="${cy-f*0.6}" font-size="${f*1.25}" text-anchor="middle" font-weight="700">${esc(p.name)}</text><text x="${cx}" y="${cy+f*0.9}" font-size="${f}" text-anchor="middle">Cut ${p.count} · ${p.mat?esc(p.mat)+' · ':''}${esc(p.dims)}</text>${p.note&&p.note.length*f*0.45<bw?`<text x="${cx}" y="${cy+f*2.3}" font-size="${f*0.8}" text-anchor="middle" fill="#6f5d4f">${esc(p.note)}</text>`:''}`;
 }
 const pad=print?10:6;
 if(raw)return{inner:out,x:-pad,y:-pad,w:W+2*pad,h:H+2*pad,boxes:[[0,0,60,head],...pieces.map(o=>[o.ox+o.x0,o.oy+o.y0,o.w,o.h])]};
 return`<svg xmlns="http://www.w3.org/2000/svg" ${print?`width="${W+2*pad}mm" height="${H+2*pad}mm"`:''} viewBox="${-pad} ${-pad} ${W+2*pad} ${H+2*pad}" font-family="Outfit, Arial, sans-serif" fill="#261a12">${out}</svg>`;
}

/* ---------- controls ---------- */
// Each function brings its part of the form up to date. Buttons and options are built once,
// or again only when the set of choices changes, so focus and open menus are never lost.
const press=(box,sel,on)=>{for(const b of box.querySelectorAll(sel))b.setAttribute('aria-pressed',on(b))};
function segs(){for(const id of['style','units'])press($(id),'button',b=>st[id]===b.dataset.v)}
const SIZE2={25:[25,19,13],30:[30,22,16],35:[35,25,18],40:[40,30,21]};
function sizes(){
 const on=st.style==='tophandle'||st.style==='twohandle',list=st.style==='twohandle'?[25,30,35,40]:[25,28,32,35],el=$('sizes');el.hidden=!on;
 if(!on)return;
 const key=list.join();if(el.dataset.key!==key){el.dataset.key=key;el.innerHTML=list.map(w=>`<button data-w="${w}">${w} cm</button>`).join('')}
 press(el,'button',b=>st.W===+b.dataset.w);
}
function sliders(){
 const el=$('sliders');
 if(el.dataset.key!==st.style){
  el.dataset.key=st.style;
  el.innerHTML=SL.filter(s=>!s.show||s.show(st.style)).map(s=>`<div class="row"><label class="k" for="sl${s.k}">${s.l}</label><output id="o${s.k}"></output><input type="range" id="sl${s.k}" data-k="${s.k}" data-pct="${s.pct||''}" min="${s.min}" max="${s.max}" step="${s.st}" value="${st[s.k]}">${s.tip?`<span class="tip" style="grid-column:1/-1;margin-top:-2px">${s.tip}</span>`:''}</div>`).join('');
 }
 for(const inp of el.querySelectorAll('input')){const k=inp.dataset.k;if(+inp.value!==st[k])inp.value=st[k];inp.previousElementSibling.textContent=inp.dataset.pct?(st[k]>0?'+':'')+st[k]+'%':fmt(+st[k])}
 $('edgeO').textContent=mm(st.edge);$('saO').textContent=st.sa?mm(st.sa):'none';
}
// the part of the bag the leather and colour pickers change: 'all' or one of PARTS
let editPart='all';
const cur=()=>leatherOf(st,editPart==='all'?'body':editPart);
const colourName=c=>(LCOL.find(x=>x[1]===c)||['Custom'])[0];
function parts(){
 const list=partsFor(st);if(editPart!=='all'&&!list.includes(editPart))editPart='all';
 const el=$('parts'),mixed=isMixed(st),key=list.join()+'|'+st.style+'|'+list.map(p=>Object.values(leatherOf(st,p)).join()).join();
 if(el.dataset.key!==key){el.dataset.key=key;
  el.innerHTML=`<button data-p="all">Whole bag</button>`+list.map(p=>{const L=leatherOf(st,p);return`<button data-p="${p}"><i style="background:${L.c}" aria-hidden="true"></i>${esc(partName(p,st.style))}</button>`}).join('')}
 press(el,'button',b=>b.dataset.p===editPart);
 const L=cur(),note=$('partNote');
 if(editPart==='all')note.innerHTML=mixed?`This bag mixes ${new Set(list.map(p=>Object.values(leatherOf(st,p)).join())).size} leathers. A choice here sets the whole bag to it; choose a part to change only that part.`:'Choose a part to give it its own leather or colour.';
 else{const same=editPart!=='body'&&L.t===st.ltype&&L.c===st.lcol;
  note.innerHTML=`<b>${esc(partName(editPart,st.style))}:</b> ${esc(LT[L.t].n)}, ${esc(colourName(L.c).toLowerCase())}.${same?' Same as the body.':''}${editPart==='flap'?' On this bag the back and flap are cut in one piece.':''}${editPart!=='body'&&!same?' <button class="linkbtn" id="partReset">Match the body</button>':''}`}
 $('mixW').hidden=st.style==='pouch';
 if(!$('mixes').children.length)$('mixes').innerHTML=MIXES.map((m,i)=>`<button data-i="${i}"><span class="mixsw" aria-hidden="true">${['body','sides','flap','strap'].map(p=>`<i style="background:${(m[p]||m.body)[1]}"></i>`).join('')}</span><b>${esc(m.n)}</b><small>${esc(m.d)}</small></button>`).join('');
}
function ltypes(){
 const el=$('ltypes'),L=cur();
 if(!el.children.length)el.innerHTML=Object.entries(LT).map(([k,t])=>`<button data-v="${k}"><canvas aria-hidden="true"></canvas>${esc(t.n)}</button>`).join('');
 // the swatches show each leather in the chosen colour, lit like the samples
 if(el.dataset.col!==L.c){el.dataset.col=L.c;leatherThumbs(el,L.c)}
 press(el,'button',b=>L.t===b.dataset.v);
 const t=LT[L.t];$('ltNote').textContent=`${t.look}. ${t.feel}`;
}
function swatches(){
 if(!$('colors').children.length)$('colors').innerHTML=LCOL.map(([n,c])=>`<button style="background:${c}" aria-label="${n}" title="${n}" data-c="${c}"></button>`).join('');
 if(!$('edges').children.length)$('edges').innerHTML=EDGE.map(([n,c])=>`<button style="background:${c||'conic-gradient(#b8763e 0 50%,#f6efe4 0)'}" aria-label="${n}" title="${n}" data-c="${c}"></button>`).join('');
 press($('colors'),'button',b=>b.dataset.c===cur().c);press($('edges'),'button',b=>b.dataset.c===st.edgeCol);
}
function fillSelects(){
 $('thick').innerHTML=THICK.map(([m,o])=>`<option value="${m}">${m.toFixed(1)} mm (${o} oz)</option>`).join('');
 $('pitch').innerHTML=PITCH.map(p=>`<option value="${p}">${p} mm${p===3.85?' (classic)':''}</option>`).join('');
 $('logo').innerHTML=LOGOS.map(([v,t,f])=>`<button data-v="${v}" style="font-family:'${f}',serif">${v==='badge'?'<span style="font-size:13px;border:2px solid currentColor;border-radius:50%;padding:6px 4px;display:inline-block">H&amp;C</span>':v==='word'?'<span style="font-size:12px;letter-spacing:.08em">HOOK &amp; CHAIN</span>':t}<small>${v==='none'?'No logo':LNAME[v]}</small></button>`).join('');
}
function syncForm(){
 $('thick').value=st.thick;$('pitch').value=st.pitch;$('edge').value=st.edge;$('sa').value=st.sa;
 press($('seamType'),'button',b=>st.seamType===b.dataset.v);
 $('seamTip').textContent=SEAM_TIPS[st.seamType];$('lining').value=st.lining;$('pocket').value=st.pocket;
 press($('ends'),'button',b=>st.ends===b.dataset.v);
 $('punchW').hidden=st.ends!=='rounded';$('punch').value=st.punch;$('punchO').textContent=mm(st.punch);
 $('endsW').hidden=st.style==='pouch'&&st.pocket!=='slip';
 press($('logo'),'button',b=>st.logo===b.dataset.v);
 $('logoOpts').hidden=st.logo==='none';
 const opts=[['auto','Best spot'],['front','Front centre'],...(hasFlap()?[['flap','On the flap']]:[]),['corner','Lower corner'],['back','Back']].filter(o=>st.style!=='bucket'||o[0]==='auto'||o[0]==='front'),lp=$('logoPos'),key=opts.map(o=>o[0]).join();
 if(lp.dataset.key!==key){lp.dataset.key=key;lp.innerHTML=opts.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}
 lp.value=opts.some(o=>o[0]===st.logoPos)?st.logoPos:'auto';
 $('finish').value=st.finish;$('hwFinish').value=st.hwFinish;$('charm').value=st.charm;$('engrave').checked=st.engrave;$('logoSize').value=st.logoSize;$('logoSizeO').textContent=fmt(st.logoSize);
 $('quilt').value=st.quilt;$('chain').value=st.chain;$('clasp').value=st.clasp;
 $('chainW').hidden=!chainStyles.includes(st.style);$('claspW').hidden=!hasFlap();
}

/* ---------- the pattern ---------- */
let last=null;
const gapText=([a,b])=>Math.abs(b-a)<0.05?`${a.toFixed(2)} mm apart`:`${a.toFixed(2)}–${b.toFixed(2)} mm apart`;
function renderPattern(){
 const body=$('patBody'),figs=$('figs');
 const r=buildPattern(st),g=r.g;last=r;
 $('dims').textContent=g.s==='bucket'?`Ø ${fmt(g.W)} base · ${fmt(g.H)} tall`:`${fmt(g.W)} wide · ${fmt(g.H)} tall${g.s!=='pouch'?' · '+fmt(g.D)+' deep':''}`;
 const lt=LT[st.ltype],sqft=r.sqft,pieces=r.P.filter(p=>!p.lining).reduce((a,p)=>a+p.count,0),linPieces=r.P.filter(p=>p.lining).reduce((a,p)=>a+p.count,0);
 $('patH').textContent=`Cut ${pieces} pieces from about ${sqft.toFixed(1)} sq ft of leather${linPieces?`, plus ${linPieces} in lining`:''}`;
 $('patLead').textContent=`${r.P.length} pattern pieces drawn to scale, with ${st.sa>0?`a ${mm(st.sa)} seam allowance outside the stitch line`:`the stitch line ${mm(st.edge)} in`} and holes about every ${st.pitch} mm, spaced so both sides of every seam line up. ${r.mixed?`Cut from ${r.leathers.length} leathers, listed under Leather to buy; each area includes that leather's own extra for waste and matching.`:`Cut from ${lt.n.toLowerCase()}; the area includes ${Math.round((lt.waste-1)*100)}% extra for waste${lt.waste>1.35?' and pattern matching':''}.`} Lay straps along the spine, where hide stretches least.`;
 figs.innerHTML=[[sqft.toFixed(1)+' sq ft',(r.mixed?r.leathers.length+' leathers':lt.n.toLowerCase())+', '+st.thick+' mm'],[r.holes.toLocaleString(),'stitching holes to punch'],[fmtL(r.thread),'waxed thread, saddle stitch'],[pieces,'pieces to cut']].map(([b,s])=>`<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
 const fitRows=r.fits.map(c=>`<li class="${c.ok?'':'off'}"><span>${esc(c.name)}<br><span class="tip">${esc(c.detail)}</span></span><b>${c.ok?'Fits':'Check'}</b></li>`).join('');
 const seamRows=r.seams.map(s=>s.joined
  ?`<li><span>${esc(s.n)}<br><span class="tip">${fmt(s.l)} of stitch line, holes ${gapText(s.gaps)}</span></span><b>${s.h} holes each side</b></li>`
  :`<li><span>${esc(s.n)}<br><span class="tip">${fmt(s.l)} of stitch line</span></span><b>${s.h} holes</b></li>`).join('');
 body.innerHTML=`<div class="cols"><div id="sheet">${sheetSVG(r.P,false)}</div><div>
 ${fitRows?`<h3 style="margin-top:0">Hardware and fit check</h3><ul class="seams">${fitRows}</ul>`:''}
 <h3${fitRows?'':' style="margin-top:0"'}>Seams and hole counts</h3><ul class="seams">${seamRows}</ul><p class="tip">Both sides of each seam are punched from the same stitch line, so their holes match one for one, with a hole on every corner. Prick through the printed marks, or walk the iron from corner to corner: each run is spaced evenly, within a fraction of a millimetre of the iron. Glue the edges together with contact cement before stitching.</p>
 ${r.mixed?`<h3>Leather to buy</h3><ul class="seams">${r.leathers.map(L=>`<li><span><i class="dot" style="background:${L.c}"></i>${esc(LT[L.t].n)}, ${esc(colourName(L.c).toLowerCase())}<br><span class="tip">${esc(L.pieces.join(', '))} · includes ${Math.round((LT[L.t].waste-1)*100)}% extra</span></span><b>${L.sqft.toFixed(1)} sq ft</b></li>`).join('')}</ul><p class="tip">One thickness, ${st.thick} mm, is used for every part, so the seams stitch evenly. Ask your supplier to split each leather to it.</p>`:''}
 ${[...new Set(r.leathers.map(L=>L.t))].map(t=>`<h3>Working with ${esc(LT[t].n.toLowerCase())}</h3><ul class="seams">${LT[t].tips.map(x=>`<li><span>${esc(x)}</span></li>`).join('')}</ul>`).join('')}
 ${r.hw.length?`<h3>Hardware and supplies</h3><ul class="seams">${r.hw.map(([n,v])=>`<li><span>${esc(n)}<br><span class="tip">${esc(v)}</span></span></li>`).join('')}</ul>`:''}
 <h3>Cut list</h3><ul class="seams">${r.P.map(p=>`<li><span>${p.mat?`<i class="dot" style="background:${p.leather.c}"></i>`:''}${esc(p.name)}<br><span class="tip">${p.mat?esc(p.mat)+' · ':''}${esc(p.dims)}${p.note?' · '+esc(p.note):''}</span></span><b>× ${p.count}</b></li>`).join('')}</ul></div></div>`;
}
const fileBase=()=>`hook-and-chain-${st.style}-${Math.round(st.W)}cm`;
// the pattern is drawn on the first frame; until then there is nothing to save
const ready=()=>{if(!last)toast('The pattern is still being drawn. Try again in a moment.');return !!last};
function downloadSVG(){if(!ready())return;downloadBlob(fileBase()+'-pattern.svg',sheetSVG(last.P,true),'image/svg+xml');toast('Pattern saved. Print it at 100% scale.')}
function downloadDXF(){if(!ready())return;downloadBlob(fileBase()+'-pattern.dxf',buildDXF(last.P),'application/dxf');toast('DXF saved, in millimetres, one outline per piece to cut.')}
function printPattern(){
 if(!ready())return;
 const res=printTiles(sheetSVG(last.P,true,true),$('paper').value);
 toast(`Printing ${res.count} ${res.paper} page${res.count>1?'s':''} (${res.rows} × ${res.cols}). Trim and tape along the orange dashed lines.`);
}
async function copySVG(){
 if(!ready())return;
 try{await navigator.clipboard.writeText(sheetSVG(last.P,true));toast('Copied')}catch(e){toast('Copy was blocked by the browser')}
}

/* ---------- design files ---------- */
function saveDesign(){
 const data=JSON.stringify({app:'hook-and-chain-bag-planner',version:1,savedAt:new Date().toISOString(),design:st},null,2);
 downloadBlob(fileBase()+'.json',data,'application/json');toast('Design saved. Open it again with “Open design”.');
}
// swap in a whole new design as one undo step
function replaceDesign(next){
 clearTimeout(update.t);commit();
 st=sanitize(next);commit();
 if(R3)R3.refit=true;update();
}
function openDesign(file){
 const reader=new FileReader();
 reader.onload=()=>{
  try{
   const parsed=JSON.parse(reader.result),design=parsed&&parsed.design;
   if(!design||!STYLES[design.style])throw new Error('not a bag planner design');
   replaceDesign(design);toast('Opened '+file.name+'. Press Undo to go back to your last design.',4000);
  }catch(e){toast('That file is not a bag planner design.')}
 };
 reader.onerror=()=>toast('Could not read that file.');
 reader.readAsText(file);
}

/* ---------- saving, undo and redraw ---------- */
function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(st))}catch(e){}}
let raf=0;
let dragging=null;
const hist=[],redo=[];let lastSnap=JSON.stringify(st);
function commit(){const now=JSON.stringify(st);if(now===lastSnap)return;hist.push(lastSnap);if(hist.length>80)hist.shift();redo.length=0;lastSnap=now;undoBtns()}
function undoBtns(){$('undo').disabled=!hist.length&&JSON.stringify(st)===lastSnap;$('redo').disabled=!redo.length}
function restore(snap){const prevStyle=st.style;st=JSON.parse(snap);lastSnap=snap;if(R3&&st.style!==prevStyle)R3.refit=true;update();undoBtns()}
function undo(){clearTimeout(update.t);commit();if(!hist.length)return;redo.push(lastSnap);restore(hist.pop())}
function redoStep(){clearTimeout(update.t);commit();if(!redo.length)return;hist.push(lastSnap);restore(redo.pop())}
function update(){
 cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{segs();sizes();sliders();parts();ltypes();swatches();syncForm();syncLeathers(leatherView());build3D();if(!dragging)renderPattern();save();undoBtns()});
 if(!dragging){clearTimeout(update.t);update.t=setTimeout(commit,400)}
}

/* ---------- events ---------- */
const pick=(e,fn)=>{const b=e.target.closest('button');if(b)fn(b)};
$('style').onclick=e=>pick(e,b=>{st.style=b.dataset.v;if(R3)R3.refit=true;Object.assign(st,STYLES[st.style]);update()});
$('sizes').onclick=e=>pick(e,b=>{const w=+b.dataset.w;if(st.style==='twohandle'){const [W,H,D]=SIZE2[w];Object.assign(st,{W,H,D,T:14,R:1.5,F:Math.round(H*0.42*2)/2,L:w+8,S:1.5})}else Object.assign(st,{W:w,H:Math.round(w*0.79*2)/2,D:Math.round(w*0.36*2)/2,T:18,R:1.5,F:Math.round(w*0.34*2)/2,L:Math.round((w*0.8+10)*2)/2,S:1.5});update()});
$('units').onclick=e=>pick(e,b=>{st.units=b.dataset.v;update()});
$('sliders').addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;st[k]=+e.target.value;update()});
$('colors').onclick=e=>pick(e,b=>chooseColour(b.dataset.c));
$('quilt').onchange=e=>{st.quilt=+e.target.value;update()};
$('chain').onchange=e=>{st.chain=e.target.value;update()};
// the body's leather sets the thickness and, for suede, a turned-seam allowance
function bodyLeather(k){st.ltype=k;st.thick=LT[k].thick;if(k==='suede'&&!st.sa)st.sa=7;if(k!=='suede'&&st.sa===7)st.sa=0}
// set one setting ('T' leather or 'C' colour) for the part being edited.
// A part matching the body follows it ('' in its setting); changing the body leaves other parts as they were.
function choosePart(kind,v){
 const bodyKey=kind==='T'?'ltype':'lcol',others=PARTS.filter(p=>p!=='body');
 if(editPart==='all'){for(const p of others)st[p+kind]='';if(kind==='T')bodyLeather(v);else st.lcol=v}
 else if(editPart==='body'){for(const p of others)if(!st[p+kind])st[p+kind]=st[bodyKey];if(kind==='T')bodyLeather(v);else st.lcol=v}
 else st[editPart+kind]=v;
 for(const p of others)if(st[p+kind]===st[bodyKey])st[p+kind]='';
 update();
}
const chooseLeather=k=>choosePart('T',k),chooseColour=c=>choosePart('C',c);
// the leather samples show and change the part being edited
const leatherView=()=>({...st,ltype:cur().t,lcol:cur().c});
$('ltypes').onclick=e=>pick(e,b=>chooseLeather(b.dataset.v));
$('parts').onclick=e=>pick(e,b=>{editPart=b.dataset.p;update()});
$('partNote').onclick=e=>{if(e.target.id!=='partReset')return;st[editPart+'T']='';st[editPart+'C']='';update()};
function applyMix(m){bodyLeather(m.body[0]);st.lcol=m.body[1];
 for(const p of PARTS.filter(p=>p!=='body')){const v=m[p]||m.body;st[p+'T']=v[0]===st.ltype?'':v[0];st[p+'C']=v[1]===st.lcol?'':v[1]}
 editPart='all';update();
 const miss=mixMissing(m);
 toast(`${m.n}: ${m.d}.`+(miss.length?` This style has no ${miss.map(p=>p==='flap'?'flap':partName(p,st.style).toLowerCase()).join(' or ')}, so that part won't show; try Top handle.`:'')+' Press Undo to go back.',miss.length?6000:3500)}
// parts a mix colours that the current style doesn't have
const mixMissing=m=>PARTS.filter(p=>p!=='body'&&m[p]&&!partsFor({...st}).includes(p));
$('mixes').onclick=e=>pick(e,b=>applyMix(MIXES[+b.dataset.i]));
initLeathers({get:leatherView,chooseLeather,chooseColour,pause:on=>{if(R3)R3.paused=on}});
$('logo').onclick=e=>pick(e,b=>{st.logo=b.dataset.v;update()});
$('finish').onchange=e=>{st.finish=e.target.value;update()};
$('logoPos').onchange=e=>{st.logoPos=e.target.value;update()};
$('logoSize').oninput=e=>{st.logoSize=+e.target.value;update()};
$('hwFinish').onchange=e=>{st.hwFinish=e.target.value;update()};
$('charm').onchange=e=>{st.charm=e.target.value;update()};
$('engrave').onchange=e=>{st.engrave=e.target.checked;update()};
$('clasp').onchange=e=>{st.clasp=e.target.value;update()};
$('edges').onclick=e=>pick(e,b=>{st.edgeCol=b.dataset.c;update()});
$('thick').onchange=e=>{st.thick=+e.target.value;update()};
$('pitch').onchange=e=>{st.pitch=+e.target.value;update()};
$('edge').oninput=e=>{st.edge=+e.target.value;update()};
$('sa').oninput=e=>{st.sa=+e.target.value;update()};
$('seamType').onclick=e=>pick(e,b=>{st.seamType=b.dataset.v;if(st.seamType==='turned')st.sa=Math.max(st.sa,6);else st.sa=0;update()});
$('lining').onchange=e=>{st.lining=e.target.value;update()};
$('pocket').onchange=e=>{st.pocket=e.target.value;update()};
$('ends').onclick=e=>pick(e,b=>{st.ends=b.dataset.v;update()});
$('punch').oninput=e=>{st.punch=+e.target.value;update()};
$('dlSvg').onclick=downloadSVG;$('dlDxf').onclick=downloadDXF;$('printTiles').onclick=printPattern;$('cp').onclick=copySVG;
$('saveDesign').onclick=saveDesign;
$('openDesign').onclick=()=>$('designFile').click();
$('designFile').onchange=e=>{const f=e.target.files[0];if(f)openDesign(f);e.target.value=''};
// no "are you sure?" box: a new bag is one undo step away from the old one
$('newDesign').onclick=()=>{
 if(Object.keys(DEFAULTS).every(k=>st[k]===DEFAULTS[k])){toast('This is already a new bag.');return}
 replaceDesign(DEFAULTS);toast('Started a new bag. Press Undo to get your last design back.',4000);
};
try{const paper=localStorage.getItem(STORE_KEY+'-paper');if(paper)$('paper').value=paper}catch(e){}
$('paper').onchange=e=>{try{localStorage.setItem(STORE_KEY+'-paper',e.target.value)}catch(_){}};

// redraw the logos once the web fonts have arrived
document.fonts?.ready?.then(()=>Promise.all(['italic 700 40px "Playfair Display"','40px "Great Vibes"','40px "Bebas Neue"','700 40px Cinzel'].map(f=>document.fonts.load(f).catch(()=>{})))).then(()=>{for(const k in logoCache)delete logoCache[k];update()});
fillSelects();init3D();if(R3)R3.showH=true;update();
$('undo').onclick=undo;
$('redo').onclick=redoStep;
// Ctrl/Cmd+Z undoes and Ctrl/Cmd+Shift+Z (or Ctrl+Y) redoes, except while typing in a text field
const typing=el=>!!el&&(el.isContentEditable||el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&!/^(range|checkbox|radio|button|submit|reset|color|file)$/i.test(el.type)));
addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.altKey||typing(document.activeElement))return;
 const k=e.key.toLowerCase();
 if(k==='z'){e.preventDefault();e.shiftKey?redoStep():undo()}
 else if(k==='y'&&e.ctrlKey&&!e.metaKey){e.preventDefault();redoStep()}
});
for(const b of document.querySelectorAll('#vbar [data-cam]'))b.onclick=()=>camTo(b.dataset.cam);
$('vHandles').onclick=()=>{if(!R3)return;R3.showH=!R3.showH;$('vHandles').setAttribute('aria-pressed',R3.showH);build3D()};
if(R3){
 const view=$('view'),ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),tip=$('tip');
 const aim=e=>{const r=R3.renderer.domElement.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ndc,R3.cam);return r};
 const hit=e=>{aim(e);const hs=R3.hg.children.filter(o=>o.userData.k);return ray.intersectObjects(hs)[0]?.object};
 const showTip=(e,k)=>{const r=view.getBoundingClientRect();tip.style.display='block';tip.style.left=(e.clientX-r.left+16)+'px';tip.style.top=(e.clientY-r.top-38)+'px';tip.textContent=NAMES[k]+' '+(k==='T'?(st.T>0?'+':'')+st.T+'%':fmt(st[k]))};
 view.addEventListener('pointerdown',e=>{
  if(e.target.closest('#vbar'))return;
  const o=hit(e);if(!o)return;
  e.stopPropagation();e.preventDefault();
  const h=o.userData,camDir=R3.cam.getWorldDirection(new THREE.Vector3());
  let n=camDir.clone().addScaledVector(h.a,-camDir.dot(h.a));if(n.lengthSq()<1e-4)n=new THREE.Vector3(0,1,0);n.normalize();
  dragging={h,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(n,h.p),p0:h.p.clone(),id:e.pointerId,v0:st[h.k],s0:R3.box?Math.max(R3.box.size.x,R3.box.size.y):0};
  view.setPointerCapture(e.pointerId);R3.ctr.enabled=false;view.style.cursor='grabbing';showTip(e,h.k);
 },true);
 view.addEventListener('pointermove',e=>{
  if(!dragging){if(e.pointerType==='mouse'){const o=hit(e);view.style.cursor=o?'grab':'';if(o)showTip(e,o.userData.k);else tip.style.display='none'}return}
  aim(e);const q=new THREE.Vector3();if(!ray.ray.intersectPlane(dragging.plane,q))return;
  const {h,p0}=dragging,proj=p0.clone().addScaledVector(h.a,q.clone().sub(p0).dot(h.a));
  const rg=rangeOf(h.k);let v=h.rel?dragging.v0+(proj.y-p0.y)*2.2:h.f(proj,p0);
  v=Math.round(Math.min(rg.max,Math.max(rg.min,v))/rg.st)*rg.st;v=+v.toFixed(2);
  if(v!==st[h.k]){st[h.k]=v;update()}showTip(e,h.k);
 });
 const end=e=>{if(!dragging)return;const s0=dragging.s0;dragging=null;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(R3.box&&Math.abs(Math.max(R3.box.size.x,R3.box.size.y)-s0)>s0*0.2)camTo(R3.view)}));R3.ctr.enabled=true;view.style.cursor='';tip.style.display='none';try{view.releasePointerCapture(e.pointerId)}catch(_){}update()};
 view.addEventListener('pointerup',end);view.addEventListener('pointercancel',end);
 view.addEventListener('pointerleave',()=>{if(!dragging)tip.style.display='none'});
}

/* ---------- install as an app, and offline ---------- */
setupInstall($('install'),toast);
keepOffline();

/* ---------- links from the front page: planner.html#style=tote or #mix=2 ---------- */
{const h=new URLSearchParams(location.hash.slice(1)),sty=h.get('style'),mx=MIXES[+h.get('mix')];
 if(sty&&STYLES[sty]||h.has('mix')&&mx){
  clearTimeout(update.t);commit();
  if(sty&&STYLES[sty]){st.style=sty;Object.assign(st,STYLES[sty]);if(R3)R3.refit=true}
  if(h.has('mix')&&mx){if(mixMissing(mx).length){st.style='tophandle';Object.assign(st,STYLES.tophandle);if(R3)R3.refit=true}applyMix(mx)}
  else update();
  history.replaceState(null,'',location.pathname+location.search);
 }}

