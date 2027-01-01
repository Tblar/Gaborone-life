(()=>{
const host=document.createElement('aside');
host.id='bw-radio';host.hidden=true;document.body.append(host);
const ui=host.attachShadow({mode:'open'});
ui.innerHTML=`<style>
:host{position:fixed;z-index:2147483645;bottom:calc(12px + env(safe-area-inset-bottom));right:12px;width:min(398px,calc(100vw - 24px));font:15px/1.4 system-ui;color:#f3faff;text-align:left}
section{background:linear-gradient(135deg,#143654,#07192b);border:1px solid #62879b;border-radius:23px;padding:16px;box-shadow:0 14px 44px #001a3955;max-height:78dvh;overflow:auto}
header,article,footer,nav{display:flex;align-items:center;gap:9px}header{color:#8de6ff;font:bold 12px system-ui;letter-spacing:1.6px}header b,article div{flex:1;min-width:0}article{margin:15px 0}strong,a,small{display:block;overflow-wrap:anywhere}strong{font-size:20px}a{color:#9fe9ff;font-size:13px}small{color:#ffda86;margin-top:3px}
button,select{font:600 15px system-ui;cursor:pointer;color:white;border:1px solid #ffffff38;border-radius:13px;background:#21435e;min-height:44px;min-width:44px}select{width:100%;padding:8px;margin-bottom:12px}button:focus-visible{outline:3px solid gold}
figure{margin:0;background:white;border-radius:13px;color:#14496e;display:grid;place-items:center;overflow:hidden;font:bold 21px system-ui}figure,img{width:62px;height:62px;object-fit:contain}
nav{justify-content:center}#dial{position:relative;border-radius:50%;width:74px;height:74px;background:radial-gradient(circle,#2d455c 40%,#081320 59%,#a5cde0 62%,#43596a 69%);touch-action:none;box-shadow:0 5px 10px #0007;font-size:11px}i{position:absolute;inset:6px;transition:transform .2s}i:before{content:'';display:block;margin:auto;width:4px;height:12px;background:#83efff;border-radius:2px}#power{background:#83eaff;color:#092038;flex:1}footer{margin-top:12px}input{width:100%;accent-color:#74dffa}section.mini select,section.mini footer,section.mini nav button:not(#power),section.mini figure{display:none}section.mini article{margin:4px 0}section.mini strong{font-size:16px}
</style><section><header><b>🇧🇼 GABZ RADIO</b><button id="fold" aria-label="Minimize player">−</button><button id="close" aria-label="Stop and close">×</button></header>
<article><figure></figure><div><strong></strong><a target="_blank" rel="noopener noreferrer"></a><small role="status"></small></div></article>
<select aria-label="Botswana station"></select><nav><button id="prev" aria-label="Previous station">◀</button><button id="dial" aria-label="Tune station" title="Tap, drag or use arrow keys"><i></i>TUNE</button><button id="next" aria-label="Next station">▶</button><button id="power">Play</button></nav><footer>Volume<input type="range" min="0" max="100" value="80" aria-label="Volume"></footer></section>`;
const $=s=>ui.querySelector(s),list=$('select'),status=$('small'),power=$('#power'),dial=$('#dial');
const stations=[],key=n=>n.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^gabzfm.*/,'gabzfm');
function secure(s){try{const u=new URL(s);if(['http:','https:'].includes(u.protocol)){u.protocol='https:';return u.href}}catch{}}
function add(name,url,site,logo){
 if(!name||!secure(url))return;
 let s=stations.find(t=>key(t.name)===key(name));
 if(!s){s={name,urls:[],site:secure(site)};stations.push(s);list.add(new Option(name,stations.length-1))}
 if(!s.urls.includes(secure(url)))s.urls.push(secure(url));
 s.logo ||= secure(logo);s.site ||= secure(site)
}
add('Lobatse Radio','https://stream.zeno.fm/yhspijyzxp8vv','https://lobatseradio.com','https://lobatseradio.com/Lradio1.jpeg');
add('JazzySoul Radio Nata','https://az13.yesstreaming.net:8360/radio.mp3','https://jazzysoulradio.wixsite.com/djjazzypete/radio');
add('Moagi Sharp FM','https://play.radioking.io/moagi-sharp-fm/917321','https://moagi-sharp-fm.page.radio');
add('The Cross FM','https://stream.radiojar.com/pwd30v5rv98uv','https://thecrosstsn.com');
add('Duma FM','https://s3.voscast.com:10076/stream','https://dumafm.co.bw');
add('Yarona FM','https://capeant.antfarm.co.za:8000/yarona','https://yaronafm.co.bw');
add('Gabz FM','https://fmt01.egihosting.com:17721/;','https://gabzfm.com');
let index=0,audio,timer,started=false;
function paint(){
 const s=stations[index],fig=$('figure'),link=$('a');
 list.selectedIndex=index;$('strong').textContent=s.name;link.hidden=!s.site;
 if(s.site){link.href=s.site;link.textContent=new URL(s.site).hostname+' ↗'}
 fig.textContent=s.name.split(/\s+/).map(w=>w[0]).join('').slice(0,3);
 const src=s.logo||(s.site&&new URL('/favicon.ico',s.site).href);
 if(src){const img=new Image();img.alt=s.name;img.referrerPolicy='no-referrer';img.onload=()=>{if(stations[index]===s)fig.replaceChildren(img)};img.src=src}
 $('i').style.transform='rotate('+(-140+280*index/(stations.length-1))+'deg)'
}
async function directory(){
 for(const server of ['de1','fi1','de2'])try{
 const res=await fetch('https://'+server+'.api.radio-browser.info/json/stations/bycountrycodeexact/BW',{signal:AbortSignal.timeout(5500)});
 const rows=await res.json();if(!rows.length)continue;
 for(const r of rows)if(typeof r.name==='string')add(r.name.trim(),r.url_resolved||r.url,r.homepage,r.favicon);
 paint();return
 }catch{}
}
function stop(msg='Stopped'){
 clearTimeout(timer);const old=audio;audio=null;if(old){old.pause();old.removeAttribute('src');old.load()}
 power.textContent='Play';status.textContent=msg
}
function play(n=0){
 stop('Connecting…');const s=stations[index],a=audio=new Audio();a.volume=$('input').value/100;power.textContent='Stop';
 const fail=()=>{if(audio!==a)return;if(n+1<s.urls.length)play(n+1);else stop('Unavailable · retry or tune another station')};
 const wait=()=>{if(a!==audio)return;clearTimeout(timer);timer=setTimeout(fail,15000);status.textContent='Connecting…'};
 a.onwaiting=wait;a.onerror=fail;a.onplaying=()=>{if(a===audio){clearTimeout(timer);status.textContent='● Live'}};
 wait();a.src=s.urls[n];a.play().catch(e=>{if(audio!==a)return;if(e.name==='NotAllowedError')stop('Tap Play to listen');else fail()})
}
function tune(i){index=(i+stations.length)%stations.length;paint();play()}
power.onclick=()=>audio?stop():play();$('input').oninput=e=>{if(audio)audio.volume=e.target.value/100};
list.onchange=()=>tune(list.selectedIndex);$('#prev').onclick=()=>tune(index-1);$('#next').onclick=()=>tune(index+1);
let x,y,drag=false;
dial.onpointerdown=e=>{x=e.clientX;y=e.clientY;drag=false;dial.setPointerCapture(e.pointerId)};
dial.onpointermove=e=>{if(!dial.hasPointerCapture(e.pointerId))return;let d=e.clientX-x+y-e.clientY;if(Math.abs(d)>30){drag=true;x=e.clientX;y=e.clientY;tune(index+Math.sign(d))}};
dial.onclick=e=>{if(!drag||!e.detail)tune(index+1);drag=false};
dial.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();tune(index+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1))}};
function fold(v){$('section').classList.toggle('mini',v);$('#fold').textContent=v?'+':'−';$('#fold').setAttribute('aria-label',v?'Expand player':'Minimize player')}
$('#fold').onclick=()=>fold(!$('section').classList.contains('mini'));
$('#close').onclick=()=>{stop();host.hidden=true};
function openRadio(){host.hidden=false;fold(false);if(!started){started=true;directory()}paint();if(!audio)play()}
document.addEventListener('click',e=>{if(e.target.closest?.('a[href="#bw-radio"]')){e.preventDefault();openRadio()}},true);
if(location.hash==='#bw-radio')openRadio()
})();
