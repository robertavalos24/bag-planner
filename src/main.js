import * as THREE_CORE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { downloadBlob, buildDXF, printTiles } from './exports.js';
import { STYLES, STYLE_NAMES, SL, MAT, EDGE, THICK, PITCH, SEAM_TIPS, LNAME, DEFAULTS, CONE_M, hasFlap as flapStyle, chainStyles, sliderFor, PARTS, partName, partsFor, leatherOf, isMixed, isCrochet, paletteOf, nearestColour, colourName, MIXES } from './data.js';
import { sanitize } from './design.js';
import { buildBag, disposeTree, resetLogos } from './bag3d.js';
import { studioEnvironment, frameTop, STAND_TOP, GROUND_R, GROUND_Y, KEY, keyLight, RIM, dirOf, FLOOR_SHADE, groundUniforms, setGroundShadow, fadeGroundShadow, EXPOSURE, AMBIENT, HEAD } from './studio.js';
import { frameTime, easeShare } from './motion.js';
import { FINGER, CATCH, dotRad, topDotOut, nearestDot, cornerDot, sideDotY, settledDot } from './dots.js';
import { leatherThumbs, initLeathers, syncLeathers } from './leather-view.js';
import { fadingHint } from './hint.js';
import { setupInstall, keepOffline } from './app-shell.js';
import { geo, buildPattern, formats, logoOnCrochet } from './pattern.js';

const THREE = { ...THREE_CORE, OrbitControls };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- the design ---------- */
// the app's first name, kept: a new key would lose the designs already saved in people's browsers
const STORE_KEY='hc-bag-planner';
// a new bag: the default design with a twist lock on its flap, as most flap bags have
const START={...DEFAULTS,clasp:'turnlock'};
let st={...START};
try{const s=JSON.parse(localStorage.getItem(STORE_KEY)||'null');if(s&&s.style)st=sanitize(s)}catch(e){}

/* ---------- helpers ---------- */
const fmt=(cm,d)=>formats(st.units).fmt(cm,d);
const fmtL=cm=>formats(st.units).fmtL(cm);
const mm=v=>formats(st.units).mm(v);
const toast=(t,ms=2400)=>{const e=$('toast');e.textContent=t;e.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.opacity=0,ms)};
const hasFlap=()=>flapStyle(st.style);

/* ---------- 3D ---------- */
let R3=null;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const smooth=u=>u*u*(3-2*u);
function init3D(){
 try{
  const view=$('view'),renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.VSMShadowMap;renderer.shadowMap.autoUpdate=false; // a soft shadow, cast when the bag changes (recast)
  renderer.outputEncoding=THREE.sRGBEncoding;
  view.prepend(renderer.domElement);
  // a photographer's studio: a dim room whose cards show in the leather (studio.js), and one lamp, the key, up to
  // the left in front. It stands close, so its light falls off across the bag and a flat panel is not one flat tone,
  // and it is broad, so its shadow is soft: the flap's on the front, the handles' on the lid, the bag's on the stand.
  // build3D sets it for each bag (keyLight). A light from behind picks out the far edges, and lifts the back (RIM).
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(32,1,1,2000);
  scene.add(new THREE.HemisphereLight(0xffffff,0xd9d0c4,AMBIENT));
  scene.environment=studioEnvironment(renderer);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=EXPOSURE;
  const sun=new THREE.SpotLight(0xfff6ea,1,0,KEY.cone*Math.PI/180,1,1);sun.castShadow=true;sun.shadow.mapSize.set(512,512);sun.shadow.radius=8;sun.shadow.focus=0.7;
  sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.03;scene.add(sun);scene.add(sun.target);
  const rim=new THREE.DirectionalLight(0xffffff,RIM.light);rim.position.set(...dirOf(RIM.az,RIM.el).map(v=>v*100));scene.add(rim);
  // a light that looks where the camera looks, turned up as the bag opens, so the inside can be seen
  const head=new THREE.PointLight(0xfff6ea,0,0);cam.add(head);scene.add(cam);
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,96),new THREE.MeshStandardMaterial({color:new THREE.Color('#fffaf1').convertSRGBToLinear(),roughness:0.92,envMapIntensity:0.6}));plinth.receiveShadow=true;scene.add(plinth);
  // the ground shows only the bag's shadow, as deep as the lamp's light is strong there: it fades away behind the bag (studio.js)
  const floor=new THREE.ShadowMaterial({opacity:FLOOR_SHADE}),floorU=groundUniforms();floor.onBeforeCompile=sh=>fadeGroundShadow(sh,floorU);
  const ground=new THREE.Mesh(new THREE.CircleGeometry(GROUND_R,64),floor);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const ctr=new THREE.OrbitControls(cam,renderer.domElement);ctr.enableDamping=true;ctr.maxPolarAngle=Math.PI*0.5;ctr.minDistance=20;ctr.maxDistance=500;
  const group=new THREE.Group();scene.add(group);
  const hg=new THREE.Group();scene.add(hg);
  R3={renderer,scene,cam,ctr,group,hg,sun,head,plinth,ground,floorU,refit:true,view:'three',open:0,openTo:0,fly:null,clear:1,stale:false,cast:true}; // stale: the picture is to be drawn again (redraw), first when there is a bag; cast: and the shadow cast again (recast)
  ctr.addEventListener('start',()=>{R3.fly=null}); // taking hold of the view stops a camera move
  ctr.addEventListener('change',redraw); // the view turned by hand, or easing to rest after it
  // the graphics card given back to the page: three.js sends again what was made from numbers, but the two pictures
  // this context drew went with the card, the room's light (asked for again) and the shadow (cast again)
  renderer.domElement.addEventListener('webglcontextrestored',()=>{scene.environment=studioEnvironment(renderer);recast()});
  const draw=()=>{R3.stale=false;renderer.shadowMap.needsUpdate=R3.cast;R3.cast=false;renderer.render(scene,cam)};
  // The toolbar lies over the foot of the picture: the picture is lifted by half the room it takes, so the bag
  // stands in the middle of what is left above it. Nothing else lies over the picture.
  let sized=''; // the width, height and clear band the picture was last sized for
  const size=()=>{const c=renderer.domElement,w=c.clientWidth,h=c.clientHeight;if(!w||!h){sized='';return}
   const narrow=w<560,under=Math.min(h*0.4,$('vbar').offsetHeight+(narrow?16:26));
   // the toolbar is watched for its height: when only its width has changed (Open now reads Close), all is as it was
   const now=w+' '+h+' '+under;if(now===sized)return;sized=now;
   R3.clear=1-under/h;
   renderer.setSize(w,h,false);cam.aspect=w/h;cam.setViewOffset(w,h,0,Math.round(under/2),w,h);
   // the shape dots are larger on a narrow picture (dots.js)
   if(narrow!==R3.narrow){R3.narrow=narrow;if(R3.bag)buildHandles(geo(st))}
   // a new size wipes the picture, and comes after the frame's turn to draw: drawn again at once, it never shows wiped
   if(R3.bag)draw()};
  size();const watch=new ResizeObserver(size);for(const el of [renderer.domElement,$('vbar')])watch.observe(el);
  // The picture is drawn when something in it has changed (redraw() asks for a frame), not on every frame: a bag
  // standing still costs nothing. Nor is it drawn while the samples are open over it; what changed meanwhile is
  // drawn when they close.
  let then=performance.now();
  const loop=now=>{
   const dt=frameTime(now,then);then=now; // a slow frame counts for its real length, so moves keep their pace (motion.js)
   if(R3.open!==R3.openTo&&R3.bag){
    const d=R3.openTo-R3.open,step=calm()?1:dt/1.15;
    R3.open=Math.abs(d)<=step?R3.openTo:R3.open+Math.sign(d)*step;
    R3.bag.pose(R3.open);head.intensity=HEAD*R3.open;recast();
    if(!R3.open)buildHandles(geo(st)); // shut again: the shape dots come back
   }
   if(R3.fly){const f=R3.fly;f.u=Math.min(1,f.u+(calm()?1:dt/0.9));const k=smooth(f.u);
    cam.position.lerpVectors(f.p0,f.p1,k);ctr.target.lerpVectors(f.t0,f.t1,k);redraw();if(f.u>=1)R3.fly=null}
   ctr.dampingFactor=easeShare(dt);ctr.update(); // a turn by hand eases to rest in the same time whatever the pace of the frames
   if(!R3.paused)hinted.tick(dt); // the hint fades by itself after a few seconds of being seen (hint.js)
   if(R3.stale&&!R3.paused)draw();requestAnimationFrame(loop)};
  requestAnimationFrame(loop);
 }catch(e){console.error(e);$('err').style.display='grid';R3=null}
}
// A link straight to the Inside tab (planner.html#tab=inside) is followed before there is a bag to open:
// ask for the 3D picture to be drawn again: whatever changes what it shows calls this
function redraw(){if(R3)R3.stale=true}
// and for the bag's shadow to be cast again first: whatever changes the bag or moves it calls this. The shadow is a
// picture of its own, a fifth of the work of a frame, and a turn of the view leaves it as it was.
function recast(){if(R3){R3.cast=true;R3.stale=true}}
// showTab sets this, and the bag opens as soon as it is built.
let openFirst=false;
// The bag itself is built by bag3d.js. Here: fit the camera and the lamp to it, and place the drag handles.
function build3D(){
 if(!R3)return;
 R3.bag=buildBag(st,R3.group);R3.strap=R3.bag.strapTop;recast();
 // the bag's extent, without the soft shadow round its base; and without a long shoulder strap, which the view
 // shows rising from the bag and then going out of the picture, so the bag fills the view
 const measure=(shutTop=null)=>{
  const all=new THREE.Box3(),bag=new THREE.Box3();R3.group.updateMatrixWorld(true);
  R3.group.traverse(o=>{if(!o.isMesh||o.userData.nofit)return;const gm=o.geometry;if(!gm.boundingBox)gm.computeBoundingBox();const b=gm.boundingBox.clone().applyMatrix4(o.matrixWorld);all.union(b);if(!o.userData.strap&&!o.userData.onParts)bag.union(b)});
  const box=all.clone();box.max.y=frameTop(all.max.y,bag.max.y,bag.min.y,shutTop);
  return{top:box.max.y,size:box.getSize(new THREE.Vector3()),cen:box.getCenter(new THREE.Vector3()),whole:all.getSize(new THREE.Vector3()),foot:Math.max(bag.max.x-bag.min.x,bag.max.z-bag.min.z)};
 };
 // measured closed and open (a lid stands up, handles fall outwards), then set as far open as it is now; the open
 // picture takes in no more strap than the closed one did
 const shut=measure();R3.bag.pose(1);const wide=measure(shut.top);R3.bag.pose(R3.open);
 R3.box=shut;R3.boxOpen=wide;
 // the plinth: a low round stand a little wider than the bag
 const pr=Math.ceil(shut.foot*0.52+4);R3.plinth.scale.set(pr,1.6,pr);R3.plinth.position.y=STAND_TOP-0.8;R3.ground.position.y=GROUND_Y; // its top a hair under the bag's base (studio.js)
 // the lamp: set for the closed bag's size, so every bag is lit alike (studio.js)
 const k=keyLight([shut.cen.x,shut.cen.y,shut.cen.z],Math.max(shut.size.x,shut.size.y,shut.size.z)/2),sun=R3.sun;
 sun.position.set(...k.position);sun.target.position.copy(shut.cen);sun.distance=k.distance;sun.decay=k.decay;sun.intensity=k.intensity;
 sun.shadow.camera.near=k.near;sun.shadow.camera.updateProjectionMatrix();setGroundShadow(R3.floorU,k,[shut.cen.x,shut.cen.y,shut.cen.z]);
 if(R3.refit){R3.refit=false;camTo(R3.openTo?'inside':R3.view,false)}
 buildHandles(geo(st));
 openBtn();
 if(openFirst){openFirst=false;setOpen(true);tabOpened=true}
}
const LOGOS=[['none','None','Plus Jakarta Sans'],['serif','H&amp;C','Playfair Display'],['script','H&amp;C','Great Vibes'],['block','H&amp;C','Bebas Neue'],['mono','HC','Cinzel'],['badge','◯','Cinzel'],['word','HOOK &amp; CHAIN','Cinzel']];
// where the camera stands for each view, as a direction from the bag; 'inside' looks down into the open bag
const VIEWS={front:[0,0.12,1],side:[1,0.12,0],three:[0.55,0.3,0.8],top:[0.001,1,0.25],inside:[0.16,0.86,0.6]};
// turn to a view: at once, or (glide) in a short move
function camTo(v,glide=!calm()){
 if(!R3||!R3.box)return;
 redraw();
 if(v!=='inside')R3.view=v;
 const {size,cen}=v==='inside'?R3.boxOpen:R3.box,r=Math.max(size.x,size.y,size.z)*0.5,dist=r/(Math.tan(Math.PI*32/360)*Math.min(R3.clear,R3.cam.aspect))*1.2+10; // fit the narrower side of the view that is clear of the toolbar
 const d=new THREE.Vector3(...VIEWS[v]).normalize(),p1=cen.clone().addScaledVector(d,dist);
 if(glide&&R3.cam.position.lengthSq()>0)R3.fly={p0:R3.cam.position.clone(),p1,t0:R3.ctr.target.clone(),t1:cen.clone(),u:0};
 else{R3.fly=null;R3.ctr.target.copy(cen);R3.cam.position.copy(p1);R3.ctr.update()}
 for(const b of document.querySelectorAll('#vbar [data-cam]'))b.setAttribute('aria-pressed',!R3.openTo&&b.dataset.cam===v);
}
/* ---------- opening the bag ---------- */
const OPENS={flap:['Open bag','Close bag'],zip:['Unzip','Zip up'],handles:['Look inside','Close'],top:['Look inside','Close']};
function openBtn(){
 const b=$('openBag');if(!R3||!R3.bag){b.hidden=true;return}
 b.textContent=OPENS[R3.bag.opens][R3.openTo];b.setAttribute('aria-pressed',!!R3.openTo);
}
// The shape dots mark the closed bag, so none show on an open one, and Reshape is not pressed then: pressing it
// closes the bag to show them.
function reshapeBtn(){$('vHandles').setAttribute('aria-pressed',!!R3&&R3.showH&&!R3.openTo)}
// open or close the bag and turn the view to match: down into it, or back to the view it was opened from
function setOpen(on){
 if(!R3||!R3.bag||!!R3.openTo===!!on)return;
 R3.openTo=on?1:0;
 if(calm()){R3.open=R3.openTo;R3.bag.pose(R3.open);R3.head.intensity=HEAD*R3.open;recast()}
 camTo(on?'inside':R3.view);
 buildHandles(geo(st));openBtn();reshapeBtn();hint();
}
// What a drag does, said over the foot of the picture. It goes at the first touch of the picture, or by itself after a
// few seconds, so it is never in the way of the bag for long, and comes back when what it says changes: the bag opened,
// or the dots put away.
const hinted=fadingHint($('hint'));
function hint(){
 hinted.say(!R3?'':R3.openTo?'Drag to look around inside. Pinch or scroll to zoom.':R3.showH?'Drag a dot to reshape, or the bag to turn it.':'Drag the bag to turn it. Pinch or scroll to zoom.');
}
/* ---------- drag handles ---------- */
const NAMES={W:'Width',H:'Height',D:'Depth',T:'Top taper',R:'Corner radius',TR:'Top corners',F:'Flap',FR:'Flap corners',L:'Strap'};
function handleDefs(g,rad){
 const V=(x,y,z)=>new THREE.Vector3(x,y,z),hs=[],fz=g.D/2;
 if(g.s==='bucket'){
  hs.push({k:'W',p:V(g.W/2,0,0),a:V(1,0,0),f:p=>2*p.x});
  hs.push({k:'T',p:V(g.Wt/2,g.H,0),a:V(1,0,0),f:p=>(1-2*p.x/g.W)*100});
  hs.push({k:'H',p:V(0,g.H,g.Wt/2),a:V(0,1,0),f:p=>p.y});
 }else{
  // the taper's dot sits where the side ends, below a rounded top; the rounding's dot outside the middle of the curve,
  // far enough that the two can be told apart while the top is still square (dots.js)
  const ys=g.back.spring,out=topDotOut(rad);
  // the width's dot stands on the side, above the base corner: on the corner it stood beside the corner's own dot, seen from the front
  {const yw=sideDotY(g.R,out,ys),kw=1+(g.Wt/g.W-1)*yw/g.H;hs.push({k:'W',p:V(g.W*kw/2,yw,0),a:V(1,0,0),f:p=>2*p.x/kw})}
  hs.push({k:'H',p:V(0,g.H,fz),a:V(0,1,0),f:p=>p.y});
  hs.push({k:'T',p:V((g.W+(g.Wt-g.W)*ys/g.H)/2,ys,fz),a:V(1,0,0),f:p=>(1-2*p.x/g.W)*100*g.H/ys});
  {const c=cornerDot(g.Wt/2,g.H,g.topR,out);hs.push({k:'TR',p:V(c.x,c.y,fz),a:V(c.ax,c.ay,0),f:p=>c.radiusAt(p.x,p.y)})}
  if(g.s!=='pouch')hs.push({k:'D',p:V(0,0,fz),a:V(0,0,1),f:p=>2*p.z});
  hs.push({k:'R',p:V(g.W/2-g.R,0,fz),a:V(-1,0,0),f:p=>g.W/2-p.x});
  if(hasFlap()){
   // both sit just under the flap's edge, the length handle well to the left, so neither covers the clasp
   const low=0.5,flat=Math.max(0,g.flapW/2-g.flapR),xF=-Math.max(2.4,Math.min(g.Wt*0.3,flat*0.8));
   hs.push({k:'F',p:V(xF,g.H-g.F-low,fz+0.7),a:V(0,-1,0),f:p=>g.H-low-p.y});
   hs.push({k:'FR',p:V(g.flapW/2-g.flapR,g.H-g.F-low,fz+0.7),a:V(-1,0,0),f:p=>g.flapW/2-p.x});
  }
 }
 if(R3.strap)hs.push({k:'L',p:R3.strap.clone(),a:V(0,1,0),rel:1,f:(p,p0)=>g.L+(p.y-p0.y)*2.2});
 // a soft bag has settled as it stands: each dot stands where its spot of the bag now is (dots.js; the strap's is given there)
 const warp=R3.bag&&R3.bag.slouch;
 for(const h of hs)if(!h.rel){const s=settledDot(h.p.toArray(),warp);h.p.fromArray(s.p);h.off=V(...s.off)}
 return hs;
}
// how far the top can round depends on the bag's other sizes, so it stops where the bag's curve does
const rangeOf=k=>{const s=sliderFor(k,st.style)||{min:0,max:100,st:1};return k==='TR'?{...s,max:Math.max(1,Math.min(s.max,Math.floor(geo(st).topMax/s.st)*s.st))}:s};
// small white dots ringed in teal, each with an arrow the way it drags; a bigger unseen ball round each takes the touch
function buildHandles(g){
 disposeTree(R3.hg);redraw();
 if(!R3.showH||R3.openTo||R3.open)return; // none while the bag is open or still closing: they mark its closed shape
 const rad=dotRad(g.W,g.H,R3.narrow),flat=(color,o={})=>new THREE.MeshBasicMaterial({color:new THREE.Color(color).convertSRGBToLinear(),depthTest:false,transparent:true,toneMapped:false,...o});
 for(const h of handleDefs(g,rad)){
  const ring=new THREE.Mesh(new THREE.SphereGeometry(rad*1.45,20,14),flat('#008080'));
  ring.position.copy(h.p);ring.renderOrder=9;R3.hg.add(ring);
  const dot=new THREE.Mesh(new THREE.SphereGeometry(rad,20,14),flat('#ffffff'));
  dot.position.copy(h.p);dot.renderOrder=10;R3.hg.add(dot);
  const arr=new THREE.Mesh(new THREE.ConeGeometry(rad*0.62,rad*1.5,12),flat('#008080'));
  arr.position.copy(h.p).addScaledVector(h.a,rad*2.6);arr.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),h.a);arr.renderOrder=10;R3.hg.add(arr);
  const grab=new THREE.Mesh(new THREE.SphereGeometry(rad*CATCH,12,8),new THREE.MeshBasicMaterial({visible:false}));
  grab.position.copy(h.p);grab.userData=h;R3.hg.add(grab);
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
// paper lightly coloured by a piece's material, so mixed pieces are easy to tell apart on screen
const INK='#1C1917',PAPER='#F5F2EC';
const tint=hex=>{const n=parseInt(hex.slice(1),16),m=(v,w)=>Math.round(v*0.2+w*0.8);return`rgb(${m(n>>16,245)},${m(n>>8&255,242)},${m(n&255,236)})`};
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
  const cut=P.some(p=>!p.crochet),worked=P.some(p=>p.crochet);
  out+=`<text x="0" y="10" font-size="9" font-weight="700">Stitch Draft bag pattern · ${esc(STYLE_NAMES[st.style])}, ${esc(fmt(st.W))} wide</text><text x="0" y="20" font-size="4.5">Print at 100% scale (no "fit to page"). Check the square below measures 50 mm.${cut?` Solid line: cut. Teal dashed: stitch line. Ticks: holes, about ${st.pitch} mm apart, spaced evenly between corners.`:''}${worked?' Dotted outline: crochet to this size, do not cut.':''} Make the number of copies shown on each piece.</text><rect x="0" y="30" width="50" height="50" fill="none" stroke="#000" stroke-width="0.4"/><text x="25" y="57" font-size="5" text-anchor="middle">50 mm</text>`;
 }
 let qid=0;
 for(const o of pieces){
  const {p,ox,oy}=o;
  // a crochet piece is an outline to work to, drawn in dots; a lining piece is dashed
  if(p.crochet)out+=`<path d="${path(p.cut,ox,oy)}" fill="${print?'none':tint(p.leather.c)}" stroke="${INK}" stroke-width="${print?0.7:1.6}" stroke-linecap="round" stroke-dasharray="0.1 ${print?2.2:4}"/>`;
  else out+=`<path d="${path(p.cut,ox,oy)}" fill="${print?'none':p.lining?'#E8F3F2':p.mat?tint(p.leather.c):PAPER}" stroke="${p.lining?'#006B6B':INK}" stroke-width="${print?0.5:1.2}"${p.lining?' stroke-dasharray="6 2"':''}/>`;
  if(st.sa>0&&!p.crochet)out+=`<path d="${path(p.poly,ox,oy)}" fill="none" stroke="${INK}" stroke-width="0.4" stroke-dasharray="4 3"/>`;
  if(p.quilt&&st.quilt>0&&p.stitch){const id='q'+(print?'p':'s')+(qid++),q=st.quilt*10;let d='';
   const x0=o.ox+o.x0,y0=o.oy+o.y0,span=o.w+o.h;
   for(let t=-span;t<=span;t+=q){d+=`M${(x0+t).toFixed(1)} ${y0}l${o.h} ${o.h}M${(x0+o.w-t).toFixed(1)} ${y0}l${-o.h} ${o.h}`}
   out+=`<clipPath id="${id}"><path d="${path(p.stitch,ox,oy)}"/></clipPath><path d="${d}" clip-path="url(#${id})" stroke="#8a5a2b" stroke-width="${print?0.3:0.7}" stroke-dasharray="2 1.5" fill="none"/>`}
  if(!p.nostitch&&p.stitch)out+=`<path d="${path(p.stitch,ox,oy,!p.stitchOpen)}" fill="none" stroke="#008080" stroke-width="${print?0.3:0.8}" stroke-dasharray="3 2"/>`;
  let hd='';const hl=print?0.9:1.3;
  for(const h of p.holes){const cx=h[0]*10+ox,cy=-h[1]*10+oy,a=Math.atan2(-h[3],h[2])+0.8;hd+=`M${(cx-Math.cos(a)*hl).toFixed(1)} ${(cy-Math.sin(a)*hl).toFixed(1)}L${(cx+Math.cos(a)*hl).toFixed(1)} ${(cy+Math.sin(a)*hl).toFixed(1)}`}
  if(hd)out+=`<path d="${hd}" stroke="${INK}" stroke-width="${print?0.3:0.6}"/>`;
  if(p.folds)for(const fy of p.folds){const xs=[-p.foldW,p.foldW];const yy=-fy*10+oy;out+=`<line x1="${(Math.min(...xs)*10+ox).toFixed(1)}" x2="${(Math.max(...xs)*10+ox).toFixed(1)}" y1="${yy}" y2="${yy}" stroke="#c0613f" stroke-width="${print?0.4:1}" stroke-dasharray="8 4"/>`}
  if(p.logo){
   // the box is already turned with its piece; the label turns with it, reading the way the logo does
   const L=p.logo,rot=L.rot||0,lx=L.x*10+ox,ly=-L.y*10+oy,lw=L.w*10,lh=L.h*10,across=rot%180?lw:lh;
   out+=`<rect x="${(lx-lw/2).toFixed(1)}" y="${(ly-lh/2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" fill="none" stroke="#c0613f" stroke-width="${print?0.4:1}" stroke-dasharray="3 2"/><text x="${lx.toFixed(1)}" y="${(ly+Math.min(across*0.2,4)).toFixed(1)}" font-size="${Math.min(across*0.5,print?5:fs)}" text-anchor="middle" fill="#c0613f" font-weight="700"${rot?` transform="rotate(${rot} ${lx.toFixed(1)} ${ly.toFixed(1)})"`:''}>H&amp;C logo</text>`}
  if(p.brk){const bx=p.brk[0]*10+ox,by=-(p.brk[1])*10+oy,bh=p.brk[2]*10;out+=`<path d="M${bx-4} ${by+3}l4 ${-(bh+6)/2}l-4 ${-(bh+6)/2}h8l4 ${(bh+6)/2}l-4 ${(bh+6)/2}z" fill="#fff" stroke="${INK}" stroke-width="${print?0.3:0.6}"/>`}
  // a leather piece says how many to cut; a crochet piece how many to make, and under that its stitch count
  const verb=p.crochet?'Crochet':'Cut',small3=p.crochet?p.work:p.note;
  const [cx,cy,bw,bh]=labelSpot(o,p.logo,ox,oy),small=bh<fs*4.5,fit=(t,ff)=>Math.min(ff,bw/(t.length*0.56)),lab1=`${p.name} · ${verb.toLowerCase()} ${p.count} · ${p.mat?p.mat+' · ':''}${p.dims}${p.brk?' full length, shortened here':''}${p.spine&&!p.crochet?' · ↔ along the spine':''}`,f=small?fit(lab1,Math.min(fs,bh*0.42)):fit(verb+' '+p.count+' · '+(p.mat?p.mat+' · ':'')+p.dims,fs);
  // on a shortened strap the label crosses the break mark, so it gets a paper-coloured outline
  const halo=p.brk?` paint-order="stroke" stroke="${print?'#fff':PAPER}" stroke-width="${(f*0.35).toFixed(2)}" stroke-linejoin="round"`:'';
  if(small)out+=`<text x="${cx}" y="${cy+f*0.35}" font-size="${f}" text-anchor="middle" font-weight="600"${halo}>${esc(lab1)}</text>`;
  else out+=`<text x="${cx}" y="${cy-f*0.6}" font-size="${f*1.25}" text-anchor="middle" font-weight="700">${esc(p.name)}</text><text x="${cx}" y="${cy+f*0.9}" font-size="${f}" text-anchor="middle">${verb} ${p.count} · ${p.mat?esc(p.mat)+' · ':''}${esc(p.dims)}</text>${small3&&small3.length*f*0.45<bw?`<text x="${cx}" y="${cy+f*2.3}" font-size="${f*0.8}" text-anchor="middle" fill="#6B6560">${esc(small3)}</text>`:''}`;
 }
 const pad=print?10:6;
 if(raw)return{inner:out,x:-pad,y:-pad,w:W+2*pad,h:H+2*pad,boxes:[[0,0,60,head],...pieces.map(o=>[o.ox+o.x0,o.oy+o.y0,o.w,o.h])]};
 return`<svg xmlns="http://www.w3.org/2000/svg" ${print?`width="${W+2*pad}mm" height="${H+2*pad}mm"`:''} viewBox="${-pad} ${-pad} ${W+2*pad} ${H+2*pad}" font-family="'Plus Jakarta Sans', Arial, sans-serif" fill="${INK}">${out}</svg>`;
}

/* ---------- controls ---------- */
// Each function brings its part of the form up to date. Buttons and options are built once,
// or again only when the set of choices changes, so focus and open menus are never lost.
const press=(box,sel,on)=>{for(const b of box.querySelectorAll(sel))b.setAttribute('aria-pressed',on(b))};
const low=s=>s[0].toLowerCase()+s.slice(1);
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
  el.innerHTML=SL.filter(s=>!s.show||s.show(st.style)).map(s=>`<div class="row"><label class="k" for="sl${s.k}">${s.l}</label><output id="o${s.k}"></output><input type="range" id="sl${s.k}" data-k="${s.k}" data-pct="${s.pct||''}" min="${s.min}" max="${s.max}" step="${s.st}" value="${st[s.k]}">${s.tip?`<span class="tip">${s.tip}</span>`:''}</div>`).join('');
 }
 for(const inp of el.querySelectorAll('input')){const k=inp.dataset.k;if(k==='TR')inp.max=Math.max(rangeOf(k).max,st.TR);if(+inp.value!==st[k])inp.value=st[k];inp.previousElementSibling.textContent=inp.dataset.pct?(st[k]>0?'+':'')+st[k]+'%':fmt(k==='TR'?geo(st).topR:+st[k])}
 $('edgeO').textContent=mm(st.edge);$('saO').textContent=st.sa?mm(st.sa):'none';
}
// the name card on the view: the style, what it is made of, and its size
function plate(){
 const g=geo(st),list=partsFor(st),names=[...new Set(list.map(p=>MAT[leatherOf(st,p).t].n))],col=colourName(st.lcol);
 $('pName').textContent=STYLE_NAMES[st.style];
 $('pMat').textContent=!isMixed(st)?`${names[0]} in ${col==='Custom'?'your own colour':col.toLowerCase()}`
  :names.length===1?`${names[0]} in ${new Set(list.map(p=>leatherOf(st,p).c)).size} colours`
  :names.length===2?`${names[0]} with ${low(names[1])}`:`${names[0]}, ${names.slice(1,-1).map(low).join(', ')} and ${low(names.at(-1))}`;
 $('dims').textContent=g.s==='bucket'?`Ø ${fmt(g.W)} base, ${fmt(g.H)} tall`:`${fmt(g.W)} wide, ${fmt(g.H)} tall${g.s!=='pouch'?', '+fmt(g.D)+' deep':''}`;
}
// the part of the bag the material and colour pickers change: 'all' or one of PARTS
let editPart='all';
const cur=()=>leatherOf(st,editPart==='all'?'body':editPart);
function parts(){
 const list=partsFor(st);if(editPart!=='all'&&!list.includes(editPart))editPart='all';
 const el=$('parts'),mixed=isMixed(st),key=list.join()+'|'+st.style+'|'+list.map(p=>Object.values(leatherOf(st,p)).join()).join();
 if(el.dataset.key!==key){el.dataset.key=key;
  el.innerHTML=`<button data-p="all">Whole bag</button>`+list.map(p=>{const L=leatherOf(st,p);return`<button data-p="${p}"><i style="background:${L.c}" aria-hidden="true"></i>${esc(partName(p,st.style))}</button>`}).join('')}
 press(el,'button',b=>b.dataset.p===editPart);
 const L=cur(),note=$('partNote');
 if(editPart==='all')note.innerHTML=mixed?`This bag mixes ${new Set(list.map(p=>Object.values(leatherOf(st,p)).join())).size} materials. A choice here sets the whole bag to it; choose a part to change only that part.`:'Choose a part to give it its own leather, crochet stitch or colour.';
 else{const same=editPart!=='body'&&L.t===st.ltype&&L.c===st.lcol;
  note.innerHTML=`<b>${esc(partName(editPart,st.style))}:</b> ${esc(MAT[L.t].n)}, ${esc(colourName(L.c).toLowerCase())}.${same?' Same as the body.':''}${editPart==='flap'?' On this bag the back and flap are made in one piece.':''}${editPart!=='body'&&!same?' <button class="linkbtn" id="partReset">Match the body</button>':''}`}
}
// the materials, in three groups, each a small lit sample; short names, so they sit on one or two lines
const GROUPS=[['Calfskin and suede',k=>!MAT[k].exotic&&!MAT[k].crochet],['Exotic skins',k=>MAT[k].exotic],['Crochet in T-shirt yarn',k=>MAT[k].crochet]];
const SHORT={pebbled:'Pebbled calf',fine:'Fine-grain calf',vegtan:'Vegetable-tanned',croc:'Croc-embossed',ostrich:'Ostrich-embossed',stingray:'Stingray',rib:'Braided rib'};
function ltypes(){
 const el=$('ltypes'),L=cur();
 if(!el.children.length)el.innerHTML=GROUPS.map(([n,f])=>`<h4>${n}</h4>`+Object.keys(MAT).filter(f).map(k=>`<button data-v="${k}" title="${esc(MAT[k].n)}"><canvas aria-hidden="true"></canvas>${esc(SHORT[k]||MAT[k].n)}</button>`).join('')).join('');
 // the swatches show each material in the chosen colour (or the nearest its own palette has), lit like the samples
 if(el.dataset.col!==L.t+L.c){el.dataset.col=L.t+L.c;leatherThumbs(el,L.c,isCrochet(L.t))}
 press(el,'button',b=>L.t===b.dataset.v);
 const t=MAT[L.t];$('ltNote').textContent=`${t.n}: ${low(t.look)}. ${t.feel}`;
}
function swatches(){
 const L=cur(),el=$('colors'),key=isCrochet(L.t)?'yarn':'leather';
 if(el.dataset.key!==key){el.dataset.key=key;el.innerHTML=paletteOf(L.t).map(([n,c])=>`<button style="background:${c}" aria-label="${n}" title="${n}" data-c="${c}"></button>`).join('')}
 if(!$('edges').children.length)$('edges').innerHTML=EDGE.map(([n,c])=>`<button style="background:${c||'conic-gradient(#b8763e 0 50%,#f5f2ec 0)'}" aria-label="${n}" title="${n}" data-c="${c}"></button>`).join('');
 press(el,'button',b=>b.dataset.c===L.c);press($('edges'),'button',b=>b.dataset.c===st.edgeCol);
 $('colName').textContent=colourName(L.c)+(key==='yarn'?' yarn':'');
 $('edgeName').textContent=(EDGE.find(x=>x[1]===st.edgeCol)||['Custom'])[0];
}
// the lookbook: every idea as a picture of the bag it was made on
const PICS=import.meta.glob('./home/mix*.jpg',{eager:true,query:'?url',import:'default'});
// parts an idea colours that the current style doesn't have
const mixMissing=m=>PARTS.filter(p=>p!=='body'&&m[p]&&!partsFor(st).includes(p));
const isLook=m=>!mixMissing(m).length&&partsFor(st).every(p=>{const L=leatherOf(st,p),v=m[p]||m.body;return L.t===v[0]&&L.c===v[1]});
function looks(){
 for(const kind of['leather','crochet']){
  const el=kind==='leather'?$('looksLeather'):$('looksCrochet');
  if(!el.children.length)el.innerHTML=MIXES.map((m,i)=>m.kind!==kind?'':`<button data-i="${i}" aria-pressed="false"><img src="${PICS[`./home/mix${i}.jpg`]||''}" alt="" width="420" height="525" loading="lazy"><b>${esc(m.n)}</b><small>${esc(m.d)}</small></button>`).join('');
  press(el,'button',b=>isLook(MIXES[+b.dataset.i]));
 }
}
function fillSelects(){
 $('thick').innerHTML=THICK.map(([m,o])=>`<option value="${m}">${m.toFixed(1)} mm (${o} oz)</option>`).join('');
 $('pitch').innerHTML=PITCH.map(p=>`<option value="${p}">${p} mm${p===3.85?' (classic)':''}</option>`).join('');
 $('logo').innerHTML=LOGOS.map(([v,t,f])=>`<button data-v="${v}" style="font-family:'${f}',serif">${v==='badge'?'<span style="font-size:12px;border:2px solid currentColor;border-radius:50%;padding:6px 4px;display:inline-block">H&amp;C</span>':v==='word'?'<span style="font-size:10px;letter-spacing:.06em">HOOK &amp; CHAIN</span>':t}<small>${v==='none'?'No logo':LNAME[v]}</small></button>`).join('');
}
const LINING_TIP={none:'The inside shows the flesh side of the leather, or the back of the crochet.',pigskin:'Thin, smooth and hard-wearing: the classic lining for a leather bag.',canvas:'Sturdy cotton that gives a soft bag some body.',microsuede:'Soft to the touch, and kind to what the bag carries.'};
const POCKET_TIP={none:'',slip:'An open pocket on the back wall, for a phone or cards.',zip:'A zipped pocket set into the back wall.'};
function syncForm(){
 $('thick').value=st.thick;$('pitch').value=st.pitch;$('edge').value=st.edge;$('sa').value=st.sa;
 press($('seamType'),'button',b=>st.seamType===b.dataset.v);
 $('seamTip').textContent=SEAM_TIPS[st.seamType];
 press($('liningSeg'),'button',b=>st.lining===b.dataset.v);press($('pocketSeg'),'button',b=>st.pocket===b.dataset.v);
 $('liningTip').textContent=LINING_TIP[st.lining];$('pocketTip').textContent=POCKET_TIP[st.pocket];
 $('insideNote').textContent=R3&&R3.openTo?'The bag is open so you can see what you choose here. Drag to look around inside it.':'Choose a lining or a pocket and the bag opens to show it.';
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
 // what crochet does not take: quilting, edge paint, a stamped logo, and the leather settings when no part is leather
 const list=partsFor(st),anyLeather=list.some(p=>!isCrochet(leatherOf(st,p).t)),anyCrochet=list.some(p=>isCrochet(leatherOf(st,p).t));
 $('quiltW').hidden=isCrochet(st.ltype);$('edgeW').hidden=!anyLeather;$('lopts').hidden=!anyLeather;
 $('finishW').hidden=st.logo!=='none'&&logoOnCrochet(st,geo(st));
 $('makingNote').textContent=!anyLeather?'This bag is all crochet, so there is no leather to cut or punch. Its stitch and row counts are in the pattern below.':anyCrochet?'How the leather parts are cut and stitched. The crochet parts follow their stitch and row counts in the pattern below.':'How the leather is cut and stitched. The pattern below follows these.';
}

/* ---------- the pattern ---------- */
let last=null;
const gapText=([a,b])=>Math.abs(b-a)<0.05?`${a.toFixed(2)} mm apart`:`${a.toFixed(2)}–${b.toFixed(2)} mm apart`;
const count=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
function renderPattern(){
 const body=$('patBody'),figs=$('figs');
 const r=buildPattern(st);last=r;
 const lt=MAT[st.ltype],sqft=r.sqft,sum=f=>r.P.filter(f).reduce((a,p)=>a+p.count,0);
 const cut=sum(p=>!p.lining&&!p.crochet),worked=sum(p=>p.crochet),linPieces=sum(p=>p.lining);
 const metres=Math.round(r.yarns.reduce((a,y)=>a+y.m,0)),cones=r.yarns.reduce((a,y)=>a+y.cones,0);
 const skins=r.leathers.filter(L=>L.skins).map(L=>`${L.skins} ${MAT[L.t].n.toLowerCase()} skin${L.skins>1?'s':''}`).join(' and ');
 const inLeather=cut?`ut ${count(cut,'piece')} from about ${sqft.toFixed(1)} sq ft of leather${skins?` (${skins})`:''}`:'',inYarn=worked?`rochet ${count(worked,'piece')} from about ${metres} m of yarn`:'';
 $('patH').textContent=(inLeather&&inYarn?`C${inLeather}, and c${inYarn}`:inLeather?'C'+inLeather:'C'+inYarn)+(linPieces?`, plus ${linPieces} in lining`:'');
 const oneLeather=r.leathers.length===1&&r.leathers[0],L1=oneLeather&&MAT[oneLeather.t];
 $('patLead').textContent=
  (cut?`The leather pieces are drawn to scale, with ${st.sa>0?`a ${mm(st.sa)} seam allowance outside the stitch line`:`the stitch line ${mm(st.edge)} in`} and holes about every ${st.pitch} mm, spaced so both sides of every seam line up. ${L1?`Cut from ${L1.n.toLowerCase()}; the area includes ${Math.round((L1.waste-1)*100)}% extra for waste${L1.waste>1.35?' and pattern matching':''}.${L1.skin?` ${L1.n} is sold by the skin, each about ${fmt(L1.skin.w,0)} × ${fmt(L1.skin.l,0)}.`:''}`:`Cut from ${r.leathers.length} leathers, listed under Leather to buy; each area includes that leather's own extra for waste and matching.`} Lay straps along the spine, where hide stretches least.`:'')
  +(worked?`${cut?' ':''}The crochet pieces are dotted outlines to work to, each with its stitch and row count for a medium T-shirt yarn. Crochet a 10 cm square first and adjust the counts if yours comes out bigger or smaller.`:'');
 figs.innerHTML=[
  ...(cut?[[sqft.toFixed(1)+' sq ft',(r.leathers.length>1?r.leathers.length+' leathers':L1.n.toLowerCase())+', '+st.thick+' mm'],[r.holes.toLocaleString(),'stitching holes to punch'],[fmtL(r.thread),'waxed thread, saddle stitch']]:[]),
  ...(worked?[[metres+' m',`T-shirt yarn, ${count(cones,'cone')}`]]:[]),
  [cut+worked,cut&&worked?`pieces: ${cut} to cut, ${worked} to crochet`:cut?'pieces to cut':'pieces to crochet'],
 ].map(([b,s])=>`<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
 const fitRows=r.fits.map(c=>`<li class="${c.ok?'':'off'}"><span>${esc(c.name)}<br><span class="tip">${esc(c.detail)}</span></span><b>${c.ok?'Fits':'Check'}</b></li>`).join('');
 // leather to leather: holes that match; leather to crochet: the leather's holes; crochet to crochet: no holes
 const seamRows=r.seams.map(s=>s.join==='yarn'
  ?`<li><span>${esc(s.n)}<br><span class="tip">${fmt(s.l)} of seam, joined in the bag's own yarn</span></span><b>No holes</b></li>`
  :s.join==='mixed'
  ?`<li><span>${esc(s.n)}<br><span class="tip">${fmt(s.l)} of stitch line, holes ${gapText(s.gaps)}; the crochet edge is sewn on through them</span></span><b>${s.h} holes in the leather</b></li>`
  :s.joined
  ?`<li><span>${esc(s.n)}<br><span class="tip">${fmt(s.l)} of stitch line, holes ${gapText(s.gaps)}</span></span><b>${s.h} holes each side</b></li>`
  :`<li><span>${esc(s.n)}<br><span class="tip">${fmt(s.l)} of stitch line</span></span><b>${s.h} holes</b></li>`).join('');
 const has=j=>r.seams.some(s=>s.join===j),seamNotes=[
  has('leather')?'Both sides of each leather seam are punched from the same stitch line, so their holes match one for one, with a hole on every corner. Prick through the printed marks, or walk the iron from corner to corner: each run is spaced evenly, within a fraction of a millimetre of the iron. Glue the edges together with contact cement before stitching.':'',
  has('mixed')?'Where crochet meets leather, punch the leather as drawn. Then sew the crochet edge to it with waxed thread, down through one hole and up through the next, catching the edge of the crochet at every stitch. Ease the crochet on; never stretch it to fit.':'',
  has('yarn')?'Join crochet to crochet with the same yarn: whip stitch with a blunt needle for a flat seam, or a row of slip stitch for a raised one.':''].filter(Boolean);
 const mats=[...new Set([...r.leathers,...r.yarns].map(L=>L.t))];
 body.innerHTML=`<div class="cols"><div id="sheet">${sheetSVG(r.P,false)}</div><div>
 ${fitRows?`<h3>Hardware and fit check</h3><ul class="seams">${fitRows}</ul>`:''}
 ${seamRows?`<h3>Seams and hole counts</h3><ul class="seams">${seamRows}</ul>${seamNotes.map(t=>`<p class="tip">${t}</p>`).join('')}`:''}
 ${r.mixed&&r.leathers.length?`<h3>Leather to buy</h3><ul class="seams">${r.leathers.map(L=>`<li><span><i class="dot" style="background:${L.c}"></i>${esc(MAT[L.t].n)}, ${esc(colourName(L.c).toLowerCase())}<br><span class="tip">${esc(L.pieces.join(', '))}; includes ${Math.round((MAT[L.t].waste-1)*100)}% extra</span></span><b>${L.sqft.toFixed(1)} sq ft${L.skins?`, ${count(L.skins,'skin')}`:''}</b></li>`).join('')}</ul>${r.leathers.length>1?`<p class="tip">One thickness, ${st.thick} mm, is used for every leather part, so the seams stitch evenly. Ask your supplier to split each leather to it.</p>`:''}`:''}
 ${r.yarns.length?`<h3>Yarn to buy</h3><ul class="seams">${r.yarns.map(Y=>`<li><span><i class="dot" style="background:${Y.c}"></i>${esc(MAT[Y.t].n)}, ${esc(colourName(Y.c).toLowerCase())}<br><span class="tip">${esc(Y.pieces.join(', '))}; includes 10% for tails, joins and the swatch</span></span><b>${Math.round(Y.m)} m, ${count(Y.cones,'cone')}</b></li>`).join('')}</ul><p class="tip">Counted for a medium T-shirt yarn of about ${CONE_M} m to the cone. Cones vary a good deal, so check yours against your swatch before you buy the lot.</p>`:''}
 ${mats.map(t=>`<h3>Working with ${esc(MAT[t].n.toLowerCase())}</h3><ul class="seams">${MAT[t].tips.map(x=>`<li><span>${esc(x)}</span></li>`).join('')}</ul>`).join('')}
 ${r.hw.length?`<h3>Hardware and supplies</h3><ul class="seams">${r.hw.map(([n,v])=>`<li><span>${esc(n)}<br><span class="tip">${esc(v)}</span></span></li>`).join('')}</ul>`:''}
 <h3>${worked?cut?'Cut and crochet list':'Crochet list':'Cut list'}</h3><ul class="seams">${r.P.map(p=>`<li><span>${p.mat?`<i class="dot" style="background:${p.leather.c}"></i>`:''}${esc(p.name)}<br><span class="tip">${p.mat?esc(p.mat)+'; ':''}${esc(p.dims)}${p.note?'; '+esc(p.note):''}</span></span><b>× ${p.count}</b></li>`).join('')}</ul></div></div>`;
 $('dlDxf').hidden=!cut&&!linPieces;
}
const fileBase=()=>`stitch-draft-${st.style}-${Math.round(st.W)}cm`;
// the pattern is drawn on the first frame; until then there is nothing to save
const ready=()=>{if(!last)toast('The pattern is still being drawn. Try again in a moment.');return !!last};
function downloadSVG(){if(!ready())return;downloadBlob(fileBase()+'-pattern.svg',sheetSVG(last.P,true),'image/svg+xml');toast('Pattern saved. Print it at 100% scale.')}
function downloadDXF(){if(!ready())return;downloadBlob(fileBase()+'-pattern.dxf',buildDXF(last.P),'application/dxf');toast(`DXF saved, in millimetres, one outline per piece to cut.${last.P.some(p=>p.crochet)?' Crochet pieces are left out.':''}`)}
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
 const data=JSON.stringify({app:'stitch-draft',version:1,savedAt:new Date().toISOString(),design:st},null,2);
 downloadBlob(fileBase()+'.json',data,'application/json');toast('Design saved. Open it again with Open.');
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
   if(!design||!STYLES[design.style])throw new Error('not a Stitch Draft design');
   replaceDesign(design);toast('Opened '+file.name+'. Undo brings your last design back.',4000);
  }catch(e){toast('That file is not a Stitch Draft design.')}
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
// undo and redo stand twice in the page, in the toolbar and beside the name for a phone: both pairs are kept alike
function undoBtns(){const off={undo:!hist.length&&JSON.stringify(st)===lastSnap,redo:!redo.length};for(const b of document.querySelectorAll('[data-do]'))b.disabled=off[b.dataset.do]}
function restore(snap){const prevStyle=st.style;st=JSON.parse(snap);lastSnap=snap;if(R3&&st.style!==prevStyle)R3.refit=true;update();undoBtns()}
function undo(){clearTimeout(update.t);commit();if(!hist.length)return;redo.push(lastSnap);restore(hist.pop())}
function redoStep(){clearTimeout(update.t);commit();if(!redo.length)return;hist.push(lastSnap);restore(redo.pop())}
function update(){
 cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{segs();sizes();sliders();parts();ltypes();swatches();looks();syncForm();plate();syncLeathers(leatherView());build3D();if(!dragging)renderPattern();save();undoBtns()});
 if(!dragging){clearTimeout(update.t);update.t=setTimeout(commit,400)}
}

/* ---------- tabs ---------- */
const TABS=['shape','materials','ideas','inside','details','making'];
let tab='shape',tabOpened=false; // tabOpened: the Inside tab opened the bag, so leaving it closes the bag again
function showTab(t,focus){
 tab=t;
 for(const b of $('tabs').children){const on=b.dataset.tab===t;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;if(on&&focus)b.focus()}
 for(const pane of document.querySelectorAll('#ctl .pane'))pane.hidden=pane.id!=='pane-'+t;
 openFirst=t==='inside'&&!(R3&&R3.bag);
 if(!R3)return;
 if(t==='inside'&&R3.bag&&!R3.openTo){setOpen(true);tabOpened=true}
 else if(t!=='inside'&&tabOpened){tabOpened=false;setOpen(false)}
 syncForm();
}
$('tabs').onclick=e=>{const b=e.target.closest('[role=tab]');if(b)showTab(b.dataset.tab)};
$('tabs').addEventListener('keydown',e=>{
 const i=TABS.indexOf(tab),n={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:TABS.length-1}[e.key];
 if(n===undefined)return;
 e.preventDefault();showTab(TABS[(n+TABS.length)%TABS.length],true);
});

/* ---------- events ---------- */
const pick=(e,fn)=>{const b=e.target.closest('button');if(b)fn(b)};
$('style').onclick=e=>pick(e,b=>{st.style=b.dataset.v;if(R3)R3.refit=true;Object.assign(st,STYLES[st.style]);update()});
$('sizes').onclick=e=>pick(e,b=>{const w=+b.dataset.w;if(st.style==='twohandle'){const [W,H,D]=SIZE2[w];Object.assign(st,{W,H,D,T:14,R:1.5,F:Math.round(H*0.42*2)/2,L:w+8,S:1.5})}else Object.assign(st,{W:w,H:Math.round(w*0.79*2)/2,D:Math.round(w*0.36*2)/2,T:18,R:1.5,F:Math.round(w*0.34*2)/2,L:Math.round((w*0.8+10)*2)/2,S:1.5});update()});
$('units').onclick=e=>pick(e,b=>{st.units=b.dataset.v;update()});
$('sliders').addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;st[k]=+e.target.value;update()});
$('colors').onclick=e=>pick(e,b=>chooseColour(b.dataset.c));
$('quilt').onchange=e=>{st.quilt=+e.target.value;update()};
$('chain').onchange=e=>{st.chain=e.target.value;update()};
// a leather body sets the leather thickness and, for suede, a turned-seam allowance; a crochet body leaves both alone
function bodyLeather(k){
 const was=st.ltype;st.ltype=k;
 if(isCrochet(k)){if(was==='suede'&&st.sa===7)st.sa=0;return}
 st.thick=MAT[k].thick;if(k==='suede'&&!st.sa)st.sa=7;if(k!=='suede'&&st.sa===7)st.sa=0;
}
// Set one thing ('T' material or 'C' colour) for the part being edited, or for the whole bag.
// Leather and yarn come in different colours: a part that changes from one to the other takes the nearest colour
// of its new palette, and a colour chosen for the whole bag goes to each part in its own palette.
// A part that ends up the same as the body follows it from then on ('' in its setting).
function choosePart(kind,v){
 const targets=editPart==='all'?PARTS:[editPart],yarn=isCrochet(cur().t),next={};
 for(const p of PARTS){
  let {t,c}=leatherOf(st,p);
  if(targets.includes(p)){
   if(kind==='T'){if(isCrochet(v)!==isCrochet(t))c=nearestColour(paletteOf(v),c);t=v}
   else c=isCrochet(t)===yarn?v:nearestColour(paletteOf(t),v);
  }
  next[p]={t,c};
 }
 if(next.body.t!==st.ltype)bodyLeather(next.body.t);
 st.lcol=next.body.c;
 for(const p of PARTS.slice(1)){st[p+'T']=next[p].t===st.ltype?'':next[p].t;st[p+'C']=next[p].c===st.lcol?'':next[p].c}
 update();
}
const chooseLeather=k=>choosePart('T',k),chooseColour=c=>choosePart('C',c);
// the samples show and change the part being edited
const leatherView=()=>({...st,ltype:cur().t,lcol:cur().c});
$('ltypes').onclick=e=>pick(e,b=>chooseLeather(b.dataset.v));
$('parts').onclick=e=>pick(e,b=>{editPart=b.dataset.p;update()});
$('partNote').onclick=e=>{if(e.target.id!=='partReset')return;st[editPart+'T']='';st[editPart+'C']='';update()};
// Put an idea from the lookbook on the stand: the bag it is pictured on (own), or just its materials on the bag
// already there. A bag with no part for the idea to show on (a pouch has no handles) changes to the idea's own style.
function applyMix(m,own=!$('keepShape').checked){
 clearTimeout(update.t);commit();
 const miss=mixMissing(m),move=st.style!==m.style&&(own||miss.length>0),had=STYLE_NAMES[st.style];
 if(move){st.style=m.style;Object.assign(st,STYLES[m.style]);if(R3)R3.refit=true}
 if(m.strap&&st.chain==='chain')st.chain='leather'; // a plain chain would hide the idea's strap
 bodyLeather(m.body[0]);st.lcol=m.body[1];
 for(const p of PARTS.slice(1)){const v=m[p]||m.body;st[p+'T']=v[0]===st.ltype?'':v[0];st[p+'C']=v[1]===st.lcol?'':v[1]}
 editPart='all';update();
 toast(`${m.n}: ${low(m.d)}.${move&&!own?` Your ${had.toLowerCase()} has no ${miss.map(p=>p==='flap'?'flap':low(partName(p,m.style))).join(' or ')} for it, so it is shown on its own style.`:''} Undo brings your bag back.`,move&&!own?6500:3800);
}
for(const id of['looksLeather','looksCrochet'])document.getElementById(id).onclick=e=>pick(e,b=>applyMix(MIXES[+b.dataset.i]));
initLeathers({get:leatherView,chooseLeather,chooseColour,pause:on=>{if(R3){R3.paused=on;redraw()}}});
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
// a lining or a pocket can only be seen with the bag open, so choosing one opens it
const peek=()=>{if(R3&&!R3.openTo){setOpen(true);tabOpened=tab==='inside'}};
$('liningSeg').onclick=e=>pick(e,b=>{st.lining=b.dataset.v;peek();update()});
$('pocketSeg').onclick=e=>pick(e,b=>{st.pocket=b.dataset.v;peek();update()});
$('ends').onclick=e=>pick(e,b=>{st.ends=b.dataset.v;update()});
$('punch').oninput=e=>{st.punch=+e.target.value;update()};
$('dlSvg').onclick=downloadSVG;$('dlDxf').onclick=downloadDXF;$('printTiles').onclick=printPattern;$('cp').onclick=copySVG;
$('saveDesign').onclick=saveDesign;
$('openDesign').onclick=()=>$('designFile').click();
$('designFile').onchange=e=>{const f=e.target.files[0];if(f)openDesign(f);e.target.value=''};
// no "are you sure?" box: a new bag is one undo step away from the old one
$('newDesign').onclick=()=>{
 if(Object.keys(START).every(k=>st[k]===START[k])){toast('This is already a new bag.');return}
 replaceDesign(START);toast('Started a new bag. Undo brings your last design back.',4000);
};
try{const paper=localStorage.getItem(STORE_KEY+'-paper');if(paper)$('paper').value=paper}catch(e){}
$('paper').onchange=e=>{try{localStorage.setItem(STORE_KEY+'-paper',e.target.value)}catch(_){}};

// redraw the logos once the web fonts have arrived
document.fonts?.ready?.then(()=>Promise.all(['italic 700 40px "Playfair Display"','40px "Great Vibes"','40px "Bebas Neue"','700 40px Cinzel'].map(f=>document.fonts.load(f).catch(()=>{})))).then(()=>{resetLogos();update()});
fillSelects();init3D();if(R3)R3.showH=true;hint();update();
for(const b of document.querySelectorAll('[data-do]'))b.onclick=b.dataset.do==='undo'?undo:redoStep;
// Ctrl/Cmd+Z undoes and Ctrl/Cmd+Shift+Z (or Ctrl+Y) redoes, except while typing in a text field
const typing=el=>!!el&&(el.isContentEditable||el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&!/^(range|checkbox|radio|button|submit|reset|color|file)$/i.test(el.type)));
addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.altKey||typing(document.activeElement))return;
 const k=e.key.toLowerCase();
 if(k==='z'){e.preventDefault();e.shiftKey?redoStep():undo()}
 else if(k==='y'&&e.ctrlKey&&!e.metaKey){e.preventDefault();redoStep()}
});
for(const b of document.querySelectorAll('#vbar [data-cam]'))b.onclick=()=>camTo(b.dataset.cam);
$('vHandles').onclick=()=>{if(!R3)return;if(R3.openTo){R3.showH=true;tabOpened=false;setOpen(false);syncForm()}else{R3.showH=!R3.showH;buildHandles(geo(st))}reshapeBtn();hint()};
$('openBag').onclick=()=>{if(!R3)return;tabOpened=false;setOpen(!R3.openTo);syncForm()};
if(R3){
 const view=$('view'),ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),tip=$('tip');
 const aim=e=>{const r=R3.renderer.domElement.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ndc,R3.cam);return r};
 // the dot under the pointer: the nearest on screen within its reach, and a finger reaches further than a mouse (dots.js)
 const side=new THREE.Vector3(),onScreen=(v,r)=>{v.project(R3.cam);return[(v.x+1)/2*r.width,(1-v.y)/2*r.height]};
 const hit=e=>{const r=aim(e),hs=R3.hg.children.filter(o=>o.userData.k);side.setFromMatrixColumn(R3.cam.matrixWorld,0);
  const at=hs.map(o=>{const [x,y]=onScreen(o.position.clone(),r),[x1,y1]=onScreen(o.position.clone().addScaledVector(side,o.geometry.parameters.radius),r);return{x,y,r:Math.hypot(x1-x,y1-y)}});
  return hs[nearestDot(at,e.clientX-r.left,e.clientY-r.top,e.pointerType==='mouse'?0:FINGER)]};
 const showTip=(e,k)=>{const r=view.getBoundingClientRect();tip.style.display='block';tip.style.left=(e.clientX-r.left+16)+'px';tip.style.top=(e.clientY-r.top-38)+'px';tip.textContent=NAMES[k]+' '+(k==='T'?(st.T>0?'+':'')+st.T+'%':fmt(st[k]))};
 const touched=e=>{if(!e.target.closest('#vbar'))hinted.hide()};
 view.addEventListener('pointerdown',touched,true);view.addEventListener('wheel',touched,{capture:true,passive:true});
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
  const rg=rangeOf(h.k);let v=h.rel?dragging.v0+(proj.y-p0.y)*2.2:h.f(proj.clone().sub(h.off),p0);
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
// a page shown again (its tab chosen, or brought back by the Back button) may have lost its picture
document.addEventListener('visibilitychange',redraw);addEventListener('pageshow',redraw);
// the planner fills the screen under the top bar on desktop (style.css reads --hdr)
{const hdr=document.querySelector('header'),setHdr=()=>document.documentElement.style.setProperty('--hdr',hdr.offsetHeight+'px');setHdr();const roHdr=new ResizeObserver(setHdr);roHdr.observe(hdr)}

/* ---------- links from the front page: planner.html#style=tote, #mix=2 (an idea, on its own style) or #tab=ideas ---------- */
{const h=new URLSearchParams(location.hash.slice(1)),sty=h.get('style'),mx=h.has('mix')?MIXES[+h.get('mix')]:null,tb=h.get('tab');
 if(sty&&STYLES[sty]){clearTimeout(update.t);commit();st.style=sty;Object.assign(st,STYLES[sty]);if(R3)R3.refit=true;update()}
 if(mx)applyMix(mx,true);
 if(TABS.includes(tb))showTab(tb);else if(mx)showTab('ideas');
 if(sty||mx||tb)history.replaceState(null,'',location.pathname+location.search);
}
