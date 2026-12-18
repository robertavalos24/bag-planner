// Leather grain, drawn on canvases: a height map per leather type (the 3D bump map, and the lit samples)
// and the leather's colour with that grain laid over it. Drawn from fixed seeds, so it looks the same every visit.
export function rnd(seed){let s=seed>>>0;return()=>(s=(s*1664525+1013904223)>>>0)/4294967296}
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
export const heightOf=type=>hCache[type]||(hCache[type]=heightCanvas(type));
const OVERLAY={box:.15,suede:.45,pebbled:.2,tumbled:.18,croc:.4,ostrich:.3};
// the leather's colour with its grain laid over it, at any size
export function grainCanvas(type,col,size){
 const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');
 x.fillStyle=col;x.fillRect(0,0,size,size);x.globalAlpha=OVERLAY[type]??.3;x.globalCompositeOperation='overlay';x.drawImage(heightOf(type),0,0,size,size);
 return c;
}
