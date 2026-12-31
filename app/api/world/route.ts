import {env} from 'cloudflare:workers'
import {identity,requireAccess} from '@/lib/accounts'
import {cleanText,event,fingerprint,isOpen,policy,word} from '@/lib/access'
import {bumpLyricIndex,touchLyricIndex} from '@/lib/catalog'
import {endpoint,save,check,guard,json,limit,handleError} from '@/lib/storage'
export const dynamic='force-dynamic'
type Row={key:string,kind:string,ref:string,uid:string,payload:string,at:number}
type Item={id:string,owner:string,extra:string,title:string,artist:string,duration:number,album?:string}
type Bag=Record<string,any>
const safe=(v:unknown,n=120)=>cleanText(v,n)
const normalized=(s:string)=>s.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\d]/gu,'')
const required=(x:unknown,n=160)=>{const s=safe(x,n);check(s,'Заполни поле');return s}
const day=86400000
async function processWorld(req:Request){
 const db=env.DB!,user=await identity(db,req.headers),{uid,admin,username}=user
 requireAccess(user,env)
 check(uid&&username,'Войди в профиль',401)
 const sql=(q:string,...args:(string|number)[])=>db.prepare(q).bind(...args)
 const person=async(login:string)=>sql("SELECT uid FROM accounts WHERE username=?",login.toLowerCase()).first<{uid:string}>()
 const now=Date.now(),id=crypto.randomUUID()
 const write=req.method==='POST'
 if(write){
  guard(req)
  check(req.headers.get('content-type')?.includes('application/json')&&Number(req.headers.get('content-length'))<18000,'Неверный формат')
  await limit(db,req,'world',uid,100,60000)
 }
 const b:Bag=write?await req.json():{}
 const op=safe(b.op),ref=safe(b.ref,60)
 const add=(kind:string,r:string,p:Bag,key?:string,replace=false)=>event(db,uid,kind,r,p,key,replace).run()
 const ok=(x:Bag={})=>json({ok:true,...x})
 const get=(key:string,kind:string)=>sql('SELECT * FROM activity WHERE key=? AND kind=?',key,kind).first<Row>()
 const roomId=new URL(req.url).searchParams.get('room')
 if(!write&&roomId){
  const row=await get(roomId,'room')
  check(row,'Комната закрыта',404)
  const room=JSON.parse(row.payload)
  check(!room.closed&&room.members.includes(username),'Ты не в комнате',403)
  return ok({room,now})
 }
 const [songs,records]=await db.batch<Bag>([
  sql("SELECT t.id,t.title,t.artist,t.extra,t.duration,t.album,a.owner FROM tracks t JOIN albums a ON t.album=a.id WHERE t.audio<>''"),
  sql("SELECT id,owner FROM albums WHERE singles=0")
 ])
 const tracks=songs.results as unknown as Item[]
 const albums=records.results as unknown as Item[]
 const can=await policy(db,user)
 const visible=tracks.filter(t=>can(JSON.parse(t.extra),t.owner))
 const free=tracks.filter(t=>isOpen(JSON.parse(t.extra)))
 const openAlbums=albums.filter(a=>admin||!!a.owner&&a.owner===uid||visible.some(t=>t.album===a.id))
 const shownAlbums=albums.filter(a=>admin||!!a.owner&&a.owner===uid||free.some(t=>t.album===a.id))
 const available=new Set([...openAlbums,...visible].map(x=>x.id))
 const published=new Set([...shownAlbums,...free].map(x=>x.id))
 const mine=new Set([...albums,...visible].filter(t=>t.owner?t.owner===uid:admin).map(t=>t.id))
 const song=visible.find(t=>t.id===ref)
 const normal=(r:string)=>free.some(t=>t.id===r)
 const unique=(k:string,r=ref)=>k+':'+r+':'+uid
 const until=Number(b.until)
 if(write){
  check(op,'Нет действия')
  if(op==='repost'){
   const key=unique('repost')
   if(b.remove===true)await sql("DELETE FROM activity WHERE kind='repost' AND key=? AND uid=?",key,uid).run()
   else{
    check(normal(ref),'Можно делиться только опубликованными треками',403)
    await add('repost',ref,{},key,true)
   }
   return ok()
  }
  if(op==='playlist'){
   const previous=ref?await get(ref,'playlist'):null
   if(ref){
    check(previous?.uid===uid,'Плейлист недоступен',404)
    check(b.version===previous.at,'Плейлист изменился. Обнови страницу',409)
   }
   if(previous&&b.remove===true){
    const changed=await sql("DELETE FROM activity WHERE kind='playlist' AND key=? AND uid=? AND at=?",ref,uid,previous.at).run()
    check(changed.meta.changes===1,'Обнови список плейлистов',409)
    return ok()
   }
   const name=required(b.name,70)
   check(Array.isArray(b.ids)&&b.ids.length<=300&&new Set(b.ids).size===b.ids.length,'До 300 разных треков',400)
   const songs=new Set(visible.map(t=>t.id))
   check(b.ids.every((x:unknown)=>typeof x==='string'&&songs.has(x)),'Один из треков недоступен',400)
   const value={name,ids:b.ids}
   if(previous){
    const changed=await sql("UPDATE activity SET payload=?,at=? WHERE kind='playlist' AND key=? AND uid=? AND at=?",JSON.stringify(value),Math.max(now,previous.at+1),ref,uid,previous.at).run()
    check(changed.meta.changes===1,'Обнови список плейлистов',409)
   }else await add('playlist',id,value,id)
   return ok({id:ref||id})
  }
  if(op==='unlock'){
   await limit(db,req,'unlock',uid,10,60000)
   const m=JSON.parse(tracks.find(t=>t.id===ref)?.extra||'{}')
   check(m.hash&&m.salt&&m.revision&&m.hash===await word(required(b.code,160).normalize('NFKC').toLowerCase(),m.salt),'Код или ответ не подошёл',403)
   await db.batch([event(db,uid,'grant',ref,m.revision,unique('grant'),true),bumpLyricIndex(db)])
   touchLyricIndex()
   return ok()
  }
  if(op==='play'||op==='view'){
   check(song,'Трек недоступен',404)
   await add(op,ref,{},unique(op)+':'+Math.floor(now/(op==='play'?15000:60000)))
  }else if(op==='react'||op==='memory'){
   check(available.has(ref),'Релиз недоступен',404)
   const key=unique(op)
   if(b.remove===true)await sql('DELETE FROM activity WHERE key=? AND uid=?',key,uid).run()
   else await add(op,ref,{text:required(b.text,op==='react'?12:600)},key,true)
  }else if(op==='bio'){
   await add('bio','',{about:safe(b.about,350),bio:safe(b.bio,1500),show:b.show===true,stats:b.stats===true,favorites:b.favorites===true},unique('bio',''),true)
  }else if(op==='capsule'){
   check(song&&(!b.shared||normal(ref)),'Выбери доступный трек')
   check(Number.isSafeInteger(until)&&until>now,'Выбери дату в будущем')
   const ids=Array.isArray(b.list)?Array.from(new Set<string>([ref,...b.list])).slice(0,40):[ref]
   check(ids.every(r=>normal(r)||!b.shared&&visible.some(t=>t.id===r)),'Один из треков недоступен')
   await add(op,ref,{until,text:required(b.text,1200),shared:!!b.shared,ids})
  }else if(op==='art'){
   check(openAlbums.some(a=>a.id===ref),'Альбом недоступен',404)
   const cover=required(b.cover,100)
   check(cover.startsWith(endpoint),'Нужно загрузить картинку')
   await save(db,env.BUCKET!,event(db,uid,op,ref,{cover,text:safe(b.text,120)},id),{cover},{},uid)
   return ok({id})
  }else if(op==='adopt'){
   const row=await get(ref,'art')
   check(row,'Вариант недоступен',404)
   const prev=await sql('SELECT title,artist,cover,year,description,owner FROM albums WHERE id=? AND singles=0',row.ref).first<Bag>()
   check(prev&&(admin||prev.owner===uid),'Только автор альбома может выбрать обложку',403)
   const {cover}=JSON.parse(row.payload)
   check(cover!==prev.cover,'Эта обложка уже выбрана')
   await db.batch([sql('UPDATE albums SET cover=? WHERE id=?',cover,row.ref),event(db,uid,'version',row.ref,{title:prev.title,artist:prev.artist,cover:prev.cover,year:prev.year,description:prev.description,changed:true})])
  }else if(op==='duel'){
   const a=safe(b.a),c=safe(b.b)
   check(published.has(a)&&published.has(c)&&a!==c&&normal(a)===normal(c),'Выбери два разных трека или два альбома')
   check([1,24,72,168].includes(b.hours),'Выбери срок')
   await add(op,id,{a,b:c,text:safe(b.text,60),until:now+b.hours*3600000},id)
  }else if(op==='vote'){
   const duel=await get(ref,'duel')
   check(duel,'Дуэль недоступна',404)
   const d=JSON.parse(duel.payload)
   check(now<d.until&&published.has(d.a)&&published.has(d.b)&&[d.a,d.b].includes(b.choice),'Голосование закрыто')
   const result=await add(op,ref,{choice:b.choice},unique(op))
   check(result.meta.changes,'Голос уже учтён',409)
  }else if(op==='anthem'){
   check(normal(ref),'Выбери открытый трек')
   await add(op,ref,{},unique(op,''),true)
  }else if(op==='quiz'){
   await sql("DELETE FROM activity WHERE kind='round' AND (uid=? OR at<?)",uid,now-900000).run()
   check(free.length,'Пока нет открытых треков')
   const t=free[Math.floor(Math.random()*free.length)]
   const at=Math.floor(Math.random()*Math.max(1,t.duration-12))
   await add('round',t.id,{at},id)
   return ok({id,track:t.id,at})
  }else if(op==='hint'||op==='answer'){
   const row=await get(ref,'round')
   check(row&&row.uid===uid&&row.at>now-900000,'Раунд завершён',409)
   const t=free.find(t=>t.id===row.ref)
   check(t,'Релиз недоступен')
   const info=JSON.parse(row.payload)
   if(op==='hint'){
    await sql("UPDATE activity SET payload=? WHERE key=? AND kind='round'",JSON.stringify({...info,hint:true}),ref).run()
    return ok({hint:t.title[0]+'… · '+t.artist[0]+'…'})
   }
   const answer=normalized(required(b.text))
   const correct=!!answer&&[t.title,t.artist,...t.artist.split(',')].map(normalized).includes(answer)
   const result={correct,points:correct?(info.hint?5:10):0}
   const updated=await sql("UPDATE activity SET kind='score',payload=?,at=? WHERE key=? AND uid=? AND kind='round' AND payload=?",JSON.stringify(result),now,ref,uid,row.payload).run()
   check(updated.meta.changes,'Ответ уже принят',409)
   return ok({...result,answer:t.title+' · '+t.artist})
  }else if(op==='invite'){
   check(mine.has(ref)&&song,'Можно приглашать только к своему треку',403)
   const target=await person(required(b.login,30))
   check(target&&target.uid!==uid,'Проверь логин')
   await add(op,ref,{target:target.uid,status:'Ожидает ответа'},'i:'+fingerprint(unique(op)+':'+target.uid),true)
  }else if(op==='respond'){
   const row=await get(ref,'invite')
   check(row,'Нет приглашения',404)
   const value=JSON.parse(row.payload)
   check(value.target===uid,'Нет доступа',403)
   await sql("UPDATE activity SET payload=?,at=? WHERE key=?",JSON.stringify({...value,status:b.accept?'Принято':'Отклонено'}),now,ref).run()
  }else if(op==='room'){
   const guests=Array.from(new Set(safe(b.guests,600).toLowerCase().split(/[\s,]+/).filter(Boolean)))
   if(guests.length){
    const accounts=(await sql('SELECT username FROM accounts').all<{username:string}>()).results
    check(guests.every(x=>accounts.some(a=>a.username===x)),'Проверь логины участников')
   }
   await add('room',id,{name:required(b.name,70),about:safe(b.about,320),guests,host:username,members:[username],list:[],chat:[],votes:{},playing:false,track:'',at:now,offset:0,playlist:!!b.playlist},id)
   return ok({id})
  }else if(op==='roomUpdate'){
   const r=await get(ref,'room')
   check(r,'Комната недоступна',404)
   const m=JSON.parse(r.payload),host=m.host===username,cmd=b.cmd
   check(!m.closed&&(host||!m.guests.length||m.guests.includes(username)),'Закрытая комната',403)
   const joined=m.members.includes(username)
   if(cmd==='join'){if(!joined)m.members.push(username)}
   else{
    check(joined,'Сначала войди в комнату',403)
    if(cmd==='leave'){m.members=m.members.filter((x:string)=>x!==username);delete m.votes['u:'+username]}
    else if(cmd==='add'){
     check(normal(b.track)&&!m.list.includes(b.track)&&m.list.length<100,'Выбери другой открытый трек')
     m.list.push(b.track)
    }else if(cmd==='chat'){
     m.chat=[...m.chat,{name:username,text:required(b.text,320),at:now}].slice(-60)
    }else if(cmd==='vote'){
     check(m.list.includes(b.track),'Такого трека нет в очереди')
     m.votes['u:'+username]=b.track
    }else{
     check(host,'Управляет ведущий',403)
     if(cmd==='close')m.closed=true
     else if(cmd==='remove'){
      m.list=m.list.filter((x:string)=>x!==b.track)
      m.played=(m.played||[]).filter((x:string)=>x!==b.track)
      if(m.track===b.track){m.track='';m.playing=false}
     }else if(cmd==='transfer'){
      check(m.members.includes(b.login),'Участник уже вышел')
      if(m.guests.length&&!m.guests.includes(username))m.guests.push(username)
      m.host=b.login
     }else{
      check(cmd==='sync'&&m.list.includes(b.track)&&normal(b.track),'Выбери трек из очереди')
      if(m.track!==b.track){
       const played=new Set<string>(m.played||[])
       if(m.track)played.add(m.track)
       m.played=played.has(b.track)?[]:[...played]
       m.votes={}
      }
      m.track=b.track;m.playing=!!b.playing;m.at=now;m.offset=Math.max(0,Math.min(Number(b.offset)||0,free.find(t=>t.id===b.track)!.duration))
     }
    }
   }
   const result=await sql("UPDATE activity SET payload=?,at=? WHERE key=? AND payload=? AND kind='room'",JSON.stringify(m),now,ref,r.payload).run()
   check(result.meta.changes,'Комната обновилась. Повтори действие',409)
   return ok({room:m,now})
  }else if(op==='clear'){
   await sql("DELETE FROM activity WHERE kind IN ('play','memory') AND uid=?",uid).run()
  }else if(op==='milestone'){
   check(['Архивариус','Первопроходец'].includes(b.text),'Неизвестная награда')
   await add(op,'',{text:b.text},unique(op,b.text))
  }else return json({error:'Неизвестное действие'},400)
  return ok()
 }
 const [rows,profiles,likes,counts,daily,points,bios,ballots,lists,reposts]=await db.batch<Bag>([
  sql("SELECT * FROM activity WHERE kind NOT IN ('grant','round','view','bio','vote','playlist','repost') AND (kind NOT IN ('play','memory','milestone','score') OR uid=?) ORDER BY at DESC LIMIT 3000",uid),
  sql("SELECT a.uid,a.username,p.nickname,p.avatar,p.background,a.role FROM accounts a JOIN profiles p ON p.uid=a.uid"),
  sql("SELECT uid,item FROM likes"),
  sql("SELECT ref,kind,count(*) AS total FROM activity WHERE kind IN ('play','view','anthem') GROUP BY ref,kind"),
  sql("SELECT ref,strftime('%Y-%m-%d',at/1000,'unixepoch') AS date,count(*) AS total FROM activity WHERE kind='play' AND at>? GROUP BY ref,date",now-30*day),
  sql("SELECT uid,SUM(json_extract(payload,'$.points')) AS score FROM activity WHERE kind='score' GROUP BY uid ORDER BY score DESC"),
  sql("SELECT uid,payload FROM activity WHERE kind='bio'"),
  sql("SELECT ref,payload,uid FROM activity WHERE kind='vote'"),
  sql("SELECT key,payload,at FROM activity WHERE kind='playlist' AND uid=? ORDER BY at DESC",uid),
  sql("SELECT uid,ref FROM activity WHERE kind='repost' ORDER BY at DESC")
 ])
 const items=rows.results as unknown as Row[]
 const stats:Record<string,Bag>={}
 for(const r of available)stats[r]={play:0,view:0,likes:0,anthem:0,daily:{},reactions:{}}
 for(const r of counts.results)if(available.has(String(r.ref))&&(r.kind!=='view'||mine.has(String(r.ref))))stats[String(r.ref)][String(r.kind)]=r.total
 for(const r of daily.results)if(available.has(String(r.ref)))stats[String(r.ref)].daily[String(r.date)]=r.total
 for(const r of likes.results)if(available.has(String(r.item)))stats[String(r.item)].likes++
 const people=profiles.results.map(p=>{
  const bio=JSON.parse(String(bios.results.find(v=>v.uid===p.uid)?.payload||'{}'))
  const self=p.uid===uid,shown=self||bio.show
  const fav=likes.results.filter(l=>l.uid===p.uid&&published.has(String(l.item))).map(l=>l.item)
  return {reposts:shown?reposts.results.filter(r=>r.uid===p.uid&&published.has(String(r.ref))).map(r=>r.ref):[],login:p.username,name:p.nickname,role:p.role,self,avatar:shown?p.avatar:'',background:shown?p.background:'',about:shown?bio.about:'',bio:shown?bio.bio:'',show:!!bio.show,stats:shown&&!!bio.stats,favorites:shown&&!!bio.favorites,liked:shown&&(self||bio.favorites)?fav:[],settings:self?bio:undefined}
 })
 const label=(u:string)=>String(profiles.results.find(p=>p.uid===u)?.nickname||'Участник')
 const duels=items.filter(r=>r.kind==='duel'&&[JSON.parse(r.payload).a,JSON.parse(r.payload).b].every(x=>published.has(x)))
 const feed:Bag[]=[]
 for(const r of items){
  const v=JSON.parse(r.payload),own=r.uid===uid
  const base={kind:r.kind,ref:r.ref,id:fingerprint(r.key),at:r.at,own}
  if(r.kind==='room'){
   if(!v.closed&&(!v.guests.length||v.guests.includes(username)||v.host===username))feed.push({...base,name:v.name,about:v.about,host:v.host,private:!!v.guests.length,count:v.members.length,joined:v.members.includes(username),playlist:v.playlist})
  }else if(r.kind==='capsule'&&(own||v.shared)){
   feed.push({...base,ref:'',until:v.until,shared:v.shared,...(now>=v.until?{text:v.text,ids:v.ids.filter((key:string)=>available.has(key))}:{})})
  }else if(r.kind==='invite'&&(own||v.target===uid)){
   feed.push({...base,person:label(own?v.target:r.uid),status:v.status,ref:available.has(r.ref)?r.ref:'',id:r.key})
  }else if(r.kind==='duel'&&duels.includes(r)){
   const votes=(ballots.results as unknown as Row[]).filter(o=>o.ref===r.ref)
   const n=votes.filter(o=>JSON.parse(o.payload).choice===v.a).length
   feed.push({...base,...v,left:n,right:votes.length-n,voted:votes.some(o=>o.uid===uid)})
  }else if(r.kind==='milestone'&&own)feed.push({...base,...v})
  else if(available.has(r.ref)){
   if(r.kind==='art'){feed.push({...base,...v,id:r.key,person:label(r.uid)})}
   else if(r.kind==='react'){
    const reactions=stats[r.ref].reactions
    if(!['🔥','💙','🎧','👏','🌀'].includes(v.text))continue
    reactions[v.text]=(reactions[v.text]||0)+1
    feed.push({...base,text:v.text})
   }else if(r.kind==='version'&&(!v.restricted||mine.has(r.ref)||admin)||r.kind==='removed'||r.kind==='added'&&available.has(v.track)||own&&['play','memory','score','anthem'].includes(r.kind))feed.push({...base,...v})
  }
 }
 const challenges=tracks.filter(t=>!available.has(t.id)&&JSON.parse(t.extra).mode==='challenge').map(t=>({id:t.id,question:JSON.parse(t.extra).challenge}))
 const locked=tracks.filter(t=>!available.has(t.id)&&JSON.parse(t.extra).mode==='code').map(t=>t.id)
 const songIds=new Set(visible.map(t=>t.id))
 const playlists=lists.results.map(r=>{
  const v=JSON.parse(String(r.payload))
  return {id:r.key,name:v.name,version:r.at,ids:v.ids.filter((key:string)=>songIds.has(key))}
 })
 return json({now,stats,feed,people,playlists,challenges,locked,active:free.map(t=>t.id),board:points.results.map(x=>({name:label(String(x.uid)),score:x.score}))})
}
export async function GET(req:Request){try{return await processWorld(req)}catch(e){return handleError(e)}}
export const POST=GET

