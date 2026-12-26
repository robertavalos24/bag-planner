// Leather grain and crochet stitches, drawn on canvases from fixed seeds, so they look the same every visit. For
// each material: a height map (the shape of its surface: pebbles, scales, beads, strands of yarn), and from it
// the material's colour in any dye, a normal map (how the surface tilts, so the light picks out the grain) and a
// roughness map (where it shines). One canvas covers one repeat of the grain: tileOf(type) cm.
import { MAT, tileOf } from './data.js';
import { bellyHeights } from './scales.js';

export function rnd(seed){let s=seed>>>0;return()=>(s=(s*1664525+1013904223)>>>0)/4294967296}
// pixels across one repeat; alligator's belly layout is big, so it gets more
export const resOf=type=>type==='gator'?1024:512;
const canvas=n=>{const c=document.createElement('canvas');c.width=c.height=n;return c};
// call fn at (x, y) and at its copies one repeat away that reach into the canvas, so the grain has no seam
const wrap=(N,x,y,r,fn)=>{for(const ox of[-N,0,N])for(const oy of[-N,0,N]){const X=x+ox,Y=y+oy;if(X>-r&&X<N+r&&Y>-r&&Y<N+r)fn(X,Y)}};
function rrect(x,X,Y,w,h,r){x.beginPath();if(x.roundRect)x.roundRect(X,Y,w,h,r);else x.rect(X,Y,w,h)}

// Crochet in T-shirt yarn: fat, soft strands. Strands are drawn level by level, from their edges up to their
// crests, so strands drawn together join into one surface, and each new stitch lies over the ones before it.
function crochet(type,N,x,noise,drawn){
 x.fillStyle='#262626';x.fillRect(0,0,N,N);x.lineCap='round';
 const grey=v=>{const g=Math.round(255*v);return `rgb(${g},${g},${g})`};
 // round strands of half-width r along segs ([x0, y0, x1, y1] each), rising from height lo at their edges to hi
 const tubes=(segs,r,lo,hi)=>{const K=Math.max(8,Math.round(r*0.8));
  for(let i=0;i<K;i++){const f=i/K;x.strokeStyle=grey(lo+(hi-lo)*Math.sqrt(1-(1-f)*(1-f)));x.lineWidth=2*r*(1-f);x.beginPath();
   for(const [a,b,c,d] of segs){x.moveTo(a,b);x.lineTo(c,d)}x.stroke()}};
 // one stitch, a V whose legs meet at its foot: w wide and h tall, its middle at (cx, cy)
 const vee=(cx,cy,w,h,r,lo,hi)=>tubes([[cx-0.3*w,cy-h/2,cx-0.12*w,cy+h/2],[cx+0.3*w,cy-h/2,cx+0.12*w,cy+h/2]],r,lo,hi);
 if(type==='rib'){
  // braided ribs: columns of stitches stacked foot in mouth, two stitches wide, with a deep groove between columns
  const ribs=5,rows=9,P=N/ribs,h=N/rows;
  for(let j=rows+1;j>=-2;j--)for(let i=-1;i<=ribs;i++)vee((i+0.5)*P,(j+0.5)*h,P,h,0.17*P,0.24,1);
 }else{
  // single crochet: rows of small stitches, each row a little along from the one under it. The bobble stitch is
  // worked on the same ground, with a bobble on every second stitch of every second row. On the 3D bag and the
  // samples its bobbles are shapes of their own (bobbles.js); they are drawn in here only for a flat picture of
  // the stitch (drawn), on a ground that lies lower, under them.
  const bob=type==='bobble',sts=8,rows=bob?8:9,P=N/sts,h=N/rows,step=bob?0.5:4/9,hi=bob&&drawn?0.58:1;
  for(let j=rows+1;j>=-2;j--)for(let i=-2;i<=sts+1;i++)vee((i+0.5+(((j*step)%1)+1)%1)*P,(j+0.5)*h,P,h*0.9,0.2*P,0.22,hi);
  if(bob&&drawn){
   // a bobble: five strands side by side, gathered at their ends, the middle ones the longest and highest.
   // Four across and four up, every other row half a step along.
   const n=4,B=N/n,Rb=0.34*B,K=18;
   for(let j=n;j>=-1;j--)for(let i=-1;i<=n;i++){
    const cx=(i+0.25+(j%2?0.5:0))*B,cy=(j+0.5)*B;
    for(let k=0;k<K;k++){const t=k/K;x.fillStyle=grey(0.36+0.64*t);x.beginPath();
     for(let s=-2;s<=2;s++){const top=1-0.09*s*s;if(t>=top)continue;const f=Math.sqrt(1-(t/top)*(t/top)),ex=cx+s*Rb*0.36,rx=Rb*0.3*f,ry=Rb*Math.sqrt(1-0.13*s*s)*f;
      x.moveTo(ex+rx,cy);x.ellipse(ex,cy,rx,ry,0,0,2*Math.PI)}
     x.fill()}
   }
  }
 }
 noise(N*5,.035);
}

function heightCanvas(type,drawn){
 const N=resOf(type),c=canvas(N),x=c.getContext('2d',{willReadFrequently:true}),R=rnd(7);
 const noise=(n,a)=>{for(let i=0;i<n;i++){x.fillStyle=R()>.5?`rgba(255,255,255,${a})`:`rgba(0,0,0,${a})`;x.fillRect(R()*N,R()*N,1+R()*2,1+R()*2)}};
 // pebbles packed edge to edge, as they are on a real grain: each a dome rising from the crease round it
 // (a cell round one of n × n jittered points, wrapping round), as heights from 0 to 1. A plateau under 1 flattens
 // the domes' tops, as tumbling does; warp (a fraction of a cell) bends the cells' edges, so they are not cut
 // straight as crystals are; soft rounds the creases into shallow valleys.
 const cells=(n,plateau,warp,soft)=>{
  const cs=N/n,pts=new Float32Array(n*n*3),out=new Float32Array(N*N),wa=warp*cs,T=2*Math.PI/N;
  // one point somewhere in each square of a grid: any tidier, and from a distance the pebbles line up into a weave
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*3;pts[k]=(i+R())*cs;pts[k+1]=(j+R())*cs;pts[k+2]=0.82+R()*0.18}
  for(let y0=0;y0<N;y0++)for(let X0=0;X0<N;X0++){
   // whole waves across the repeat, so the warp wraps round too
   const X=(X0+wa*(Math.sin(T*3*y0+0.3)+0.6*Math.sin(T*(5*X0+7*y0)+1.1))+N)%N,y=(y0+wa*(Math.sin(T*4*X0+0.7)+0.6*Math.sin(T*(6*y0-3*X0)+2.3))+N)%N;
   const gj=Math.floor(y/cs),gi=Math.floor(X/cs);let f1=1e12,f2=1e12,h=1;
   for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){const k=(((gj+dj+n)%n)*n+((gi+di+n)%n))*3;let dx=pts[k]-X,dy=pts[k+1]-y;
    if(dx>N/2)dx-=N;else if(dx<-N/2)dx+=N;if(dy>N/2)dy-=N;else if(dy<-N/2)dy+=N;
    const dd=dx*dx+dy*dy;if(dd<f1){f2=f1;f1=dd;h=pts[k+2]}else if(dd<f2)f2=dd}
   const u=Math.min(1,(Math.sqrt(f2)-Math.sqrt(f1))/cs/plateau);
   out[y0*N+X0]=(soft?u*u*(3-2*u):1-(1-u)*(1-u))*h}
  return out;
 };
 const paint=(H,lo,hi)=>{const img=x.createImageData(N,N),d=img.data;for(let i=0;i<N*N;i++){d[i*4]=d[i*4+1]=d[i*4+2]=lo+(hi-lo)*H[i];d[i*4+3]=255}x.putImageData(img,0,0)};
 if(MAT[type].crochet)crochet(type,N,x,noise,drawn);
 else if(type==='pebbled'){paint(cells(64,0.95,0.25,false),50,235);noise(5000,.06)}
 // tumbled: big soft grains with smaller ones among them, as the drum leaves it
 else if(type==='tumbled'){const a=cells(18,1.1,0.45,true),b=cells(44,0.9,0.3,true);for(let i=0;i<a.length;i++)a[i]=0.62*a[i]+0.38*b[i];paint(a,90,232);noise(5000,.05)}
 else if(type==='fine'){x.fillStyle='#808080';x.fillRect(0,0,N,N);x.lineWidth=1.2;for(let i=0;i<9000;i++){const px=R()*N,py=R()*N,l=3+R()*4,a=(R()>.5?1:-1)*0.8+(R()-.5)*.3;x.strokeStyle=R()>.5?'rgba(255,255,255,.35)':'rgba(0,0,0,.35)';x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(a)*l,py+Math.sin(a)*l);x.stroke()}}
 else if(type==='box'){x.fillStyle='#808080';x.fillRect(0,0,N,N);noise(1500,.03)}
 else if(type==='vegtan'){x.fillStyle='#808080';x.fillRect(0,0,N,N);for(let i=0;i<60;i++){const g=x.createRadialGradient(R()*N,R()*N,0,R()*N,R()*N,40+R()*90);g.addColorStop(0,'rgba(0,0,0,.035)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,N,N)}noise(4000,.06)}
 else if(type==='suede'){x.fillStyle='#808080';x.fillRect(0,0,N,N);noise(30000,.07)}
 // a crocodile's belly pressed into calfskin, or an alligator's own: scales.js lays the scales out and shapes them
 else if(type==='croc'||type==='gator'){paint(bellyHeights(type,N,R).H,16,242);noise(type==='gator'?9000:2400,.03)}
 else if(type==='ostrich'){x.fillStyle='#7a7a7a';x.fillRect(0,0,N,N);noise(9000,.07);for(let i=0;i<150;i++){const px=R()*N,py=R()*N;for(const ox of[-N,0,N])for(const oy of[-N,0,N]){const g=x.createRadialGradient(px+ox-2,py+oy-2,0,px+ox,py+oy,11);g.addColorStop(0,'#fff');g.addColorStop(.6,'#bbb');g.addColorStop(.8,'#333');g.addColorStop(1,'rgba(122,122,122,0)');x.fillStyle=g;x.beginPath();x.arc(px+ox,py+oy,12,0,7);x.fill()}}}
 else if(type==='python'){
  // diamond scales about 7 mm across, pointing down the bag: each row tucks under the row above it,
  // so a scale rises from where it tucks in to its free lower edge, which casts a thin dark gap. A scale that
  // crosses the edge of the repeat is drawn on both sides of it, the same height on each, so no seam shows.
  x.fillStyle='#161616';x.fillRect(0,0,N,N);
  const cols=14,rows=20,sw=N/cols,rh=N/rows;
  for(let r=rows;r>=-1;r--)for(let ci=-1;ci<=cols;ci++){
   const cx=(ci+(r%2?0.5:0))*sw,cy=r*rh,v=Math.round(200+hashM((ci+cols)%cols,(r+rows)%rows,3)*40),g=x.createLinearGradient(cx,cy-rh*1.1,cx,cy+rh*1.1);
   g.addColorStop(0,'#3a3a3a');g.addColorStop(.55,`rgb(${v-40},${v-40},${v-40})`);g.addColorStop(.92,`rgb(${v},${v},${v})`);g.addColorStop(1,'#5a5a5a');
   x.fillStyle=g;x.beginPath();x.moveTo(cx,cy-rh*1.12);x.quadraticCurveTo(cx+sw*0.36,cy-rh*0.42,cx+sw*0.56,cy);x.quadraticCurveTo(cx+sw*0.3,cy+rh*0.7,cx,cy+rh*1.12);x.quadraticCurveTo(cx-sw*0.3,cy+rh*0.7,cx-sw*0.56,cy);x.quadraticCurveTo(cx-sw*0.36,cy-rh*0.42,cx,cy-rh*1.12);x.fill();
   x.strokeStyle='rgba(10,10,10,.85)';x.lineWidth=1.6;x.stroke();
  }
  noise(4000,.04);
 }
 else if(type==='lizard'){
  // small domed tiles about 3 mm across, in offset rows: the tile round each of nx × ny points, nudged a little
  // so the tiles vary in size and no gap runs straight across the skin (an exact grid would also shimmer in
  // stripes on screen). Distances are taken square (the larger of across and down), so the tiles come out oblong.
  const nx=32,ny=40,cw=N/nx,ch=N/ny,pts=new Float32Array(nx*ny*2),H=new Float32Array(N*N);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=(j*nx+i)*2;pts[k]=((i+(j%2?1:0.5)+(R()-.5)*0.34)*cw+N)%N;pts[k+1]=(j+0.5+(R()-.5)*0.3)*ch}
  for(let y=0;y<N;y++)for(let X=0;X<N;X++){
   const gj=Math.floor(y/ch),gi=Math.floor(X/cw);let f1=1e9,f2=1e9;
   for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){const k=(((gj+dj+ny)%ny)*nx+((gi+di+nx)%nx))*2;let dx=pts[k]-X,dy=pts[k+1]-y;
    if(dx>N/2)dx-=N;else if(dx<-N/2)dx+=N;if(dy>N/2)dy-=N;else if(dy<-N/2)dy+=N;
    const dd=Math.max(Math.abs(dx)/cw,Math.abs(dy)/ch);if(dd<f1){f2=f1;f1=dd}else if(dd<f2)f2=dd}
   const u=Math.min(1,(f2-f1)/0.45);H[y*N+X]=(1-(1-u)*(1-u))*(1-0.3*Math.min(1,4*f1*f1))}
  paint(H,30,236);noise(3000,.04);
 }
 else if(type==='stingray'){
  // hard round beads, 1.5 to 3.5 mm across, packed as tightly as they go
  x.fillStyle='#242424';x.fillRect(0,0,N,N);
  const cell=20,G=Math.ceil(N/cell),grid=Array.from({length:G*G},()=>[]),beads=[],tor=d=>d>N/2?d-N:d<-N/2?d+N:d;
  for(let i=0;i<16000;i++){
   const px=R()*N,py=R()*N,r=3.6+R()*R()*5,gx=Math.floor(px/cell),gy=Math.floor(py/cell);let ok=true;
   for(let dx=-1;dx<=1&&ok;dx++)for(let dy=-1;dy<=1&&ok;dy++)for(const q of grid[((gx+dx+G)%G)+((gy+dy+G)%G)*G])if(Math.hypot(tor(q[0]-px),tor(q[1]-py))<q[2]+r+0.9){ok=false;break}
   if(!ok)continue;const b=[px,py,r];beads.push(b);grid[gx+gy*G].push(b);
  }
  for(const [px,py,r] of beads)wrap(N,px,py,r,(X,Y)=>{const g=x.createRadialGradient(X-r*0.28,Y-r*0.3,0,X,Y,r);g.addColorStop(0,'#ffffff');g.addColorStop(.55,'#cdcdcd');g.addColorStop(1,'#5e5e5e');x.fillStyle=g;x.beginPath();x.arc(X,Y,r,0,7);x.fill()});
 }
 return c;
}
const hCache={},dCache={},aCache=new Map();
// drawn: with the bobble stitch's bobbles drawn in, for a flat picture of it
export const heightOf=(type,drawn=false)=>{const k=drawn?type+'+':type;return hCache[k]||(hCache[k]=heightCanvas(type,drawn))};

// How strongly each grain tilts the surface for the light (its relief), and how much shinier its high points
// are than its hollows (glazed scale tops, worn pebble tops).
// Yarn strands are far bigger than any grain, so their slopes are gentle in the map: they take much more relief.
const RELIEF={pebbled:1.5,tumbled:1.8,fine:1.1,box:0.25,vegtan:0.5,croc:3.4,ostrich:2.6,suede:0.5,python:2.8,lizard:1.8,stingray:3.4,gator:3.6,rib:13,single:12,bobble:12};
const SHINE={pebbled:0.25,tumbled:0.2,fine:0.25,box:0.08,vegtan:0.15,croc:0.55,ostrich:0.35,suede:0,python:0.5,lizard:0.25,stingray:0.45,gator:0.6,rib:0,single:0,bobble:0};
// How deep the grain's hollows are, as a share of the room's light they keep out: the gaps between scales
// and beads are dark, the creases between pebbles less so. Smooth leathers have none (no map).
const HOLLOW={pebbled:.2,tumbled:.2,fine:.12,croc:.7,ostrich:.35,python:.65,lizard:.6,stingray:.55,gator:.6,rib:.55,single:.5,bobble:.5};

// A grey map from a value 0 to 1 at each point i of an N × N grid
function grey(N,f){const c=canvas(N),x=c.getContext('2d'),img=x.createImageData(N,N),d=img.data;for(let i=0;i<N*N;i++){d[i*4]=d[i*4+1]=d[i*4+2]=Math.round(f(i)*255);d[i*4+3]=255}x.putImageData(img,0,0);return c}
// The maps that follow from the height map, all made from one reading of it (its canvas is kept in memory
// for that, not on the graphics card): the surface's tilt (normal map), where it shines (roughness, 0 glassy
// to 1 matte) and how deep its hollows lie (ambient occlusion; null for a smooth leather).
function derived(type){
 if(dCache[type])return dCache[type];
 const h=heightOf(type),N=h.width,px=h.getContext('2d').getImageData(0,0,N,N).data,H=new Float32Array(N*N);
 for(let i=0;i<N*N;i++)H[i]=px[i*4]/255;
 // the tilt, from the slope of the height map (wrapping round, as the grain repeats). Green is up the texture:
 // canvas rows run down while the texture's v runs up, so a rise down the canvas tilts the normal up.
 const normal=canvas(N),x=normal.getContext('2d'),img=x.createImageData(N,N),d=img.data,s=RELIEF[type]??1;
 for(let y=0;y<N;y++){const u=((y-1+N)%N)*N,m=y*N,w=((y+1)%N)*N;
  for(let X=0;X<N;X++){const l=(X-1+N)%N,r=(X+1)%N;
   const gx=(H[u+r]+2*H[m+r]+H[w+r]-H[u+l]-2*H[m+l]-H[w+l])/8,gy=(H[w+l]+2*H[w+X]+H[w+r]-H[u+l]-2*H[u+X]-H[u+r])/8;
   const nx=-gx*s,ny=gy*s,len=Math.hypot(nx,ny,1),i=(m+X)*4;
   d[i]=(nx/len*0.5+0.5)*255;d[i+1]=(ny/len*0.5+0.5)*255;d[i+2]=(1/len*0.5+0.5)*255;d[i+3]=255}}
 x.putImageData(img,0,0);
 // the leather's own roughness, lower on the high points of a glazed or worn grain
 const base=MAT[type].rough,k=SHINE[type]??0.2,rough=grey(N,(i)=>Math.max(0.05,Math.min(1,base+k*(0.55-H[i]))));
 // white where the room's light reaches, darker down in the hollows; it also marks where the glaze lies thinner
 // (the clear coat pools on the tops of scales, not in the gaps between them)
 const q=HOLLOW[type],ao=q?grey(N,(i)=>{const f=Math.max(0,1-H[i]/0.6);return 1-q*f*Math.sqrt(f)}):null;
 return dCache[type]={normal,rough,ao};
}
export const normalOf=type=>derived(type).normal;
export const roughOf=type=>derived(type).rough;
export const aoOf=type=>derived(type).ao;

// Dyed leather is never one flat colour. The grain shows in it (overlay), its hollows are darker (cavity),
// and the hide has broad, soft patches a shade lighter or darker. Python keeps its markings under the dye.
const OVERLAY={box:.15,suede:.45,pebbled:.08,tumbled:.08,croc:.24,ostrich:.3,python:.36,lizard:.24,stingray:.3,gator:.24,rib:.2,single:.2,bobble:.2};
const CAVITY={pebbled:.06,tumbled:.05,fine:.06,croc:.22,ostrich:.14,python:.3,lizard:.3,stingray:.22,gator:.18,rib:.2,single:.18,bobble:.18};
// Python's markings follow its scales: each scale is pale or dark as a whole. Dark blotches, darkest round
// their rims, lie in a net of pale scales about one scale wide. No two blotches of a skin are alike, so the
// markings are not part of the grain's own picture, which repeats every 10 cm: they are laid out over
// MARKS.tiles repeats of the grain each way (40 cm, wider than most bags), on the same scales, as a picture of
// their own that the material lays over the dye (leather-material.js). Multiplied into the dye, they are bold on
// a pale skin, tone on tone on a coloured one and all but gone on black.
export const MARKS={tiles:4,cols:14,rows:20,px:1536}; // cols × rows: the scales in one repeat of the grain
// the blotches' middles (in repeats of the grain) in staggered rows, each nudged, some a good deal larger than
// others, and some run together with the one before them into one longer blotch: [x, y, size, blotch]
let seedsM,tonesM;
function markSeeds(){
 if(seedsM)return seedsM;
 const T=MARKS.tiles,R=rnd(29);seedsM=[];
 for(let j=0;j<3*T;j++)for(let i=0;i<2*T;i++){
  const join=i>0&&R()<0.3;
  seedsM.push([((i+0.25+0.5*(j%2))/2+(R()-.5)*0.3+T)%T,((j+0.5)/3+(R()-.5)*0.2+T)%T,0.55+R()*R()*1.1,join?seedsM[seedsM.length-1][3]:seedsM.length]);
 }
 return seedsM;
}
const hashM=(a,b,c)=>{const v=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return v-Math.floor(v)};
// The tone of the scale in column c and row r of that layout (which goes round at its edges, so the markings
// have no seam): 0 for the pale net, 1 for a blotch's dark rim, 2 for the inside of a blotch.
export function markTone(c,r){
 const {tiles:T,cols,rows}=MARKS,W=cols*T,Hh=rows*T,wc=((c%W)+W)%W,wr=((r%Hh)+Hh)%Hh;
 if(!tonesM){
  tonesM=new Uint8Array(W*Hh);const seeds=markSeeds();
  for(let y=0;y<Hh;y++)for(let x=0;x<W;x++){
   // how deep the scale lies inside its blotch: how much nearer its own blotch's middle is than any other's
   const u=(x+(y%2?0.5:0))/cols,v=(y+0.45)/rows,dist=([sx,sy,k])=>{let dx=Math.abs(u-sx),dy=Math.abs(v-sy);dx=Math.min(dx,T-dx);dy=Math.min(dy,T-dy);return Math.hypot(dx,dy*1.1)/k};
   let d1=9,own=-1,d2=9;
   for(const sd of seeds){const d=dist(sd);if(d<d1){d1=d;own=sd[3]}}
   for(const sd of seeds)if(sd[3]!==own){const d=dist(sd);if(d<d2)d2=d}
   const deep=d2-d1+(hashM(x,y,1)-.5)*0.035;
   tonesM[y*W+x]=deep<0.075?0:deep<0.17?1:2;
  }
 }
 return tonesM[wr*W+wc];
}
// Suede is a nap of fine fibres, and they never all lie one way: where a hand or a brush has passed they lie over,
// and the suede is a shade darker there. In one even tone, a suede bag read as flat felt. So suede has markings
// too: soft streaks, brushed up and down the panel (most within `sway` radians of straight up), each a few cm long
// and about a third as wide (`long`, `wide`: how far a streak reaches from its middle before it has faded by
// two fifths), darkening the dye by `shade` at the most where it lies alone, and never by more than `deep` where
// streaks cross. They are laid out as python's markings are: over `span` cm each way, wider than most bags, so
// no two parts of a bag are brushed alike, and they come round at the edges without a seam.
export const NAP={span:40,px:256,streaks:110,sway:0.7,long:[1.8,4.5],wide:[0.8,1.6],shade:[0.02,0.055],deep:0.11};
// how much darker the nap is, in each pixel of its picture (row 0 is the foot of the layout)
let napD;
function napDepths(){
 if(napD)return napD;
 const {span:S,px:N,streaks,sway,long,wide,shade,deep}=NAP,R=rnd(47),k=N/S,f=napD=new Float32Array(N*N),at=([a,b])=>a+R()*(b-a);
 for(let n=0;n<streaks;n++){
  const cx=R()*S,cy=R()*S,a=Math.PI/2+(R()*2-1)*sway,l=at(long),w=at(wide),amp=at(shade),ca=Math.cos(a),sa=Math.sin(a);
  // as far as the streak reaches each way before it has all but faded (three times its length and width)
  const rx=3*Math.hypot(l*ca,w*sa),ry=3*Math.hypot(l*sa,w*ca);
  for(let j=Math.floor((cy-ry)*k);j<=Math.ceil((cy+ry)*k);j++)for(let i=Math.floor((cx-rx)*k);i<=Math.ceil((cx+rx)*k);i++){
   const dx=(i+0.5)/k-cx,dy=(j+0.5)/k-cy,u=(dx*ca+dy*sa)/l,v=(dy*ca-dx*sa)/w,e=(u*u+v*v)/2;
   if(e<4.5)f[(((j%N)+N)%N)*N+((i%N)+N)%N]+=amp*Math.exp(-e);
  }
 }
 for(let i=0;i<f.length;i++)f[i]=deep*(1-Math.exp(-f[i]/deep));
 return f;
}
// the tone the nap leaves the dye at (x, y) cm of a panel: 1 where it is as dyed, less where it is brushed over
export function napTone(x,y){
 const {span:S,px:N}=NAP,f=napDepths(),fx=x/S*N-0.5,fy=y/S*N-0.5,i0=Math.floor(fx),j0=Math.floor(fy),tx=fx-i0,ty=fy-j0;
 const g=(i,j)=>f[(((j%N)+N)%N)*N+((i%N)+N)%N];
 return 1-((g(i0,j0)*(1-tx)+g(i0+1,j0)*tx)*(1-ty)+(g(i0,j0+1)*(1-tx)+g(i0+1,j0+1)*tx)*ty);
}
let napC;
function napCanvas(){
 if(napC)return napC;
 const N=NAP.px,f=napDepths(),c=napC=canvas(N),x=c.getContext('2d'),im=x.createImageData(N,N);
 // a picture's first row is its top
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const o=(j*N+i)*4;im.data[o]=im.data[o+1]=im.data[o+2]=Math.round(255*(1-f[(N-1-j)*N+i]));im.data[o+3]=255}
 x.putImageData(im,0,0);
 return c;
}
// A hide does not take its dye evenly: it is a shade deeper here and there, in broad soft clouds. Vegetable-tanned
// leather, which has no pigment over it, shows that most; tumbled calf about half as much (`share`); a leather with
// a pigment finish not at all. In one even tone, a panel of natural leather read as card. So these leathers have
// markings too: clouds of two sizes (`clouds`: how many, how far across in cm, and how much they count), some
// deeper and some paler than the hide about them, darkening the dye by `deep` at the deepest, with most of the hide
// near the dye's own tone (`curve`: the higher, the more of it). They are laid out as python's markings are: over
// `span` cm each way, as wide as the widest bag, so no two parts of a bag are alike, and they come round at the
// edges without a seam.
export const HIDE={span:60,px:128,clouds:[[44,[4.5,9],1],[70,[2,3.5],0.3]],deep:0.065,curve:1.7,share:{vegtan:1,tumbled:0.55}};
// how much darker the hide is, in each pixel of its picture (row 0 is the foot of the layout), at its full share
let hideD;
function hideDepths(){
 if(hideD)return hideD;
 const {span:S,px:N,clouds,deep,curve}=HIDE,R=rnd(83),k=N/S,f=hideD=new Float32Array(N*N),at=([a,b])=>a+R()*(b-a);
 for(const [count,size,weight] of clouds)for(let n=0;n<count;n++){
  const cx=R()*S,cy=R()*S,w=at(size),amp=(R()<0.5?-1:1)*(0.5+0.5*R())*weight,reach=3*w;
  for(let j=Math.floor((cy-reach)*k);j<=Math.ceil((cy+reach)*k);j++)for(let i=Math.floor((cx-reach)*k);i<=Math.ceil((cx+reach)*k);i++){
   const dx=(i+0.5)/k-cx,dy=(j+0.5)/k-cy,e=(dx*dx+dy*dy)/(2*w*w);
   if(e<4.5)f[(((j%N)+N)%N)*N+((i%N)+N)%N]+=amp*Math.exp(-e);
  }
 }
 let lo=Infinity,hi=-Infinity;
 for(let i=0;i<f.length;i++){if(f[i]<lo)lo=f[i];if(f[i]>hi)hi=f[i]}
 for(let i=0;i<f.length;i++)f[i]=deep*Math.pow((f[i]-lo)/(hi-lo),curve);
 return f;
}
// the tone a hide leaves the dye at (x, y) cm of a panel of leather `type`: 1 where it is as dyed (and everywhere on
// a leather that shows none), less in a cloud
export function hideTone(type,x,y){
 const sh=HIDE.share[type];if(!sh)return 1;
 const {span:S,px:N}=HIDE,f=hideDepths(),fx=x/S*N-0.5,fy=y/S*N-0.5,i0=Math.floor(fx),j0=Math.floor(fy),tx=fx-i0,ty=fy-j0;
 const g=(i,j)=>f[(((j%N)+N)%N)*N+((i%N)+N)%N];
 return 1-sh*((g(i0,j0)*(1-tx)+g(i0+1,j0)*tx)*(1-ty)+(g(i0,j0+1)*(1-tx)+g(i0+1,j0+1)*tx)*ty);
}
const hideC={};
function hideCanvas(type){
 if(hideC[type])return hideC[type];
 const N=HIDE.px,f=hideDepths(),sh=HIDE.share[type],c=hideC[type]=canvas(N),x=c.getContext('2d'),im=x.createImageData(N,N);
 // a picture's first row is its top
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const o=(j*N+i)*4;im.data[o]=im.data[o+1]=im.data[o+2]=Math.round(255*(1-sh*f[(N-1-j)*N+i]));im.data[o+3]=255}
 x.putImageData(im,0,0);
 return c;
}
// how far a material's markings run before they come round again, in cm (0: it has none)
export const markingsSpan=type=>type==='python'?MARKS.tiles*tileOf(type):type==='suede'?NAP.span:HIDE.share[type]?HIDE.span:0;
// a material's markings as a picture to multiply into the dye: white where they leave it as it is
let marksC;
export function markingsOf(type){
 if(type==='suede')return napCanvas();
 if(HIDE.share[type])return hideCanvas(type);
 if(type!=='python')return null;
 if(marksC)return marksC;
 const {tiles:T,cols,rows,px:N}=MARKS,W=cols*T,Hh=rows*T,sw=N/W,rh=N/Hh;
 const m=marksC=canvas(N),g=m.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,N,N);
 // the scales in the order the grain lays them, so each covers the tip of the one below it
 for(let r=Hh;r>=-1;r--)for(let ci=-1;ci<=W;ci++){
  const cx=(ci+(r%2?0.5:0))*sw,cy=r*rh,tone=markTone(ci,r),j=hashM(((ci%W)+W)%W,((r%Hh)+Hh)%Hh,2)-.5;
  const [cr,cg,cb]=tone===0?[0.97+j*0.06,0.96+j*0.06,0.94+j*0.06]:tone===1?[0.36+j*0.1,0.27+j*0.08,0.2+j*0.06]:[0.62+j*0.12,0.5+j*0.1,0.39+j*0.08];
  g.fillStyle=`rgb(${Math.round(Math.min(1,cr)*255)},${Math.round(Math.min(1,cg)*255)},${Math.round(Math.min(1,cb)*255)})`;
  g.beginPath();g.moveTo(cx,cy-rh*1.12);g.quadraticCurveTo(cx+sw*0.36,cy-rh*0.42,cx+sw*0.56,cy);g.quadraticCurveTo(cx+sw*0.3,cy+rh*0.7,cx,cy+rh*1.12);g.quadraticCurveTo(cx-sw*0.3,cy+rh*0.7,cx-sw*0.56,cy);g.quadraticCurveTo(cx-sw*0.36,cy-rh*0.42,cx,cy-rh*1.12);g.fill();
 }
 return m;
}
// the tone of dye col on the highest points of type's grain, as grainCanvas paints it there: the yarn colour of
// the bobble stitch's bobbles, which stand on the fabric as shapes of their own (bobbles.js)
export function crestTone(type,col){
 const k=OVERLAY[type]??.3,n=parseInt(col.slice(1),16);
 return '#'+[16,8,0].map(s=>{const c=((n>>s)&255)/255;return Math.round(255*(c+k*((c<.5?2*c:1)-c))).toString(16).padStart(2,'0')}).join('');
}
// the leather in colour col, one repeat of its grain; size defaults to the grain's own resolution.
// drawn: as a flat picture that stands on its own, not as the colour of a 3D surface: with the bobble stitch's
// bobbles drawn in (see heightOf) and a python's markings or suede's nap laid over the dye (the first repeat's
// worth of them)
export function grainCanvas(type,col,size=resOf(type),drawn=false){
 const key=type+col+size+(drawn?'+':'');
 if(aCache.has(key)){const c=aCache.get(key);aCache.delete(key);aCache.set(key,c);return c}
 const c=canvas(size),x=c.getContext('2d'),R=rnd(11+type.length*7),h=heightOf(type,drawn);
 x.fillStyle=col;x.fillRect(0,0,size,size);
 for(let i=0;i<10;i++){const px=R()*size,py=R()*size,r=size*(0.12+R()*0.22),dark=i%2;
  wrap(size,px,py,r,(X,Y)=>{const g=x.createRadialGradient(X,Y,0,X,Y,r);g.addColorStop(0,dark?'rgba(0,0,0,.024)':'rgba(255,255,255,.02)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(X-r,Y-r,2*r,2*r)})}
 if(drawn&&markingsOf(type)){const m=markingsOf(type),w=m.width*tileOf(type)/markingsSpan(type);x.globalCompositeOperation='multiply';x.drawImage(m,0,m.height-w,w,w,0,0,size,size);x.globalCompositeOperation='source-over'}
 x.globalCompositeOperation='overlay';x.globalAlpha=OVERLAY[type]??.3;x.drawImage(h,0,0,size,size);
 if(CAVITY[type]){x.globalCompositeOperation='multiply';x.globalAlpha=CAVITY[type];x.drawImage(h,0,0,size,size)}
 x.globalCompositeOperation='source-over';x.globalAlpha=1;
 // keep the last few dyes drawn; older ones are drawn again if they come back
 aCache.set(key,c);if(aCache.size>40)aCache.delete(aCache.keys().next().value);
 return c;
}
