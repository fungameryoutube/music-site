// Lazy-loaded. Audio and encoded video are processed locally.
import {AudioSampleSink,AudioSampleSource,BlobSource,BufferTarget,CanvasSource,Input,Mp4OutputFormat,
 Output,Quality,WebMOutputFormat,canEncodeAudio,canEncodeVideo,MP3,MP4,FLAC,OGG,WAVE,WEBM,ADTS} from 'mediabunny'
import {fps,width,height,type Scene} from './video-scene'

const videoQuality=new Quality({bitrate:3_200_000})
const audioConfig={sampleRate:48000,numberOfChannels:2}
const audioQuality=new Quality({bitrate:192_000})
const frameConfig={width,height,frameRate:fps,quality:videoQuality}
export type Encoding={ext:'mp4'|'webm',mime?:string}
export async function chooseEncoding():Promise<Encoding|null>{
 if(typeof VideoEncoder!=='undefined'&&typeof AudioEncoder!=='undefined'){
  if(await canEncodeVideo('avc',frameConfig)&&await canEncodeAudio('aac',{...audioConfig,quality:audioQuality}))return {ext:'mp4'}
  if(await canEncodeVideo('vp8',frameConfig)&&await canEncodeAudio('opus',{...audioConfig,quality:audioQuality}))return {ext:'webm'}
 }
 return recordingFormat()
}

export function recordingFormat():Encoding|null{
 if(typeof MediaRecorder==='undefined'||!HTMLCanvasElement.prototype.captureStream)return null
 for(const mime of ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus']){
  if(MediaRecorder.isTypeSupported(mime))return {ext:mime.startsWith('video/mp4')?'mp4':'webm',mime}
 }
 return null
}

type Job={audio:string,length:number,scene:Scene,encoding:Encoding,signal:AbortSignal,progress:(percent:number)=>void}
export async function encode(job:Job){
 const {signal,audio,encoding}=job
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 // Resume during the click gesture on devices using the compatibility recorder.
 const context=encoding.mime?new AudioContext():null
 try{
  if(context)await context.resume()
  const response=await fetch(audio,{signal,credentials:'same-origin'})
  if(!response.ok)throw Error('Не удалось загрузить трек. Обнови страницу и проверь вход')
  const blob=await response.blob()
  signal.throwIfAborted()
  const movie=context?await record(job,canvas,context,blob):await render(job,canvas,blob)
  signal.throwIfAborted()
  if(!movie.size)throw Error('Браузер вернул пустой файл')
  return movie
 }finally{
  if(context)await context.close().catch(()=>{})
  canvas.width=canvas.height=0
 }
}

async function render({scene,length,signal,progress,encoding}:Job,canvas:HTMLCanvasElement,blob:Blob){
 const mp4=encoding.ext==='mp4'
 const output=new Output({format:mp4?new Mp4OutputFormat():new WebMOutputFormat(),target:new BufferTarget()})
 const video=new CanvasSource(canvas,{codec:mp4?'avc':'vp8',quality:videoQuality,keyFrameInterval:2})
 const sound=new AudioSampleSource({codec:mp4?'aac':'opus',quality:audioQuality,transform:audioConfig})
 output.addVideoTrack(video,{frameRate:fps})
 output.addAudioTrack(sound)
 const input=new Input({source:new BlobSource(blob),formats:[MP3,MP4,FLAC,OGG,WAVE,WEBM,ADTS]})
 try{
  const track=await input.getPrimaryAudioTrack()
  if(!track||!await track.canDecode())throw Error('Браузер не смог декодировать аудио')
  signal.throwIfAborted()
  await output.start()
  const sink=new AudioSampleSink(track)
  let frame=0,end=0,previous=-1
  // Alternate small batches of audio with the matching frames. No full-size PCM copy
  // and no dependency on the speed of rendering, playback position or the wall clock.
  for await(const sample of sink.samples()){
   try{
    signal.throwIfAborted()
    end=Math.max(end,sample.timestamp+sample.duration)
    await sound.add(sample)
   }finally{sample.close()}
   while(frame/fps<end){
    signal.throwIfAborted()
    const time=frame/fps
    scene(canvas,time,length)
    await video.add(time,1/fps)
    frame++
    const percent=Math.min(99,Math.floor(time/length*100))
    if(percent!==previous){previous=percent;progress(percent)}
   }
  }
  signal.throwIfAborted()
  if(!frame||end<=0)throw Error('У трека нет звуковой дорожки')
  video.close();sound.close()
  await output.finalize()
  return new Blob([output.target.buffer!],{type:'video/'+encoding.ext})
 }finally{
  input.dispose()
  if(output.state==='started'||output.state==='pending')await output.cancel().catch(()=>{})
 }
}

// Compatibility path when WebCodecs isn't available. Only the song feeds the
// recording destination. The microphone and other tabs are never captured.
async function record({scene,signal,progress,encoding}:Job,canvas:HTMLCanvasElement,ctx:AudioContext,blob:Blob){
 const pcm=await ctx.decodeAudioData(await blob.arrayBuffer())
 signal.throwIfAborted()
 if(document.hidden||ctx.state!=='running')throw Error('Оставь вкладку открытой для записи видео')
 const audio=ctx.createBufferSource(),dest=ctx.createMediaStreamDestination()
 audio.buffer=pcm
 audio.connect(dest)
 scene(canvas,0,pcm.duration)
 const stream=canvas.captureStream(fps)
 stream.addTrack(dest.stream.getAudioTracks()[0])
 const chunks:Blob[]=[]
 let raf=0
 try{
  const recorder=new MediaRecorder(stream,{mimeType:encoding.mime,videoBitsPerSecond:3_200_000,audioBitsPerSecond:192_000})
  await new Promise<void>((resolve,reject)=>{
   const stop=()=>{if(recorder.state!=='inactive')recorder.stop()}
   const abort=()=>{stop();reject(signal.reason)}
   const hidden=()=>{if(document.hidden){stop();reject(Error('Запись прервалась. Оставь вкладку открытой и повтори'))}}
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   recorder.onstop=()=>{
    signal.removeEventListener('abort',abort)
    document.removeEventListener('visibilitychange',hidden)
    resolve()
   }
   recorder.onerror=()=>{stop();reject(Error('Браузер прервал запись видео'))}
   recorder.start(1000)
   signal.addEventListener('abort',abort,{once:true})
   document.addEventListener('visibilitychange',hidden)
   const start=ctx.currentTime
   audio.onended=stop
   audio.start(start)
   const update=()=>{
    if(recorder.state==='inactive')return
    const time=ctx.currentTime-start
    scene(canvas,time,pcm.duration)
    progress(Math.min(99,Math.floor(time/pcm.duration*100)))
    raf=requestAnimationFrame(update)
   }
   update()
  })
  return new Blob(chunks,{type:'video/'+encoding.ext})
 }finally{
  cancelAnimationFrame(raf)
  audio.disconnect()
  for(const track of stream.getTracks())track.stop()
 }
}
