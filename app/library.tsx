'use client'
import React,{lazy,Suspense,useEffect,useRef,useState} from 'react'
import {InvitationGate} from './account'
import {World,HomeMix,useWorld,routeTo} from './world'
import {Liquid} from './liquid'
import {Atmosphere} from './visuals'
const Stage=lazy(()=>import('./stage').then(m=>({default:m.Stage})))
import {Bell,ListMusic,Orbit,History,AudioLines,ChevronDown,ChevronLeft,ChevronRight,Clapperboard,Disc3,Ellipsis,Film,Heart,House,Info,ListEnd,ListPlus,MessageCircle,Mic2,Music2,Pencil,Plus,Search,Share2,UserRound,X,Upload,LockKeyhole} from 'lucide-react'
import {type Album,type Catalog,type Track,imageFor,numTracks,clock,albumOrder,roleName} from '@/lib/music'
import {forgetLyrics,paintLyrics,rememberLyrics,rememberSavedLyrics} from '@/lib/lyrics-cache'
import {usePlayer,PlayerBar,Listening} from './player'
import {Tools} from './editor'
import {Icon,Like,State,Avatar,Modal,read,post,worldPost,msg,keepArt,type Change,type Layer} from './ui'

const navigation=[
 ['home','Главная',House],['tracks','Треки',Music2],['likes','Избранное',Heart],['albums','Альбомы',Disc3],['mine','Мои релизы',AudioLines]
] as const
const art=(a:Album)=>a.cover||'/art/blue.webp'
const titles:Record<string,string>={tracks:'Треки',likes:'Избранное',albums:'Альбомы',search:'Поиск',mine:'Мои релизы'}
const guestKey='superstimer-likes-v1'
function guestLikes():string[]{
 try{const parsed=JSON.parse(localStorage.getItem(guestKey)||'[]');return Array.isArray(parsed)?parsed:[]}catch{return []}
}
function normalize(s:string){return s.toLowerCase().replaceAll('ё','е').trim()}
function route(){return window.location.hash.slice(1)||'home'}
function Playing(){return <span className="bars"><i/><i/><i/><i/></span>}
function recs(tracks:Track[],recent:string[],likes:string[]){
 const scores=new Map<string,number>()
 const known=new Set([...likes,...recent])
 for(const t of tracks){
  const n=recent.filter(id=>id===t.id).length+(likes.includes(t.id)?3:0)+(likes.includes(t.album)?1:0)
  if(t.genre&&n)scores.set(t.genre,(scores.get(t.genre)||0)+n)
 }
 return tracks.filter(t=>scores.has(t.genre)&&!known.has(t.id)).sort((a,b)=>scores.get(b.genre)!-scores.get(a.genre)!).slice(0,5)
}
export default function Library({initial}:{initial:Catalog}){
 const [data,setData]=useState(()=>!initial.signedIn?{...initial,likes:guestLikes()}:initial)
 const [page,setPage]=useState('home')
 const [layer,showLayer]=useState<Layer|null>(null)
 const [q,setQ]=useState('')
 const [notice,setNotice]=useState('')
 const [sort,setSort]=useState<'new'|'old'|'name'>('new')
 const [genre,setGenre]=useState('')
 const [choice,choose]=useState<'songs'|'albums'>('songs')
 const [focus,setFocus]=useState(false)
 const search=useRef<HTMLInputElement>(null)
 const toast=useRef<ReturnType<typeof setTimeout>|null>(null)
 const prevPage=useRef('albums')
 const pending=useRef(new Set<string>())
 const lyricCache=useRef<Record<string,string>>({})
 const [lyricHits,setLyricHits]=useState<string[]>([])
 const allTracks=useRef(data.tracks)
 allTracks.current=data.tracks
 const remember=(rows:{id:string,lyrics:string}[])=>{
  rememberLyrics(lyricCache.current,rows)
  setData(prev=>paintLyrics(prev,lyricCache.current))
 }
 function notify(message:string){
  setNotice(message)
  if(toast.current)clearTimeout(toast.current)
  toast.current=setTimeout(()=>setNotice(''),3200)
 }
 const player=usePlayer(data,notify)
 const {likes,admin,profile,signedIn,studio}=data
 const refresh=async()=>{setData(paintLyrics(await read<Catalog>(),lyricCache.current))}
 const w=useWorld(data,notify,refresh)
 const world=page.startsWith('world/')
 function open(next:Layer|null){
  if(next?.kind==='world'){go(routeTo(next.album||'main',next.id));return}
  showLayer(next)
 }
 const tracks=data.tracks.filter(t=>t.audio&&!t.locked).sort((a,b)=>(b.until||b.created)-(a.until||a.created))
 const visible=data.tracks.filter(t=>t.audio)

 const albums=data.albums.filter(a=>!a.singles)
 const searching=page==='search', mine=page==='mine',liked=page==='likes'
 const album=albums.find(a=>page==='album/'+a.id)
 const missingAlbum=page.startsWith('album/')&&!album
 const isHome=page==='home'
 const current=player.current
 const filter=normalize(q)
 const artists=searching&&filter?Array.from(new Set(tracks.flatMap(t=>t.artist.split(',').map(n=>n.trim())).filter(Boolean))).map(name=>{
  const person=w.people.find(u=>normalize(u.name)===normalize(name)||normalize(u.login)===normalize(name))
  return {name,person}
 }).filter(({name,person})=>normalize(name+' '+(person?.login||'')+' '+(person?.name||'')).includes(filter)):[]
 const target=layer?.kind==='more'?albums.find(a=>a.id===layer.id):null
 const options=layer?.kind==='options'?visible.find(t=>t.id===layer.id):null
 const lookup=(t:Track)=>albums.find(a=>a.id===t.album)
 const pop=()=>{if(!search.current?.offsetWidth)go('search');else search.current.focus()}
 const releaseTracks=(a:Album)=>albumOrder(tracks.filter(t=>t.album===a.id))
 const listA=albums.filter(a=>searching?normalize(a.title+' '+a.artist).includes(filter):liked?likes.includes(a.id):mine?a.mine:true)
 const listT=(liked||mine||searching?visible:tracks).filter(t=>searching?(!t.locked||t.mine)&&(lyricHits.includes(t.id)||normalize([t.title,t.artist,t.genre,t.mood,t.lyrics,lookup(t)?.title].join(' ')).includes(filter)):liked?likes.includes(t.id):mine?t.mine:page!=='tracks'||!genre||t.genre===genre)
 if(liked){
  listA.sort((a,b)=>likes.indexOf(a.id)-likes.indexOf(b.id))
  listT.sort((a,b)=>likes.indexOf(a.id)-likes.indexOf(b.id))
 }else if(sort==='old'){listA.reverse();listT.reverse()}
 else if(sort==='name'){listA.sort((a,b)=>a.title.localeCompare(b.title,'ru'));listT.sort((a,b)=>a.title.localeCompare(b.title,'ru'))}
 const context=album?releaseTracks(album):listT
 const heard=new Set(w.feed.filter(r=>r.kind==='play').map(r=>r.ref))
 const progress=album&&context.length?context.filter(t=>heard.has(t.id)).length/context.length:0
 const latest=w.prefs.fresh===false?undefined:tracks[0]
 const linked=latest?tracks.filter(t=>t.id!==latest.id&&((!!latest.album&&t.album===latest.album)||(!!latest.genre&&t.genre===latest.genre)||(!!latest.mood&&t.mood===latest.mood)||t.artist.split(',').some(a=>latest.artist.split(',').map(x=>x.trim()).includes(a.trim())))).slice(0,7):[]
 const suggested=recs(tracks,player.recent,likes).filter(t=>t!==latest)
 const recommended=suggested.slice(0,Math.min(5,Math.max(0,tracks.length-2)))
 const otherTracks=tracks.slice(latest?1:0).filter(t=>w.prefs.forYou===false||!recommended.includes(t))
 const genres=Array.from(new Set(tracks.map(t=>t.genre).filter(Boolean)))
 const inAlbum=!!(album&&current&&album.id===current.album)
 function go(next:string){
  open(null)
  if(next.startsWith('album/')&&!album)prevPage.current=searching?'albums':page
  if(next!=='search'){setFocus(false);setQ('');search.current?.blur()}
  if(next===page)window.scrollTo(0,0)
  if(route()!==next)window.location.hash=next
  setPage(next);setSort('new');setGenre('')
  if(next==='likes')choose(likes.some(id=>tracks.some(t=>t.id===id))||!albums.some(a=>likes.includes(a.id))?'songs':'albums')
 }
 useEffect(()=>{
  const visit=()=>{
   const to=route()
   if(to.startsWith('album/')&&!data.albums.some(a=>!a.singles&&a.id===to.slice(6))){
    setPage(to);open(null);return
   }
   if(to==='renew-recovery'){
    history.replaceState(null,'','/#home');open({kind:'security'});return
   }
   if(to==='register'||to.startsWith('register/')){
    let name=''
    try{name=decodeURIComponent(to.split('/')[1]||'').slice(0,30)}catch{}
    open({kind:'invitation',id:name});return
   }
   if(to.startsWith('unlock/')){
    const [,ref,code]=to.split('/')
    history.replaceState(null,'','/#world/secret')
    setPage('world/secret')
    void worldPost('unlock',{ref,code}).then(async()=>{await refresh();notify('Тайный релиз открыт');go(routeTo('dna',ref))}).catch(e=>notify(msg(e)))
    return
   }
   if(to.startsWith('clip/')){
    const [,id,at]=to.split('/')
    const t=allTracks.current.find(t=>t.id===id&&t.audio)
    if(t){setPage('tracks');open({kind:'full',id,at:Math.max(0,Math.min(+at||0,t.duration-1))});return}
   }
   if(to.startsWith('song/')){
    const t=allTracks.current.find(tr=>tr.id===to.slice(5)&&tr.audio)
    if(t){setPage('tracks');open({kind:'full',id:t.id});return}
   }
   if(to.startsWith('song/')||to.startsWith('clip/'))notify('Трек недоступен для этого аккаунта')
   if(to==='home')w.reset()
   setPage(to.startsWith('world/')||to.startsWith('album/')||['home','albums','likes','tracks','search','mine'].includes(to)?to:'home')
   open(null);if(to!=='search'){setQ('');setFocus(false)}
   window.scrollTo(0,0)
  }
  visit()
  window.addEventListener('hashchange',visit)
  if(!initial.signedIn)setData(prev=>paintLyrics({...prev,likes:guestLikes()},lyricCache.current))
  const restore=(event:PageTransitionEvent)=>{if(event.persisted)window.location.reload()}
  const words=(event:Event)=>setData(prev=>({...prev,words:(event as CustomEvent<string[]>).detail}))
  window.addEventListener('pageshow',restore)
  window.addEventListener('stm-words',words)
  return ()=>{window.removeEventListener('hashchange',visit);window.removeEventListener('pageshow',restore);window.removeEventListener('stm-words',words)}
 },[])
 useEffect(()=>{
  if(!album)return
  let stop=false
  void read<{tracks:{id:string,lyrics:string}[]}>('/api/music?album='+encodeURIComponent(album.id)).then(row=>{if(!stop)remember(row.tracks)}).catch(()=>{})
  return ()=>{stop=true}
 },[album?.id])
 useEffect(()=>{
  const opened=layer&&['lyrics','full','film','track','video'].includes(layer.kind)?(layer.id||current?.id||''):page.startsWith('world/dna/')?decodeURIComponent(page.slice(10)):''
  if(!opened)return
  let stop=false
  void read<{id:string,lyrics:string}>('/api/music?song='+encodeURIComponent(opened)).then(row=>{if(!stop)remember([row])}).catch(()=>{})
  return ()=>{stop=true}
 },[layer?.kind,layer?.id,current?.id,page])
 useEffect(()=>{
  if(!searching||!filter){setLyricHits([]);return}
  let stop=false
  const timer=setTimeout(()=>{
   void read<{matches:string[]}>('/api/music?q='+encodeURIComponent(q)).then(row=>{if(!stop)setLyricHits(Array.isArray(row.matches)?row.matches:[])}).catch(()=>{if(!stop)setLyricHits([])})
  },80)
  return ()=>{stop=true;clearTimeout(timer)}
 },[searching,filter,q])
 const keys=useRef<(e:KeyboardEvent)=>void>(()=>{})
 keys.current=(e:KeyboardEvent)=>{
  if(player.blind||e.ctrlKey||e.altKey||e.metaKey)return
  const typing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName||'')
  if(typing){
   if(e.key==='Escape'){(document.activeElement as HTMLElement).blur();if(searching&&!q)go('home')}
   return
  }
  const overlay=layer&&!['queue','comments','lyrics','film','full'].includes(layer.kind)
  if(overlay)return
  if(e.key==='/'&&!e.metaKey&&!e.ctrlKey){e.preventDefault();pop()}
  if(current&&!e.repeat){
   if(e.code==='KeyM')player.setMuted(!player.muted)
   if(e.code==='KeyQ')open({kind:'queue'})
   if(e.code==='KeyR')player.setRepeat((player.repeat+1)%3)
   if(e.code==='KeyS')player.setShuffle(!player.shuffle)
  }
  if(current&&['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();const step=e.code==='ArrowRight'?1:-1;if(e.shiftKey)player.move(step);else player.seek(Math.max(0,Math.min(current.duration,(player.audio.current?.currentTime||0)+step*5)))}
  if(e.code==='Space'&&!e.repeat&&document.activeElement?.tagName!=='BUTTON'){
   e.preventDefault()
   if(current)player.toggle()
   else if(context.length)player.start(context[0],context)
  }
 }
 useEffect(()=>{
  const fn=(e:KeyboardEvent)=>keys.current(e)
  document.addEventListener('keydown',fn)
  return ()=>{document.removeEventListener('keydown',fn);if(toast.current)clearTimeout(toast.current)}
 },[])
 const change:Change=async(action,body={})=>{
  const result=await post(action,body)
  if(action==='track'){
   const id=String(body.id||result.id||'')
   rememberSavedLyrics(lyricCache.current,id,String(body.lyrics??''))
   if(id){
    try{rememberLyrics(lyricCache.current,[await read<{id:string,lyrics:string}>('/api/music?song='+encodeURIComponent(id))])}
    catch{}
   }
  }
  if(action==='dropTrack')forgetLyrics(lyricCache.current,String(body.id||''))
  const fresh=paintLyrics(await read<Catalog>(),lyricCache.current)
  if(!fresh.signedIn)fresh.likes=guestLikes()
  setData(fresh)
  if((action==='dropAlbum'&&album?.id===body.id)||(action==='clearDemos'&&album?.demo))go('home')
  return result
 }
 async function favorite(id:string){
  if(pending.current.has(id))return
  pending.current.add(id)
  const active=!likes.includes(id)
  const toggle=(items:string[],on:boolean)=>on?[id,...items.filter(v=>v!==id)]:items.filter(v=>v!==id)
  setData(prev=>{
   const next=toggle(prev.likes,active)
   if(!signedIn)try{localStorage.setItem(guestKey,JSON.stringify(next))}catch{}
   return {...prev,likes:next}
  })
  try{
   if(signedIn)await post('like',{id,active})
   notify(active?'Добавлено в избранное':'Удалено из избранного')
  }catch(e){setData(prev=>({...prev,likes:toggle(prev.likes,!active)}));notify(msg(e))}
  finally{pending.current.delete(id)}
 }
 async function share(a:Album|Track){
  const url=location.origin+'/#'+('audio' in a?'song/':'album/')+a.id
  try{
   if(navigator.share)await navigator.share({title:a.artist+' — '+a.title,url})
   else{await navigator.clipboard.writeText(url);notify('Ссылка скопирована')}
   open(null)
  }catch(e){if((e as Error).name!=='AbortError')window.prompt('Ссылка',url)}
 }
 function find(term:string){setQ(term);if(term&&!searching)go('search');else if(!term&&searching){setPage('home');window.history.replaceState(null,'','/#home')}}
 function albumGrid(items:Album[],home=false){
  return <div className={'albumGrid'+(home?' ribbon':'')}>{items.map(a=>{
   const list=releaseTracks(a)
   const on=player.current?.album===a.id
   return <article className="tile" key={a.id}>
    <button className="tileButton" onClick={()=>go('album/'+a.id)}>
     <div className="tileImg"><img src={art(a)} alt="" loading="lazy" onError={keepArt}/>{on&&player.playing&&<Playing/>}</div>
     <strong>{a.title}</strong>
     <small>{a.artist}</small>
     <small>{a.year}<span>·</span>{numTracks(list.length)}</small>
    </button>
    <Like active={likes.includes(a.id)} click={()=>favorite(a.id)} style="albumHeart"/>
    {!!list.length&&<Icon className="tilePlay" title={(on&&player.playing?'Пауза · ':'Слушать · ')+a.title} onClick={()=>player.toggle(on&&current?current:list[0],list)}><State playing={on&&player.playing} size={20}/></Icon>}
   </article>
  })}</div>
 }
 function trackRows(list:Track[],queue=list){
  return <div className="trackRows">{list.map((t,i)=>{
   const a=lookup(t),on=t.id===current?.id&&player.playing
   return <div className={'trackRow'+(on?' playing':'')} key={t.id}>
    {album&&<span className="index">{i+1}</span>}
    <button className="song flex" onClick={()=>player.toggle(t,queue)} title={(on?'Пауза · ':'Слушать · ')+t.title}>
     <span className="rowArt"><img src={imageFor(t,a)} alt="" loading="lazy" onError={keepArt}/><span>{on?<Playing/>:<State playing={false} size={17}/>}</span></span>
     <span className="info"><strong>{t.title}</strong><small>{t.artist}{t.genre&&<span className="smallGenre"> · {t.genre}</span>}</small></span>
    </button>
    {!album&&a&&<button className="trackAlbum" onClick={()=>go('album/'+a.id)}>{a.title}</button>}
    {t.genre&&<button className="trackGenre" onClick={()=>{go('tracks');setGenre(t.genre)}}>{t.genre}</button>}
    <div className="trackExtras flex">
     {t.video&&<Icon className="rowClip" title={'Клип · '+t.title} onClick={()=>open({kind:'clip',id:t.id})}><Film size={19}/></Icon>}
     {(t.hasLyrics||t.lyrics)&&<Icon title={'Текст · '+t.title} className="rowLyrics" onClick={()=>open({kind:'lyrics',id:t.id})}><Mic2 size={18}/></Icon>}
     <Icon className="rowComments" title={'Комментарии · '+t.title} onClick={()=>open({kind:'comments',id:t.id})}><MessageCircle size={18}/>{t.count>0&&<small>{t.count}</small>}</Icon>
     <Like active={likes.includes(t.id)} click={()=>favorite(t.id)}/>
     <time>{clock(t.duration)}</time>
     <Icon title={'Действия · '+t.title} onClick={()=>open({kind:'options',id:t.id})}><Ellipsis size={21}/></Icon>
    </div>
   </div>
  })}</div>
 }
 function head(label:string,to?:string,action?:React.ReactNode){
  return <div className="sectionHead spread"><h2>{label}</h2>{to?<button className="link all" onClick={()=>go(to)}>{to==='tracks'?'Все треки':'Все альбомы'}<ChevronRight size={17}/></button>:action}</div>
 }
 function playAll(list:Track[]){
  return list.length?<button className="primary compact" onClick={()=>player.start(list[0],list,0)}><State playing={false} size={15}/>Слушать все</button>:null
 }
 const searchBox=<div className={'searchBox'+(focus?' focus':'')}>
  <Search size={20}/><input ref={search} value={q} placeholder="Трек, альбом, исполнитель" aria-label="Поиск музыки" autoComplete="off" onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)} onChange={e=>find(e.target.value)}/>
  {q?<Icon title="Очистить поиск" onClick={()=>{find('');search.current?.focus()}}><X size={17}/></Icon>:<kbd>/</kbd>}
 </div>
 const brand=<button className="brand" onClick={()=>go('home')} aria-label="superstimer · Главная"><img src="/favicon.svg" alt=""/>superstimer</button>
 const selected=album?'albums':page
 const empty=(text:string,subtitle='')=><div className="empty">
  {searching?<Search size={42}/>:liked?<Heart size={42}/>:<Music2 size={42}/>}
  <h2>{text}</h2>{subtitle&&<p>{subtitle}</p>}
  {mine?null:<button className="secondary" onClick={()=>go(liked?(choice==='songs'?'tracks':'albums'):'home')}>{liked?(choice==='songs'?'К трекам':'К альбомам'):'На главную'}</button>}
 </div>
 const libraryActions=studio&&<div className="flex releaseButtons">
  <button className="primary" onClick={()=>open({kind:'track'})}><Upload size={17}/>Добавить трек</button>
  <button className="secondary" onClick={()=>open({kind:'album'})}><Plus size={18}/>Создать альбом</button>
 </div>
 const props={w,data,p:player,go,open,notify,page,rows:trackRows}
 const numAlbums=(x:number)=>x+' '+(x%100>=11&&x%100<=14?'альбомов':x%10===1?'альбом':x%10>=2&&x%10<=4?'альбома':'альбомов')
 return <div className={'workspace'+(current&&!player.blind?' hasPlayer':'')}>
  <Liquid/>
  {w.prefs.motion!==false&&<><Suspense fallback={null}><Stage audio={player.audio} playing={player.playing&&!player.blind} cover={album?.cover||(!player.blind&&current?imageFor(current,lookup(current)):undefined)}/></Suspense><Atmosphere art={album?.cover||(!player.blind&&current?imageFor(current,lookup(current)):undefined)}/></>}

  <aside className="rail">
   {brand}
   <nav className="navigation" aria-label="Фонотека">{navigation.map(([to,label,Symbol])=><button key={to} aria-current={selected===to?'page':undefined} aria-label={label} onClick={()=>go(to)}>
    <Symbol size={22} fill={selected===to&&to==='likes'?'currentColor':'none'}/><span>{label}</span>{to==='mine'&&<span className="onlyPhone">Релизы</span>}
   </button>)}</nav>
   {signedIn&&<div className="railWorld">
    <button className={world&&!page.startsWith('world/playlists')&&page!=='world/history'?'selected':''} onClick={()=>go(routeTo('main'))}><Orbit size={21}/><span>Музыкальный мир</span></button>
    <button className={page.startsWith('world/playlists')?'selected':''} onClick={()=>go(routeTo('playlists'))}><ListMusic size={21}/><span>Плейлисты</span></button>
    <button className={page==='world/history'?'selected':''} onClick={()=>go(routeTo('history'))}><History size={21}/><span>История</span></button>
   </div>}
   <div className="railFoot"><small>© superstimer</small></div>
  </aside>
  <div className="feed">
   <header className="header"><div className="shell top">
    {brand}{searchBox}
    <div className="tools flex">
     {signedIn&&<><Icon title="Музыкальный мир" className="worldIcon" onClick={()=>go(routeTo('main'))}><Orbit size={23}/></Icon>
     <Icon title="Уведомления" className="bellW" onClick={()=>go(routeTo('notifications'))}><Bell size={20}/></Icon></>}
     <Icon className="mobileSearch"  title="Поиск" onClick={()=>go('search')}><Search size={23}/></Icon>
     {signedIn?<button className="profile flex" aria-label={'Профиль · '+(profile?.nickname||data.username)} title={profile?.nickname||data.username} onClick={()=>open({kind:'profile'})}><Avatar url={profile?.avatar} name={profile?.nickname}/><span className="info"><strong>{profile?.nickname||data.username}</strong><small>{roleName(data.role)}</small></span><ChevronDown size={16}/></button>:<button className="login secondary" onClick={()=>open({kind:'auth'})}><UserRound size={18}/>Войти</button>}
    </div>
   </div></header>
   <main className="shell content" key={page}>
    {world&&<World key={page} {...props}/>}
    {isHome&&<>
     {latest&&<section aria-label="Новый трек" className="feature">
      <img className="featureBg" alt="" src={latest.background||lookup(latest)?.background||imageFor(latest,lookup(latest))} onError={keepArt}/>
      <div className="featureWords">
       <div className="eyebrow"><AudioLines size={18}/> Новый трек</div>
       <h1 className={latest.title.length>32?'longTitle':''}><button title={latest.title} onClick={()=>open({kind:'full',id:latest.id})}>{latest.title}</button></h1>
       <p>{latest.artist}{latest.genre&&<span> · {latest.genre}</span>}</p>
       <div className="actions flex">
        <button className="primary playRelease" onClick={()=>player.toggle(latest,tracks)}><State playing={latest===current&&player.playing} size={18}/>{latest===current&&player.playing?'Пауза':'Слушать'}</button>
        <Like style="ring" active={likes.includes(latest.id)} click={()=>favorite(latest.id)}/>
        <Icon className="ring" title="Действия с треком" onClick={()=>open({kind:'options',id:latest.id})}><Ellipsis size={23}/></Icon>
       </div>
      </div>
      <button className={'sleeve'+(latest===current&&player.playing?' spinning':'')} aria-label="Открыть трек" onClick={()=>open({kind:'full',id:latest.id})}>
       <span className="disc"><img alt="" src={imageFor(latest,lookup(latest))} onError={keepArt}/></span>
       <img alt="" className="sleeveArt" src={imageFor(latest,lookup(latest))} fetchPriority="high" onError={keepArt}/>
      </button>
     </section>}
     {latest&&linked.length>0&&<section className="bondSection" aria-label="Связи нового трека">
      {head('Связи нового трека')}
      <div className="bondMap">
       <button className="bondCore" onClick={()=>open({kind:'full',id:latest.id})}>
        <img alt="" src={imageFor(latest,lookup(latest))} onError={keepArt}/>
        <span><small>{[latest.genre,latest.mood].filter(Boolean).join(' · ')||'Новый трек'}</small><strong>{latest.title}</strong></span>
       </button>
       <div className="bondLinks">{linked.map(t=><button key={t.id} onClick={()=>player.start(t,linked,0)}>
        <img alt="" src={imageFor(t,lookup(t))} onError={keepArt}/>
        <span><strong>{t.title}</strong><small>{t.album&&t.album===latest.album?'Тот же альбом':t.genre&&t.genre===latest.genre?t.genre:t.mood&&t.mood===latest.mood?t.mood:t.artist}</small></span>
       </button>)}</div>
       <button className="link all" onClick={()=>go(routeTo('similar',latest.id))}>Все похожие<ChevronRight size={17}/></button>
      </div>
     </section>}
     {signedIn&&<HomeMix {...props} data={{...data,tracks}}/>}
     {otherTracks.length>0&&w.prefs.songs!==false&&<section>{head('Треки','tracks')}{trackRows(otherTracks.slice(0,6),tracks)}</section>}
     {w.prefs.forYou!==false&&recommended.length>0&&<section>{head('Для тебя',undefined,playAll(recommended))}{trackRows(recommended)}</section>}
     {w.prefs.albums!==false&&!!albums.length&&<section>{head('Альбомы','albums')}{albumGrid(albums.slice(0,5),true)}</section>}
     {!tracks.length&&!albums.length&&<div className="empty"><Disc3 size={43}/><h2>Здесь появятся первые релизы</h2>{libraryActions}</div>}
    </>}
    {album&&<>
     <div className="breadcrumb spread">
      <button className="link" onClick={()=>go(prevPage.current)}><ChevronLeft size={18}/>{titles[prevPage.current]||'Главная'}</button>
      {(admin||album.mine)&&<button className="link" onClick={()=>open({kind:'album',id:album.id})}><Pencil size={16}/>Изменить альбом</button>}
     </div>
     <section className="albumHead">
      <img src={album.background||art(album)} className="featureBg" alt="" onError={keepArt}/>
      <img src={art(album)} style={progress>0?{boxShadow:'0 0 '+(12+progress*40)+'px #1677ffa6',outline:'2px solid #55c8ff90',filter:'saturate('+(1+.32*progress)+')'}:undefined} className="recordCover"  alt="" onError={keepArt}/>
      <div className="recordInfo">
       <div className="eyebrow">Альбом{progress>0?' · Прослушано '+Math.round(progress*100)+'%':''}</div>
       <h1>{album.title}</h1>
       <b>{album.artist}</b>
       <p>{album.year} · {numTracks(context.length)}{!!context.length&&' · '+clock(context.reduce((n,t)=>n+t.duration,0))}</p>
      </div>
      <div className="actions flex">
       <button className="primary playRelease" disabled={!context.length} onClick={()=>player.toggle(inAlbum&&current?current:context[0],context)}>
        <State playing={inAlbum&&player.playing} size={18}/>{inAlbum&&player.playing?'Пауза':'Слушать'}
       </button>
       <Like style="ring" active={likes.includes(album.id)} click={()=>favorite(album.id)}/>
       <Icon className="ring" title="Ещё об альбоме" onClick={()=>open({kind:'more',id:album.id})}><Ellipsis size={23}/></Icon>
      </div>
     </section>
     {album.description&&<p className="albumNote">{album.description}</p>}
     <button className="link blue albumLog" onClick={()=>go(routeTo('album',album.id))}><History size={17}/>История альбома и реакции</button>
     <section>{head('Треки',undefined,album.mine&&<button className="link blue" onClick={()=>open({kind:'track',album:album.id})}><Plus size={17}/>Добавить трек</button>)}
      {context.length?trackRows(context):<p className="muted">В альбоме пока нет треков</p>}
     </section>
    </>}
    {missingAlbum&&empty('Альбом не найден','Возможно, релиз скрыт или ссылка устарела')}
    {!world&&!isHome&&!album&&!missingAlbum&&<>
     {searching&&<div className="mobileField"><Search size={20}/><input placeholder="Трек, альбом, исполнитель" aria-label="Поиск по каталогу" autoFocus value={q} onChange={e=>setQ(e.target.value)}/><Icon title="Закрыть поиск" onClick={()=>go('home')}><X size={18}/></Icon></div>}
     {liked&&signedIn&&<button className="link blue phoneLists" onClick={()=>go(routeTo('playlists'))}><ListMusic size={19}/>Плейлисты</button>}
     <div className={'pageHead spread'+(liked?' heartHead':'')}>
      {liked&&<div className="collectionMark"><Heart size={46} fill="currentColor"/></div>}
      <div><h1>{searching&&q?'Результаты поиска':titles[page]}</h1>{liked&&<small>{numTracks(listT.length)} · {numAlbums(listA.length)}</small>}</div>
      {(page==='albums'||page==='tracks')&&<div className="select simple"><select value={sort} aria-label="Сортировка" onChange={e=>setSort(e.target.value as typeof sort)}><option value="new">Сначала новые</option><option value="old">Сначала старые</option><option value="name">По названию</option></select><ChevronDown size={16}/></div>}
      {mine&&studio&&<button className="link blue" onClick={()=>open({kind:'studio'})}><AudioLines size={18}/>Студия</button>}
     </div>
     {page==='albums'&&<>
      {studio&&<button className="secondary createRecord" onClick={()=>open({kind:'album'})}><Plus size={19}/>Создать альбом</button>}
      {listA.length?albumGrid(listA):empty(studio?'Создай первый альбом':'Пока нет альбомов')}
     </>}
     {page==='tracks'&&<>
      <div className="spread trackControls">
       <div className="genreList">{genres.length>0&&['',...genres].map(g=><button aria-pressed={genre===g} key={g} onClick={()=>setGenre(g)}>{g||'Все жанры'}</button>)}</div>
       {playAll(listT)}
      </div>
      {listT.length?trackRows(listT):empty('Пока нет треков')}
     </>}
     {liked&&<>
      {!signedIn&&<button className="link" onClick={()=>open({kind:'auth'})}><UserRound size={17}/>Избранное на этом устройстве. Войти</button>}
      <div className="spread likeTabs"><div className="segments"><button aria-pressed={choice==='songs'} onClick={()=>choose('songs')}>Треки</button><button aria-pressed={choice==='albums'} onClick={()=>choose('albums')}>Альбомы</button></div>{choice==='songs'&&playAll(listT)}</div>
      {choice==='songs'?listT.length?trackRows(listT):empty('У тебя пока нет избранных треков','Нажми на сердечко рядом с треком'):listA.length?albumGrid(listA):empty('У тебя пока нет избранных альбомов','Нажми на сердечко на обложке альбома')}
     </>}

     {mine&&(studio?libraryActions:<div className="empty">
       <LockKeyhole size={36}/><h2>Студия исполнителя</h2><p>Для публикации своей музыки нужно слово исполнителя</p>
       <button className="primary" onClick={()=>open({kind:signedIn?'access':'auth'})}>{signedIn?'Ввести слово':'Войти'}</button>
     </div>)}
     {(searching||mine&&studio)&&<>
      {searching&&!!filter&&<div className="searchIndex">{[[listT.length,'Треки','hits'],[artists.length,'Исполнители','artists'],[listA.length,'Альбомы','records']].map(([n,label,key])=>!!n&&<button key={key} onClick={()=>document.getElementById(String(key))?.scrollIntoView({block:'start'})}>{label} · {n}</button>)}</div>}
      {!!artists.length&&<section id="artists">{head('Исполнители')}<div className="artistsFound">{artists.map(({name,person})=><button key={name} onClick={()=>go(person?routeTo('profile',person.login):routeTo('artist',name))}><Avatar name={name} url={person?.avatar}/><strong>{name}</strong></button>)}</div></section>}
      {listT.length>0&&<section id="hits">{head('Треки',undefined,playAll(listT))}{trackRows(listT)}</section>}
      {listA.length>0&&<section id="records">{head('Альбомы')}{albumGrid(listA)}</section>}
      {!artists.length&&!listT.length&&!listA.length&&empty(searching?'Ничего не найдено':'Здесь будут твои релизы',searching?'Попробуй другое название':'Можно начать с сингла или целого альбома')}
     </>}
    </>}
   </main>
  </div>
  <PlayerBar data={data} p={player} open={open} favorite={favorite}/>
  {target&&<Modal title={target.title} close={()=>open(null)}>
   <div className="menu stack">
    <button onClick={()=>share(target)}><Share2/>Поделиться альбомом</button>
    {target.mine&&<button onClick={()=>open({kind:'track',album:target.id})}><Plus/>Добавить трек</button>}
    {(admin||target.mine)&&<button onClick={()=>open({kind:'album',id:target.id})}><Pencil/>Изменить альбом</button>}
   </div>
  </Modal>}
  {options&&<Modal title={options.title} close={()=>open(null)}>
   <div className="menu stack">
    {signedIn&&<button onClick={()=>go(routeTo('dna',options.id))}><AudioLines/>О треке</button>}
    {signedIn&&<button onClick={()=>go(routeTo('playlists',options.id))}><ListMusic/>В плейлист</button>}
    {options!==current&&<>
     <button onClick={()=>{player.enqueue(options,true);open(null)}}><ListPlus/>{current?'Слушать следующим':'Начать очередь'}</button>
     {current&&<button onClick={()=>{player.enqueue(options);open(null)}}><ListEnd/>В конец очереди</button>}
    </>}
    {lookup(options)&&<button onClick={()=>go('album/'+options.album)}><Disc3/>К альбому</button>}
    <button onClick={()=>open({kind:'lyrics',id:options.id})}><Mic2/>Текст</button>
    <button onClick={()=>open({kind:'comments',id:options.id})}><MessageCircle/>Комментарии{options.count?' · '+options.count:''}</button>
    {options.video&&<button onClick={()=>open({kind:'clip',id:options.id})}><Film/>Смотреть клип</button>}
    <button onClick={()=>share(options)}><Share2/>Поделиться треком</button>
    <button onClick={()=>open({kind:'film',id:options.id})}><Clapperboard/>Видео с текстом</button>
    {(admin||options.mine)&&<>
     <button onClick={()=>open({kind:'track',id:options.id})}><Pencil/>Изменить трек</button>
    </>}
   </div>
  </Modal>}
  {layer?.kind==='invitation'&&<InvitationGate key={layer.id} name={layer.id||''} username={data.username} close={()=>{history.replaceState(null,'','/#'+page);open(null)}}/>}
  {layer&&layer.kind!=='invitation'&&(['queue','comments','lyrics','film','full'].includes(layer.kind)?
   <Listening key={layer.kind+layer.id} layer={layer} data={data} p={player} open={open} change={change} favorite={favorite} context={context}/>:
   <Tools key={layer.kind+layer.id} data={data} layer={layer} change={change} open={open} notify={notify} pause={player.pause}/>)}
  {!!notice&&<div className="toast" role="status">{notice}</div>}
 </div>
}
