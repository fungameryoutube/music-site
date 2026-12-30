type Tap={context:AudioContext,meter:AnalyserNode,bins:Uint8Array<ArrayBuffer>}
let tap:Tap|undefined
let sourceEl:HTMLAudioElement|undefined

export type AudioFrame={bass:number,mid:number,high:number,energy:number,live:boolean,bins:Uint8Array<ArrayBuffer>}
const silent:AudioFrame={bass:0,mid:0,high:0,energy:0,live:false,bins:new Uint8Array(new ArrayBuffer(64))}

function band(bins:Uint8Array,from:number,to:number){
 let sum=0
 for(let i=from;i<to;i++)sum+=bins[i]||0
 return sum/Math.max(1,to-from)/255
}

export function tapAudio(el:HTMLAudioElement|null){
 if(!el||typeof window==='undefined')return
 if(tap&&sourceEl===el){if(tap.context.state!=='running')void tap.context.resume().catch(()=>{});return}
 try{
  const media=el as HTMLAudioElement&{captureStream?:()=>MediaStream}
  if(!media.captureStream)return
  const stream=media.captureStream()
  if(!stream.getAudioTracks().length)return
  const context=new AudioContext()
  const meter=context.createAnalyser()
  meter.fftSize=128
  meter.smoothingTimeConstant=.78
  context.createMediaStreamSource(stream).connect(meter)
  void context.resume().catch(()=>{})
  if(tap)void tap.context.close().catch(()=>{})
  tap={context,meter,bins:new Uint8Array(new ArrayBuffer(meter.frequencyBinCount))}
  sourceEl=el
 }catch{tap=undefined}
}

export function readAudio(playing:boolean):AudioFrame{
 if(!tap||!playing)return silent
 tap.meter.getByteFrequencyData(tap.bins)
 const bass=band(tap.bins,1,6)
 const mid=band(tap.bins,6,22)
 const high=band(tap.bins,22,48)
 return {bass,mid,high,energy:(bass+mid+high)/3,live:true,bins:tap.bins}
}
