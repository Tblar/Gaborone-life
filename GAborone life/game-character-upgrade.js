/* Gaborone Life - character geometry upgrade. The base bundle remains unchanged and is loaded from the same origin. */
window.gabzUpgradeCharacters = function npcUpgrade(html){
 const mod=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].find(x=>x[2].includes("NPCB=(top,skin,hero=false,rolePants=null)"));if(!mod)throw Error("Cannot locate Gaborone character builder");
 let m=mod[2];const replace=(a,b)=>{if(m.split(a).length!==2)throw Error("Expected one match: "+a.slice(0,90));m=m.replace(a,()=>b)};
 const cut=(a,b,v)=>{let i=m.indexOf(a),j=m.indexOf(b,i+a.length);if(i<0||j<0)throw Error("Missing character block: "+a);m=m.slice(0,i)+v+m.slice(j)};
 replace('hair:[0x1b1410,0x2b1b12,0x4a3728,0x0f0f0f,0x6b3f1d,0x8a8a8a]','hair:[0x110e0c,0x19130f,0x201713,0x100e0d,0x2b201a,0x38322e]');
 replace('else if(kind==="hair")v=grain*17+14*Math.sin(x*.6+Math.sin(y*.09)*.5);','else if(kind==="hair")v=grain*30+11*Math.sin(x*1.43+1.2*Math.sin(y*.91))*Math.cos(y*.91+.75*Math.cos(x*.51))+6*Math.sin(x*.48+y*.79);');
 replace('const n=NPCN++, female=hero==="woman"||(!hero&&rolePants===null&&n%3===1)', 'const n=NPCN++, female=hero==="woman"||(!hero&&(rolePants===null?n%3===1:n%4===1))');
 replace('lip=M(new m0(skin).multiplyScalar(.66).getHex(),.82),white=M(0xd6cfc2,.58),iris=M(0x211813,.39),eyelid=M(new m0(skin).multiplyScalar(.76).getHex(),.84)', 'lip=M(new m0(skin).lerp(new m0(0x815047),.30).multiplyScalar(.85).getHex(),.76),white=M(0xded5c8,.66),iris=M(0x38261a,.55),eyelid=M(new m0(skin).multiplyScalar(.81).getHex(),.86)');
 cut(" profile(hp,'humanHead',skinM,", " const arm=side=>", `
 /* FACE V4: expressive faces, sculpted eye sockets and textured full-coverage hairstyles.
    All hairstyles are built outside the same skull surface. */
 const FROWS=[
 [.13,.001,.003,.004],[.145,.056,.073,.055],[.162,.085,.088,.081],
 [.181,.105,.105,.100],[.198,.116,.118,.112],[.215,.128,.126,.123],
 [.228,.135,.130,.130],[.243,.141,.134,.136],[.259,.145,.137,.142],
 [.273,.149,.140,.146],[.286,.153,.143,.149],[.301,.156,.146,.151],
 [.316,.157,.149,.153],[.330,.157,.148,.155],[.344,.157,.146,.156],
 [.357,.157,.146,.157],[.370,.156,.149,.158],[.383,.155,.149,.157],
 [.397,.154,.149,.155],[.414,.152,.146,.154],[.432,.148,.142,.150],
 [.452,.140,.133,.142],[.472,.126,.120,.128],[.491,.108,.101,.111],
 [.509,.083,.079,.086],[.525,.051,.048,.055],[.536,.024,.023,.025],[.540,.001,.001,.001]];
 const FACEGA=(a,b,w)=>Math.exp(-((a-b)*(a-b))/(w*w));
 const faceRing=y=>{let i=1;while(i<FROWS.length-1&&FROWS[i][0]<y)i++;let a=FROWS[i-1],b=FROWS[i],t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t]};
 const facePoint=(y,theta,variant=0)=>{let [rx,fz,bz]=faceRing(y),cs=Math.cos(theta),sn=Math.sin(theta),ax=Math.abs(sn)*rx,x=sn*rx,z=cs>=0?fz*Math.pow(cs,.76):bz*cs;
  if(cs>0){
   const jaw=FACEGA(y,.206,.066);x*=1+([-.01,-.085,.065,-.04,.035,.09][variant])*jaw;
   let brow=.011*FACEGA(y,.374,.017)*FACEGA(ax,.060,.057),socket=-.016*FACEGA(y,.349,.020)*FACEGA(ax,.060,.030);
   let cheeks=.013*FACEGA(y,.305,.038)*FACEGA(ax,.096,.037)-.006*FACEGA(y,.262,.038)*FACEGA(ax,.104,.030);
   let nw=[.024,.021,.030,.026,.022,.029][variant];let nose=[.027,.031,.024,.033,.025,.028][variant]*FACEGA(y,.307,.047)*FACEGA(x,0,nw)+.022*FACEGA(y,.277,.018)*FACEGA(x,0,nw+.005);
   let wings=.009*FACEGA(y,.273,.013)*FACEGA(ax,variant===2?.027:.023,.015);
   let mouth=.009*FACEGA(y,.229,.022)*FACEGA(x,0,.049),chin=.012*FACEGA(y,.192,.022)*FACEGA(x,0,.063);
   z+=(brow+socket+cheeks+nose+wings+mouth+chin)*Math.pow(cs,.7);
  }return [x,y,z]};
 const surfaceZ=(x,y,variant=0)=>{let rx=faceRing(y)[0];return facePoint(y,Math.asin(Math.max(-.999,Math.min(.999,x/Math.max(.001,rx)))),variant)[2]};
 const buildGeo=(rings,segments,sample)=>{let pos=[],uv=[],ix=[];for(let k=0;k<rings;k++)for(let j=0;j<=segments;j++){let t=k/(rings-1),u=j/segments,th=(u-.5)*Math.PI*2;pos.push(...sample(k,t,th));uv.push(u,t)}for(let k=0;k<rings-1;k++)for(let j=0;j<segments;j++){let a=k*(segments+1)+j,b=a+segments+1;ix.push(a,a+1,b,b,a+1,b+1)}let g=new V8();g.setAttribute("position",new B8(new Float32Array(pos),3));g.setAttribute("uv",new B8(new Float32Array(uv),2));g.setIndex(ix);g.computeVertexNormals();return g};
 const ftype=hero?0:n%6,faceKey="gbzFaceV4_"+ftype,faceGeo=cache[faceKey]||(cache[faceKey]=buildGeo(FROWS.length,RLmobile?36:60,(i,t,th)=>facePoint(FROWS[i][0],th,ftype)));
 if(!faceGeo.attributes.color){let p=faceGeo.attributes.position,cols=[];for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.abs(x),front=Math.min(1,Math.max(0,z/.11));let socket=FACEGA(y,.349,.023)*FACEGA(a,.061,.033),temple=FACEGA(y,.365,.044)*FACEGA(a,.142,.025),fold=FACEGA(y,.253,.026)*FACEGA(a,.049,.015),cheek=FACEGA(y,.304,.039)*FACEGA(a,.097,.032),nose=FACEGA(y,.298,.042)*FACEGA(x,0,.025),chin=FACEGA(y,.19,.019)*FACEGA(x,0,.060);let tone=.97-front*(.13*socket+.085*temple+.10*fold)+front*(.025*cheek+.022*nose-.045*chin);const grain=.011*Math.sin(i*31.713);cols.push(tone+grain,tone-.027*cheek+grain,tone-.042*cheek+grain)}faceGeo.setAttribute("color",new B8(new Float32Array(cols),3))}
 const faceMats=window.__gbzFaceMats||(window.__gbzFaceMats={});let facemat=hero?skinM:(faceMats[skin]||(faceMats[skin]=skinM.clone()));if(!hero){facemat.vertexColors=true;facemat.roughness=.82;}
 const face=new r(faceGeo,facemat);face.castShadow=true;hp.add(face);
 if(!hero)hp.scale.set(.96+rand(31)*.09,.96+rand(34)*.08,.96+rand(37)*.08);
 const dark=M(new m0(skin).multiplyScalar(.43).getHex(),.87),crease=M(new m0(skin).multiplyScalar(.72).getHex(),.85),lipLight=M(new m0(skin).lerp(new m0(0xa16b5c),.34).getHex(),.78),pupil=M(0x17130f,.51),catchlight=M(0xf6efe1,.53),browMat=M(0x30231d,.9);
 const point=(mat,x,y,offset,rx,ry,rz,roll=0)=>{let o=ell(hp,mat,x,y,surfaceZ(x,y,ftype)+offset,rx,ry,rz);o.rotation.z=roll;return o};
 for(let side of [-1,1]){
  let x=side*(.057+[0,.004,.007,.001,.003,.006][ftype]),ey=.348+(.001*(ftype%3)),z0=surfaceZ(x,ey,ftype);
  ell(hp,skinM,side*.153,.305,-.011,.027,.047,.030).rotation.z=side*.12;
  ell(hp,eyelid,side*.163,.308,.009,.012,.028,.012);
  ell(hp,skinM,side*.156,.282,.006,.015,.018,.018);
  ell(hp,crease,x,ey,z0+.001,.034,.015,.009).rotation.z=side*.045;
  ell(hp,white,x,ey,z0+.005,.024,.0074,.0065);
  ell(hp,iris,x,ey,z0+.011,.0081,.0073,.0035);
  ell(hp,pupil,x,ey,z0+.0138,.0043,.0045,.0017);
  if(!RLmobile)ell(hp,catchlight,x-.003,ey+.003,z0+.0159,.0013,.0013,.0008);
  ell(hp,skinM,x,ey+.010,z0+.006,.029,.0055,.008).rotation.z=side*.05;
  ell(hp,skinM,x,ey-.010,z0+.005,.029,.0045,.007).rotation.z=-side*.04;
  for(let k=0;k<5;k++){let t=k/4,xb=x+side*(t-.5)*.054,yb=.373+(.004+.001*(ftype%3))*Math.sin(t*Math.PI);point(browMat,xb,yb,.001,.008,.0032*(.6+.4*Math.sin(t*Math.PI)),.0025,side*(.16-.30*t))}
  point(skinM,side*.024,.272,.001,.017,.012,.011);
  point(dark,side*.021,.264,.003,.0074,.0041,.003);
 }
 point(skinM,0,.281,.002,.024,.015,.010);
 let zLip=surfaceZ(0,.230,ftype),mw=[.031,.028,.034,.033,.030,.036][ftype];for(let side of [-1,1])ell(hp,lip,side*mw*.44,.234,zLip+.001,mw*.61,.0066,.006).rotation.z=-side*.14;
 ell(hp,lipLight,0,.223,zLip+.002,mw,.0061,.006);
 ell(hp,dark,0,.229,zLip+.007,mw*.88,.0017,.0017);
 if(!female&&n%7===0){let beard=M(new m0(skin).lerp(new m0(0x201815),.58).getHex(),.92);point(beard,0,.191,.002,.041,.022,.006);point(beard,0,.248,.002,.033,.005,.004)}
 const hstyle=hero?(female?5:3):female?[4,5,6,7,5,4][Math.floor(rand(53)*6)]:[0,1,2,3,4,6][Math.floor(rand(53)*6)],hk="gbzHairV4_"+hstyle;
 const hairGeo=cache[hk]||(cache[hk]=buildGeo(RLmobile?24:40,RLmobile?36:72,(k,t,th)=>{
  let cs=Math.cos(th),sn=Math.sin(th),side=Math.abs(sn),blend=Math.max(0,Math.min(1,(cs-.12)/.48));blend=blend*blend*(3-2*blend);let line=.320+.083*blend-.046*Math.max(0,-cs);
  if(cs>.55)line+=.010*FACEGA(side,.54,.24)-.004*FACEGA(side,0,.12)+.0016*Math.sin(th*21);if(hstyle===5||hstyle===7)line-=.011*side;line-=.018*FACEGA(cs,.20,.22);
  let y=line+(.540-line)*t,base=facePoint(y,th,0),radial=Math.cos(t*Math.PI*.5);
  let max=[.023,.038,.024,.051,.069,.030,.045,.036][hstyle],fade=Math.pow(Math.sin(t*Math.PI*.5),.64),edge=.008+.007*Math.min(1,t*8),r0=edge+(max-edge)*fade;
  let curl=(Math.sin(th*19+t*43)*Math.cos(t*31-th*11)+.55*Math.sin(th*33+t*59)),ridge=Math.sin(th*14+1.8*Math.sin(t*8));let grain=hstyle===5||hstyle===7?.0039*ridge:hstyle===2?.0021*Math.sin(th*18+t*48):([.0027,.0052,.0024,.0054,.0074,.003,.0062,.0035][hstyle])*curl;
  let thick=r0+grain*fade;let crown=(hstyle===4?1.12:hstyle===3?1.22:1.0);
  return [base[0]+sn*thick*radial,base[1]+thick*fade*crown,base[2]+cs*thick*radial]
 }));
 const hairMesh=new r(hairGeo,hair);hairMesh.castShadow=true;hp.add(hairMesh);if(!RLmobile&&!hair.bumpMap&&hair.map){hair.bumpMap=hair.map;hair.bumpScale=.003;hair.needsUpdate=true;}
 if(hstyle!==5&&hstyle!==7){for(let side of [-1,1]){let theta=side*1.11,base=facePoint(.325,theta,0);ell(hp,hair,base[0]+side*.006,.325,base[2]+.004,.010,.020,.013).rotation.z=side*.16;}}

 if(hstyle===4||hstyle===6){let coils=RLmobile?20:40;for(let k=0;k<coils;k++){let a=k*2.399,yy=.414+(k%11)*.009,base=facePoint(yy,a,0),rad=(hstyle===4?.017:.012)*(1+.14*Math.sin(k*7.1)),scalp=hstyle===4?.047:.031;ell(hp,hair,base[0]+Math.sin(a)*scalp*.70,yy+scalp*.74,base[2]+Math.cos(a)*scalp*.70,rad,rad*1.13,rad)}}
 if(hstyle===5||hstyle===7){
  if(hstyle===7){ell(hp,hair,0,.472,-.152,.097,.104,.085);ell(hp,hair,0,.451,-.191,.065,.071,.073)}
  else if(!hero){for(let side of [-1,1])for(let j=0;j<3;j++){let x=side*(.106+j*.021),q=-.075-j*.026;for(let k=0;k<5;k++)ell(hp,hair,x+side*.008*Math.sin(k*.9+j),.449-k*.050,q,.024,.037,.024)}}
 }
 `);
 replace('[hp,elbL,elbR,armL,armR,ftL,ftR,shL,shR,legL,legR,bodyPivot].forEach(MERGEKIDS);','hp.remove(face,hairMesh);[hp,elbL,elbR,armL,armR,ftL,ftR,shL,shR,legL,legR,bodyPivot].forEach(MERGEKIDS);hp.add(face,hairMesh);');
 return html.replace(mod[2],()=>m)
};
