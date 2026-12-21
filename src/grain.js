// Leather grain, drawn on canvases from fixed seeds, so it looks the same every visit. For each leather type:
// a height map (the shape of its surface: pebbles, scales, beads), and from it the leather's colour in any dye,
// a normal map (how the surface tilts, so the light picks out the grain) and a roughness map (where it shines).
// One canvas covers one repeat of the grain: tileOf(type) cm.
import { LT } from './data.js';

export function rnd(seed){let s=seed>>>0;return()=>(s=(s*1664525+1013904223)>>>0)/4294967296}
// pixels across one repeat; alligator's belly layout is big, so it gets more
export const resOf=type=>type==='gator'?1024:512;
const canvas=n=>{const c=document.createElement('canvas');c.width=c.height=n;return c};
// call fn at (x, y) and at its copies one repeat away that reach into the canvas, so the grain has no seam
const wrap=(N,x,y,r,fn)=>{for(const ox of[-N,0,N])for(const oy of[-N,0,N]){const X=x+ox,Y=y+oy;if(X>-r&&X<N+r&&Y>-r&&Y<N+r)fn(X,Y)}};
function rrect(x,X,Y,w,h,r){x.beginPath();if(x.roundRect)x.roundRect(X,Y,w,h,r);else x.rect(X,Y,w,h)}

function heightCanvas(type){
 const N=resOf(type),c=canvas(N),x=c.getContext('2d',{willReadFrequently:true}),R=rnd(7);
 const noise=(n,a)=>{for(let i=0;i<n;i++){x.fillStyle=R()>.5?`rgba(255,255,255,${a})`:`rgba(0,0,0,${a})`;x.fillRect(R()*N,R()*N,1+R()*2,1+R()*2)}};
 // pebbles packed edge to edge, as they are on a real grain: each a dome rising from the crease round it
 // (a cell round one of n × n jittered points, wrapping round), as heights from 0 to 1. A plateau under 1 flattens
 // the domes' tops, as tumbling does; warp (a fraction of a cell) bends the cells' edges, so they are not cut
 // straight as crystals are; soft rounds the creases into shallow valleys.
 const cells=(n,plateau,warp,soft)=>{
  const cs=N/n,pts=new Float32Array(n*n*3),out=new Float32Array(N*N),wa=warp*cs,T=2*Math.PI/N;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*3;pts[k]=(i+0.12+R()*0.76)*cs;pts[k+1]=(j+0.12+R()*0.76)*cs;pts[k+2]=0.82+R()*0.18}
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
 if(type==='pebbled'){paint(cells(64,0.95,0.25,false),50,235);noise(5000,.06)}
 // tumbled: big soft grains with smaller ones among them, as the drum leaves it
 else if(type==='tumbled'){const a=cells(18,1.1,0.45,true),b=cells(44,0.9,0.3,true);for(let i=0;i<a.length;i++)a[i]=0.62*a[i]+0.38*b[i];paint(a,90,232);noise(5000,.05)}
 else if(type==='fine'){x.fillStyle='#808080';x.fillRect(0,0,N,N);x.lineWidth=1.2;for(let i=0;i<9000;i++){const px=R()*N,py=R()*N,l=3+R()*4,a=(R()>.5?1:-1)*0.8+(R()-.5)*.3;x.strokeStyle=R()>.5?'rgba(255,255,255,.35)':'rgba(0,0,0,.35)';x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(a)*l,py+Math.sin(a)*l);x.stroke()}}
 else if(type==='box'){x.fillStyle='#808080';x.fillRect(0,0,N,N);noise(1500,.03)}
 else if(type==='vegtan'){x.fillStyle='#808080';x.fillRect(0,0,N,N);for(let i=0;i<60;i++){const g=x.createRadialGradient(R()*N,R()*N,0,R()*N,R()*N,40+R()*90);g.addColorStop(0,'rgba(0,0,0,.035)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,N,N)}noise(4000,.06)}
 else if(type==='suede'){x.fillStyle='#808080';x.fillRect(0,0,N,N);noise(30000,.07)}
 else if(type==='croc'){
  // a crocodile's belly pressed into calfskin: columns of rectangular scales, each column its own width, its rows
  // a little out of line with the next column's, and here and there a scale split in two
  x.fillStyle='#202020';x.fillRect(0,0,N,N);
  const sum=a=>a.reduce((s,v)=>s+v,0),cws=Array.from({length:6},()=>0.8+R()*0.45),cs=sum(cws),rows=7,gw=6;
  let x0=0;
  for(const c of cws){
   const w=c*N/cs,rhs=Array.from({length:rows},()=>0.8+R()*0.4),rs=sum(rhs);let y=R()*N/rows*0.6;
   for(const r of rhs){
    const h=r*N/rs,split=R()<0.18?2:1,sw=w/split,ww=sw-gw,hh=h-gw;
    for(let k=0;k<split;k++)wrap(N,x0+(k+0.5)*sw,y+h/2,Math.max(ww,hh),(X,Y)=>{
     const g=x.createRadialGradient(X,Y-hh*0.1,0,X,Y,Math.max(ww,hh)*0.7);g.addColorStop(0,'#efefef');g.addColorStop(.6,'#d4d4d4');g.addColorStop(1,'#8a8a8a');
     x.fillStyle=g;rrect(x,X-ww/2,Y-hh/2,ww,hh,Math.min(ww,hh)*0.22);x.fill()});
    y+=h;
   }
   x0+=w;
  }
  noise(3000,.05);
 }
 else if(type==='ostrich'){x.fillStyle='#7a7a7a';x.fillRect(0,0,N,N);noise(9000,.07);for(let i=0;i<150;i++){const px=R()*N,py=R()*N;for(const ox of[-N,0,N])for(const oy of[-N,0,N]){const g=x.createRadialGradient(px+ox-2,py+oy-2,0,px+ox,py+oy,11);g.addColorStop(0,'#fff');g.addColorStop(.6,'#bbb');g.addColorStop(.8,'#333');g.addColorStop(1,'rgba(122,122,122,0)');x.fillStyle=g;x.beginPath();x.arc(px+ox,py+oy,12,0,7);x.fill()}}}
 else if(type==='python'){
  // diamond scales about 7 mm across, pointing down the bag: each row tucks under the row above it,
  // so a scale rises from where it tucks in to its free lower edge, which casts a thin dark gap
  x.fillStyle='#161616';x.fillRect(0,0,N,N);
  const cols=14,rows=20,sw=N/cols,rh=N/rows;
  for(let r=rows;r>=-1;r--)for(let ci=-1;ci<=cols;ci++){
   const cx=(ci+(r%2?0.5:0))*sw,cy=r*rh,v=Math.round(200+R()*40),g=x.createLinearGradient(cx,cy-rh*1.1,cx,cy+rh*1.1);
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
 else if(type==='gator'){
  // An alligator belly, 36 cm square, laid out from the middle: a column of wide rectangular scales down the
  // centre, narrowing column by column towards the flanks, where each row holds two small scales.
  x.fillStyle='#1a1a1a';x.fillRect(0,0,N,N);
  const pc=N/36,half=[1.5];let w=2.6;
  while(half.reduce((a,b)=>a+b,0)<18){half.push(w);w=Math.max(0.8,w*0.86)}
  const sum=half.reduce((a,b)=>a+b,0),ws=half.map(v=>v*18/sum),edge=[0];for(const v of ws)edge.push(edge.at(-1)+v);
  const cols=[[-edge[1],edge[1]]];for(let i=1;i<ws.length;i++)cols.push([edge[i],edge[i+1]],[-edge[i+1],-edge[i]]);
  let hs=Array.from({length:18},()=>1.7+R()*0.6);const hsum=hs.reduce((a,b)=>a+b,0);hs=hs.map(v=>v*36/hsum);
  let y0=0;
  for(const rh of hs){
   for(const [c0,c1] of cols){
    const split=c1-c0<1.3?2:1;
    for(let k=0;k<split;k++){
     const gw=0.09*pc,X0=(18+c0)*pc+gw,X1=(18+c1)*pc-gw,Y0=(y0+k*rh/split)*pc+gw,Y1=(y0+(k+1)*rh/split)*pc-gw,sw=X1-X0,sh=Y1-Y0,cx=(X0+X1)/2,cy=(Y0+Y1)/2;
     const g=x.createRadialGradient(cx,cy-sh*0.12,0,cx,cy,Math.max(sw,sh)*0.72);
     g.addColorStop(0,'#f3f3f3');g.addColorStop(.55,'#d2d2d2');g.addColorStop(1,'#6c6c6c');
     x.fillStyle=g;rrect(x,X0,Y0,sw,sh,Math.min(sw,sh)*0.28);x.fill();
    }
   }
   y0+=rh;
  }
  noise(26000,.035);
 }
 return c;
}
const hCache={},dCache={},aCache=new Map();
export const heightOf=type=>hCache[type]||(hCache[type]=heightCanvas(type));

// How strongly each grain tilts the surface for the light (its relief), and how much shinier its high points
// are than its hollows (glazed scale tops, worn pebble tops).
const RELIEF={pebbled:2.4,tumbled:2.6,fine:1.1,box:0.25,vegtan:0.5,croc:3.4,ostrich:2.6,suede:0.5,python:2.8,lizard:1.8,stingray:3.4,gator:3.6};
const SHINE={pebbled:0.25,tumbled:0.2,fine:0.25,box:0.08,vegtan:0.15,croc:0.55,ostrich:0.35,suede:0,python:0.5,lizard:0.25,stingray:0.45,gator:0.6};
// How deep the grain's hollows are, as a share of the room's light they keep out: the gaps between scales
// and beads are dark, the creases between pebbles less so. Smooth leathers have none (no map).
const HOLLOW={pebbled:.35,tumbled:.3,fine:.12,croc:.7,ostrich:.35,python:.65,lizard:.6,stingray:.55,gator:.75};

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
 const base=LT[type].rough,k=SHINE[type]??0.2,rough=grey(N,(i)=>Math.max(0.05,Math.min(1,base+k*(0.55-H[i]))));
 // white where the room's light reaches, darker down in the hollows; it also marks where the glaze lies thinner
 // (the clear coat pools on the tops of scales, not in the gaps between them)
 const q=HOLLOW[type],ao=q?grey(N,(i)=>{const f=Math.max(0,1-H[i]/0.6);return 1-q*f*Math.sqrt(f)}):null;
 return dCache[type]={normal,rough,ao};
}
export const normalOf=type=>derived(type).normal;
export const roughOf=type=>derived(type).rough;
export const aoOf=type=>derived(type).ao;

// Dyed leather is never one flat colour. The grain shows in it (overlay), its hollows are darker (cavity),
// and the hide has broad, soft patches a shade lighter or darker. Python keeps faint markings under the dye.
const OVERLAY={box:.15,suede:.45,pebbled:.2,tumbled:.18,croc:.24,ostrich:.3,python:.36,lizard:.24,stingray:.3,gator:.24};
const CAVITY={pebbled:.1,tumbled:.05,fine:.06,croc:.22,ostrich:.14,python:.3,lizard:.3,stingray:.22,gator:.24};
function markings(x,N,R){
 for(let i=0;i<6;i++){
  const px=R()*N,py=R()*N,rx=N*(0.07+R()*0.06),ry=rx*(0.45+R()*0.35),rot=R()*Math.PI,parts=Array.from({length:5},()=>[(R()-.5)*rx,(R()-.5)*ry,0.5+R()*0.5]);
  wrap(N,px,py,rx*1.6,(X,Y)=>{x.save();x.translate(X,Y);x.rotate(rot);
   x.fillStyle='rgba(255,244,226,.09)';for(const [ox,oy,k] of parts){x.beginPath();x.ellipse(ox,oy,rx*k*1.3,ry*k*1.35,0,0,7);x.fill()}
   x.fillStyle='rgba(28,14,6,.2)';for(const [ox,oy,k] of parts){x.beginPath();x.ellipse(ox,oy,rx*k,ry*k,0,0,7);x.fill()}
   x.restore()});
 }
}
// the leather in colour col, one repeat of its grain; size defaults to the grain's own resolution
export function grainCanvas(type,col,size=resOf(type)){
 const key=type+col+size;
 if(aCache.has(key)){const c=aCache.get(key);aCache.delete(key);aCache.set(key,c);return c}
 const c=canvas(size),x=c.getContext('2d'),R=rnd(11+type.length*7),h=heightOf(type);
 x.fillStyle=col;x.fillRect(0,0,size,size);
 for(let i=0;i<10;i++){const px=R()*size,py=R()*size,r=size*(0.12+R()*0.22),dark=i%2;
  wrap(size,px,py,r,(X,Y)=>{const g=x.createRadialGradient(X,Y,0,X,Y,r);g.addColorStop(0,dark?'rgba(0,0,0,.035)':'rgba(255,255,255,.025)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(X-r,Y-r,2*r,2*r)})}
 if(type==='python')markings(x,size,R);
 x.globalCompositeOperation='overlay';x.globalAlpha=OVERLAY[type]??.3;x.drawImage(h,0,0,size,size);
 if(CAVITY[type]){x.globalCompositeOperation='multiply';x.globalAlpha=CAVITY[type];x.drawImage(h,0,0,size,size)}
 x.globalCompositeOperation='source-over';x.globalAlpha=1;
 // keep the last few dyes drawn; older ones are drawn again if they come back
 aCache.set(key,c);if(aCache.size>40)aCache.delete(aCache.keys().next().value);
 return c;
}
