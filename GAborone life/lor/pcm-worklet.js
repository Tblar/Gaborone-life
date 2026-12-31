class StudioPCM extends AudioWorkletProcessor{
 constructor(){super();this.next();this.port.onmessage=()=>{if(this.n)this.port.postMessage(this.buf.map(x=>x.slice(0,this.n)));this.n=0;this.port.postMessage(null);this.done=true}}
 next(){this.buf=[new Int16Array(11520),new Int16Array(11520)];this.n=0}
 process([channels]){
  if(this.done)return false;
  if(!channels.length)return true;
  for(let i=0;i<channels[0].length;i++){
   for(let k=0;k<2;k++)this.buf[k][this.n]=Math.max(-32768,Math.min(32767,Math.round((channels[k]||channels[0])[i]*32768)));
   if(++this.n===11520){this.port.postMessage(this.buf,this.buf.map(x=>x.buffer));this.next()}
  }
  return true
 }
}
registerProcessor('lor-stereo',StudioPCM)
