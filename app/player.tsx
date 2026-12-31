'use client'
import {Grip} from './playlists'
import {useTone,MixPanel} from './sound'
import {LyricFilm} from './lyric-film'
import {Garland,Visualizer,styles} from './visuals'
import {worldPost} from './ui'
import React,{lazy,Suspense,useEffect,useState,useRef,useMemo} from 'react'
const SpatialViz=lazy(()=>import('./stage').then(m=>({default:m.SpatialViz})))
import {ChevronDown,ChevronUp,X,Music2,Film,Clapperboard,MessageCircle,Volume1,Volume2,VolumeX,Shuffle,SkipBack,SkipForward,Repeat,Repeat1,ListMusic,Mic2,Maximize2,Trash2,Send,Check,LoaderCircle,AudioLines} from 'lucide-react'
import {bgFor,clock,imageFor,vocalCues,leadIn,cueIndex,numTracks,hasClip,type Catalog,type Track,type CommentRow} from '@/lib/music'
import {Icon,Like,Modal,State,Avatar,read,msg,keepArt,type Open,type Layer,type Change,type Notify} from './ui'

export function usePlayer(data:Catalog,notify:Notify){
 const audio=useRef<HTMLAudioElement>(null)
 const tone=useTone(audio)
 const initial=()=>data.tracks.filter(t=>t.audio&&!t.locked).sort((a,b)=>(b.until||b.created)-(a.until||a.created)).map(t=>t.id)
 const [order,setOrder]=useState<string[]>(initial)
 const [id,setId]=useState(order[0]||'')
 const [playing,setPlaying]=useState(false)
 const [time,setTime]=useState(0)
 const clockAt=useRef(0)
 const watchers=useRef(new Set<(seconds:number)=>void>())
 const writeTime=(seconds:number)=>{
  clockAt.current=seconds
  watchers.current.forEach(fn=>fn(seconds))
 }
 const onTime=useRef((fn:(seconds:number)=>void)=>{
  watchers.current.add(fn)
  fn(clockAt.current)
  return ()=>{watchers.current.delete(fn)}
 }).current
 const [speed,rate]=useState(1)
 const [sleep,setSleep]=useState(0)
 const [blind,mask]=useState(false)
 const stopAt=useRef(0)
 const managed=useRef(false)
 const lastSave=useRef(0)
 const slot=data.username||'guest'
 const resumeKey='stm.resume.'+slot
 useEffect(()=>{
  if(!sleep)return
  const stop=()=>{audio.current?.pause();setSleep(0);notify('Таймер остановил музыку')}
  const timeout=setTimeout(stop,Math.max(0,sleep-Date.now()))
  const wake=()=>{if(Date.now()>=sleep)stop()}
  document.addEventListener('visibilitychange',wake)
  return ()=>{clearTimeout(timeout);document.removeEventListener('visibilitychange',wake)}
 },[sleep])
 useEffect(()=>{const el=audio.current!;el.preservesPitch=true;el.defaultPlaybackRate=speed;el.playbackRate=speed},[speed])
 const [volume,setVolume]=useState(.75)
 const [muted,setMuted]=useState(false)
 const [original,setOriginal]=useState<string[]|null>(null)
 const shuffle=!!original
 const [recent,setRecent]=useState<string[]>([])
 const counted=useRef('')
 const recentKey='stm.recent.'+slot
 useEffect(()=>{
  try{const before=JSON.parse(localStorage.getItem(recentKey)||'[]');if(Array.isArray(before))setRecent(before.slice(0,40))}catch{}
  const reset=()=>{setRecent([])}
  window.addEventListener('stm-clear-recent',reset)
  return ()=>window.removeEventListener('stm-clear-recent',reset)
 },[recentKey])

 const [repeat,setRepeat]=useState(0)
 const [loading,setLoading]=useState(false)
 const current=data.tracks.find(t=>t.id===id&&t.audio)
 const album=data.albums.find(a=>a.id===current?.album)
 const ids=new Map(data.tracks.map(t=>[t.id,t]))
 const list=order.map(x=>ids.get(x)).filter((t):t is Track=>!!t?.audio)
 const queue=list.some(t=>t.id===current?.id)?list:current?[current]:[]
 const update=(tracks:Track[])=>{setOrder(tracks.map(t=>t.id));setOriginal(null)}
 function enqueue(t:Track,next=false){
  if(!current){start(t,[t]);return}
  if(t.id===current.id){notify(playing?'Этот трек уже играет':'Этот трек уже в плеере');return}
  const rest=queue.filter(row=>row.id!==t.id)
  rest.splice(next?rest.indexOf(current)+1:rest.length,0,t)
  update(rest)
  notify(next?'Трек сыграет следующим':'Трек добавлен в конец очереди')
 }
 function setShuffle(enabled:boolean){
  if(!current||queue.length<2)return
  if(!enabled&&original){setOrder(original);setOriginal(null);return}
  const pool=queue.filter(t=>t!==current).map(t=>t.id)
  for(let i=pool.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1))
   ;[pool[i],pool[j]]=[pool[j],pool[i]]
  }
  setOriginal(queue.map(t=>t.id))
  setOrder([current.id,...pool])
 }
 const duration=current?.duration||0
 useEffect(()=>{
  if(!current&&!blind){
   const next=initial()
   if(next.length){setId(next[0]);setOrder(next);setOriginal(null)}
  }
 },[current,blind,data.tracks])
 useEffect(()=>{
  if(!audio.current)return
  let v=null,mute=null
  try{v=localStorage.getItem('super-volume');mute=localStorage.getItem('super-muted')}catch{}
  if(v!=null&&isFinite(+v)&&+v>=0&&+v<=1)setVolume(+v)
  if(mute==='1')setMuted(true)
 },[])
 useEffect(()=>{
  const el=audio.current!
  el.volume=volume;el.muted=muted
  try{localStorage.setItem('super-volume',String(volume));localStorage.setItem('super-muted',muted?'1':'0')}catch{}
 },[volume,muted])
 useEffect(()=>{
  const el=audio.current!
  if(!current){
   if(el.hasAttribute('src')){el.pause();el.removeAttribute('src');el.load()}
   if('mediaSession' in navigator)navigator.mediaSession.metadata=null
   writeTime(0);setTime(0);setPlaying(false);return
  }
  if(el.getAttribute('src')!==current.audio){el.pause();el.src=current.audio;writeTime(0);setTime(0);setPlaying(false)}
  if('mediaSession' in navigator&&'MediaMetadata'in window){
   navigator.mediaSession.metadata=blind?new MediaMetadata({title:'Угадай трек'}):new MediaMetadata({title:current.title,artist:current.artist,album:album?.title,artwork:[{src:imageFor(current,album)}]})
  }
 },[current?.audio,current?.title,current?.artist,current?.cover,album?.title,album?.cover,blind])
 useEffect(()=>{
  try{
   const saved=JSON.parse(localStorage.getItem(resumeKey)||'{}')
   const t=data.tracks.find(t=>t.id===saved.id&&t.audio&&!t.locked)
   if(t&&saved.time>0&&saved.time<t.duration){
    setId(t.id)
    const el=audio.current!
    el.src=t.audio
    el.currentTime=saved.time
    writeTime(saved.time);setTime(saved.time)
   }
  }catch{}
 },[resumeKey])
 function start(t:Track,tracks?:Track[],at?:number,end=0){
  if(!t?.audio){notify('В черновике ещё нет аудио');return}
  void tone.wake()
  stopAt.current=end
  lastSave.current=0
  const el=audio.current!
  if(tracks)update(tracks)
  if(t.id!==id||el.ended||at===0)counted.current=''
  setId(t.id)
  if(el.getAttribute('src')!==t.audio){el.src=t.audio;writeTime(0);setTime(0)}
  if(typeof at==='number'){el.currentTime=at;writeTime(at);setTime(at)}
  setLoading(true)
  void el.play().then(()=>setLoading(false)).catch(e=>{
   if(e.name!=='AbortError'){setLoading(false);setPlaying(false);notify('Не удалось воспроизвести трек. Проверь формат аудио')}
  })
 }
 function toggle(t=current,tracks?:Track[]){
  if(!t)return
  if(current?.id===t.id&&!audio.current!.paused){
   if(tracks&&tracks.map(v=>v.id).join()!==queue.map(v=>v.id).join())update(tracks)
   audio.current!.pause()
  }
  else start(t,tracks)
 }
 function seek(t:number){
  const next=Math.max(0,Math.min(duration||t,t))
  audio.current!.currentTime=next
  writeTime(next);setTime(next)
 }
 function move(delta:number,auto=false){
  if(!current)return
  const i=queue.findIndex(t=>t.id===current.id)
  if(auto&&(managed.current||blind||stopAt.current)){audio.current!.pause();setPlaying(false);return}
  if(auto&&repeat===2){start(current,undefined,0);return}
  if(delta<0&&audio.current!.currentTime>3){seek(0);return}
  const to=i+delta
  if(auto&&to===queue.length&&!repeat){audio.current!.pause();seek(0);setPlaying(false);return}
  start(queue[(queue.length+to)%queue.length],undefined,0)
 }
 useEffect(()=>{
  if(!('mediaSession' in navigator))return
  const m=navigator.mediaSession
  try{
   m.setActionHandler('nexttrack',()=>move(1))
   m.setActionHandler('previoustrack',()=>move(-1))
   m.setActionHandler('seekto',v=>{if(v.seekTime!=null)seek(v.seekTime)})
  }catch{}
 },[current,shuffle,repeat,order,data])
 const node=<audio ref={audio} preload="none" onTimeUpdate={e=>{
  const seconds=e.currentTarget.currentTime
  writeTime(seconds)
  if(stopAt.current&&seconds>=stopAt.current){e.currentTarget.pause();return}
  if(blind)return
  if(current&&playing&&seconds>0&&Date.now()-lastSave.current>1000){
   lastSave.current=Date.now()
   try{
    if(seconds>duration-.65)localStorage.removeItem(resumeKey)
    else localStorage.setItem(resumeKey,JSON.stringify({id:current.id,time:seconds}))
   }catch{}
  }
  if(current&&playing&&seconds>Math.min(5,duration/2)&&counted.current!==current.id){
   counted.current=current.id
   if(data.signedIn)void worldPost('play',{ref:current.id}).then(()=>window.dispatchEvent(new Event('stm-activity'))).catch(()=>notify('Не удалось записать прослушивание'))
   const plays=[current.id,...recent].slice(0,40)
   setRecent(plays)
   try{localStorage.setItem(recentKey,JSON.stringify(plays))}catch{}
  }
 }}
  onPlaying={()=>{setPlaying(true);setLoading(false)}} onPause={()=>{setPlaying(false);setLoading(false)}} onEnded={()=>move(1,true)}
  onWaiting={()=>{if(!audio.current?.paused)setLoading(true)}} onError={()=>{
   setLoading(false);setPlaying(false)
   notify('Не удалось загрузить аудио. Проверь файл трека')
  }}/>
 return {tone,blind,mask,managed,speed,rate,sleep,setSleep,current,album,duration,time,onTime,clockAt,playing,queue,audio,enqueue,update,recent,toggle,start,move,seek,volume,muted,shuffle,repeat,setMuted,setVolume,setRepeat,setShuffle,node,loading,pause:()=>audio.current?.pause()}
}
export function usePlayerTime(p:Player){
 const [now,setNow]=useState(p.clockAt.current)
 useEffect(()=>p.onTime(setNow),[])
 return now
}
export type Player=ReturnType<typeof usePlayer>
export type Favorite=(id:string)=>void
type Props={p:Player,data:Catalog,open:Open,favorite:Favorite}
function Slider({val,max,set,label,step}:{val:number,max:number,set:(n:number)=>void,label:string,step:number}){
 return <input type="range" min="0" max={max||1} step={step} aria-label={label} value={Math.min(val,max)} onChange={e=>set(+e.target.value)} style={{'--value':(val*100/(max||1))+'%'} as React.CSSProperties}/>
}
function Controls({p}:{p:Player}){
 return <div className="transport">
  <Icon disabled={p.queue.length<2} title={p.shuffle?'По порядку':'Перемешать'} active={p.shuffle} onClick={()=>p.setShuffle(!p.shuffle)} className="shuffle"><Shuffle size={18}/></Icon>
  <Icon title="Предыдущий трек" onClick={()=>p.move(-1)} className="prev"><SkipBack size={20} fill="currentColor"/></Icon>
  <Icon title={p.playing?'Пауза':'Играть'} className="whitePlay" onClick={()=>p.toggle()}>{p.loading?<LoaderCircle className="spin" size={20}/>:<State playing={p.playing} size={19}/>}</Icon>
  <Icon title="Следующий трек" onClick={()=>p.move(1)} className="next"><SkipForward size={20} fill="currentColor"/></Icon>
  <Icon title={['Включить повтор','Повторять один трек','Отключить повтор'][p.repeat]} active={!!p.repeat} onClick={()=>p.setRepeat((p.repeat+1)%3)} className="repeat">{p.repeat===2?<Repeat1 size={19}/>:<Repeat size={19}/>}</Icon>
 </div>
}
function Timeline({p}:{p:Player}){
 const time=usePlayerTime(p)
 return <div className="timeline"><time>{clock(time)}</time><Slider val={time} max={p.duration} set={p.seek} label="Позиция в треке" step={.02}/><time>{clock(p.duration)}</time></div>
}
export function PlayerBar({p,data,open,favorite}:Props){
 const [showVolume,volumePanel]=useState(false)
 const t=p.current
 const full=()=>open({kind:'full'})
 return <>{p.node}{t&&!p.blind&&<footer className={'bar'+(p.playing?' playing':'')}>
  <Garland place="player"/>
  <div className="shell barIn">
   <div className="barSong">
    <button className="song flex" onClick={full} aria-label={'Развернуть плеер · '+t.title} title="Развернуть плеер"><img src={imageFor(t,p.album)} alt="" onError={keepArt}/><span className="info"><strong>{t.title}</strong><small>{t.artist}</small></span></button>
    <Like active={data.likes.includes(t.id)} click={()=>favorite(t.id)}/>
   </div>
   <div className="middle"><Controls p={p}/><Timeline p={p}/></div>
   <Icon title="Громкость" className="queueMini mobileVolume" active={showVolume} onClick={()=>volumePanel(!showVolume)}><Volume2 size={20}/></Icon>
   {showVolume&&<div className="floatingVol"><Slider val={p.muted?0:p.volume} max={1} label="Громкость" step={.01} set={v=>{p.setMuted(false);p.setVolume(v)}}/><Icon title="Закрыть" onClick={()=>volumePanel(false)}><X size={17}/></Icon></div>}
   <Icon title="Очередь" className="queueMini" onClick={()=>open({kind:'queue'})}><ListMusic size={22}/></Icon>
   <div className="rightControls flex">
    <Icon title="Текст трека" onClick={()=>open({kind:'lyrics'})}><Mic2 size={20}/></Icon>
    <Icon title="Комментарии" onClick={()=>open({kind:'comments',id:t.id})}><MessageCircle size={20}/></Icon>
    <Icon title="Очередь" onClick={()=>open({kind:'queue'})}><ListMusic size={21}/></Icon>
    <div className="vol flex">
     <Icon title={p.muted||!p.volume?'Включить звук':'Выключить звук'} onClick={()=>{if(!p.volume)p.setVolume(.75);p.setMuted(p.volume>0&&!p.muted)}}>{p.muted||!p.volume?<VolumeX size={21}/>:p.volume<.5?<Volume1 size={21}/>:<Volume2 size={21}/>}</Icon>
     <Slider val={p.muted?0:p.volume} max={1} label="Громкость" step={.01} set={v=>{p.setMuted(false);p.setVolume(v)}}/>
    </div>
    <Icon title="Развернуть плеер" className="expand" onClick={full}><Maximize2 size={18}/></Icon>
   </div>
  </div>
 </footer>}</>
}
function Comments({data,t,change,open,at,jump}:{data:Catalog,t:Track,change:Change,open:Open,at:number,jump:(v:number)=>void}){
 const [stamp,mark]=useState<number|null>(null)
 const body=(s:string)=>{
  const m=s.match(/^\[(\d{1,4}):([0-5]\d)\]\s+/)
  if(!m||Number(m[1])*60+Number(m[2])>=t.duration)return s
  return <><button className="link blue" onClick={()=>jump(+m[1]*60+(+m[2]))}>{m[1]}:{m[2]}</button> {s.slice(m[0].length)}</>
 }
 const [rows,setRows]=useState<CommentRow[]>([])
 const [text,setText]=useState('')
 const [anon,setAnon]=useState(!data.profile||!!data.profile.anonymous)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [more,setMore]=useState(false)
 const [loaded,setLoaded]=useState(false)
 const [del,setDel]=useState('')
 async function load(append=false){
  const before=append?rows[rows.length-1]?.created:0
  const result=await read<CommentRow[]>('/api/music?track='+t.id+'&before='+before)
  setRows(old=>append?[...old,...result]:result)
  setMore(result.length===50);setLoaded(true)
 }
 useEffect(()=>{load().catch(e=>setError(msg(e)))},[t.id])
 async function send(id?:string){
  if(busy)return
  setBusy(true);setError('')
  try{
   if(id)await change('uncomment',{id})
   else{await change('comment',{id:t.id,body:(stamp===null?'':'['+clock(stamp)+'] ')+text,anon});setText('');mark(null)}
   setDel('')
   await load()
  }catch(e){setError(msg(e))}finally{setBusy(false)}
 }
 return <div className="discussion">
  <form onSubmit={e=>{e.preventDefault();send()}}>
   <textarea rows={3} value={text} placeholder="Напиши, что думаешь о треке…" maxLength={990} aria-label="Комментарий" onChange={e=>setText(e.target.value)}/>
   <label className="check timestamp"><input type="checkbox" checked={stamp!==null} onChange={e=>mark(e.target.checked?Math.floor(at):null)}/>К моменту {clock(stamp??at)}</label>
   <div className="spread">
    {data.profile?<label className="check"><input type="checkbox" checked={anon} onChange={()=>setAnon(!anon)}/>Анонимно{!anon&&<small title={data.profile.nickname}>{data.profile.nickname}</small>}</label>:<button type="button" className="link" onClick={()=>open({kind:data.signedIn?'profile':'auth'})}>Анонимно · <b>{data.signedIn?'Выбрать ник':'Войти'}</b></button>}
    <button className="primary compact" disabled={busy||!text.trim()}><Send size={16}/> Отправить</button>
   </div>
  </form>
  {error&&<p role="alert" className="error">{error}</p>}
  {!loaded&&!error&&<p className="empty small" role="status">Загружаем комментарии…</p>}
  {loaded&&!rows.length&&<p className="empty small">Комментариев пока нет</p>}
  {rows.map(r=><article className="comment" key={r.id}><Avatar url={r.avatar} name={r.nickname}/><div>
   <div className="flex"><b>{r.nickname||'Аноним'}</b><time>{new Date(r.created).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</time></div>
   <p>{body(r.body)}</p></div>
   {(data.admin||!!r.mine)&&(del===r.id?<button className="link danger" onClick={()=>send(r.id)} disabled={busy}><Check size={18}/> Удалить</button>:<Icon title="Удалить комментарий" onClick={()=>setDel(r.id)}><Trash2 size={16}/></Icon>)}
   </article>)}
  {more&&<button className="secondary" onClick={()=>load(true).catch(e=>setError(msg(e)))}>Показать ещё</button>}
 </div>
}
function Lines({t,p,seek,edit}:{t:Track,p:Player,seek:(s:number)=>void,edit?:()=>void}){
 const cues=useMemo(()=>vocalCues(t.lyrics),[t.lyrics])
 const live=t.id===p.current?.id
 const box=useRef<HTMLDivElement>(null)
 const cueState=(time:number)=>leadIn(cues[0]?.at,time)||cueIndex(cues,time)
 const [cursor,setCursor]=useState<string|number>(()=>cueState(live?p.time:0))
 // Timeupdate alone can arrive a quarter second too late. Keep the high-frequency clock local.
 useEffect(()=>{
  let frame=0,previous:string|number|undefined
  const el=p.audio.current
  const refresh=()=>{
   const value=cueState(live&&el?el.currentTime:0)
   if(value!==previous){setCursor(value);previous=value}
  }
  let last=0
  const tick=(ms:number)=>{if(!document.hidden&&ms-last>=32){last=ms;refresh()}frame=requestAnimationFrame(tick)}
  refresh()
  if(el&&live){
   el.addEventListener('seeked',refresh)
   el.addEventListener('timeupdate',refresh)
   if(p.playing)frame=requestAnimationFrame(tick)
  }
  return ()=>{
   cancelAnimationFrame(frame)
   el?.removeEventListener('seeked',refresh)
   el?.removeEventListener('timeupdate',refresh)
  }
 },[cues,p.playing,live,p.audio])
 useEffect(()=>{
  if(typeof cursor!=='number'||cursor<0)return
  const root=box.current, child=root?.children[cursor] as HTMLElement|undefined
  if(!root||!child)return
  const top=Math.max(0,child.offsetTop-root.clientHeight*.45+child.offsetHeight/2)
  const from=root.scrollTop,delta=top-from
  if(document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches||Math.abs(delta)>root.clientHeight*2){root.scrollTop=top;return}
  let frame=0
  const start=performance.now()
  const move=(now:number)=>{
   const progress=Math.min(1,(now-start)/380)
   root.scrollTop=from+delta*(1-Math.pow(1-progress,3))
   if(progress<1)frame=requestAnimationFrame(move)
  }
  const stop=()=>cancelAnimationFrame(frame)
  frame=requestAnimationFrame(move)
  root.addEventListener('wheel',stop);root.addEventListener('touchstart',stop)
  return ()=>{stop();root.removeEventListener('wheel',stop);root.removeEventListener('touchstart',stop)}
 },[cursor,t.id])
 if(!t.lyrics&&t.hasLyrics)return <div className="empty small" role="status">Загружаем текст…</div>
 if(!cues.length)return <div className="empty small"><Mic2 size={32}/>У этого трека пока нет текста{edit&&<button className="secondary" onClick={edit}>Добавить текст</button>}</div>
 if(typeof cursor==='string')return <div className={'leadIn'+(live&&p.playing?' running':'')}>
  <div className="equalIntro" aria-hidden>{Array.from({length:11},(_,i)=><i key={i} style={{animationDelay:-i*.18+'s'}}/>)}</div>
  <span key={cursor}>{cursor==='♪'?<Music2 size={50}/>:cursor}</span>
  <button className="link" onClick={()=>seek(cues[0].at)}>Пропустить вступление</button>
 </div>
 return <div className={cues[0]?.at>=0?"lines timed":"lines"} ref={box} key={t.id}>
  {cues.map((c,i)=>c.at<0?<p key={i}>{c.line}</p>:<button aria-current={cursor===i} key={i} onClick={()=>seek(c.at)}>{c.line||'♪'}</button>)}
 </div>
}
function Queue({p,data}:{p:Player,data:Catalog}){
 const move=(i:number,delta:number)=>{
  if(i+delta<0||i+delta>=p.queue.length)return
  const items=p.queue.slice()
  items.splice(i+delta,0,items.splice(i,1)[0])
  p.update(items)
 }
 return <div className="queueBody">
  <div className="spread"><small>{numTracks(p.queue.length)} · {clock(p.queue.reduce((s,t)=>s+t.duration,0))}</small>
   {p.queue.length>1&&p.current&&<button className="link" onClick={()=>p.update([p.current!])}>Оставить текущий</button>}
  </div>
  <div className="queueRows">
  {p.queue.map((t,i)=><div className={'queueRow flex'+(t===p.current?' selected':'')} key={t.id}>
   <Grip index={i} move={move}/>
   <button className="libraryRow" onClick={()=>p.toggle(t)}>
    <div className="queueArt"><img alt="" src={imageFor(t,data.albums.find(a=>a.id===t.album))} loading="lazy" onError={keepArt}/>{t===p.current&&<State playing={p.playing} size={16}/>}</div>
    <span className="info"><strong>{t.title}</strong><small>{t.artist}</small></span>
   </button>
   <Icon title={'Выше · '+t.title} disabled={!i} onClick={()=>move(i,-1)}><ChevronUp size={18}/></Icon>
   <Icon title={'Ниже · '+t.title} disabled={i===p.queue.length-1} onClick={()=>move(i,1)}><ChevronDown size={18}/></Icon>
   <Icon title={'Убрать из очереди · '+t.title} disabled={t===p.current} onClick={()=>p.update(p.queue.filter(x=>x!==t))}><X size={17}/></Icon>
  </div>)}
  </div>
  <div className="largeControls"><Controls p={p}/></div>
 </div>
}
export function Listening({layer,p,open,data,change,favorite,context}:Props&{layer:Layer,change:Change,context:Track[]}){
 const [tab,setTab]=useState<Layer['kind']>(layer.kind)
 const [cinema,screen]=useState(false),[focus,quiet]=useState(false)
 const [style,select]=useState(0)
 const [copied,copy]=useState('')
 const [settings,show]=useState(false)
 useEffect(()=>{try{select(Number(localStorage.getItem('stm.visual'))||0)}catch{}},[])
 const [follow,setFollow]=useState(false)
 const now=usePlayerTime(p)
 const fixed=layer.id&&!follow?data.tracks.find(t=>t.id===layer.id):null
 const t=fixed||p.current
 useEffect(()=>{if(!t)open(null)},[t,open])
 if(!t)return <Modal title="Трек" close={()=>open(null)}><p className="empty small">Этот трек сейчас недоступен</p></Modal>
 if(layer.kind==='queue')return <Modal title="Очередь" close={()=>open(null)} extra="queueDialog"><Queue data={data} p={p}/></Modal>
 const album=data.albums.find(a=>a.id===t.album)
 const live=t.id===p.current?.id
 const isFull=tab==='full'
 const cover=imageFor(t,album)
 const actual=context.includes(t)?context:[t]
 const play=()=>{setFollow(true);if(layer.at!==undefined&&!follow)p.start(t,[t],layer.at,layer.at+15);else p.toggle(t,live?undefined:actual)}
 const share=async(part=false)=>{
  const url=location.origin+'/#'+(part?'clip/'+t.id+'/'+Math.floor(now):'song/'+t.id)
  try{await navigator.clipboard.writeText(url);copy(part?'Ссылка на фрагмент скопирована':'Ссылка скопирована')}catch{window.prompt('Ссылка',url)}
 }
 const more=(album:string)=>open({kind:'world',album,id:t.id})
 const activate=(i:number)=>{setFollow(true);if(live)p.seek(i);else p.start(t,actual,i)}
 const tabs=[['full','Обложка',AudioLines],['lyrics','Текст',Mic2],['film','Видео',Clapperboard],['comments','Комментарии',MessageCircle]] as const
 const edit=data.admin||t.mine
 return <Modal title={live&&p.playing?'Сейчас играет':'О треке'} close={()=>open(null)} extra={'listening mode-'+tab+(cinema?' theatre':'')+(focus?' serene':'')}>
  <div className="backdrop" style={{backgroundImage:'url("'+bgFor(t,album)+'")'}}/>
  <div className="tabStrip">{tabs.map(([key,label,Icon])=><button key={key} aria-label={label} title={label} aria-pressed={key===tab} onClick={()=>{setTab(key);show(false)}}><Icon size={18}/><span>{label}</span></button>)}</div>
  <div className="stageGrid">
  {isFull&&style===7?<Suspense fallback={<div className="screenArt"><img src={cover} className="bigArt" alt="Обложка трека"/></div>}><SpatialViz audio={p.audio} live={live&&p.playing} cover={cover}/></Suspense>:(isFull||tab==='lyrics'||tab==='comments')&&<Visualizer audio={p.audio} live={isFull&&live&&p.playing} index={isFull?style:0} cover={cover}/>}
  {tab==='film'&&<LyricFilm key={t.id} song={t} p={p} cover={cover} background={bgFor(t,album)} play={play}/>}
  <div className="playSide">
  {layer.at!==undefined&&!follow&&<p>Фрагмент с {clock(layer.at)} · до 15 секунд</p>}
  <div className={'listenTrack flex '+(isFull?'mainSong':'')}>
   {!isFull&&<button className="miniArt" onClick={play} aria-label={live&&p.playing?'Пауза':'Играть'}><img src={cover} alt="" onError={keepArt}/><State playing={live&&p.playing}/></button>}
   <span className="info"><strong>{t.title}</strong><small>{t.artist}{t.genre?' · '+t.genre:''}</small></span>
   <Like active={data.likes.includes(t.id)} click={()=>favorite(t.id)}/>
  </div>
  {tab==='comments'&&<Comments at={live?now:0} jump={activate} key={t.id} t={t} data={data} change={change} open={open}/>}
  {tab==='lyrics'&&<Lines key={t.id} t={t} p={p} seek={activate} edit={edit?()=>open({kind:'track',id:t.id}):undefined}/>}
  {tab!=='comments'&&(live?<div className="largeControls"><Timeline p={p}/><Controls p={p}/></div>:<button className="primary playIdle" onClick={play}><State playing={false} size={16}/>Слушать</button>)}
  {tab!=='comments'&&<>
   <div className="playerTools">
    {!focus&&<button onClick={()=>screen(!cinema)}>{cinema?'Свернуть':'На весь экран'}</button>}
    <button onClick={()=>quiet(!focus)}>{focus?'Вернуть меню':'Фокус'}</button>
    {!focus&&<button onClick={()=>show(!settings)}>{settings?'Скрыть настройки':'Настройки звука'}</button>}
   </div>
   {settings&&!focus&&<div className="worldFields audioSettings">
    <MixPanel key={t.id} p={p} id={t.id}/>
    <label className="band">Громкость<input type="range" min={0} max={1} step={.01} value={p.muted?0:p.volume} onChange={e=>{p.setMuted(false);p.setVolume(+e.target.value)}}/><output>{p.muted?0:Math.round(p.volume*100)}%</output></label>
    <label>Визуализация<select value={style} onChange={e=>{select(+e.target.value);try{localStorage.setItem('stm.visual',e.target.value)}catch{}}}>{styles.map((v,i)=><option key={v} value={i}>{v}</option>)}</select></label>
    <div className="split"><label>Скорость<select value={p.speed} onChange={e=>p.rate(+e.target.value)}>{Array.from(new Set([.5,.75,1,1.25,1.5,1.75,2,p.speed])).sort((a,b)=>a-b).map(v=><option key={v} value={v}>{+v.toFixed(3)}×</option>)}</select></label>
    <label>Таймер<select value={0} onChange={e=>p.setSleep(+e.target.value?Date.now()+60000*(+e.target.value):0)}><option value={0}>{p.sleep?'До '+new Date(p.sleep).toLocaleTimeString().slice(0,5):'Выключен'}</option>{[1,5,15,30,45,60,90].map(v=><option key={v} value={v}>{v} мин</option>)}{p.sleep>0&&<option value="">Отменить</option>}</select></label></div>
    <div className="playerTools"><button onClick={()=>share()}>Поделиться</button>{live&&<button onClick={()=>share(true)}>Фрагмент 15 с</button>}

     {!live&&<button onClick={()=>{p.enqueue(t);open(null)}}>В очередь</button>}
    </div>
    {copied&&<small role="status">{copied}</small>}
   </div>}
   {isFull&&!focus&&<div className="playerTools"><button onClick={()=>more('dna')}>О треке</button><button onClick={()=>more('similar')}>Похожие</button><button onClick={()=>more('reactions')}>Реакции</button></div>}
  </>}
  {isFull&&!focus&&<div className="listenActions flex">
   {hasClip(t)&&<button className="secondary compact videoFromPlayer" onClick={()=>{p.pause();open({kind:'clip',id:t.id})}}><Film size={17}/>Клип</button>}
   {edit&&<button className="secondary compact videoFromPlayer" onClick={()=>{p.pause();open({kind:'video',id:t.id})}}><Clapperboard size={17}/>Экспорт видео</button>}
  </div>}
  </div></div>
 </Modal>
}
