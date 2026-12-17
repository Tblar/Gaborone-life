// Shared terrain and board physics. Terrain heights are expressed relative to
// a continuous downhill datum so a board carries real vertical momentum.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export const CLIFF_INTERVAL=126;
export const GRAVITY=11.5;
export function cliffDepth(x,s){
 const q=s+1.4*Math.sin(x*.09),cycle=Math.floor(q/CLIFF_INTERVAL),p=q-cycle*CLIFF_INTERVAL;
 const depth=5.25+1.25*Math.sin(cycle*1.73+.4);
 return -depth*(smooth(56,60,p)-smooth(74,124,p));
}
export function terrainHeight(x,s){
 return 2.55*Math.sin(s*.039)+1.3*Math.sin(s*.081+x*.061)+1.1*Math.sin(x*.11+s*.025)+
  Math.pow(Math.abs(x)*.027,1.45)*(1.9+1.2*Math.sin(s*.023+x*.037))+.64*Math.sin(x*.21+s*.067)+cliffDepth(x,s);
}
export function altitude(x,s){return terrainHeight(x,s)-s*.17}
export function newFlight(){return {airborne:false,height:0,vy:0,groundVy:0,vx:0}}
export function resetFlight(f){Object.assign(f,newFlight());return f}
export function stepFlight(f,oldFloor,newFloor,dt,speed,requestJump=false,launchAllowed=true){
 const result={launched:null,landed:false,impact:0};
 if(dt<=0)return result;
 const delta=newFloor-oldFloor;
 if(!f.airborne){
  if(requestJump&&launchAllowed){f.airborne=true;f.height=.025;f.vy=5.7;result.launched='jump'}
  // The steep face falls away more quickly than a board can follow.
  else if(launchAllowed&&speed>6&&delta<-Math.max(.10,speed*dt*.64)){
   f.airborne=true;f.height=0;f.vy=clamp(f.groundVy,-2.4,2.0);result.launched='cliff';
  }else{f.height=0;f.vy=0;f.groundVy=clamp(delta/dt,-22,22);return result}
 }
 f.height+=-delta+f.vy*dt-.5*GRAVITY*dt*dt;
 f.vy-=GRAVITY*dt;
 if(f.height<=0){
  result.landed=true;result.impact=Math.max(0,-f.vy);f.airborne=false;f.height=0;f.vy=0;f.groundVy=clamp(delta/dt,-22,22);f.vx=0;
 }
 return result;
}
export function airSteer(vx,direction,dt){
 // A board in the air cannot carve against the sand. Only small changes of
 // lateral momentum are allowed; it keeps drifting in its takeoff direction.
 return clamp(vx+clamp(direction,-1,1)*2.15*dt,-7,7);
}
export function speedPadAt(pads,x,s){
 return pads.find(p=>s>=p.start&&s<=p.end&&Math.abs(x-p.x)<=p.width)||null;
}
export function turnStress(value,steer,speed,boosted,airborne,dt){
 if(airborne||!boosted||speed<23)return Math.max(0,value-dt*2.8);
 if(Math.abs(steer)>.76)return Math.min(1,value+dt*(1.28+(speed-23)*.035));
 return Math.max(0,value-dt*1.8);
}
export const WIPEOUT_THRESHOLD=.66;
