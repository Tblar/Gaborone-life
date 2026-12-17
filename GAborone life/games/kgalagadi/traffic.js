// Traffic never wraps inside the player's riding corridor.
export const FIRST_ROAD=128,ROAD_HALF_WIDTH=3.45;
const LIMIT=70,SPAN=2*LIMIT;
const wrap=x=>((x+LIMIT)%SPAN+SPAN)%SPAN-LIMIT;
const clamp=(a,b,c)=>Math.max(b,Math.min(c,a));
export function nextRoadAt(s,index){return s+(index%3===1?126:252)}
export function makeCrossing(s,index){
 const speed=8.6+Math.min(4,index*.24),cars=[];
 for(let lane=0;lane<2;lane++){
   const dir=lane===0?1:-1;
   for(let i=0;i<2;i++){
     const pickup=(index+lane+i)%3===1;
     cars.push({dir,s:s+(lane===0?-1.65:1.65),speed:speed+(lane?1.1:0),phase:(lane?26:-56)+i*70+index*19,
       length:pickup?5.0:4.3,width:pickup?1.95:1.82,height:pickup?1.8:1.48,pickup,color:['e4dfcf','315c75','bd563b','8c907d'][(index+lane*2+i)%4]});
   }
 }return {s,index,cars,warned:false};
}
export function carX(car,time){return wrap(car.phase+car.dir*car.speed*time)}
// Swept relative AABB, including vertical separation, returns first contact
// in the tick (0..1) or null. Board extents account for the rider's feet.
export function vehicleHit(player,car,t0,t1){
 const a=carX(car,t0),b=carX(car,t1);
 if(Math.abs(a-b)>SPAN*.5)return null; // wrapping takes place far off-course
 const v=[player.oldX-a,player.oldS-car.s,player.oldH];
 const w=[player.x-b,player.s-car.s,player.h];
 const bounds=[[-car.length/2-.36,car.length/2+.36],[-car.width/2-.54,car.width/2+.54],[-2.15,car.height+.06]];
 let lo=0,hi=1;
 for(let i=0;i<3;i++){
   const d=w[i]-v[i],[min,max]=bounds[i];
   if(Math.abs(d)<1e-7){if(v[i]<min||v[i]>max)return null;continue}
   const n=(min-v[i])/d,m=(max-v[i])/d;
   lo=Math.max(lo,Math.min(n,m));hi=Math.min(hi,Math.max(n,m));
   if(lo>hi)return null;
 }
 return clamp(lo,0,1);
}
