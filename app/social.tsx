'use client'
import React,{useEffect,useRef,useState} from 'react'
import {Check,Play,LockKeyhole,Headphones,Plus,UsersRound,Timer} from 'lucide-react'
import {type WorldProps} from './world'
import {type Bag,worldPost,read,msg,stampDate} from './ui'
import {type Track,clock} from '@/lib/music'
function Selector({items,id,set,label}:{items:{title:string,id:string}[],id:string,set:(v:string)=>void,label:string}){
 return <label>{label}<select required value={id} onChange={e=>set(e.target.value)}><option value="">Выбери из списка</option>{items.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
}
export function Battles({w,data,go}:WorldProps){
 const [mode,select]=useState('Треки'),[left,a]=useState(''),[right,b]=useState(''),[text,set]=useState(''),[hours,time]=useState(24)
 const list=mode==='Альбомы'?data.albums.filter(a=>!a.singles):data.tracks.filter(t=>!t.locked)
 const can=mode==='Альбомы'?list.length>=2:data.tracks.filter(t=>!t.locked).length>=2
 const duels=w.feed.filter(r=>r.kind==='duel')
 const wins:Record<string,number>={}
 for(const d of duels)if(d.until<=w.now&&d.left!==d.right){const k=d.left>d.right?d.a:d.b;wins[k]=(wins[k]||0)+1}
 const items=[...data.tracks,...data.albums]
 return <>
  <p>Выбери два релиза. Каждый участник голосует один раз. Когда время выйдет, победит релиз с большим числом голосов.</p>
  <div className="rowW">{['Треки','Альбомы','Случайная','Тематическая'].map(m=><button key={m} aria-pressed={mode===m} onClick={()=>{select(m);a('');b('')}}>{m}</button>)}</div>
  {!can?<p>Для дуэли нужны хотя бы два {mode==='Альбомы'?'альбома':'открытых трека'}</p>:<form className="panelW worldFields" onSubmit={async e=>{
   e.preventDefault()
   let x=left,y=right
   if(mode==='Случайная'){
    x=list[Math.floor(Math.random()*list.length)].id
    y=list.filter(i=>i.id!==x)[Math.floor(Math.random()*(list.length-1))].id
   }
   if(await w.send('duel',{a:x,b:y,text,hours},'Голосование открыто')){a('');b('');set('')}
  }}>
   {mode!=='Случайная'&&<div className="split"><Selector items={list} id={left} set={a} label="Первый релиз"/><Selector items={list.filter(t=>t.id!==left)} id={right} set={b} label="Второй релиз"/></div>}
   <input placeholder="Тема голосования" maxLength={60} required={mode==='Тематическая'} value={text} onChange={e=>set(e.target.value)}/>
   <select value={hours} onChange={e=>time(+e.target.value)} aria-label="Срок голосования">{[1,24,72,168].map(n=><option key={n} value={n}>{n} ч</option>)}</select>
   <button className="primary" disabled={w.busy}>Начать дуэль</button>
  </form>}
  {['Активные','Завершённые'].map((title,i)=><section key={title}><h3>{title}</h3>
   {!duels.some(d=>Number(d.until<=w.now)===i)&&<p>Пока нет дуэлей</p>}
   {duels.filter(d=>Number(d.until<=w.now)===i).map(d=><div key={d.id} className="panelW">
    <strong>{d.text||'Дуэль релизов'}</strong><small>{i?'Завершена':'До'} {stampDate(d.until)}</small>
    {[d.a,d.b].map((id,j)=>{const item=items.find(t=>t.id===id);return item?<div className="spread" key={id}><button className="link" onClick={()=>go('audio'in item?'world/dna/'+id:'album/'+id)}>{item.title}</button><button className="secondary compact" disabled={!!i||d.voted||w.busy} onClick={()=>w.send('vote',{ref:d.ref,choice:id},'Голос учтён')}>{!i&&!d.voted?'Голосовать · ':''}{j?d.right:d.left}</button></div>:null})}
   </div>)}</section>)}
  {Object.keys(wins).length>0&&<><h3>История побед</h3>{Object.entries(wins).map(([k,v])=><p key={k}>{items.find(t=>t.id===k)?.title} · {v}</p>)}</>}
 </>
}
export function Blind({w,p,data}:WorldProps){
 const [round,start]=useState<Bag>(),[answer,set]=useState(''),[hint,reveal]=useState(''),[result,finish]=useState<Bag>()
 const tries=w.feed.filter(e=>e.kind==='score')
 const streak=tries.findIndex(e=>!e.correct)
 const player=useRef(p);player.current=p
 useEffect(()=>()=>{if(player.current.blind){player.current.pause();player.current.mask(false)}},[])
 function listen(game:Bag){
  const t=data.tracks.find(t=>t.id===game.track)
  if(t){p.mask(true);p.start(t,[t],game.at,game.at+10)}
  else w.fail('Обнови фонотеку для новой игры')
 }
 async function next(){
  p.pause();const game=await w.send('quiz')
  if(game){start(game);finish(undefined);set('');reveal('');listen(game)}
 }
 return <>
  <div className="vault"><Headphones/><h2>Кто играет?</h2><p>Угадай исполнителя или трек за десять секунд музыки. Подсказка уменьшает награду с 10 до 5 очков.</p>
   {round&&!result?<form className="worldFields" onSubmit={async e=>{
    e.preventDefault();const r=await w.send('answer',{ref:round.id,text:answer})
    if(r){p.pause();finish(r);p.mask(false)}
   }}>
    <div className="rowW"><button type="button" onClick={()=>listen(round)}>Повторить</button>
     <button type="button" disabled={!!hint||w.busy} onClick={async()=>{const r=await w.send('hint',{ref:round.id});if(r)reveal(r.hint)}}>Подсказка</button>
    </div>{hint&&<p>{hint}</p>}
    <input required placeholder="Исполнитель или название" value={answer} onChange={e=>set(e.target.value)}/><button className="primary" disabled={w.busy}>Проверить</button>
   </form>:result&&<h3>{result.correct?'Верно! +'+result.points:'Не угадал'} · {result.answer}</h3>}
   <button className={round?'secondary':'primary'} disabled={w.busy} onClick={next}>{round?'Следующий фрагмент':'Начать игру'}</button>
  </div>
  <p>Очки · {tries.reduce((n,r)=>n+r.points,0)}　Серия · {streak<0?tries.length:streak}</p>
  <h3>Таблица результатов</h3>{w.board.length?w.board.map((u,i)=><div className="spread" key={i}><b>{u.name}</b>{u.score}</div>):<p>Здесь появятся первые результаты</p>}
  {tries.length>0&&<><h3>Твои попытки</h3>{tries.slice(0,20).map(e=><div className="spread" key={e.id}>{data.tracks.find(t=>t.id===e.ref)?.title}<small>+{e.points} · {stampDate(e.at)}</small></div>)}</>}
 </>
}
export function Capsules({data,w,p}:WorldProps){
 const [ids,set]=useState<string[]>([]),[text,note]=useState(''),[date,until]=useState(''),[shared,share]=useState(false)
 const tracks=data.tracks.filter(t=>t.audio&&(!shared||!t.locked))
 const saved=w.feed.filter(r=>r.kind==='capsule')
 return <>
  <form className="panelW worldFields" onSubmit={async e=>{
   e.preventDefault()
   if(await w.send('capsule',{ref:ids[0],list:ids,text,until:new Date(date).getTime(),shared},'Капсула закрыта до выбранной даты')){set([]);note('');until('')}
  }}>
   <label className="check"><input type="checkbox" checked={shared} onChange={e=>{share(e.target.checked);set([])}}/>Общая капсула для класса</label>
   <Selector label="Добавить композицию" id={ids[0]||''} items={tracks} set={id=>id&&set([...new Set([...ids,id])])}/>
   <div className="rowW">{ids.map(id=><button key={id} type="button" onClick={()=>set(ids.filter(i=>i!==id))}>{tracks.find(t=>t.id===id)?.title} ×</button>)}</div>
   <label>Послание в будущее<textarea maxLength={1200} required value={text} onChange={e=>note(e.target.value)}/></label>
   <label>Дата открытия на устройстве<input required type="datetime-local" value={date} onChange={e=>until(e.target.value)}/></label>
   <button className="primary" disabled={!ids.length||w.busy}><Timer size={18}/>Запечатать</button>
  </form>
  {!saved.length&&<p>Ещё нет капсул</p>}
  {saved.map(r=>{const list=(r.ids||[]).map((id:string)=>data.tracks.find(t=>t.id===id)).filter(Boolean)
   return <article className="panelW" key={r.id}><small>{r.shared?'Для класса':'Личная'} · {stampDate(r.until)}</small>
    {r.text?<><p>{r.text}</p>{list.length?<button className="secondary" onClick={()=>p.start(list[0],list)}>Слушать · {list.length}</button>:<p>Музыка больше недоступна</p>}</>:<div className="flex"><LockKeyhole size={18}/>Закрыта до даты открытия</div>}</article>})}
  <button className="link" onClick={w.load}>Проверить дату открытия</button>
 </>
}
export function Rooms({w,p,data,id,go}:WorldProps&{id:string}){
 const [room,update]=useState<Bag>(),[error,fail]=useState(''),[name,title]=useState(''),[guests,allow]=useState(''),[about,describe]=useState('')
 const [text,write]=useState(''),[busy,wait]=useState(false),[follow,sync]=useState(false),[playlist,mode]=useState(false)
 const player=useRef(p);player.current=p
 const drift=useRef(0),last=useRef(0),ending=useRef(false),misses=useRef(0)
 const tracks=data.tracks.filter(t=>t.audio&&!t.locked)
 const rooms=w.feed.filter(r=>r.kind==='room')
 const ids=room?.list as string[]||[]
 const queue=ids.map(k=>tracks.find(t=>t.id===k)).filter((t):t is Track=>!!t)
 const host=room?.host===data.username
 const votes=(k:string)=>Object.values(room?.votes||{}).filter(v=>v===k).length
 const next=queue.filter(t=>t.id!==room?.track&&(!room?.played?.includes(t.id)||votes(t.id)>0)).sort((a,b)=>votes(b.id)-votes(a.id))[0]
 const active=queue.find(t=>t.id===room?.track)
 function receive(r:Bag){
  if(!r.room||r.now<last.current)return
  last.current=r.now;drift.current=r.now-Date.now()
  update(r.room);fail('')
 }
 useEffect(()=>{
  if(!id)return
  let done=false
  async function poll(){
   try{const r=await read<Bag>('/api/world?room='+encodeURIComponent(id));if(!done){misses.current=0;receive(r)}}
   catch(e){if(!done){misses.current++;fail(msg(e));if(misses.current>=3){sync(false);player.current.pause()}}}
  }
  void poll();const job=setInterval(poll,2600)
  return ()=>{done=true;clearInterval(job);player.current.managed.current=false}
 },[id])
 async function send(cmd:string,fields:Bag={},ref=id){
  if(busy)return
  wait(true)
  try{
   const r=await worldPost('roomUpdate',{ref,cmd,...fields})
   if(cmd==='leave'||cmd==='close'){p.pause();go('world/rooms');void w.load()}
   else if(cmd==='join'){go('world/rooms/'+ref)}
   else receive(r)
   return true
  }catch(e){fail(msg(e))}finally{wait(false)}
 }
 function command(t:Track,playing=true,offset=0){
  sync(true)
  if(playing)p.start(t,[t],offset)
  else p.pause()
  void send('sync',{track:t.id,playing,offset})
 }
 useEffect(()=>{
  p.managed.current=follow
  if(!room||!follow)return
  if(!active||!room.playing){p.pause();return}
  const elapsed=room.offset+(Date.now()+drift.current-room.at)/1000
  if(elapsed>=active.duration-.1){
   p.pause()
   if(host&&!ending.current){ending.current=true;void send('sync',{track:next?.id||active.id,playing:!!next,offset:0}).finally(()=>ending.current=false)}
   return
  }
  p.rate(1)
  if(p.current!==active||!p.playing)p.start(active,[active],Math.max(0,elapsed))
  else if(Math.abs((p.audio.current?.currentTime??p.clockAt.current)-elapsed)>1.25)p.seek(elapsed)
 },[room,follow])
 if(!id)return <>
  {error&&<p className="error">{error}</p>}
  <form className="worldFields panelW" onSubmit={async e=>{e.preventDefault();const r=await w.send('room',{name,guests,about,playlist});if(r)go('world/rooms/'+r.id)}}>
   <label>Название<input required maxLength={70} value={name} onChange={e=>title(e.target.value)}/></label>
   <label>Описание<input maxLength={320} value={about} onChange={e=>describe(e.target.value)}/></label>
   <label>Закрытый доступ<input value={guests} onChange={e=>allow(e.target.value)} placeholder="Логины через запятую, пусто — весь класс"/></label>
   <label className="check"><input type="checkbox" checked={playlist} onChange={e=>mode(e.target.checked)}/>Совместный плейлист</label>
   <button className="primary">Создать {playlist?'плейлист':'комнату'}</button>
  </form>
  {rooms.length?rooms.map(r=><button key={r.ref} className="lineW" onClick={()=>r.joined?go('world/rooms/'+r.ref):send('join',{},r.ref)}>
   <UsersRound/><span className="info"><strong>{r.name}</strong><small>{r.private?'Закрытая':'Класс'} · {r.playlist?'Плейлист':r.host} · {r.count}</small></span>{r.joined?'Вернуться':'Войти'}</button>):<p>Открытых комнат пока нет</p>}
 </>
 if(!room)return <p>{error||'Подключение…'}</p>
 return <>
  <button className="link" onClick={()=>go('world/rooms')}>Все комнаты</button>
  <h2>{room.name}</h2><p>{room.about}</p>
  {error&&<p className="error">{error} · Пробуем подключиться снова</p>}
  <small>Ведущий — {room.host} · В комнате {room.members.join(', ')}</small>
  {host&&room.members.length>1&&<select value="" aria-label="Передать управление" onChange={e=>send('transfer',{login:e.target.value})}><option value="">Передать управление</option>{room.members.filter((x:string)=>x!==data.username).map((n:string)=><option key={n}>{n}</option>)}</select>}
  <div className="panelW"><h3>{active?.title||'Ведущий ещё не выбрал трек'}</h3>
   <div className="rowW">{host&&active&&<button onClick={()=>command(active,!room.playing,p.current===active?(p.audio.current?.currentTime??p.clockAt.current):room.offset)}>{room.playing?'Пауза':'Продолжить'}</button>}
   {host&&next&&<button onClick={()=>command(next)}>{active?'Следующий':'Начать эфир'}</button>}
   <button aria-pressed={follow} onClick={()=>{if(follow)p.pause();sync(!follow)}}>{follow?'Отключить синхронизацию':'Слушать вместе'}</button>
   {queue.length>0&&<button onClick={()=>{sync(false);p.start(queue[0],queue)}}>Слушать отдельно</button>}</div>
  </div>
  <div className="worldFields"><Selector items={tracks.filter(t=>!ids.includes(t.id))} label="Добавить в очередь" id="" set={track=>track&&void send('add',{track})}/></div>
  <small>Следующим прозвучит трек с наибольшим числом голосов</small>
  {queue.map(t=><div className="lineW" key={t.id}><b>{t.title}</b><button onClick={()=>send('vote',{track:t.id})}>Голос · {votes(t.id)}</button>
   {host&&<><button aria-label={'Включить '+t.title} onClick={()=>command(t)}><Play size={16}/></button><button onClick={()=>send('remove',{track:t.id})}>×</button></>}</div>)}
  <h3>Чат</h3>
  <div className="chatW">{room.chat.length?room.chat.slice().reverse().map((r:Bag,i:number)=><p key={i}><b>{r.name}</b> {r.text}</p>):'Сообщений пока нет'}</div>
  <form className="worldFields" onSubmit={async e=>{e.preventDefault();if(await send('chat',{text}))write('')}}>
   <input required placeholder="Сообщение" maxLength={320} value={text} onChange={e=>write(e.target.value)}/>
   <div className="rowW"><button disabled={busy}>Отправить</button>{['🔥','💙','👏'].map(v=><button type="button" key={v} onClick={()=>send('chat',{text:v})}>{v}</button>)}</div>
  </form>
  <div className="spread"><button className="link" onClick={()=>send('leave')}>Выйти из комнаты</button>{host&&<button className="link danger" onClick={()=>{if(confirm('Закрыть комнату для всех?'))send('close')}}>Закрыть комнату</button>}</div>
 </>
}

