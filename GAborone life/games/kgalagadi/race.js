// Pure racing rules, separate from rendering and audio.
const stages=[
 {name:'Red Dunes',distance:180,knockouts:1},
 {name:'Camelthorn Run',distance:280,knockouts:2},
 {name:'Royal Creek',distance:400,knockouts:3},
 {name:'Sandstorm Sprint',distance:520,knockouts:3},
 {name:'Kgalagadi Crown',distance:650,knockouts:3}
];
export function stageSpec(number){
 const spec=stages[number-1];
 return spec?{...spec,number}:{number,name:'Dune Legends',distance:Math.min(950,650+(number-5)*90),knockouts:3};
}
export function stageProgress(stage,start,travel,knockouts){
 const distance=Math.max(0,travel-start);
 return {distance,ratio:Math.min(1,distance/stage.distance),remaining:Math.max(0,Math.ceil(stage.distance-distance)),
  needed:Math.max(0,stage.knockouts-knockouts),cleared:distance>=stage.distance&&knockouts>=stage.knockouts};
}
// Sweep two moving board centers across a short simulation tick to avoid
// missing collisions when the player uses turbo or the browser drops frames.
export function riderContact(player,rival){
 if(player.jump>.60||(rival.jump||0)>.60||rival.out||rival.cooldown>0||player.cooldown>0)return false;
 const ax=(player.oldX-rival.oldX)/.88,az=(player.oldS-rival.oldS)/1.20;
 const bx=(player.x-rival.x)/.88,bz=(player.s-rival.s)/1.20;
 const dx=bx-ax,dz=bz-az,den=dx*dx+dz*dz;
 const t=den?Math.max(0,Math.min(1,-(ax*dx+az*dz)/den)):0;
 return (ax+t*dx)**2+(az+t*dz)**2<=1;
}
export function bumpOutcome(player,rival){
 // Boosts/rear-end speed and deliberate lateral carves are offensive.
 const powerful=player.boosting||player.speed-rival.speed>=2.1||
  (Math.abs(player.steer)>.46&&player.speed>=12.5);
 return powerful?{knockout:true,damage:0,score:250,boost:12,speedFactor:.87}:
  {knockout:false,damage:8,score:0,boost:0,speedFactor:.73};
}
