/* Gaborone Life startup V2: the city is self-contained; remote enhancements are optional. */
(function(){
 function upgrade(h){
 const replace=(a,b,required=true)=>{let i=h.indexOf(a);if(i<0){if(required)throw Error("Startup anchor missing: "+a.slice(0,100));return;}h=h.slice(0,i)+b+h.slice(i+a.length)};
 // Keep the import map for the optional FBX loader but don't queue it ahead of the main game.
 replace('<script type="module">import{FBXLoader}', '<script type="module" async>import{FBXLoader}');
 // A remote font stylesheet can delay parser scripts and first paint. The existing local font and system fonts remain.
 replace("@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800;900&display=swap');","");
 // The core React/Three bundle has no imports or exports. Start it through a classic isolated function
 // after parsing, without waiting on external deferred modules, load events, fonts, or authentication.
 const opening='<script type="module">var iL=Object.create;';
 const start=h.indexOf(opening);
 if(start<0)throw Error("Main game engine missing");
 const end=h.indexOf("</script>",start+opening.length);
 if(end<0)throw Error("Main game engine incomplete");
 const prefix='<script>(function(){function launch(){"use strict";window.__gabzBoot?.stage("Starting the local game engine…");try{var iL=Object.create;';
 const suffix='\n}catch(e){console.error("GABZ game engine startup",e);window.__gabzBoot?.fail("The game engine stopped: "+String(e?.message||e).slice(0,180));}}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>setTimeout(launch,0),{once:true});else setTimeout(launch,0);})();</script>';
 h=h.slice(0,start)+prefix+h.slice(start+opening.length,end)+suffix+h.slice(end+9);
 // Login should never block the game or pop up late in the middle of play. The toolbar still opens sign-in.
 replace('<script type="module">\nimport {createClient}', '<script type="module" async>\nimport {createClient}');
 replace("z-index:2147483647;background:#10251f;display:grid;place-items:center;color:white;font:16px system-ui","z-index:2147483646;background:#10251f;display:none;place-items:center;color:white;font:16px system-ui");
 // On first visit, favour the lightweight preset; retain explicitly selected balanced and high modes.
 replace('window.__gabzQuality=preset==="high"?"high":preset==="low"||mobile?"low":"balanced";','window.__gabzQuality=preset==="high"?"high":preset==="balanced"&&!mobile?"balanced":"low";');
 replace('done=false,start=performance.now(),timers=[];','done=false,start=performance.now(),timers=[],stageName="Loading game files",lastStage=start,lastError="";');
 replace('function set(msgText,hintText){if(!done){msg.textContent=msgText;if(hintText)hint.textContent=hintText}}','function set(msgText,hintText){if(!done){msg.textContent=msgText;if(hintText)hint.textContent=hintText}}function stage(next,detail){stageName=next;lastStage=performance.now();set(next,detail);console.info("GABZ boot: "+next)}');
 replace('window.__gabzBoot={stage:set,fail:fail,ready:', 'window.__gabzBoot={stage:stage,fail:fail,ready:');
 replace('timers.push(setTimeout(function(){set("Still preparing the 3D city…","If this takes too long, open lightweight graphics.");},9000));\ntimers.push(setTimeout(function(){if(!done){fail("Loading is taking longer than expected. Retry with lightweight graphics or open the original game.");}},30000));','timers.push(setTimeout(function(){if(!done)set(stageName,"The city is still loading. You do not need to sign in to play.");},15000));\ntimers.push(setTimeout(function(){if(!done){fail("Startup stalled at: "+stageName+". "+(lastError?lastError+" ":"")+"Try closing other 3D tabs, or open the original game.");}},85000));');
 replace('window.addEventListener("error",function(e){if(!done&&e.error&&/WebGL|context lost|error creating|out of memory/i.test(String(e.error)))fail("Your browser could not initialize 3D graphics. Retry with lightweight graphics.");});','window.addEventListener("error",function(e){if(done||!e.message)return;lastError=String(e.message).slice(0,180);if(e.error&&(/WebGL|context lost|error creating|out of memory/i.test(lastError)||e.filename&&e.filename.startsWith(location.origin))){fail("Startup stopped at: "+stageName+". "+lastError);}});');
 replace('jF=()=>{hF=requestAnimationFrame(jF);','jF=()=>{try{hF=requestAnimationFrame(jF);');
 replace('window.__gabzBoot?.fail("The graphics renderer stopped. Retry in lightweight mode.")}};window.__gabzBoot?.stage("Loading the first view of Gaborone…");','window.__gabzBoot?.fail("The graphics renderer stopped: "+String(e?.message||e).slice(0,140));}}catch(e){console.error("GABZ frame",e);cancelAnimationFrame(hF);window.__gabzBoot?.fail("City simulation could not start: "+String(e?.message||e).slice(0,170));}};window.__gabzBoot?.stage("Loading the first view of Gaborone…");');
 replace('sM.createRoot(document.getElementById("root")).render(', 'window.__gabzBoot?.stage("Creating the city interface…");sM.createRoot(document.getElementById("root")).render(');
 // All user-facing recovery routes point to the newly compiled build.
 h=h.replaceAll("v=road2","v=road3");
 // Remove duplicate retry link from the recoverable error panel.
 replace('actions.prepend(a);link("Original game","./game-base.html");','actions.querySelector("#gabz-boot-lite")?.remove();actions.prepend(a);link("Original game","./game-base.html");');
 return h;
 }
 window.gabzUpgradeStartup=upgrade;
})();