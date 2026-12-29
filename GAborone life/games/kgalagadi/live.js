// Public, casual distance sprints. Each player keeps their own campaign.
export function sprint(label,announce){
 const id=Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
 const peers=new Map(),original=label.innerHTML;
 let channel,online=false,connecting=false,retry=0,lastSend=0,lastHUD=0,seq=0;
 let round=Math.floor(Date.now()/60000),meters=0,previous=0,active=false;
 let results=null;
 async function connect(){
  connecting=true;
  try{
   const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2');
   const client=createClient('https://hmxnpwzyhbpvoqqozped.supabase.co','sb_publishable_EKJbsmzJI3-UC52qCILvDg_xJKScZhw',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   channel=client.channel('dune-sprint-v1');
   channel.on('broadcast',{event:'ride'},({payload:p})=>{
    if(!p||typeof p.id!=='string'||!/^\d{1,10}-\d{1,10}-\d{1,10}$/.test(p.id)||p.id===id)return;
    if(![p.round,p.m,p.seq,p.x,p.y,p.v,p.tilt].every(Number.isFinite)||Math.abs(p.x)>30||Math.abs(p.tilt)>10||p.y<0||p.y>100||p.v<0||p.v>100||p.m<0||p.m>6000)return;
    if(results&&p.round===results.round&&p.done&&results.scores.size<34){results.scores.set(p.id,p.m);return}
    if(p.round!==round||(!peers.has(p.id)&&peers.size>=32))return;
    const old=peers.get(p.id);
    if(old&&old.seq>=p.seq)return;
    peers.set(p.id,{...p,at:Date.now(),sx:old?.sx??p.x,sm:old?.sm??p.m});
   }).subscribe(status=>{online=status==='SUBSCRIBED'});
  }catch{channel=null;retry=Date.now()+15000}
  finally{connecting=false}
 }
 function send(state,done=false){
  if(!online||(!active&&meters===0))return;
  channel.send({type:'broadcast',event:'ride',payload:{id,seq:++seq,round,m:Math.round(meters*10)/10,done,active,...state}}).catch(()=>{});
 }
 function tick(running,distance,state){
  const now=Date.now(),r=Math.floor(now/60000);
  if(running&&!channel&&!connecting&&now>=retry)connect();
  if(r!==round){
   if(online&&r===round+1){
    results={round,scores:new Map([[id,Math.round(meters*10)/10]]),due:now+900};
    for(const p of peers.values())results.scores.set(p.id,p.m);
    send(state,true);
   }
   peers.clear();round=r;meters=0;
  }
  if(results&&now>=results.due){
   const scores=[...results.scores.values()],mine=results.scores.get(id);
   if(running&&mine>0&&scores.filter(x=>x>0).length>1){
    const place=1+scores.filter(x=>x>mine).length;
    announce((place===1?'SPRINT WIN':'SPRINT #'+place)+' • '+Math.round(mine)+' m',3);
   }
   results=null;
  }
  if(active&&online)meters+=Math.max(0,Math.min(20,distance-previous));
  previous=distance;
  const changed=active!==running;
  active=running;
  if(!online){peers.clear();meters=0}
  if(changed||(active&&now-lastSend>=200)){send(state);lastSend=now}
  if(changed||now-lastHUD>=200){
   lastHUD=now;
   if(!active||!online){if(label.dataset.live){label.innerHTML=original;delete label.dataset.live}return}
   const mine=Math.round(meters*10)/10;
   let place=1,count=1;
   for(const p of peers.values()){if(p.m>mine)place++;count++}
   label.dataset.live='1';
   label.textContent=count===1?'LIVE • '+Math.ceil((60000-now%60000)/1000)+'s':'LIVE #'+place+'/'+count+' · '+Math.floor(meters)+'m · '+Math.ceil((60000-now%60000)/1000)+'s';
  }
 }
 function draw(dt,render){
  if(!active||!online)return;
  const now=Date.now(),k=1-Math.exp(-14*dt);
  for(const p of peers.values()){
   const age=(now-p.at)/1000;
   if(!p.active||age>2)continue;
   p.sx+=(p.x-p.sx)*k;
   p.sm+=(p.m+p.v*Math.min(.32,age+.07)-p.sm)*k;
   const gap=p.sm-meters;
   if(gap>-6&&gap<100)render(p.sx,gap,p.y,p.tilt);
  }
 }
 return {tick,draw};
}
