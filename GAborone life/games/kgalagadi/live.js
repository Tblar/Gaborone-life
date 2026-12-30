// Public, casual distance sprints. Each player keeps their own campaign.
export function sprint(label,announce){
 const id=Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
 const peers=new Map(),original=label.innerHTML;
 let channel,online=false,connecting=false,retry=0,lastSend=0,lastHUD=0,seq=0;
 let round=Math.floor(Date.now()/60000),meters=0,previous=0,active=false;
 let results=null,stage=0;
 const newest=new Map();
 async function connect(){
  connecting=true;
  try{
   const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2');
   const client=createClient('https://hmxnpwzyhbpvoqqozped.supabase.co','sb_publishable_EKJbsmzJI3-UC52qCILvDg_xJKScZhw',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   channel=client.channel('dune-sprint-v2');
   channel.on('broadcast',{event:'ride'},({payload:p})=>{
    if(!p||typeof p.id!=='string'||!/^\d{1,10}-\d{1,10}-\d{1,10}$/.test(p.id)||p.id===id)return;
    if(!active||!online||![p.round,p.m,p.seq,p.x,p.y,p.v,p.tilt,p.d,p.stage,p.fall].every(Number.isFinite)||
       Math.abs(p.x)>30||Math.abs(p.tilt)>10||p.y<0||p.y>100||p.v<0||p.v>100||p.d<0||p.d>1e8||p.m<0||p.m>6000)return;
    const now=Date.now();
    if((newest.get(p.id)?.seq??-1)>=p.seq)return;
    if(newest.size>=128&&!newest.has(p.id))return;
    newest.set(p.id,{seq:p.seq,at:now});
    if(p.stage!==stage||p.active!==true){peers.delete(p.id);return}
    if(results&&p.round===results.round&&p.done&&results.scores.size<34)results.scores.set(p.id,p.m);
    if(Math.abs(p.round-round)>1||(!peers.has(p.id)&&peers.size>=32))return;
    const old=peers.get(p.id);
    const pose=old&&now-old.at<800&&Math.abs(old.d-p.d)<40?old.pose:{x:p.x,y:p.y,d:p.d,t:p.tilt};
    peers.set(p.id,{...p,at:now,pose});
   }).subscribe(status=>{online=status==='SUBSCRIBED'});
  }catch{channel=null;retry=Date.now()+15000}
  finally{connecting=false}
 }
 function send(state,done=false){
  if(!online||(!active&&done))return;
  channel.send({type:'broadcast',event:'ride',payload:{id,seq:++seq,round,m:Math.round(meters*10)/10,done,active,...state}}).catch(()=>{});
 }
 function tick(running,distance,state){
  const now=Date.now(),r=Math.floor(now/60000);
  if(running&&!channel&&!connecting&&now>=retry)connect();
  if(stage!==state.stage||distance<previous){
   stage=state.stage;meters=0;results=null;peers.clear();previous=distance;lastHUD=0;
  }
  for(const [key,p] of peers)if(now-p.at>900)peers.delete(key);
  for(const [key,p] of newest)if(now-p.at>5000)newest.delete(key);
  if(r!==round){
   if(online&&r===round+1){
    results={round,scores:new Map([[id,Math.round(meters*10)/10]]),due:now+900};
    for(const p of peers.values())if(p.round===round)results.scores.set(p.id,p.m);
    send(state,true);
   }
   round=r;meters=0;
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
  if(!online||!active){peers.clear();if(!online)meters=0}
  if(changed||(active&&now-lastSend>=150)){send(state);lastSend=now}
  if(changed||now-lastHUD>=200){
   lastHUD=now;
   if(!active||!online){if(label.dataset.live){label.innerHTML=original;delete label.dataset.live}return}
   const mine=Math.round(meters*10)/10;
   let place=1,count=1;
   for(const p of peers.values()){if(p.round!==round)continue;if(p.m>mine)place++;count++}
   label.dataset.live='1';
   label.textContent=count===1?'LIVE • '+Math.ceil((60000-now%60000)/1000)+'s':'LIVE #'+place+'/'+count+' · '+Math.floor(meters)+'m · '+Math.ceil((60000-now%60000)/1000)+'s';
  }
 }
 function draw(dt,render){
  if(!active||!online)return;
  const now=Date.now(),k=1-Math.exp(-16*dt);
  for(const p of peers.values()){
   const age=Math.max(0,(now-p.at)/1000);
   if(age>.55)continue;
   // Predict briefly between packets. Smooth corrections in world coordinates.
   const q=p.pose;
   q.d+=p.v*dt;
   q.d+=(p.d+p.v*age-q.d)*k;
   q.x+=(p.x-q.x)*k;q.y+=(p.y-q.y)*k;q.t+=(p.tilt-q.t)*k;
   const gap=q.d-previous;
   if(gap>-5&&gap<100)render(q.x,gap,q.y,q.t,Math.sign(p.fall));
  }
 }
 return {tick,draw};
}
