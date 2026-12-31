// Unmodified @breezystack/lamejs 1.2.7 (LGPL-3.0) https://github.com/shijinyu/lamejs
importScripts('lame-1.2.7.js');
let enc;
self.onmessage=({data})=>{
 if(data.rate){
  enc=new lamejs.Mp3Encoder(2,data.rate,128);
  postMessage({ready:true});return
 }
 if(data.end){const tail=enc.flush();if(tail.length)postMessage(tail,[tail.buffer]);postMessage({done:true});return}
 const b=enc.encodeBuffer(data[0],data[1]);
 if(b.length)postMessage(b,[b.buffer])
};
