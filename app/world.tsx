'use client'
import React,{useEffect,useRef,useState} from 'react'
import {Activity,Atom,AudioLines,Award,Bell,CalendarDays,ChartNoAxesCombined,Check,ChevronRight,Clock3,Dice5,Disc3,Gamepad2,Headphones,Heart,History,LockKeyhole,MessagesSquare,Music2,Orbit,Palette,Play,Plus,Radio,Settings2,Sparkles,Swords,Timer,UsersRound,X} from 'lucide-react'
import {type Album,type Track,type Catalog,imageFor,roleName,clock,moods,accessNames} from '@/lib/music'
import {type Bag,type Open,type Notify,read,msg,upload,worldPost,stampDate,Avatar,Icon} from './ui'
import type {Player} from './player'
import {Waveform} from './waveform'
import {Playlists,type Playlist} from './playlists'
import {ListMusic} from 'lucide-react'
import {Rooms,Blind,Battles,Capsules} from './social'
const hub=[
 ['playlists','Плейлисты',ListMusic],['mood','Карта настроений',Orbit],['rooms','Комнаты',Radio],['blind','Угадай трек',Headphones],['duels','Дуэли',Swords],['capsules','Капсулы',Timer],['secret','Тайные релизы',LockKeyhole],['artists','Участники',UsersRound],['timeline','История',CalendarDays],['history','История',History],['stats','Статистика',ChartNoAxesCombined],['awards','Достижения',Award],['notifications','Уведомления',Bell],['settings','Вид главной',Settings2]
] as const
const titles:Record<string,string>={...Object.fromEntries(hub.map(([k,n])=>[k,n])),artist:'Исполнитель',dna:'О треке',similar:'Похожие композиции',reactions:'Реакции',album:'История альбома',profile:'Профиль',main:'Музыкальный мир'}
export type Snapshot={playlists?:Playlist[],active?:string[],feed:Bag[],people:Bag[],stats:Record<string,Bag>,board:Bag[],challenges:Bag[],locked:string[],now:number}
export const sections={fresh:'Новый трек',resume:'Продолжить слушать',today:'Открытие дня',songs:'Свежие треки',top:'Популярное за неделю',find:'Ещё не слушал',forYou:'Для тебя',albums:'Последние альбомы',archive:'Из архива'}
const cats=['Релизы','Изменения','Приглашения','Реакции','Дуэли','Капсулы','Достижения']
export function useWorld(data:Catalog,notify:Notify,refresh:()=>Promise<void>){
 const [snap,set]=useState<Snapshot>({feed:[],people:[],stats:{},board:[],challenges:[],locked:[],now:Date.now()})
 const [error,fail]=useState(''),[busy,wait]=useState(false),[loaded,ready]=useState(false),[note,say]=useState('')
 const [prefs,update]=useState<Bag>({}),[resume,save]=useState<Bag>({})
 const key='stm.world.'+data.username
 const client=useRef(0)
 const load=async()=>{
  if(!data.signedIn)return
  const serial=++client.current
  try{
   const next=await read<Snapshot>('/api/world')
   if(serial===client.current){
    set(next);ready(true);fail('')
    const active=new Set(data.tracks.filter(t=>t.audio&&!t.locked).map(t=>t.id))
    if(next.active&&(next.active.length!==active.size||next.active.some(id=>!active.has(id))))await refresh()
   }
  }catch(e){if(serial===client.current)fail(msg(e))}
 }
 const reset=()=>{try{save(JSON.parse(localStorage.getItem('stm.resume.'+data.username)||'{}'))}catch{}}
 function pref(name:string,value:unknown){
  const next={...prefs,[name]:value};update(next)
  try{localStorage.setItem(key,JSON.stringify(next))}catch{notify('Настройка сохранена до перезагрузки')}
 }
 useEffect(()=>{
  try{update(JSON.parse(localStorage.getItem(key)||'{}'))}catch{}
  reset()
  const changed=()=>{void load();reset()}
  window.addEventListener('stm-activity',changed)
  const timer=setInterval(()=>{if(!document.hidden){changed() }},45000)
  return ()=>{clearInterval(timer);window.removeEventListener('stm-activity',changed)}
 },[data.tracks])
 useEffect(()=>{void load()},[data.tracks,data.likes])
 useEffect(()=>{document.documentElement.dataset.motion=prefs.motion===false?'off':'on'},[prefs.motion])
 async function send(op:string,body:Bag={},message=''){
  if(busy)return
  wait(true);fail('');say('')
  try{
   const result=await worldPost(op,body)
   if(op==='adopt')await refresh()
   if(op==='unlock'){await refresh();notify('Тайный трек открыт')}
   if(op==='clear'){try{localStorage.removeItem('stm.resume.'+data.username);localStorage.removeItem('stm.recent.'+data.username)}catch{}window.dispatchEvent(new Event('stm-clear-recent'));save({})}
   await load()
   if(message)say(message)
   return result
  }catch(e){fail(msg(e))}
  finally{wait(false)}
 }
 return {...snap,error,loaded,busy,send,load,prefs,pref,resume,reset,note,say,fail}
}
export type WorldProps={w:ReturnType<typeof useWorld>,data:Catalog,p:Player,go:(page:string)=>void,open:Open,notify:Notify,page:string,rows:(list:Track[])=>React.ReactNode}
export const routeTo=(part:string,id='')=>'world/'+part+(id?'/'+encodeURIComponent(id):'')
export const countWeek=(s?:Bag)=>Object.entries(s?.daily||{}).reduce<number>((n,[d,v])=>n+(Date.parse(d)>Date.now()-7*86400000?Number(v):0),0)
export function HomeMix({w,data,p,go,rows}:WorldProps){
 const {tracks}=data
 const played=new Set([...w.feed.filter(r=>r.kind==='play').map(r=>r.ref),...p.recent])
 const discovery=tracks.filter(t=>!played.has(t.id)&&t!==tracks[0])
 const top=tracks.filter(t=>countWeek(w.stats[t.id])>0).sort((a,b)=>countWeek(w.stats[b.id])-countWeek(w.stats[a.id]))
 const resume=tracks.find(t=>t.id===w.resume.id)
 const pool=tracks.filter(t=>(t!==tracks[0]||w.prefs.fresh===false)&&(t!==resume||w.prefs.resume===false))
 const daily=pool[Math.floor(((Math.floor(w.now/86400000)*.61803398875)%1)*pool.length)]
 const random=()=>{const pool=tracks.filter(t=>t!==p.current);const first=pool[Math.floor(Math.random()*pool.length)]||tracks[0];if(first)p.start(first,[first,...tracks.filter(t=>t!==first)],0)}
 const blocks:[string,Track|undefined,string][]=[
  ['resume',resume,w.resume.time?clock(w.resume.time):''],
  ['today',daily,''],
  ['find',discovery.filter(t=>t!==daily&&t!==resume)[0],''],
  ['archive',tracks.findLast(t=>t.created<w.now-30*86400000),'']
 ]
 const unique=new Set<string>()
 return <>
 <div className="mixTools"><button onClick={random} disabled={!tracks.length}><Dice5/>Случайный трек</button><button onClick={()=>go(routeTo('mood'))}><Orbit/>Настроения</button></div>
 {!w.loaded&&!w.error&&<div className="skeleton loadingBlock" role="status" aria-label="Загружаем подборки"/>}<div className="mixGrid">{blocks.map(([key,t,info])=>{
  if(!w.loaded||!t||key!=='resume'&&w.prefs.fresh!==false&&t===tracks[0]||w.prefs[key]===false||unique.has(t.id))return null
  unique.add(t.id)
  return <button key={key} className="mixItem" onClick={()=>p.start(t,tracks,key==='resume'?w.resume.time:0)}><img alt="" src={imageFor(t,data.albums.find(a=>a.id===t.album))}/><span className="info"><small>{sections[key as keyof typeof sections]} {info}</small><strong>{t.title}</strong></span><Play size={17}/></button>
 })}</div>
 {w.prefs.top!==false&&top.length>0&&tracks.length>1&&<section><div className="sectionHead spread"><h2>Популярное за неделю</h2></div>{rows(top.slice(0,5))}</section>}
 </>
}
function badges(tracks:Track[],albums:Album[],plays:Bag[],feed:Bag[]){
 const days=[...new Set(plays.map(r=>Math.floor((r.at+10800000)/86400000)))]
 let streak=days.length?1:0
 while(streak<days.length&&days[streak-1]-days[streak]===1)streak++
 return [
  ['Первый релиз','Выпустить трек',tracks.length>0],['Альбом собран','Опубликовать альбом',albums.length>0],
  ['Коллаборация','Выпустить совместный трек',tracks.some(t=>t.artist.includes(','))],
  ['Исследователь','Послушать 10 разных треков',new Set(plays.map(r=>r.ref)).size>=10],
  ['На повторе','Набрать 50 прослушиваний',plays.length>=50],
  ['В ритме','Слушать три дня подряд',streak>=3],
  ...['Архивариус','Первопроходец'].map((n,i)=>[n,i?'Попробовать новую механику':'Открыть хронику',feed.some(r=>r.kind==='milestone'&&r.text===n)] as const)
 ] as const
}
export function World(props:WorldProps){
 const {w,data,p,go,open,notify,page,rows}=props
 const {feed,stats,people,prefs,send,pref}=w
 const [,tab='main',arg='']=page.split('/')
 let id=''
 try{id=decodeURIComponent(arg)}catch{}
 const [mood,choose]=useState(''),[category,filter]=useState('Все'),[date,from]=useState(''),[end,to]=useState('')
 const [answer,setAnswer]=useState(''),[secret,select]=useState(id||w.locked[0]||'')
 const [memory,remember]=useState(''),[login,invite]=useState('')
 const [map,expand]=useState(false)
 const tracks=data.tracks.filter(t=>t.audio&&(!t.locked||['dna','reactions','similar','history','secret'].includes(tab)))
 const albums=data.albums.filter(a=>!a.singles)
 const track=tracks.find(t=>t.id===id),album=albums.find(a=>a.id===(track?.album||id))
 const own=tracks.filter(t=>t.mine&&!t.locked)
 const plays=feed.filter(r=>r.kind==='play')
 const awards=badges(own,albums.filter(a=>a.mine),plays,feed)
 const related=tracks.filter(t=>track&&t!==track&&(t.album===track.album&&!!album||track.genre&&t.genre===track.genre||track.mood&&t.mood===track.mood||track.artist.split(',').some(a=>t.artist.split(',').map(x=>x.trim()).includes(a.trim()))))
 const link=(section:string,key='')=>go(routeTo(section,key))
 const selected=people.find(u=>u.login===(id||data.username))
 const artistSongs=selected?tracks.filter(t=>!t.locked&&(t.artist.toLowerCase().split(',').some(n=>[selected.login,selected.name.toLowerCase()].includes(n.trim()))||selected.self&&t.mine)):[]
 const byPopularity=(a:Track,b:Track)=>(stats[b.id]?.play||0)-(stats[a.id]?.play||0)
 const tracksList=(list:Track[])=>list.length?rows(list):<p className="hintW">Здесь пока нет треков</p>
 const myMemory=feed.find(r=>r.kind==='memory'&&r.ref===id)
 useEffect(()=>{
  remember(myMemory?.text||'')
 },[myMemory?.text])
 useEffect(()=>{
  w.say('');void w.load()
  if(tab==='dna'&&id)void worldPost('view',{ref:id}).then(w.load).catch(()=>{})
  const title=tab==='timeline'?'Архивариус':['blind','rooms','duels','mood','capsules'].includes(tab)?'Первопроходец':''
  if(title)void worldPost('milestone',{text:title}).then(w.load).catch(()=>{})
  if(tab==='notifications')pref('read',Date.now())
 },[page])
 function reactions(key:string){
  const reaction=feed.find(r=>r.kind==='react'&&r.ref===key&&r.own)
  return <div className="reactionRow">{['🔥','💙','🎧','👏','🌀'].map(text=><button key={text} aria-pressed={reaction?.text===text} onClick={()=>send('react',{ref:key,text,remove:reaction?.text===text})}>{text} <small>{stats[key]?.reactions?.[text]||0}</small></button>)}</div>
 }
 function names(t:Track){
  return t.artist.split(',').map((raw,i)=>{
   const n=raw.trim(),person=people.find(u=>u.name.toLowerCase()===n.toLowerCase()||u.login===n.toLowerCase())
   return <button key={i} onClick={()=>{if(person)link('profile',person.login);else link('artist',n)}}>{n}</button>
  })
 }
 function details(t:Track){
  const posted=!!people.find(u=>u.self)?.reposts?.includes(t.id)
  const s=stats[t.id]||{},a=albums.find(a=>a.id===t.album)
  return <><div className="passport">
   <img alt="" src={imageFor(t,a)}/><div><small>{t.demo?'Демо':stampDate('until' in t&&t.until||t.created)}</small><h2>{t.title}</h2><div className="connections">{names(t)}</div>
   <p>{[a?.title||'Сингл',t.genre||'Жанр не указан',t.mood||'Неизвестное настроение',clock(t.duration)].join(' · ')}</p>
   <div className="rowW"><button className="primary" onClick={()=>p.toggle(t,p.current===t?undefined:[t])}>{p.current===t&&p.playing?'Пауза':'Слушать'}</button><button className="secondary" onClick={()=>{if(p.current===t)open({kind:'queue'});else p.enqueue(t)}}>{p.current===t?'Очередь':'В очередь'}</button></div></div>
  </div>
  <Waveform key={t.audio} t={t} p={p}/>
  <div className="rowW">
   <button className="secondary" onClick={()=>link('playlists',t.id)}><ListMusic size={18}/>В плейлист</button>
   <button className="secondary" onClick={()=>open({kind:'comments',id:t.id})}>Комментарии · {t.count||0}</button>
   {!t.locked&&<button className="secondary" disabled={w.busy} onClick={()=>send('repost',{ref:t.id,remove:posted},posted?'Репост убран':'Трек добавлен в профиль. Видимость зависит от настроек профиля')}>{posted?'Убрать репост':'Репост в профиль'}</button>}
   <button className="link" onClick={()=>open({kind:'options',id:t.id})}>Все действия</button>
  </div>
  {t.description&&<p>{t.description}</p>}
  <div className="metrics"><b>{s.play||0}<small>Прослушивания</small></b><b>{s.likes||0}<small>В избранном</small></b><b>{countWeek(s)}<small>За неделю</small></b></div>
  {reactions(id)}
  <div className="rowW"><button className="secondary" onClick={()=>expand(!map)}><Atom size={18}/>{map?'Свернуть карту':'Показать ДНК'}</button>
  {a&&<button className="link" onClick={()=>go('album/'+a.id)}>{a.title}</button>}</div>
  {map&&<div className="dnaMap"><div className="connections">{names(t)}</div><i/><b>{t.title}</b><i/><div className="connections">{a&&<button onClick={()=>link('album',a.id)}>{a.title}</button>}{(mood?tracks.filter(v=>v.artist.includes(mood)&&v.id!==id):related).map(v=><button key={v.id} onClick={()=>link('dna',v.id)}>{v.title}</button>)}</div></div>}
  <h3>Похожие композиции</h3>{tracksList(related)}
  <details><summary>Моё воспоминание</summary><div className="worldFields"><textarea placeholder="С чем связан этот трек?" maxLength={600} value={memory} onChange={e=>remember(e.target.value)}/><button className="secondary" onClick={()=>send('memory',{ref:id,text:memory,remove:!memory.trim()},'Сохранено')}>Сохранить для себя</button></div></details>
  {t.mine&&<details><summary>Пригласить к совместному релизу</summary><div className="worldFields"><p>Приглашение появится в уведомлениях. Права на редактирование остаются у тебя.</p><input placeholder="Логин исполнителя" value={login} onChange={e=>invite(e.target.value)}/><button className="primary" onClick={()=>send('invite',{ref:id,login},'Приглашение создано')}>Пригласить</button></div></details>}
  <h3>История версий</h3>{history(id)}</>
 }
 function history(ref:string){
  const entries=feed.filter(r=>r.ref===ref&&['version','added','removed'].includes(r.kind))
  return entries.length?entries.map(e=><article className="eventW" key={e.id}>
   {e.cover&&<img src={e.cover} alt="Предыдущая обложка"/>}
   <div><small>{stampDate(e.at)} · {e.kind==='added'?'Добавлено':e.kind==='removed'?'Удалено':e.changed?'Прежняя обложка':'Предыдущая версия'}</small>
   <h3>{e.title||tracks.find(t=>t.id===e.track)?.title}</h3>
   <p>{[e.artist,e.year,e.genre,e.mood].filter(Boolean).join(' · ')}</p>{e.description&&<p>{e.description}</p>}</div>
  </article>):<p className="hintW">Изменений пока нет</p>
 }
 function statsPage(){
  const all=[...new Set(plays.map(x=>x.ref))]
  const week=new Set(plays.filter(r=>r.at>w.now-7*86400000).map(r=>new Date(r.at).toDateString()))
  return <><div className="metrics"><b>{plays.length}<small>Прослушиваний</small></b><b>{all.length}<small>Разных треков</small></b><b>{week.size} / 7<small>Дней с музыкой</small></b></div>
  <h3>Вкусы класса</h3><div className="chartW">{Object.entries(tracks.filter(t=>!t.locked).reduce<Record<string,number>>((acc,t)=>{const key=t.genre||'Без жанра';acc[key]=(acc[key]||0)+(stats[t.id]?.play||0);return acc},{})).sort((a,b)=>b[1]-a[1]).map(([genre,count])=><div key={genre}><span>{genre}</span><b>{count}</b></div>)}</div>
  {data.studio&&<><h3>Аналитика моих релизов</h3>{!own.length&&<p>Пока нет опубликованных треков</p>}{own.map(t=>{
   const s=stats[t.id]||{},max=Math.max(1,...Object.values(s.daily||{}) as number[])
   return <article className="panelW" key={t.id}><button className="link blue" onClick={()=>link('dna',t.id)}>{t.title}</button>
    <p>{s.play||0} прослушиваний · {s.view||0} просмотров ДНК · {s.likes||0} в избранном · {feed.filter(r=>r.ref===t.id&&r.kind==='react').length} реакций</p>
    <div className="trend">{Array.from({length:14},(_,i)=>{const d=new Date(w.now-(13-i)*86400000).toISOString().slice(0,10),n=s.daily?.[d]||0;return <span key={i} title={d+' · '+n} style={{height:Math.max(3,100*n/max)+'%'}}/>})}</div><small>За 14 дней · по дням UTC</small>
   </article>})}</>}
  <h3>Гимн класса</h3><p>Один голос на участника. Выбор можно менять.</p>{tracks.filter(t=>!t.locked).sort((a,b)=>stats[b.id]?.anthem-stats[a.id]?.anthem).map(t=><button className="lineW" key={t.id} onClick={()=>send('anthem',{ref:t.id},'Голос учтён')}><strong>{t.title}</strong>{feed.some(v=>v.kind==='anthem'&&v.ref===t.id)&&<Check/>}<span>{stats[t.id]?.anthem||0}</span></button>)}
  </>
 }
 function profile(u:Bag){
  const roles=artistSongs.filter(t=>t.artist.includes(','))
  const disc=albums.filter(a=>artistSongs.some(t=>t.album===a.id))
  const settings=u.settings||{}
  return <><div className="accountBanner" style={{backgroundImage:'linear-gradient(0deg,#050812eb,transparent),url("'+(u.background||'/art/night.webp')+'")'}}><Avatar url={u.avatar} name={u.name}/><div><h2>{u.name}</h2><small>{roleName(u.role)} · @{u.login}</small></div></div>
  {u.self&&<details><summary>Описание и видимость</summary>
   <form className="worldFields" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);send('bio',{about:f.get('about'),bio:f.get('bio'),show:f.has('show'),stats:f.has('stats'),favorites:f.has('favorites')},'Профиль сохранён')}}>
    <label>О себе<textarea maxLength={350} name="about" defaultValue={u.about}/></label>
    <label>Музыкальная биография<textarea maxLength={1500} name="bio" defaultValue={u.bio}/></label>
    {['show','stats','favorites'].map((n,i)=><label key={n} className="check"><input type="checkbox" name={n} defaultChecked={settings[n]}/>{['Показывать профиль классу','Показывать статистику релизов','Показывать любимые треки'][i]}</label>)}
    <button className="primary">Сохранить</button></form></details>}
  {!u.self&&!u.show?<><p>Профиль закрыт</p>{!!artistSongs.length&&<><h3>Опубликованные треки</h3>{rows(artistSongs)}</>}</>:<>
   {u.about&&<p>{u.about}</p>}{u.bio&&<p>{u.bio}</p>}
   {(u.stats||u.self)&&<p>{artistSongs.length} треков · {artistSongs.reduce((s,t)=>s+(stats[t.id]?.play||0),0)} прослушиваний</p>}
   <div className="connections">{artistSongs.length>0&&<span>Первый релиз</span>}{disc.length>0&&<span>Альбом собран</span>}{roles.length>0&&<span>Коллаборация</span>}</div>
   <h3>Популярные треки</h3>{tracksList(artistSongs.slice().sort(byPopularity).slice(0,5))}
   {roles.length>0&&<><h3>Совместные работы</h3>{rows(roles)}</>}
   {!!u.reposts?.length&&<><h3>Репосты</h3>{tracksList(u.reposts.map((key:string)=>tracks.find(t=>t.id===key)).filter(Boolean))}</>}
   {u.liked.length>0&&<><h3>Избранное</h3>{tracksList(tracks.filter(t=>u.liked.includes(t.id)))}</>}
   <h3>История публикаций</h3>{[...artistSongs,...disc].sort((a,b)=>b.created-a.created).map(t=><button className="lineW" key={t.id} onClick={()=>'audio' in t?link('dna',t.id):go('album/'+t.id)}><b>{t.title}</b><small>{stampDate('until' in t&&t.until||t.created)}</small></button>)}
  </>}</>
 }

 function timeline(alerts:boolean){
  type Notice={when:number,label:string,type:string,target:string,group:string,invite?:Bag}
  const notices:Notice[]=[]
  for(const t of [...albums,...tracks.filter(t=>!t.locked)]){
   const type='audio'in t?t.artist.includes(',')?'Коллаборация':'Трек':'Альбом'
   notices.push({when:'audio'in t&&t.until||t.created,label:t.title,type,group:cats[0],target:'audio'in t?routeTo('dna',t.id):'album/'+t.id})
  }
  for(const e of feed){
   const item=[...tracks,...albums].find(t=>t.id===e.ref)
   const target=item&&'audio'in item?routeTo('dna',e.ref):routeTo('album',e.ref)
   if(e.kind==='version'&&item)notices.push({when:e.at,label:item.title,type:e.changed?'Обложка':'Обновление',target,group:cats[1]})
   if(e.kind==='milestone')notices.push({when:e.at,label:e.text,type:'Достижение',target:routeTo('awards'),group:cats[6]})
   if(e.kind==='duel'&&e.until<=w.now)notices.push({when:e.until,label:e.text||'Голосование завершено',type:'Дуэль',target:routeTo('duels'),group:cats[4]})
   if(e.kind==='invite'&&alerts)notices.push({when:e.at,label:e.person+' · '+(item?.title||'Совместный проект')+' · '+e.status,type:'Приглашение',target:item?target:routeTo('artists'),invite:e,group:cats[2]})
   if(e.kind==='capsule'&&e.text)notices.push({when:e.until,label:'Можно открыть капсулу',type:'Капсула',target:routeTo('capsules'),group:cats[5]})
   if(e.kind==='art'&&item?.mine&&alerts)notices.push({when:e.at,label:e.person+' · '+item.title,type:'Предложена обложка',target,group:cats[1]})
   if(e.kind==='react'&&item?.mine&&!e.own&&alerts)notices.push({when:e.at,label:e.text+' '+item.title,type:'Реакция',target,group:cats[3]})
  }
  const visible=notices.filter(e=>alerts?prefs[e.group]!==false:(category==='Все'||category===e.type)&&(!date||e.when>=new Date(date+'T00:00').getTime())&&(!end||e.when<=new Date(end+'T23:59:59.999').getTime())).sort((a,b)=>b.when-a.when)
  return <>
   {alerts?<details><summary>Категории уведомлений</summary>{cats.map(c=><label key={c} className="check"><input type="checkbox" checked={prefs[c]!==false} onChange={e=>pref(c,e.target.checked)}/>{c}</label>)}</details>:<div className="worldFields"><select aria-label="Категория" value={category} onChange={e=>filter(e.target.value)}>{Array.from(new Set(['Все',...notices.map(e=>e.type)])).map(t=><option key={t}>{t}</option>)}</select><div className="split"><label>С<input type="date" value={date} onChange={e=>from(e.target.value)}/></label><label>По<input type="date" value={end} onChange={e=>to(e.target.value)}/></label></div></div>}
   {!visible.length&&<p>Пока нет событий</p>}
   <div className="timelineW">{visible.map((e,i)=><div key={i}>
    <button onClick={()=>go(e.target)}><small>{stampDate(e.when)} · {e.type}</small><strong>{e.label}</strong></button>
    {e.invite&&!e.invite.own&&e.invite.status==='Ожидает ответа'&&<div className="rowW">{[true,false].map(accept=><button key={String(accept)} onClick={()=>send('respond',{ref:e.invite?.id,accept})}>{accept?'Принять':'Отклонить'}</button>)}</div>}
   </div>)}</div>
  </>
 }
 const ownPlays=Array.from(new Set(plays.map(r=>r.ref))).map(id=>tracks.find(t=>t.id===id)).filter((t):t is Track=>!!t)
 const secretTracks=tracks.filter(t=>t.locked)
 const challenges=[...w.challenges,...w.locked.map((id,i)=>({id,question:'Код релиза · '+(i+1)}))]
 const key=challenges.some(c=>c.id===secret)&&secret||challenges[0]?.id
 if(!data.signedIn)return <div className="empty"><Orbit size={42}/><h2>Музыкальный мир доступен после входа</h2><p>Войди, чтобы открыть плейлисты, комнаты и историю прослушиваний</p><button className="primary" onClick={()=>open({kind:'auth'})}>Войти</button></div>
 return <div className="world">
  <div className="worldTop">{tab!=='main'&&<button className="link" onClick={()=>link('main')}><Orbit size={18}/>Музыкальный мир</button>}
  <h1>{titles[tab]||titles.main}</h1></div>
  {w.error&&<div className="error spread" role="alert">{w.error}<button onClick={()=>w.load()}>Обновить</button></div>}
  {w.note&&<p role="status" className="success">{w.note}</p>}
  {w.busy&&<p className="progressW" role="status">Сохраняю…</p>}
  {!w.loaded&&!w.error&&<div className="loadingBlock skeleton" role="status" aria-label="Загружаем фонотеку"/>}
  {tab==='main'&&<>
   <div className="worldSplash"><Sparkles size={26}/><button onClick={()=>link('mood')}>Найди своё настроение</button><button className="secondary" onClick={()=>link('blind')}><Headphones size={17}/>Угадай трек</button></div>
   <div className="hub">{hub.filter(([v])=>!['mood','blind','timeline','notifications','settings'].includes(v)).map(([v,n,I])=><button key={v} className={v==='history'||v==='playlists'?'mobileHistory':''} onClick={()=>link(v)}><I/>{n}<ChevronRight size={17}/></button>)}</div>
  </>}
  {tab==='settings'&&<><label className="check"><input type="checkbox" checked={prefs.motion!==false} onChange={e=>{pref('motion',e.target.checked);document.documentElement.dataset.motion=e.target.checked?'on':'off'}}/>Декоративные анимации</label>
   <h3>Разделы на главной</h3>{Object.entries(sections).map(([v,n])=><label key={v} className="check"><input type="checkbox" checked={prefs[v]!==false} onChange={e=>pref(v,e.target.checked)}/>{n}</label>)}<button className="secondary" onClick={()=>go('home')}>На главную</button></>}
  {w.loaded&&<>
   {tab==='playlists'&&<Playlists {...props} addId={id}/>}
   {tab==='artist'&&<><h2>{id}</h2>{tracksList(tracks.filter(t=>t.artist.split(',').some(n=>n.trim().toLowerCase()===id.toLowerCase())).sort(byPopularity))}</>}
   {tab==='mood'&&<>
    <div className="galaxy"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><ellipse cx="50" cy="50" rx="34" ry="37"/><ellipse cx="50" cy="50" rx="25" ry="29"/>{moods.map((m,i)=><path key={m} d={'M50 50 L'+(50+34*Math.cos(i*.7854))+' '+(50+37*Math.sin(i*.7854))}/>)}</svg>
     <Orbit className="sun"/>
     {moods.map((m,i)=><button key={m} style={{left:(50+31*Math.cos(i*.7854))+'%',top:(50+37*Math.sin(i*.7854))+'%'}} aria-pressed={mood===m} onClick={()=>choose(mood===m?'':m)}><i/>{m}<small>{tracks.filter(t=>(t.mood||'Неизвестное')===m).length}</small></button>)}
    </div><h3>{mood||'Все настроения'}</h3>{tracksList(tracks.filter(t=>!mood||(t.mood||'Неизвестное')===mood))}
   </>}
   {tab==='artists'&&people.map(u=><button key={u.login} className="lineW" onClick={()=>link('profile',u.login)}><Avatar url={u.avatar} name={u.name}/><span className="info"><strong>{u.name}</strong><small>{roleName(u.role)}</small></span><ChevronRight/></button>)}
   {tab==='profile'&&(selected?profile(selected):<p>Участник не найден</p>)}
   {tab==='awards'&&<div className="hub">{awards.map(([name,desc,done])=><article key={name} className={done?'earned':''}><Award/><b>{name}</b><small>{desc}</small>{done&&<Check size={18}/>}</article>)}</div>}
   {tab==='stats'&&statsPage()}
   {['history','timeline'].includes(tab)&&<div className="rowW"><button aria-pressed={tab==='history'} onClick={()=>link('history')}>Мои прослушивания</button><button aria-pressed={tab==='timeline'} onClick={()=>link('timeline')}>События класса</button></div>}
   {tab==='history'&&<>
    <div className="spread"><p>Последние прослушивания</p><button className="link danger" onClick={()=>{if(confirm('Очистить историю и личные воспоминания?'))send('clear',{},'История очищена')}}>Очистить</button></div>
    {!ownPlays.length&&<p>Послушай трек хотя бы пять секунд</p>}
    {plays.slice(0,100).map(e=>{const t=tracks.find(t=>t.id===e.ref);return t?<button key={e.id} className="lineW" onClick={()=>p.start(t,ownPlays)}><Play size={16}/><span className="info"><strong>{t.title}</strong><small>{t.artist} · {stampDate(e.at)}</small></span></button>:null})}
    {feed.filter(e=>e.kind==='memory').map(e=><button className="panelW" key={e.id} onClick={()=>link('dna',e.ref)}>{e.text}</button>)}
   </>}
   {['notifications','timeline'].includes(tab)&&timeline(tab==='notifications')}
   {tab==='album'&&(album?<><h2>{album.title}</h2><p>{album.description}</p>{reactions(album.id)}<CoverBoard w={w} album={album} allow={album.mine||data.admin}/><h3>История альбома</h3>{history(album.id)}</>:<p>Альбом не найден</p>)}
   {['dna','reactions','similar'].includes(tab)&&(track?tab==='dna'?details(track):<><h2>{track.title}</h2>{tab==='similar'?tracksList(related):reactions(track.id)}<button className="link blue" onClick={()=>link('dna',id)}>О треке</button></>:<p>Трек недоступен</p>)}
   {tab==='secret'&&<>
    <div className="vault"><LockKeyhole/><h2>Скрытые релизы</h2>
    {challenges.length?<form className="worldFields" onSubmit={async e=>{e.preventDefault();const result=await send('unlock',{ref:key,code:answer});if(result){setAnswer('');select('');link('dna',key)}}}>
     <select aria-label="Скрытый релиз" value={key} onChange={e=>select(e.target.value)}>{challenges.map(c=><option key={c.id} value={c.id}>{c.question}</option>)}</select>
     <p>{challenges.find(c=>c.id===key)?.question}</p><input required value={answer} placeholder="Ответ или код" onChange={e=>setAnswer(e.target.value)}/><button className="primary" disabled={w.busy}>Открыть трек</button></form>:<p>Открывай треки по личной ссылке от исполнителя или по коду, когда он появится</p>}</div>
    {secretTracks.length>0&&<><h3>Доступны тебе</h3>{rows(secretTracks)}</>}
   </>}
   {tab==='duels'&&<Battles {...props}/>}
   {tab==='blind'&&<Blind {...props}/>}
   {tab==='rooms'&&<Rooms {...props} id={id}/>}
   {tab==='capsules'&&<Capsules {...props}/>}
  </>}
 </div>
}

function CoverBoard({w,album,allow}:{w:WorldProps['w'],album:Album,allow:boolean}){
 const [busy,wait]=useState(false),[error,fail]=useState('')
 const entries=w.feed.filter(r=>r.kind==='art'&&r.ref===album.id)
 return <details><summary>Обложки от класса · {entries.length}</summary>
 <form className="worldFields" onSubmit={async e=>{
  e.preventDefault()
  const form=e.currentTarget,fields=new FormData(form),file=fields.get('file') as File
  wait(true);fail('')
  try{
   if(file.size>10*1024*1024)throw Error('Максимальный размер — 10 МБ')
   const img=await createImageBitmap(file)
   const ok=img.width===img.height&&img.width>=320
   img.close()
   if(!ok)throw Error('Нужна квадратная картинка от 320 × 320')
   const cover=await upload(file)
   if(await w.send('art',{ref:album.id,cover,text:fields.get('text')},'Вариант добавлен'))form.reset()
  }catch(e){fail(msg(e))}finally{wait(false)}
 }}>
  <p>Класс увидит варианты, а автор альбома выберет обложку.</p>
  <label>Квадратное изображение от 320 × 320<input type="file" name="file" required accept="image/png,image/webp,image/jpeg,image/gif,image/avif,image/bmp"/></label>
  <input name="text" maxLength={120} placeholder="Идея обложки"/>
  {error&&<p className="error">{error}</p>}
  <button className="secondary" disabled={busy||w.busy}>{busy?'Загружаю…':'Предложить обложку'}</button>
  {entries.map(r=><article key={r.id} className="eventW"><img src={r.cover} alt="Предложенная обложка"/><div><b>{r.person}</b><p>{r.text}</p>
   {album.cover===r.cover?<small>Текущая обложка</small>:allow&&<button type="button" className="link blue" disabled={w.busy} onClick={()=>{if(confirm('Изменить обложку альбома для всех?'))void w.send('adopt',{ref:r.id},'Обложка обновлена')}}>Выбрать</button>}</div></article>)}
 </form></details>
}
