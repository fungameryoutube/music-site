'use client'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {CheckCircle2,Download,LoaderCircle,Maximize2,Minimize2,Film} from 'lucide-react'
import {clock} from '@/lib/music'
import {type VideoSong,type Scene,makeScene,videoLyrics,width,height,fps} from '@/lib/video-scene'
import type {Encoding} from '@/lib/video-encode'
import {Modal,Icon,State,msg} from './ui'

type Result={url:string,filename:string,size:number}
export function VideoPreview({song,close}:{song:VideoSong,close:()=>void}){
 const audio=useRef<HTMLAudioElement>(null)
 const canvas=useRef<HTMLCanvasElement>(null)
 const job=useRef<AbortController|null>(null)
 const [scene,setScene]=useState<Scene|null>(null)
 const [playing,setPlaying]=useState(false)
 const [time,setTime]=useState(0)
 const [duration,setDuration]=useState(song.duration)
 const [expanded,expand]=useState(false)
 const [encoding,setEncoding]=useState<Encoding|null|undefined>()
 const [error,setError]=useState('')
 const [progress,setProgress]=useState<number|null>(null)
 const [result,setResult]=useState<Result|null>(null)
 const [fatal,setFatal]=useState('')
 const {plain,lines}=useMemo(()=>videoLyrics(song.lyrics),[song.lyrics])
 const rendering=progress!==null
 const ready=!!scene&&duration>0&&!fatal
 const {title,artist,cover,background,lyrics}=song
 useEffect(()=>{
  let alive=true
  makeScene({title,artist,cover,background,lyrics}).then(draw=>{
   if(alive)setScene(()=>draw)
  }).catch(e=>{if(alive)setFatal(msg(e))})
  import('@/lib/video-encode').then(m=>m.chooseEncoding()).then(option=>{
   if(alive)setEncoding(option)
  }).catch(()=>{if(alive)setEncoding(null)})
  const el=audio.current!
  return ()=>{alive=false;job.current?.abort();el.pause()}
 },[title,artist,cover,background,lyrics,song.audio])
 useEffect(()=>{
  return ()=>{if(result)URL.revokeObjectURL(result.url)}
 },[result])
 useEffect(()=>{
  if(!scene||!canvas.current||!audio.current||!duration||result)return
  const el=audio.current,screen=canvas.current
  let raf=0,last=-1,lastUi=-1
  const redraw=()=>{
   if(document.hidden)return
   const t=el.currentTime
   if(Math.floor(t*fps)!==last){
    scene(screen,t,duration)
    last=Math.floor(t*fps)
    if(Math.abs(t-lastUi)>.18||el.paused){setTime(t);lastUi=t}
   }
  }
  const tick=()=>{redraw();raf=requestAnimationFrame(tick)}
  redraw()
  if(playing)raf=requestAnimationFrame(tick)
  document.addEventListener('visibilitychange',redraw)
  el.addEventListener('seeked',redraw)
  el.addEventListener('timeupdate',redraw)
  return ()=>{
   cancelAnimationFrame(raf)
   document.removeEventListener('visibilitychange',redraw)
   el.removeEventListener('seeked',redraw)
   el.removeEventListener('timeupdate',redraw)
  }
 },[scene,playing,duration,result])
 const toggle=()=>{
  const el=audio.current!
  if(!ready||rendering||result)return
  if(!el.paused)el.pause()
  else el.play().catch(()=>setError('Не удалось включить трек. Проверь подключение'))
 }
 const seek=(v:number)=>{
  if(!ready||!audio.current||rendering)return
  audio.current.currentTime=v
  setTime(v)
  if(canvas.current)scene(canvas.current,v,duration)
 }
 const cancel=()=>{
  job.current?.abort()
  job.current=null
  setProgress(null)
 }
 async function download(){
  if(!scene||!ready||!encoding||job.current)return
  expand(false)
  audio.current?.pause()
  setError('')
  const controller=job.current=new AbortController(),signal=controller.signal
  setProgress(0)
  try{
   const codec=await import('@/lib/video-encode')
   if(signal.aborted)return
   const blob=await codec.encode({encoding,scene,audio:song.audio,length:duration,signal,progress:p=>{if(!signal.aborted)setProgress(p)}})
   if(signal.aborted)return
   const url=URL.createObjectURL(blob)
   const name=[artist.trim(),title.trim()].filter(Boolean).join(' — ').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'').slice(0,100).trim()
   const filename=(name||'Трек')+'.'+encoding.ext
   setResult({url,filename,size:blob.size})
   const a=document.createElement('a')
   a.href=url;a.download=filename
   document.body.appendChild(a);a.click();a.remove()
  }catch(e){
   if(signal.aborted)return
   const fallback=!encoding.mime&&(await import('@/lib/video-encode')).recordingFormat()
   if(signal.aborted)return
   if(fallback){
    setEncoding(fallback)
    setError('Быстрый экспорт не удался. Нажми «Скачать видео» ещё раз, чтобы записать ролик в реальном времени')
   }else setError(msg(e).match(/[а-яА-Я]/)?msg(e):'Не удалось собрать видео. Попробуй открыть сайт в Chrome или Safari')
  }finally{
   if(job.current===controller){job.current=null;setProgress(null)}
  }
 }
 const note=!lines.length?'Без субтитров в кадре будут обложка, название и исполнитель. Добавь текст в редакторе трека':plain?'В тексте нет таймкодов. Строки будут меняться равномерно по всей длине трека':''
 return <Modal title="Предпросмотр видео" close={close} locked={rendering} extra={'videoDialog'+(expanded?' cinema':'')}>
  <audio ref={audio} preload="metadata" src={song.audio}
   onDurationChange={e=>{const d=e.currentTarget.duration;if(Number.isFinite(d)&&d>0)setDuration(d)}}
   onPlay={()=>{setPlaying(true);setError('')}} onPause={()=>setPlaying(false)}
   onEnded={()=>setPlaying(false)} onError={()=>setFatal('Не удалось открыть аудио. Проверь трек и подключение к сети')}/>
  {result?<video className="videoScreen" aria-label="Готовое видео" controls playsInline src={result.url} preload="auto"/>:
   <div className="videoStage">
    <button className="videoScreen" type="button" aria-label={playing?'Приостановить видео':'Воспроизвести видео'} onClick={toggle} disabled={!ready||rendering}>
     <canvas ref={canvas} width={width} height={height} aria-label={title+' · '+artist}/>
     {!ready&&!fatal&&<LoaderCircle className="spin" size={32}/>}
    </button>
    <div className="videoControl flex">
     <Icon title={playing?'Пауза':'Слушать'} className="playPreview" disabled={!ready||rendering} onClick={toggle}><State playing={playing} size={17}/></Icon>
     <div className="timeline">
      <time>{clock(time)}</time>
      <input type="range" min={0} max={duration||1} step=".01" value={Math.min(time,duration)} aria-label="Позиция видео" disabled={!ready||rendering} style={{'--value':time*100/(duration||1)+'%'} as React.CSSProperties} onChange={e=>seek(+e.target.value)}/>
      <time>{clock(duration)}</time>
     </div>
     <Icon title={expanded?'Свернуть':'Увеличить видео'} disabled={rendering} onClick={()=>expand(!expanded)}>{expanded?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</Icon>
    </div>
   </div>}
  {fatal?<p className="error" role="alert">{fatal}</p>:<>
   {note&&!result&&<p className="videoNote">{note}</p>}
   {error&&<p className="error" role="alert">{error}</p>}
   {encoding===null&&<p className="error" role="alert">Этот браузер не поддерживает экспорт. Открой сайт в Chrome или Safari</p>}
   <div className="videoFooter spread">
    {rendering?<>
     <div className="videoProgress">
      <strong role="status">{progress===0?'Готовлю трек…':'Создаю видео · '+progress+'%'}</strong>
      <progress aria-label="Экспорт видео" value={progress} max={100}/>
      <small>Оставь вкладку открытой до конца экспорта</small>
     </div>
     <button className="secondary compact" type="button" onClick={cancel}>Отмена</button>
    </>:result?<>
     <div className="flex" role="status"><CheckCircle2 size={21}/><span className="info"><strong>Видео готово</strong><small>{encoding?.ext.toUpperCase()} · {(result.size/1048576).toFixed(1)} МБ</small></span></div>
     <a className="primary" href={result.url} download={result.filename}><Download size={18}/>Скачать ещё раз</a>
    </>:<>
     <div className="flex"><Film size={21}/><span className="info"><strong>{encoding?encoding.ext.toUpperCase()+' · ':''}1280 × 720</strong><small>{encoding?.mime?'Запись в реальном времени · '+clock(duration):'Весь трек со звуком · '+clock(duration)}</small></span></div>
     <button type="button" className="primary" disabled={!ready||!encoding} onClick={download}><Download size={18}/> Скачать видео</button>
    </>}
   </div>
  </>}
 </Modal>
}
