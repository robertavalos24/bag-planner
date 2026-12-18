import * as THREE_CORE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { downloadBlob, buildDXF, printTiles } from './exports.js';
import { seamChecks, fitChecks, dRingFor } from './seams.js';

const THREE = { ...THREE_CORE, OrbitControls, RoomEnvironment };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- data ---------- */
const STYLES={
 tote:{W:36,H:32,D:12,T:0,R:3,F:0,L:60,S:2.5},
 box:{W:30,H:20,D:16,T:0,R:0,F:0,L:45,S:2.5},
 bucket:{W:22,H:28,D:0,T:-15,R:0,F:0,L:110,S:2},
 crossbody:{W:24,H:17,D:7,T:0,R:3,F:13,L:120,S:2.5},
 tophandle:{W:28,H:22,D:10,T:18,R:1.5,F:9.5,L:32,S:1.5},
 twohandle:{W:30,H:22,D:16,T:14,R:1.5,F:9,L:38,S:1.5},
 pouch:{W:25,H:16,D:0,T:0,R:3,F:0,L:0,S:0}};
const STYLE_NAMES={tote:'Tote',box:'Box bag',bucket:'Bucket',crossbody:'Crossbody',tophandle:'Top-handle flap',twohandle:'Two-handle flap',pouch:'Pouch'};
const SL=[
 {k:'W',l:'Width at base',min:10,max:60,st:0.5,show:s=>s!=='bucket'},
 {k:'W',l:'Base diameter',min:10,max:45,st:0.5,show:s=>s==='bucket'},
 {k:'H',l:'Height',min:8,max:50,st:0.5},
 {k:'D',l:'Depth (gusset)',min:3,max:25,st:0.5,show:s=>s!=='bucket'&&s!=='pouch'},
 {k:'T',l:'Top taper',min:-30,max:40,st:1,pct:1,tip:'Positive narrows the top, negative flares it'},
 {k:'R',l:'Bottom corner radius',min:0,max:12,st:0.5,show:s=>s!=='bucket'&&s!=='box'},
 {k:'F',l:'Flap length',min:5,max:30,st:0.5,show:s=>s==='crossbody'||s==='tophandle'||s==='twohandle'},
 {k:'L',l:'Strap length',min:20,max:150,st:1,show:s=>s!=='pouch'&&s!=='tophandle'&&s!=='twohandle'},
 {k:'L',l:'Handle length',min:20,max:50,st:0.5,show:s=>s==='tophandle'||s==='twohandle'},
 {k:'S',l:'Strap width',min:1,max:6,st:0.25,show:s=>s!=='pouch'}];
const LT={
 pebbled:{n:'Pebbled calfskin',look:'Soft, matte, irregular raised grain',thick:1.6,rough:.78,bump:.09,clear:0,waste:1.25,stiff:true,
  feel:'Supple and scratch-hiding. Relaxes a little with use, so the bag softens at the sides.',
  tips:['Back the front, back + flap and gusset with 0.8 mm stiffener for a crisp shape.','Edges sand and burnish poorly on chrome-tanned grain: use edge paint in two or three coats.','Mark on the flesh side; the grain hides most scratches.']},
 fine:{n:'Fine-grain embossed calfskin',look:'Tight cross-hatched emboss, light sheen',thick:1.4,rough:.48,bump:.035,clear:.25,waste:1.2,stiff:false,
  feel:'Stiff, light and holds sharp corners and straight lines without stiffener. Very scratch resistant.',
  tips:['Holds its own shape: stiffener is optional, only on bags over 32 cm.','Shows every misplaced hole, so punch with a guide and a fresh iron.','Edge paint gives the cleanest finish.']},
 tumbled:{n:'Tumbled bull calf',look:'Large, flat, slouchy pebble',thick:1.8,rough:.82,bump:.12,clear:0,waste:1.3,stiff:true,
  feel:'Heavier and softer than pebbled calf. The bag will slump a little unless it is reinforced.',
  tips:['Use 1 mm stiffener in the body and 0.5 mm in the flap.','Grain varies across the hide: cut front and flap from the same area so they match.','Skive the fold lines to half thickness.']},
 box:{n:'Box calf',look:'Smooth, glazed, high shine',thick:1.2,rough:.16,bump:.004,clear:.9,waste:1.35,stiff:true,
  feel:'Classic polished leather that deepens to a patina. Shows scratches and water spots.',
  tips:['Never mark the grain side: transfer every line from the flesh side.','Keep glue off the shiny face; mask with tape while gluing edges.','Use 0.8 mm stiffener so the panels stay glassy-flat. Buy extra to work around marks.']},
 vegtan:{n:'Smooth vegetable-tanned',look:'Satin finish, darkens to a patina',thick:2.0,rough:.5,bump:.012,clear:.15,waste:1.25,stiff:false,
  feel:'Firm and structured on its own; the colour deepens in sunlight and with handling.',
  tips:['Edges sand, dye and burnish beautifully: no edge paint needed.','Takes a blind deboss or foil stamp best of any leather: dampen it first.','Water-marks easily; condition after assembly.']},
 croc:{n:'Croc-embossed calfskin',look:'Embossed belly-scale pattern, glossy',thick:1.4,rough:.3,bump:.1,clear:.6,waste:1.45,stiff:true,
  feel:'Dramatic exotic look on calfskin. The emboss flattens if it is ironed or pressed hard.',
  tips:['Line up the scale columns down the front and the flap. Cut the front first, then match the flap to it.','Allow about 45% extra leather to match the scales.','Glue with a roller, not a press, so the emboss is not crushed.']},
 ostrich:{n:'Ostrich-embossed calfskin',look:'Raised quill bumps on fine grain',thick:1.4,rough:.55,bump:.1,clear:.1,waste:1.4,stiff:true,
  feel:'Textured and forgiving, with a quill pattern that hides wear.',
  tips:['Centre the densest quill area on the front panel and flap.','Holes that land on a quill look uneven: shift the iron by half a tooth if needed.','Back with 0.8 mm stiffener.']},
 suede:{n:'Suede',look:'Velvety, matte nap',thick:1.2,rough:1,bump:.01,clear:0,waste:1.3,stiff:true,
  feel:'Soft and rich, but marks and stains easily and has no structure of its own.',
  tips:['Needs stiffener everywhere and smooth-leather edge binding or turned edges.','Brush the nap one way on every piece and cut all pieces in the same direction.','Use a seam allowance of 6 to 8 mm and turned seams rather than painted edges.']}};
const LCOL=[['Gold tan','#a8692e'],['Chestnut','#7a4320'],['Black','#1f1d1d'],['Taupe','#8b7d6b'],['Chalk','#e6ded0'],['Orange','#d4601f'],['Oxblood','#5e1b1e'],['Forest','#2f5a3c'],['Navy','#22304a'],['Natural','#d9b48a']];
const EDGE=[['Match the leather',''],['Black','#1b1918'],['Oxblood','#5a1418'],['Tan','#a8662f'],['Cream','#eadfc8'],['Navy','#1e2a44'],['Red','#b3202a']];
const THICK=[[1.0,'2.5'],[1.2,'3'],[1.4,'3.5'],[1.6,'4'],[2.0,'5'],[2.4,'6'],[2.8,'7'],[3.2,'8']];
const PITCH=[2.7,3.0,3.38,3.85,4.0,6.0];
const LINING={
 none:{n:'None (unlined)'},
 pigskin:{n:'Pigskin lining, 0.6 mm',hide:true},
 canvas:{n:'Cotton canvas',fabric:true},
 microsuede:{n:'Microsuede',fabric:true}};
const SEAM_TIPS={
 edge:'Panels are cut to finished size and stitched through, with flush edges that are painted or burnished.',
 welted:'A narrow leather strip sits in each panel-to-gusset seam for a raised, harder-wearing edge. Welt strips are added to the cut list.',
 turned:'Sewn inside out with a seam allowance, then turned right side out, so no stitching shows. Best for soft leathers and suede.'};

const DEFAULTS={style:'tophandle',units:'cm',...STYLES.tophandle,lcol:'#a8692e',ltype:'pebbled',thick:1.6,pitch:3.85,quilt:0,chain:'leather',clasp:'none',edgeCol:'',logo:'none',hwFinish:'gold',charm:'none',engrave:true,finish:'foil',logoPos:'auto',logoSize:4.5,edge:4,sa:0,seamType:'edge',lining:'none',pocket:'none'};
const STORE_KEY='hc-bag-planner';
let st={...DEFAULTS};
try{const s=JSON.parse(localStorage.getItem(STORE_KEY)||'null');if(s&&s.style)st={...st,...s}}catch(e){}
function tidy(){
 if(!LT[st.ltype])st.ltype='pebbled';
 if(!STYLES[st.style]){st.style='tophandle';Object.assign(st,STYLES.tophandle)}
 if(!['leather','chain','woven'].includes(st.chain))st.chain='leather';
 if(!['gold','silver','gunmetal','rose'].includes(st.hwFinish))st.hwFinish='gold';
 if(!SEAM_TIPS[st.seamType])st.seamType='edge';
 if(!LINING[st.lining])st.lining='none';
 if(!['none','slip','zip'].includes(st.pocket))st.pocket='none';
 for(const k of Object.keys(DEFAULTS))if(typeof st[k]!==typeof DEFAULTS[k])st[k]=DEFAULTS[k];
}
tidy();

/* ---------- helpers ---------- */
const fmt=(cm,d)=>st.units==='in'?(cm/2.54).toFixed(d??(cm<25?2:1))+' in':cm.toFixed(d??1)+' cm';
const fmtL=cm=>st.units==='in'?(cm/2.54/12>=3?(cm/91.44).toFixed(1)+' yd':(cm/2.54).toFixed(0)+' in'):(cm>=200?(cm/100).toFixed(1)+' m':cm.toFixed(0)+' cm');
const mm=v=>st.units==='in'?(v/25.4).toFixed(3)+' in':v+' mm';
const toast=t=>{const e=$('toast');e.textContent=t;e.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.opacity=0,2400)};
const plen=(p,closed)=>{let L=0;for(let i=1;i<p.length;i++)L+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);if(closed)L+=Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1]);return L};
const area=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i][0]*q[1]-q[0]*p[i][1]}return a/2};

// round the corners of a polygon; radii per vertex
function roundPoly(pts,radii,seg=12){
 const out=[],n=pts.length;
 for(let i=0;i<n;i++){
  const P=pts[i],r=radii[i]||0;
  if(!r){out.push(P);continue}
  const A=pts[(i-1+n)%n],B=pts[(i+1)%n];
  let v1=[A[0]-P[0],A[1]-P[1]],v2=[B[0]-P[0],B[1]-P[1]];
  const l1=Math.hypot(...v1),l2=Math.hypot(...v2);v1=[v1[0]/l1,v1[1]/l1];v2=[v2[0]/l2,v2[1]/l2];
  const th=Math.acos(Math.max(-1,Math.min(1,v1[0]*v2[0]+v1[1]*v2[1])));
  let t=r/Math.tan(th/2);const tm=Math.min(l1,l2)*0.49;let rr=r;if(t>tm){t=tm;rr=t*Math.tan(th/2)}
  const bis=[v1[0]+v2[0],v1[1]+v2[1]],bl=Math.hypot(...bis);
  const C=[P[0]+bis[0]/bl*rr/Math.sin(th/2),P[1]+bis[1]/bl*rr/Math.sin(th/2)];
  const S=[P[0]+v1[0]*t,P[1]+v1[1]*t],E=[P[0]+v2[0]*t,P[1]+v2[1]*t];
  let a0=Math.atan2(S[1]-C[1],S[0]-C[0]),a1=Math.atan2(E[1]-C[1],E[0]-C[0]);
  let da=a1-a0;while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;
  for(let j=0;j<=seg;j++){const a=a0+da*j/seg;out.push([C[0]+rr*Math.cos(a),C[1]+rr*Math.sin(a)])}
 }
 return out;
}
// offset closed polygon outward by d (negative = inward)
function offsetPoly(p,d,closed=true){
 const n=p.length,s=area(p)>0?1:-1,out=[];
 const nrm=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return[s*dy/l,-s*dx/l]};
 for(let i=0;i<n;i++){
  const hasPrev=closed||i>0,hasNext=closed||i<n-1;
  const n1=hasPrev?nrm(p[(i-1+n)%n],p[i]):null,n2=hasNext?nrm(p[i],p[(i+1)%n]):null;
  let m=n1&&n2?[n1[0]+n2[0],n1[1]+n2[1]]:(n1||n2);const ml=Math.hypot(...m)||1;m=[m[0]/ml,m[1]/ml];
  const c=Math.max(0.35,n1?m[0]*n1[0]+m[1]*n1[1]:1);
  out.push([p[i][0]+m[0]*d/c,p[i][1]+m[1]*d/c]);
 }
 return out;
}
// points every 'step' along polyline
function sample(p,step,closed){
 const pts=closed?[...p,p[0]]:p,out=[];let carry=0;
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!L)continue;
  let t=carry;while(t<=L){out.push([a[0]+(b[0]-a[0])*t/L,a[1]+(b[1]-a[1])*t/L,(b[0]-a[0])/L,(b[1]-a[1])/L]);t+=step}
  carry=t-L;
 }
 return out;
}

/* ---------- geometry of the design ---------- */
function geo(){
 const s=st.style,W=st.W,H=st.H,D=s==='pouch'?1.2:(s==='bucket'?st.W:st.D),Wt=Math.max(4,W*(1-st.T/100));
 const R=s==='box'?0:(s==='bucket'?0:Math.min(st.R,W/2-0.5,H/2));
 const sideLen=Math.hypot(H,(W-Wt)/2);
 const prof=roundPoly([[-Wt/2,H],[-W/2,0],[W/2,0],[Wt/2,H]],[0,R,R,0]); // open U = this list
 return{s,W,H,D,Wt,R,sideLen,prof,U:plen(prof,false),F:st.F,L:st.L,S:st.S,flapR:Math.min(Wt/4,st.F/2,4)};
}

/* ---------- leather pieces ---------- */
function leather(){
 const g=geo(),e=st.edge/10,sa=st.sa/10,pitch=st.pitch/10,P=[];
 const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]];
 const front=g.prof.map(p=>[...p]);
 if(g.s==='bucket'){
  const R1=g.W/2,R2=g.Wt/2,ov=1.5;
  P.push({name:'Base',count:1,poly:Array.from({length:120},(_,i)=>[R1*Math.cos(i/120*2*Math.PI),R1*Math.sin(i/120*2*Math.PI)]),dims:'Ø '+fmt(g.W)});
  let wall;
  if(Math.abs(R1-R2)<0.05){wall=rect(2*Math.PI*R1+ov,g.H)}
  else{
   // a tapered wall is part of a cone: unroll it into an annular sector
   const big=Math.max(R1,R2),small=Math.min(R1,R2),sl=Math.hypot(g.H,big-small),Ro=big*sl/(big-small),Ri=Ro-sl,th=2*Math.PI*big/Ro+ov/Ro,n=90,o=[];
   for(let i=0;i<=n;i++){const a=-th/2+th*i/n;o.push([Ro*Math.sin(a),-Ro*Math.cos(a)])}
   for(let i=n;i>=0;i--){const a=-th/2+th*i/n;o.push([Ri*Math.sin(a),-Ri*Math.cos(a)])}
   wall=R2>R1?o.map(p=>[p[0],-p[1]]):o;
  }
  P.push({name:'Side wall',count:1,quilt:1,poly:wall,dims:fmt(2*Math.PI*R1)+' around base',note:'includes 1.5 cm overlap for the back seam'});
  if(!hasChain())P.push({name:'Strap',count:1,poly:rect(g.L,g.S),dims:fmt(g.L)+' × '+fmt(g.S),spine:1});
  else P.push({name:'Strap',count:1,poly:rect(g.L,g.S),dims:fmt(g.L)+' × '+fmt(g.S),spine:1});
 }else{
  if(g.s==='crossbody'||g.s==='tophandle'||g.s==='twohandle'){
   P.push({name:'Front',count:1,quilt:1,poly:front,dims:fmt(g.W)+' × '+fmt(g.H)});
   // each 90° fold over the gusset takes about one leather thickness of extra length
   const t=st.thick/10,top=g.H+g.D+g.F+2*t;
   P.push({name:'Back + flap',count:1,quilt:1,poly:roundPoly([[-g.W/2,0],[g.W/2,0],[g.Wt/2,g.H],[g.Wt/2,top],[-g.Wt/2,top],[-g.Wt/2,g.H]],[g.R,g.R,0,g.flapR,g.flapR,0]),folds:[g.H+t/2,g.H+g.D+1.5*t],foldW:g.Wt/2,dims:fmt(g.W)+' × '+fmt(top),note:`fold at the dashed lines; includes ${mm(2*st.thick)} fold allowance; skive folds to half thickness`});
  }else P.push({name:'Front / back',count:2,quilt:1,poly:front,dims:fmt(g.W)+' × '+fmt(g.H)});
  if(g.s==='box'){
   P.push({name:'Side',count:2,poly:rect(g.D,g.sideLen),dims:fmt(g.D)+' × '+fmt(g.sideLen)});
   P.push({name:'Base',count:1,poly:rect(g.W,g.D),dims:fmt(g.W)+' × '+fmt(g.D)});
  }else if(g.s!=='pouch')P.push({name:'Gusset',count:1,poly:rect(g.D,g.U),dims:fmt(g.D)+' × '+fmt(g.U),note:'one strip: up one side, across the base, up the other'});
  if(g.s==='tote'||g.s==='box')P.push({name:'Handle',count:2,poly:rect(g.L,g.S),dims:fmt(g.L)+' × '+fmt(g.S),spine:1});
  if(g.s==='twohandle')P.push({name:'Handle',count:4,poly:rect(g.L,g.S*2.2),dims:fmt(g.L)+' × '+fmt(g.S*2.2),spine:1,note:'2 per handle, rolled around cord filler'});
  if(g.s==='tophandle')P.push({name:'Handle',count:2,poly:rect(g.L,g.S*2.2),dims:fmt(g.L)+' × '+fmt(g.S*2.2),spine:1,note:'roll around cord filler, cut 2 and stitch as one'});
  if(g.s==='crossbody')P.push({name:'Strap',count:1,poly:rect(g.L,g.S),dims:fmt(g.L)+' × '+fmt(g.S),spine:1});
 }
 // chain straps replace leather straps
 const hw=[];
 if(hasChain()){
  const idx=P.findIndex(p=>p.name==='Strap'||p.name==='Handle');
  if(idx>=0){
   const cnt=P[idx].count;P.splice(idx,1);
   hw.push([`Metal purse chain, 8–10 mm`,fmt(g.L*cnt)+(cnt>1?` (2 × ${fmt(g.L)})`:'')]);
   hw.push(['Jump rings or D-rings',cnt*2+'']);
   hw.push(['Leather tabs to hold the rings',cnt*2+' × '+fmt(6)+' × '+fmt(1.5)]);
   if(st.chain==='woven')P.push({name:'Weaving lace',count:cnt,poly:[[0,0],[g.L*1.3,0],[g.L*1.3,1.2],[0,1.2]],dims:fmt(g.L*1.3)+' × '+fmt(1.2),spine:1,nostitch:1,note:'skive thin, fold and weave through the chain'});
  }
 }
 if(!hasChain()&&(g.s==='crossbody'||g.s==='bucket'))hw.push([`D-rings, ${dRingFor(g.S)} mm inside width`,`2, to fit the ${fmt(g.S)} strap, each on a leather tab`]);
 if(g.s==='pouch')hw.push(['Metal zip with pull',fmt(Math.ceil(g.Wt-1))+' or the next stock length up']);
 if(hasFlap()&&st.clasp==='turnlock')hw.push(['Twist-lock clasp set (plate, turn piece, flap ring)','1']);
 if(hasFlap()&&st.clasp==='snap')hw.push(['Magnetic snap, 14–18 mm','1 pair']);
 if(st.quilt>0)hw.push(['3 mm foam or felt backing, plus lining for quilted panels','same size as quilted pieces']);
 if(st.logo!=='none'){
  const pl=logoPlace(g),fin={deboss:'blind deboss: brass stamp pressed into damp veg-tan before assembly',foil:'gold foil: hot-foil stamp with a brass die, before assembly',plate:'metal plate: engraved, fixed with prongs or screws before lining'}[st.finish];
  hw.push([`Hook & Chain logo, ${LNAME[st.logo]}, ${fmt(pl.w)} wide`,fin]);
  const tgt=pl.pos==='flap'?P.find(p=>p.name==='Back + flap'):pl.pos==='back'?(P.find(p=>p.name==='Back + flap')||P.find(p=>p.name==='Front / back')):P.find(p=>/Front/.test(p.name));
  if(tgt&&g.s!=='bucket')tgt.logo={x:pl.x,y:pl.pos==='flap'?g.H+g.D+(g.H-pl.y):pl.y,w:pl.w,h:pl.h,flip:pl.pos==='flap'};
 }
 const fn={gold:'gold',silver:'palladium (silver)',gunmetal:'gunmetal',rose:'rose gold'}[st.hwFinish];
 if(hw.length||st.charm!=='none')hw.push(['Metal finish for all hardware',fn]);
 if(st.engrave&&hasFlap()&&st.clasp==='turnlock')hw.push(['Clasp engraving','H&C '+LNAME[brandStyle()].toLowerCase()+', laser engraved']);
 if(st.engrave&&(g.s==='tote'||g.s==='box'))hw.push(['Branded double-cap rivets, 8 mm',(hasChain()?'4':'8')+', stamped H&C']);
 if(st.charm==='disc')hw.push(['Logo charm','32 mm engraved disc on a 14 mm split ring']);
 if(st.charm==='tag')hw.push(['Leather hang tag','3.2 × 5 cm, H&C stamped, with eyelet and split ring']);
 const ltp=LT[st.ltype];if(ltp&&ltp.stiff){const sa2=P.filter(p=>p.quilt||p.name==='Gusset'||p.name==='Side'||p.name==='Base').reduce((a,p)=>a+Math.abs(area(p.poly))*p.count,0);hw.push(['Stiffener (bonded leather or Salpa), 0.8 mm',(sa2/929.03).toFixed(1)+' sq ft, cut 3 mm inside the stitch line'])}
 if(st.edgeCol)hw.push(['Edge paint',(EDGE.find(x=>x[1]===st.edgeCol)||['custom'])[0]]);
 // welted seams: a strip sits in each panel-to-gusset seam
 if(st.seamType==='welted'){
  const wl=g.s==='bucket'?2*Math.PI*g.W/2:g.s==='box'?2*g.sideLen+g.W:g.U,wc=g.s==='bucket'||g.s==='pouch'?1:2;
  P.push({name:'Welt',count:wc,poly:rect(wl,1),dims:fmt(wl)+' × '+fmt(1),spine:1,nostitch:1,welt:1,note:'stitched through with the seam; skive to half thickness'});
 }
 // lining: a copy of each body panel, 1.5 mm smaller so it sits flat inside
 const lin=LINING[st.lining];
 if(st.lining!=='none'){
  for(const p of P.filter(x=>!x.spine&&!x.welt))P.push({name:p.name+' lining',count:p.count,poly:offsetPoly(area(p.poly)<0?[...p.poly].reverse():p.poly,-0.15),dims:p.dims,nostitch:1,lining:1,folds:p.folds,foldW:p.foldW&&p.foldW-0.15});
 }
 if(st.pocket!=='none'){
  const pw=Math.round(Math.min((g.s==='bucket'?Math.PI*g.Wt*0.3:g.Wt*0.65),20)*2)/2,ph=Math.round(Math.min(g.H*0.55,15)*2)/2;
  const inLining=st.lining!=='none';
  if(st.pocket==='slip')P.push({name:'Slip pocket',count:1,poly:rect(pw,ph),dims:fmt(pw)+' × '+fmt(ph),nostitch:inLining?1:0,lining:inLining?1:0,note:inLining?'fold the top edge over 1 cm, sew to the back lining on three sides':'stitch to the inside of the back on three sides'});
  else{
   P.push({name:'Zip pocket bag',count:1,poly:rect(pw+2,ph*2+2),dims:fmt(pw+2)+' × '+fmt(ph*2+2),nostitch:1,lining:inLining?1:0,note:'fold in half behind a zip opening cut into the back lining'});
   hw.push(['Pocket zip',fmt(pw)+' opening, closed-end zip']);
  }
 }
 let holes=0,thread=0,cm2=0,liningCm2=0;
 for(const p of P){
  const xs=p.poly.map(q=>q[0]),ys=p.poly.map(q=>q[1]);
  if(!p.folds&&Math.max(...ys)-Math.min(...ys)>1.3*(Math.max(...xs)-Math.min(...xs)))p.poly=p.poly.map(([x,y])=>[y,-x]);
  if(area(p.poly)<0)p.poly.reverse();
  p.cut=sa>0?offsetPoly(p.poly,sa):p.poly;
  p.stitch=sa>0?p.poly:offsetPoly(p.poly,-e);
  p.holes=p.nostitch?[]:sample(p.stitch,pitch,true);
  if(p.quilt&&st.quilt>0)thread+=Math.abs(area(p.poly))*2*Math.SQRT2/st.quilt*p.count*0.6;
  holes+=p.holes.length*p.count;if(p.lining)liningCm2+=Math.abs(area(p.cut))*p.count;else cm2+=Math.abs(area(p.cut))*p.count;
 }
 // seams that join pieces, with matching hole counts
 const seams=[],sl=len=>Math.round(len/pitch)+1;
 const fU=plen(offsetPoly(g.prof,-e,false),false),run=fU-2*e;
 if(g.s==='bucket'){
  seams.push(['Base ↔ side wall',2*Math.PI*(g.W/2-e)]);seams.push(['Side wall back seam',Math.hypot(g.H,(g.W-g.Wt)/2)]);seams.push(['Top edge',Math.PI*g.Wt]);
 }else if(g.s==='pouch'){seams.push(['Front ↔ back',run])}
 else if(g.s==='box'){seams.push(['Front ↔ sides + base',run],['Back ↔ sides + base',run],['Base ↔ sides',2*g.D])}
 else{seams.push(['Front ↔ gusset',run],[hasFlap()?'Back + flap ↔ gusset':'Back ↔ gusset',run])}
 if(hasFlap())seams.push(['Flap edge',2*(g.F)+g.Wt]);
 for(const p of P)if(p.spine&&!p.nostitch)thread+=plen(p.stitch,true)*p.count;
 thread+=seams.reduce((a,s)=>a+s[1],0)+(g.s!=='bucket'?2*g.Wt:0);
 // saddle stitch: two needles each run the seam and pass through the stack at every hole
 const stack=(st.seamType==='welted'?3:2)*st.thick/10;
 const tl=(thread*2+2*(thread/pitch)*stack)*1.1+60;
 if(st.lining!=='none'){
  if(lin.fabric)hw.push([`Lining: ${lin.n.toLowerCase()}`,`${fmtL(liningCm2*1.15/140)} of 140 cm wide fabric`]);
  else hw.push([`Lining: ${lin.n.toLowerCase()}`,`${(liningCm2*1.2/929.03).toFixed(1)} sq ft`]);
  hw.push(['Contact cement or lining adhesive','to bond lining to each panel before stitching']);
 }
 const checks=seamChecks(g,{edge:e,pitch,frontStitch:fU});
 const hasStrapPiece=P.some(p=>(p.name==='Strap'||p.name==='Handle')&&!/cord/.test(p.note||''));
 const fits=fitChecks(g,{edge:e,clasp:st.clasp,hasFlap:hasFlap(),logo:st.logo!=='none'?logoPlace(g):null,strapW:g.S,hasStrap:hasStrapPiece});
 return{g,P,seams:seams.map(([n,l])=>({n,l,h:n==='Base ↔ side wall'||n==='Top edge'?Math.round(l/pitch):sl(l)})),checks,fits,holes,cm2,liningCm2,thread:tl,hw};
}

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
  const loop=()=>{ctr.update();renderer.render(scene,cam);requestAnimationFrame(loop)};loop();
 }catch(e){console.error(e);$('err').style.display='grid';R3=null}
}
const texCache={};
function rnd(seed){let s=seed>>>0;return()=>(s=(s*1664525+1013904223)>>>0)/4294967296}
function heightCanvas(type){
 const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d'),R=rnd(7),N=512;
 const blob=(n,r0,r1,dark,soft)=>{x.fillStyle=dark;x.fillRect(0,0,N,N);for(let i=0;i<n;i++){const px=R()*N,py=R()*N,r=r0+R()*(r1-r0);for(const ox of[-N,0,N])for(const oy of[-N,0,N]){const g=x.createRadialGradient(px+ox,py+oy,0,px+ox,py+oy,r);g.addColorStop(0,'#fff');g.addColorStop(soft,'rgba(200,200,200,.8)');g.addColorStop(1,'rgba(128,128,128,0)');x.fillStyle=g;x.beginPath();x.arc(px+ox,py+oy,r,0,7);x.fill()}}};
 const noise=(n,a)=>{for(let i=0;i<n;i++){x.fillStyle=R()>.5?`rgba(255,255,255,${a})`:`rgba(0,0,0,${a})`;x.fillRect(R()*N,R()*N,1+R()*2,1+R()*2)}};
 if(type==='pebbled'){blob(4200,5,9,'#505050',.55);noise(6000,.08)}
 else if(type==='tumbled'){blob(1500,9,17,'#6a6a6a',.7);noise(5000,.06)}
 else if(type==='fine'){x.fillStyle='#808080';x.fillRect(0,0,N,N);x.lineWidth=1.2;for(let i=0;i<9000;i++){const px=R()*N,py=R()*N,l=3+R()*4,a=(R()>.5?1:-1)*0.8+(R()-.5)*.3;x.strokeStyle=R()>.5?'rgba(255,255,255,.35)':'rgba(0,0,0,.35)';x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(a)*l,py+Math.sin(a)*l);x.stroke()}}
 else if(type==='box'){x.fillStyle='#808080';x.fillRect(0,0,N,N);noise(1500,.03)}
 else if(type==='vegtan'){x.fillStyle='#808080';x.fillRect(0,0,N,N);for(let i=0;i<60;i++){const g=x.createRadialGradient(R()*N,R()*N,0,R()*N,R()*N,40+R()*90);g.addColorStop(0,'rgba(0,0,0,.08)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,N,N)}noise(4000,.06)}
 else if(type==='suede'){x.fillStyle='#808080';x.fillRect(0,0,N,N);noise(30000,.07)}
 else if(type==='croc'){x.fillStyle='#202020';x.fillRect(0,0,N,N);const rows=5;let y=0;for(let r=0;r<rows;r++){const h=N/rows;let xx=(r%2)*20;while(xx<N+60){const w=55+R()*45;for(const ox of[-N,0]){const gx=xx+ox+3,gy=y+3,gw=w-6,gh=h-6,g=x.createLinearGradient(gx,gy,gx,gy+gh);g.addColorStop(0,'#bdbdbd');g.addColorStop(.35,'#f2f2f2');g.addColorStop(1,'#8a8a8a');x.fillStyle=g;x.beginPath();x.roundRect?x.roundRect(gx,gy,gw,gh,10):x.rect(gx,gy,gw,gh);x.fill()}xx+=w}y+=h}noise(3000,.05)}
 else if(type==='ostrich'){x.fillStyle='#7a7a7a';x.fillRect(0,0,N,N);noise(9000,.07);for(let i=0;i<150;i++){const px=R()*N,py=R()*N;for(const ox of[-N,0,N])for(const oy of[-N,0,N]){const g=x.createRadialGradient(px+ox-2,py+oy-2,0,px+ox,py+oy,11);g.addColorStop(0,'#fff');g.addColorStop(.6,'#bbb');g.addColorStop(.8,'#333');g.addColorStop(1,'rgba(122,122,122,0)');x.fillStyle=g;x.beginPath();x.arc(px+ox,py+oy,12,0,7);x.fill()}}}
 return c;
}
const hCache={};
function leatherTex(type,col){
 const key=type+col;if(texCache[key])return texCache[key];
 const h=hCache[type]||(hCache[type]=heightCanvas(type));
 const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 x.fillStyle=col;x.fillRect(0,0,512,512);x.globalAlpha={box:.15,suede:.45,pebbled:.2,tumbled:.18,croc:.4,ostrich:.3}[type]??.3;x.globalCompositeOperation='overlay';x.drawImage(h,0,0);
 x.globalCompositeOperation='source-over';x.globalAlpha=1;
 const map=new THREE.CanvasTexture(c),bump=new THREE.CanvasTexture(h);
 for(const t of[map,bump]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8}map.encoding=THREE.sRGBEncoding;
 return texCache[key]={map,bump,c};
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
function mat(rx,ry,quilted){
 if(quilted&&st.quilt>0){const t=quiltTex(st.lcol).clone();t.needsUpdate=true;t.repeat.set(1/st.quilt,1/st.quilt);return new THREE.MeshStandardMaterial({map:t,bumpMap:t,bumpScale:0.35,roughness:0.45,side:THREE.DoubleSide})}
 const lt=LT[st.ltype],T=leatherTex(st.ltype,st.lcol),map=T.map.clone(),bump=T.bump.clone();map.needsUpdate=bump.needsUpdate=true;
 for(const t of[map,bump])t.repeat.set(rx*0.1,ry*0.1);
 return new THREE.MeshPhysicalMaterial({map,bumpMap:bump,bumpScale:lt.bump,roughness:lt.rough,clearcoat:lt.clear,clearcoatRoughness:.25,metalness:0,side:THREE.DoubleSide,envMapIntensity:st.ltype==='suede'?.3:1});
}
const LOGOS=[['none','None','Outfit'],['serif','H&amp;C','Playfair Display'],['script','H&amp;C','Great Vibes'],['block','H&amp;C','Bebas Neue'],['mono','HC','Cinzel'],['badge','◯','Cinzel'],['word','HOOK &amp; CHAIN','Cinzel']];
const LNAME={serif:'Classic serif',script:'Script',block:'Block',mono:'Interlocked HC',badge:'Round badge',word:'Wordmark'};
function logoCanvas(style){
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
 return{c,asp:W/H};
}
function logoPlace(g){
 const flap=hasFlap(),pos=st.logoPos==='auto'?(flap?'flap':'front'):st.logoPos,{asp}=logoCanvas(st.logo),w=st.logoSize*(asp>2?2.2:1),h=w/asp;
 if(g.s==='bucket')return{pos:'front',x:0,y:g.H*0.55,w,h};
 if(pos==='flap'&&flap)return{pos,x:0,y:g.H-g.F*0.5,w,h};
 if(pos==='corner')return{pos,x:g.W/2-g.R-w*0.5-1.5,y:h*0.5+1.8,w,h};
 if(pos==='back')return{pos,x:0,y:g.H*0.55,w,h};
 return{pos:'front',x:0,y:flap?Math.min(g.H*0.45,(g.H-g.F)*0.5):g.H*0.55,w,h};
}
function addLogo(g,group,leatherCol){
 if(st.logo==='none')return;
 const pl=logoPlace(g),{c}=logoCanvas(st.logo),am=new THREE.CanvasTexture(c),thick=st.thick/10;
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
const hasChain=()=>st.chain!=='leather'&&['tote','box','crossbody','bucket'].includes(st.style);
const hasFlap=()=>st.style==='crossbody'||st.style==='tophandle'||st.style==='twohandle';
function chainAlong(c,group){
 const len=c.getLength(),pitch=1.5,n=Math.floor(len/pitch),tor=new THREE.TorusGeometry(0.62,0.15,8,20);tor.scale(1.35,1,1);
 const im=new THREE.InstancedMesh(tor,gold(),n),m4=new THREE.Matrix4(),q=new THREE.Quaternion(),q2=new THREE.Quaternion(),X=new THREE.Vector3(1,0,0),one=new THREE.Vector3(1,1,1);
 for(let i=0;i<n;i++){const u=(i+0.5)/n,p=c.getPointAt(u),t=c.getTangentAt(u);q.setFromUnitVectors(X,t);q2.setFromAxisAngle(t,i%2?Math.PI/2:0);q.premultiply(q2);m4.compose(p,q,one);im.setMatrixAt(i,m4)}
 im.castShadow=true;group.add(im);
}
function build3D(){
 if(!R3)return;
 const {group}=R3;
 group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose()}});
 group.clear();
 const g=geo(),add=(geom,m)=>{const me=new THREE.Mesh(geom,m);me.castShadow=me.receiveShadow=true;group.add(me);return me};
 const thick=st.thick/10,unit=mat(1,1);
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
  const e=st.edge/10;const rb=R1+(R2-R1)*e/g.H,rt=R1+(R2-R1)*(g.H-e)/g.H;
  stitchLines.push({pts:ring(rb+0.04,e,240),closed:true,n:'radial'});stitchLines.push({pts:ring(rt+0.04,g.H-e,240),closed:true,n:'radial'});
  stitchLines.push({pts:[new THREE.Vector3(0,e,-(rb+0.04)),new THREE.Vector3(0,g.H-e,-(rt+0.04))],closed:false,n:'radial'});
 }else{
  const D=g.D,closed=g.prof,shp=new THREE.Shape(closed.map(p=>new THREE.Vector2(p[0],p[1])));
  for(const z of[D/2,-D/2]){const fg=new THREE.ShapeGeometry(shp,16);fg.translate(0,0,z);add(fg,mat(1,1,1))}
  if(g.s!=='pouch'){
   const U=g.prof,pos=[],uv=[],idx=[];let acc=0;
   U.forEach((p,i)=>{if(i)acc+=Math.hypot(p[0]-U[i-1][0],p[1]-U[i-1][1]);pos.push(p[0],p[1],-D/2,p[0],p[1],D/2);uv.push(acc,0,acc,D)});
   for(let i=0;i<U.length-1;i++){const a=2*i;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
   const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));gg.setIndex(idx);gg.computeVertexNormals();add(gg,unit);
  }else{
   // pouch: puffed sides closed by a rolled seam
   const U=g.prof;const c=new THREE.CatmullRomCurve3(U.map(p=>new THREE.Vector3(p[0],p[1],0)));add(new THREE.TubeGeometry(c,160,0.65,10,false),mat(1,1));
  }
  const W2=g.Wt/2,top=[[-W2,D/2],[W2,D/2],[W2,-D/2],[-W2,-D/2]].map(p=>new THREE.Vector3(p[0],g.H,p[1]));
  const cp=new THREE.CurvePath();for(let i=0;i<4;i++)cp.add(new THREE.LineCurve3(top[i],top[(i+1)%4]));
  add(new THREE.TubeGeometry(cp,200,thick,6,true),edgeM());
  if(g.s==='pouch'){const zip=new THREE.Mesh(new THREE.BoxGeometry(g.Wt-1,0.5,0.8),gold());zip.position.set(0,g.H+0.1,0);group.add(zip)}
  const e=st.edge/10,inU=offsetPoly(g.prof,-e,false);
  for(const z of[D/2+0.03,-D/2-0.03]){
   stitchLines.push({pts:inU.map(p=>new THREE.Vector3(p[0],p[1],z)),n:new THREE.Vector3(0,0,Math.sign(z))});
   stitchLines.push({pts:[new THREE.Vector3(-W2+e,g.H-e,z),new THREE.Vector3(W2-e,g.H-e,z)],n:new THREE.Vector3(0,0,Math.sign(z))});
  }
  if(g.s!=='pouch'){const out=offsetPoly(g.prof,0.03,false);for(const z of[D/2-e,-D/2+e])stitchLines.push({pts:out.map(p=>new THREE.Vector3(p[0],p[1],z)),n:'path'})}
  if(hasFlap()){
   const tp=new THREE.PlaneGeometry(g.Wt,D);tp.rotateX(-Math.PI/2);tp.translate(0,g.H+thick*1.2,0);add(tp,mat(g.Wt,D));
   const fp=roundPoly([[-W2,0],[W2,0],[W2,-g.F],[-W2,-g.F]],[0,0,g.flapR,g.flapR]);
   const fsh=new THREE.Shape(fp.map(p=>new THREE.Vector2(p[0],p[1])));const fg=new THREE.ShapeGeometry(fsh,16);fg.translate(0,g.H,D/2+thick*1.5);add(fg,mat(1,1,1));
   const hinge=new THREE.Mesh(new THREE.CylinderGeometry(thick*1.6,thick*1.6,g.Wt,16,1,false),mat(1,1));hinge.rotation.z=Math.PI/2;hinge.position.set(0,g.H+thick*.4,D/2+thick*.4);group.add(hinge);
   const fi=offsetPoly(fp.reverse(),-e,true);stitchLines.push({pts:[...fi,fi[0]].filter(p=>p[1]<-e*0.5).map(p=>new THREE.Vector3(p[0],g.H+p[1],D/2+thick*1.5+0.03)),n:new THREE.Vector3(0,0,1)});
  }
 }
 // straps / handles
 const sw=g.S,tr=Math.max(0.25,sw*0.22);
 const fitCurve=(mk,len)=>{let lo=0.5,hi=300;for(let i=0;i<28;i++){const m=(lo+hi)/2;mk(m).getLength()<len?lo=m:hi=m}return mk((lo+hi)/2)};
 let strapTop=null;
 const strapM=len=>{const m=mat(1,1);const rx=len*0.1,ry=0.2;m.map.repeat.set(rx,ry);if(m.bumpMap)m.bumpMap.repeat.set(rx,ry);return m};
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
   for(const x of[-a,a]){const tab=new THREE.Mesh(new THREE.BoxGeometry(tr2*3,0.4,1.6),mat(1,1));tab.position.set(x,y0-0.5,z);tab.castShadow=true;group.add(tab)}
  }
 }else if(g.s==='tophandle'){
  const a=g.Wt*0.2,y0=g.H+thick*2.5,tr2=Math.max(0.45,sw*0.45);
  const c=fitCurve(h=>new THREE.CatmullRomCurve3([[-a,y0-1],[-a,y0],[-a*0.95,y0+h*0.6],[-a*0.5,y0+h*0.95],[0,y0+h],[a*0.5,y0+h*0.95],[a*0.95,y0+h*0.6],[a,y0],[a,y0-1]].map(p=>new THREE.Vector3(p[0],p[1],0))),g.L);
  add(new THREE.TubeGeometry(c,120,tr2,12,false),strapM(g.L));strapTop=c.getPoint(0.5);
  for(const x of[-a,a]){const tab=new THREE.Mesh(new THREE.BoxGeometry(tr2*3,0.4,g.D*0.5),mat(1,1));tab.position.set(x,y0-0.6,0);tab.castShadow=true;group.add(tab)}
 }else if(g.s==='crossbody'||g.s==='bucket'){
  const x=g.Wt/2+tr;
  const c=fitCurve(h=>new THREE.CatmullRomCurve3([[-x,g.H-3],[-x,g.H],[-x*0.9,g.H+h*0.55],[-x*0.4,g.H+h*0.93],[0,g.H+h],[x*0.4,g.H+h*0.93],[x*0.9,g.H+h*0.55],[x,g.H],[x,g.H-3]].map(p=>new THREE.Vector3(p[0],p[1],0))),g.L);
  strapAdd(c,g.L,tr,200);strapTop=c.getPoint(0.5);
 }
 addLogo(g,group,st.lcol);addCharm(g,group);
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
const NAMES={W:'Width',H:'Height',D:'Depth',T:'Top taper',R:'Corner radius',F:'Flap',L:'Strap'};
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
  if(g.s!=='box')hs.push({k:'R',p:V(g.W/2-g.R,0,fz),a:V(-1,0,0),f:p=>g.W/2-p.x});
  if(hasFlap())hs.push({k:'F',p:V(0,g.H-g.F,fz+0.5),a:V(0,-1,0),f:p=>g.H-p.y});
 }
 if(R3.strap)hs.push({k:'L',p:R3.strap.clone(),a:V(0,1,0),rel:1,f:(p,p0)=>g.L+(p.y-p0.y)*2.2});
 return hs;
}
function rangeOf(k){const d=SL.find(s=>s.k===k&&(!s.show||s.show(st.style)));return d||{min:0,max:100,st:1}}
function buildHandles(g){
 const hg=R3.hg;hg.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()});hg.clear();
 if(!R3.showH)return;
 const rad=Math.max(0.7,Math.max(g.W,g.H)*0.028);
 for(const h of handleDefs(g)){
  const m=new THREE.Mesh(new THREE.SphereGeometry(rad,20,14),new THREE.MeshBasicMaterial({color:new THREE.Color(0xf2c14e).convertSRGBToLinear(),depthTest:false,transparent:true}));
  m.position.copy(h.p);m.renderOrder=10;m.userData=h;hg.add(m);
  const ring=new THREE.Mesh(new THREE.SphereGeometry(rad*1.35,20,14),new THREE.MeshBasicMaterial({color:0x2b1d14,depthTest:false,transparent:true,opacity:.55}));
  ring.position.copy(h.p);ring.renderOrder=9;hg.add(ring);
  const arr=new THREE.Mesh(new THREE.ConeGeometry(rad*0.55,rad*1.4,12),new THREE.MeshBasicMaterial({color:new THREE.Color(0xf2c14e).convertSRGBToLinear(),depthTest:false,transparent:true}));
  arr.position.copy(h.p).addScaledVector(h.a,rad*2.3);arr.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),h.a);arr.renderOrder=10;hg.add(arr);
 }
}

/* ---------- pattern sheet (SVG, mm) ---------- */
// raw=true returns the inner markup and its mm viewBox, for tiled printing.
function sheetSVG(P,print,raw){
 const SH=60;
 // long straps are drawn shortened (cut them with a ruler); the DXF keeps full lengths
 P=P.map(p=>{const xs=p.poly.map(q=>q[0]),ys=p.poly.map(q=>q[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
  if(!p.spine||w<=SH+10)return p;const x0=Math.min(...xs),y0=Math.min(...ys),cl=q=>q.map(([x,y])=>[Math.min(x,x0+SH+(x>x0+w-0.5?0.5:0)),y]);
  return{...p,cut:cl(p.cut),poly:cl(p.poly),stitch:cl(p.stitch),holes:p.holes.filter(hh=>hh[0]<x0+SH-0.2),brk:[x0+SH/2,y0,h]}});
 const gap=12,pieces=P.map(p=>{const xs=p.cut.map(q=>q[0]*10),ys=p.cut.map(q=>-q[1]*10);return{p,x0:Math.min(...xs),y0:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}});
 const maxW=Math.max(print?560:700,...pieces.map(o=>o.w));
 const head=print?95:0;let x=0,y=head,rowH=0,W=print?60:0;
 for(const o of [...pieces].sort((a,b)=>b.h-a.h)){if(x>0&&x+o.w>maxW){x=0;y+=rowH+gap;rowH=0}o.ox=x-o.x0;o.oy=y-o.y0;x+=o.w+gap;rowH=Math.max(rowH,o.h);W=Math.max(W,x)}
 const H=y+rowH,fs=print?5:Math.max(8,maxW/60);
 const path=(pts,ox,oy)=>'M'+pts.map(q=>(q[0]*10+ox).toFixed(1)+' '+(-q[1]*10+oy).toFixed(1)).join('L')+'Z';
 let out='';
 if(print){
  out+=`<text x="0" y="10" font-size="9" font-weight="700">Hook &amp; Chain bag pattern · ${esc(STYLE_NAMES[st.style])}, ${esc(fmt(st.W))} wide</text><text x="0" y="20" font-size="4.5">Print at 100% scale (no "fit to page"). Check the square below measures 50 mm. Solid line: cut. Teal dashed: stitch line. Ticks: holes at ${st.pitch} mm pitch. Cut the number of copies shown on each piece.</text><rect x="0" y="30" width="50" height="50" fill="none" stroke="#000" stroke-width="0.4"/><text x="25" y="57" font-size="5" text-anchor="middle">50 mm</text>`;
 }
 let qid=0;
 for(const o of pieces){
  const {p,ox,oy}=o;
  out+=`<path d="${path(p.cut,ox,oy)}" fill="${print?'none':p.lining?'#e8f0ee':'#f6efe4'}" stroke="${p.lining?'#3f6f68':'#261a12'}" stroke-width="${print?0.5:1.2}"${p.lining?' stroke-dasharray="6 2"':''}/>`;
  if(st.sa>0)out+=`<path d="${path(p.poly,ox,oy)}" fill="none" stroke="#261a12" stroke-width="0.4" stroke-dasharray="4 3"/>`;
  if(p.quilt&&st.quilt>0){const id='q'+(print?'p':'s')+(qid++),q=st.quilt*10;let d='';
   const x0=o.ox+o.x0,y0=o.oy+o.y0,span=o.w+o.h;
   for(let t=-span;t<=span;t+=q){d+=`M${(x0+t).toFixed(1)} ${y0}l${o.h} ${o.h}M${(x0+o.w-t).toFixed(1)} ${y0}l${-o.h} ${o.h}`}
   out+=`<clipPath id="${id}"><path d="${path(p.stitch,ox,oy)}"/></clipPath><path d="${d}" clip-path="url(#${id})" stroke="#8a5a2b" stroke-width="${print?0.3:0.7}" stroke-dasharray="2 1.5" fill="none"/>`}
  if(!p.nostitch)out+=`<path d="${path(p.stitch,ox,oy)}" fill="none" stroke="#1f9e8f" stroke-width="${print?0.3:0.8}" stroke-dasharray="3 2"/>`;
  let hd='';const hl=print?0.9:1.3;
  for(const h of p.holes){const cx=h[0]*10+ox,cy=-h[1]*10+oy,a=Math.atan2(-h[3],h[2])+0.8;hd+=`M${(cx-Math.cos(a)*hl).toFixed(1)} ${(cy-Math.sin(a)*hl).toFixed(1)}L${(cx+Math.cos(a)*hl).toFixed(1)} ${(cy+Math.sin(a)*hl).toFixed(1)}`}
  if(hd)out+=`<path d="${hd}" stroke="#261a12" stroke-width="${print?0.3:0.6}"/>`;
  if(p.folds)for(const fy of p.folds){const xs=[-p.foldW,p.foldW];const yy=-fy*10+oy;out+=`<line x1="${(Math.min(...xs)*10+ox).toFixed(1)}" x2="${(Math.max(...xs)*10+ox).toFixed(1)}" y1="${yy}" y2="${yy}" stroke="#c0613f" stroke-width="${print?0.4:1}" stroke-dasharray="8 4"/>`}
  if(p.logo){const L=p.logo,lx=L.x*10+ox,ly=-L.y*10+oy,lw=L.w*10,lh=L.h*10;out+=`<rect x="${(lx-lw/2).toFixed(1)}" y="${(ly-lh/2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" fill="none" stroke="#c0613f" stroke-width="${print?0.4:1}" stroke-dasharray="3 2"/><text x="${lx.toFixed(1)}" y="${(ly+Math.min(lh*0.2,4)).toFixed(1)}" font-size="${Math.min(lh*0.5,print?5:fs)}" text-anchor="middle" fill="#c0613f" font-weight="700"${L.flip?` transform="rotate(180 ${lx.toFixed(1)} ${ly.toFixed(1)})"`:''}>H&amp;C logo</text>`}
  if(p.brk){const bx=p.brk[0]*10+ox,by=-(p.brk[1])*10+oy,bh=p.brk[2]*10;out+=`<path d="M${bx-4} ${by+3}l4 ${-(bh+6)/2}l-4 ${-(bh+6)/2}h8l4 ${(bh+6)/2}l-4 ${(bh+6)/2}z" fill="#fff" stroke="#261a12" stroke-width="${print?0.3:0.6}"/>`}
  const cx=o.ox+o.x0+o.w/2,cy=o.oy+o.y0+o.h/2,small=o.h<fs*4.5,fit=(t,ff)=>Math.min(ff,o.w/(t.length*0.56)),lab1=`${p.name} · cut ${p.count} · ${p.dims}${p.brk?' full length, shortened here':''}${p.spine?' · ↔ along the spine':''}`,f=small?fit(lab1,Math.min(fs,o.h*0.42)):fit('Cut '+p.count+' · '+p.dims,fs);
  if(small)out+=`<text x="${cx}" y="${cy+f*0.35}" font-size="${f}" text-anchor="middle" font-weight="600">${esc(lab1)}</text>`;
  else out+=`<text x="${cx}" y="${cy-f*0.6}" font-size="${f*1.25}" text-anchor="middle" font-weight="700">${esc(p.name)}</text><text x="${cx}" y="${cy+f*0.9}" font-size="${f}" text-anchor="middle">Cut ${p.count} · ${esc(p.dims)}</text>${p.note&&p.note.length*f*0.45<o.w?`<text x="${cx}" y="${cy+f*2.3}" font-size="${f*0.8}" text-anchor="middle" fill="#6f5d4f">${esc(p.note)}</text>`:''}`;
 }
 const pad=print?10:6;
 if(raw)return{inner:out,x:-pad,y:-pad,w:W+2*pad,h:H+2*pad,boxes:[[0,0,60,head],...pieces.map(o=>[o.ox+o.x0,o.oy+o.y0,o.w,o.h])]};
 return`<svg xmlns="http://www.w3.org/2000/svg" ${print?`width="${W+2*pad}mm" height="${H+2*pad}mm"`:''} viewBox="${-pad} ${-pad} ${W+2*pad} ${H+2*pad}" font-family="Outfit, Arial, sans-serif" fill="#261a12">${out}</svg>`;
}

/* ---------- UI ---------- */
function segs(){
 for(const id of['style','units'])for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',st[id]===b.dataset.v);
}
const SIZE2={25:[25,19,13],30:[30,22,16],35:[35,25,18],40:[40,30,21]};
function sizes(){const on=st.style==='tophandle'||st.style==='twohandle';const list=st.style==='twohandle'?[25,30,35,40]:[25,28,32,35];$('sizes').hidden=!on;if(on)$('sizes').innerHTML=list.map(w=>`<button data-w="${w}" aria-pressed="${st.W===w}">${w} cm</button>`).join('')}
function sliders(){sizes();
 $('sliders').innerHTML=SL.filter(s=>!s.show||s.show(st.style)).map((s,i)=>`<div class="row"><label class="k" for="sl${s.k}${i}">${s.l}</label><output id="o${s.k}${i}"></output><input type="range" id="sl${s.k}${i}" data-k="${s.k}" data-pct="${s.pct||''}" min="${s.min}" max="${s.max}" step="${s.st}" value="${st[s.k]}">${s.tip?`<span class="tip" style="grid-column:1/-1;margin-top:-2px">${s.tip}</span>`:''}</div>`).join('');
 outs();
}
function outs(){for(const el of $('sliders').querySelectorAll('input')){const k=el.dataset.k;if(+el.value!==st[k])el.value=st[k];const o=el.previousElementSibling;o.textContent=el.dataset.pct?(st[k]>0?'+':'')+st[k]+'%':fmt(+st[k])}
 $('edgeO').textContent=mm(st.edge);$('saO').textContent=st.sa?mm(st.sa):'none'}
function ltypes(){
 $('ltypes').innerHTML=Object.entries(LT).map(([k,t])=>{let u='';try{u=leatherTex(k,st.lcol).c.toDataURL('image/jpeg',.7)}catch(e){}return`<button data-v="${k}" aria-pressed="${st.ltype===k}"><i style="background-image:url(${u})"></i>${esc(t.n)}</button>`}).join('');
 const t=LT[st.ltype];$('ltNote').textContent=`${t.look}. ${t.feel}`;
}
function colors(){ltypes();
 $('colors').innerHTML=LCOL.map(([n,c])=>`<button style="background:${c}" aria-label="${n}" title="${n}" data-c="${c}" aria-pressed="${c===st.lcol}"></button>`).join('');
}
function fillSelects(){
 $('thick').innerHTML=THICK.map(([m,o])=>`<option value="${m}">${m.toFixed(1)} mm (${o} oz)</option>`).join('');
 $('pitch').innerHTML=PITCH.map(p=>`<option value="${p}">${p} mm${p===3.85?' (classic)':''}</option>`).join('');
}
function syncForm(){
 $('thick').value=st.thick;$('pitch').value=st.pitch;$('edge').value=st.edge;$('sa').value=st.sa;
 for(const b of $('seamType').querySelectorAll('button'))b.setAttribute('aria-pressed',st.seamType===b.dataset.v);
 $('seamTip').textContent=SEAM_TIPS[st.seamType];$('lining').value=st.lining;$('pocket').value=st.pocket;
 $('logo').innerHTML=LOGOS.map(([v,t,f])=>`<button data-v="${v}" aria-pressed="${st.logo===v}" style="font-family:'${f}',serif">${v==='badge'?'<span style="font-size:13px;border:2px solid currentColor;border-radius:50%;padding:6px 4px;display:inline-block">H&amp;C</span>':v==='word'?'<span style="font-size:12px;letter-spacing:.08em">HOOK &amp; CHAIN</span>':t}<small>${v==='none'?'No logo':LNAME[v]}</small></button>`).join('');
 $('logoOpts').hidden=st.logo==='none';
 $('logoPos').innerHTML=[['auto','Best spot'],['front','Front centre'],...(hasFlap()?[['flap','On the flap']]:[]),['corner','Lower corner'],['back','Back']].filter(o=>st.style!=='bucket'||o[0]==='auto'||o[0]==='front').map(([v,n])=>`<option value="${v}">${n}</option>`).join('');$('logoPos').value=st.logoPos;if($('logoPos').value!==st.logoPos)$('logoPos').value='auto';
 $('finish').value=st.finish;$('hwFinish').value=st.hwFinish;$('charm').value=st.charm;$('engrave').checked=st.engrave;$('logoSize').value=st.logoSize;$('logoSizeO').textContent=fmt(st.logoSize);
 $('quilt').value=st.quilt;$('chain').value=st.chain;$('clasp').value=st.clasp;
 $('chainW').hidden=!['tote','box','crossbody','bucket'].includes(st.style);$('claspW').hidden=!hasFlap();
 $('edges').innerHTML=EDGE.map(([n,c])=>`<button style="background:${c||'conic-gradient(#b8763e 0 50%,#f6efe4 0)'}" aria-label="${n}" title="${n}" data-c="${c}" aria-pressed="${c===st.edgeCol}"></button>`).join('');
}
let last=null;
function renderPattern(){
 const body=$('patBody'),figs=$('figs'),g=geo();
 $('dims').textContent=g.s==='bucket'?`Ø ${fmt(g.W)} base · ${fmt(g.H)} tall`:`${fmt(g.W)} wide · ${fmt(g.H)} tall${g.s!=='pouch'?' · '+fmt(g.D)+' deep':''}`;
 const r=leather();last=r;
 const lt=LT[st.ltype]||LT.pebbled,sqft=r.cm2/929.03*lt.waste,pieces=r.P.filter(p=>!p.lining).reduce((a,p)=>a+p.count,0),linPieces=r.P.filter(p=>p.lining).reduce((a,p)=>a+p.count,0);
 $('patH').textContent=`Cut ${pieces} pieces from about ${sqft.toFixed(1)} sq ft of leather${linPieces?`, plus ${linPieces} in lining`:''}`;
 $('patLead').textContent=`${r.P.length} pattern pieces drawn to scale, with the stitch line ${mm(st.edge)} in and a hole every ${st.pitch} mm. Cut from ${lt.n.toLowerCase()}; the area includes ${Math.round((lt.waste-1)*100)}% extra for waste${lt.waste>1.35?' and pattern matching':''}. Lay straps along the spine, where hide stretches least.`;
 figs.innerHTML=[[sqft.toFixed(1)+' sq ft',lt.n.toLowerCase()+', '+st.thick+' mm'],[r.holes.toLocaleString(),'stitching holes to punch'],[fmtL(r.thread),'waxed thread, saddle stitch'],[pieces,'pieces to cut']].map(([b,s])=>`<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
 const checkRows=r.checks.map(c=>`<li class="${c.ok?'':'off'}"><span>${esc(c.name)}<br><span class="tip">${esc(c.a.label)}: ${fmt(c.a.len)}, ${c.a.holes} holes · ${esc(c.b.label)}: ${fmt(c.b.len)}, ${c.b.holes} holes</span>${c.ok?'':`<br><span class="tip">${esc(c.advice)}</span>`}</span><b>${c.ok?'Lines up':(c.diff>0?'+':'')+c.diff+' holes'}</b></li>`).join('');
 const fitRows=r.fits.map(c=>`<li class="${c.ok?'':'off'}"><span>${esc(c.name)}<br><span class="tip">${esc(c.detail)}</span></span><b>${c.ok?'Fits':'Check'}</b></li>`).join('');
 body.innerHTML=`<div class="cols"><div id="sheet">${sheetSVG(r.P,false)}</div><div>
 <h3 style="margin-top:0">Seam check</h3><ul class="seams">${checkRows}</ul>
 ${fitRows?`<h3>Hardware and fit check</h3><ul class="seams">${fitRows}</ul>`:''}
 <h3>Seams and hole counts</h3><ul class="seams">${r.seams.map(s=>`<li><span>${esc(s.n)}<br><span class="tip">${fmt(s.l)} along the stitch line</span></span><b>${s.h} holes</b></li>`).join('')}</ul><p class="tip">Punch the curved panel first, walking the iron round the corners, then copy that exact count onto the straight gusset or wall so the holes line up. Glue edges together with contact cement before stitching.</p>
 <h3>Working with ${esc(lt.n.toLowerCase())}</h3><ul class="seams">${lt.tips.map(t=>`<li><span>${esc(t)}</span></li>`).join('')}</ul>
 ${r.hw.length?`<h3>Hardware and supplies</h3><ul class="seams">${r.hw.map(([n,v])=>`<li><span>${esc(n)}<br><span class="tip">${esc(v)}</span></span></li>`).join('')}</ul>`:''}
 <h3>Cut list</h3><ul class="seams">${r.P.map(p=>`<li><span>${esc(p.name)}<br><span class="tip">${esc(p.dims)}${p.note?' · '+esc(p.note):''}</span></span><b>× ${p.count}</b></li>`).join('')}</ul></div></div>`;
}
const fileBase=()=>`hook-and-chain-${st.style}-${Math.round(st.W)}cm`;
function downloadSVG(){downloadBlob(fileBase()+'-pattern.svg',sheetSVG(last.P,true),'image/svg+xml');toast('Pattern saved. Print it at 100% scale.')}
function downloadDXF(){downloadBlob(fileBase()+'-pattern.dxf',buildDXF(last.P),'application/dxf');toast('DXF saved, in millimetres, one outline per piece to cut.')}
function printPattern(){
 const res=printTiles(sheetSVG(last.P,true,true),$('paper').value);
 toast(`Printing ${res.count} ${res.paper} page${res.count>1?'s':''} (${res.rows} × ${res.cols}). Trim and tape along the orange dashed lines.`);
}
async function copySVG(){
 try{await navigator.clipboard.writeText(sheetSVG(last.P,true));toast('Copied')}catch(e){toast('Copy was blocked by the browser')}
}

/* ---------- design files ---------- */
function saveDesign(){
 const data=JSON.stringify({app:'hook-and-chain-bag-planner',version:1,savedAt:new Date().toISOString(),design:st},null,2);
 downloadBlob(fileBase()+'.json',data,'application/json');toast('Design saved. Open it again with “Open design”.');
}
function openDesign(file){
 const reader=new FileReader();
 reader.onload=()=>{
  try{
   const parsed=JSON.parse(reader.result),design=parsed&&parsed.design;
   if(!design||!STYLES[design.style])throw new Error('not a bag planner design');
   st={...DEFAULTS,...design};tidy();if(R3)R3.refit=true;update(true);toast('Opened '+file.name);
  }catch(e){toast('That file is not a bag planner design.')}
 };
 reader.onerror=()=>toast('Could not read that file.');
 reader.readAsText(file);
}

function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(st))}catch(e){}}
let raf=0;
let dragging=null;
const hist=[],redo=[];let lastSnap=JSON.stringify(st);
function commit(){const now=JSON.stringify(st);if(now===lastSnap)return;hist.push(lastSnap);if(hist.length>80)hist.shift();redo.length=0;lastSnap=now;undoBtns()}
function undoBtns(){$('undo').disabled=!hist.length;$('redo').disabled=!redo.length}
function restore(snap){const prevStyle=st.style;st=JSON.parse(snap);lastSnap=snap;if(R3&&st.style!==prevStyle)R3.refit=true;update(true);undoBtns()}
function update(full){
 update.full=update.full||full;cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{segs();if(update.full){update.full=false;sliders();colors()}outs();syncForm();build3D();if(!dragging)renderPattern();save()});
 if(!dragging)clearTimeout(update.t),update.t=setTimeout(commit,400);
}

/* events */
$('style').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.style=b.dataset.v;if(R3)R3.refit=true;Object.assign(st,STYLES[st.style]);update(true)};
$('sizes').onclick=e=>{const b=e.target.closest('button');if(!b)return;const w=+b.dataset.w;if(st.style==='twohandle'){const [W,H,D]=SIZE2[w];Object.assign(st,{W,H,D,T:14,R:1.5,F:Math.round(H*0.42*2)/2,L:w+8,S:1.5});update(true);return}Object.assign(st,{W:w,H:Math.round(w*0.79*2)/2,D:Math.round(w*0.36*2)/2,T:18,R:1.5,F:Math.round(w*0.34*2)/2,L:Math.round((w*0.8+10)*2)/2,S:1.5});update(true)};
$('units').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.units=b.dataset.v;update(true)};
$('sliders').addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;st[k]=+e.target.value;update()});
$('colors').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.lcol=b.dataset.c;update(true)};
$('quilt').onchange=e=>{st.quilt=+e.target.value;update()};
$('chain').onchange=e=>{st.chain=e.target.value;update()};
$('ltypes').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.ltype=b.dataset.v;st.thick=LT[st.ltype].thick;if(st.ltype==='suede'&&!st.sa)st.sa=7;if(st.ltype!=='suede'&&st.sa===7)st.sa=0;update(true)};
$('logo').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.logo=b.dataset.v;update()};
$('finish').onchange=e=>{st.finish=e.target.value;update()};
$('logoPos').onchange=e=>{st.logoPos=e.target.value;update()};
$('logoSize').oninput=e=>{st.logoSize=+e.target.value;update()};
$('hwFinish').onchange=e=>{st.hwFinish=e.target.value;update()};
$('charm').onchange=e=>{st.charm=e.target.value;update()};
$('engrave').onchange=e=>{st.engrave=e.target.checked;update()};
$('clasp').onchange=e=>{st.clasp=e.target.value;update()};
$('edges').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.edgeCol=b.dataset.c;update()};
$('thick').onchange=e=>{st.thick=+e.target.value;update()};
$('pitch').onchange=e=>{st.pitch=+e.target.value;update()};
$('edge').oninput=e=>{st.edge=+e.target.value;update()};
$('sa').oninput=e=>{st.sa=+e.target.value;update()};
$('seamType').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.seamType=b.dataset.v;if(st.seamType==='turned')st.sa=Math.max(st.sa,6);else st.sa=0;update()};
$('lining').onchange=e=>{st.lining=e.target.value;update()};
$('pocket').onchange=e=>{st.pocket=e.target.value;update()};
$('dlSvg').onclick=downloadSVG;$('dlDxf').onclick=downloadDXF;$('printTiles').onclick=printPattern;$('cp').onclick=copySVG;
$('saveDesign').onclick=saveDesign;
$('openDesign').onclick=()=>$('designFile').click();
$('designFile').onchange=e=>{const f=e.target.files[0];if(f)openDesign(f);e.target.value=''};
$('newDesign').onclick=()=>{if(!confirm('Start a new bag? Your current design stays in undo until you reload.'))return;st={...DEFAULTS};if(R3)R3.refit=true;update(true)};
try{const paper=localStorage.getItem(STORE_KEY+'-paper');if(paper)$('paper').value=paper}catch(e){}
$('paper').onchange=e=>{try{localStorage.setItem(STORE_KEY+'-paper',e.target.value)}catch(_){}};

document.fonts?.ready?.then(()=>Promise.all(['italic 700 40px "Playfair Display"','40px "Great Vibes"','40px "Bebas Neue"','700 40px Cinzel'].map(f=>document.fonts.load(f).catch(()=>{})))).then(()=>update());
fillSelects();init3D();if(R3)R3.showH=true;update(true);
$('undo').onclick=()=>{if(!hist.length)return;redo.push(JSON.stringify(st));restore(hist.pop())};
$('redo').onclick=()=>{if(!redo.length)return;hist.push(JSON.stringify(st));restore(redo.pop())};
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!/INPUT|SELECT/.test(document.activeElement.tagName)){e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click()}});
for(const b of document.querySelectorAll('#vbar [data-cam]'))b.onclick=()=>camTo(b.dataset.cam);
$('vHandles').onclick=()=>{if(!R3)return;R3.showH=!R3.showH;$('vHandles').setAttribute('aria-pressed',R3.showH);build3D()};
if(R3){
 const view=$('view'),ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),tip=$('tip');
 const pick=e=>{const r=R3.renderer.domElement.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ndc,R3.cam);return r};
 const hit=e=>{pick(e);const hs=R3.hg.children.filter(o=>o.userData.k);return ray.intersectObjects(hs)[0]?.object};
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
  pick(e);const q=new THREE.Vector3();if(!ray.ray.intersectPlane(dragging.plane,q))return;
  const {h,p0}=dragging,proj=p0.clone().addScaledVector(h.a,q.clone().sub(p0).dot(h.a));
  const rg=rangeOf(h.k);let v=h.rel?dragging.v0+(proj.y-p0.y)*2.2:h.f(proj,p0);
  v=Math.round(Math.min(rg.max,Math.max(rg.min,v))/rg.st)*rg.st;v=+v.toFixed(2);
  if(v!==st[h.k]){st[h.k]=v;update()}showTip(e,h.k);
 });
 const end=e=>{if(!dragging)return;const s0=dragging.s0;dragging=null;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(R3.box&&Math.abs(Math.max(R3.box.size.x,R3.box.size.y)-s0)>s0*0.2)camTo(R3.view)}));R3.ctr.enabled=true;view.style.cursor='';tip.style.display='none';try{view.releasePointerCapture(e.pointerId)}catch(_){}update()};
 view.addEventListener('pointerup',end);view.addEventListener('pointercancel',end);
 view.addEventListener('pointerleave',()=>{if(!dragging)tip.style.display='none'});
}

if('serviceWorker' in navigator&&import.meta.env.PROD){addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}
