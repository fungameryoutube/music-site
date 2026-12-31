import {makeMeta,policy,isOpen,event,cleanText,requireSong,canSeeAlbum} from './access'
import type {Album,Track,Profile} from './music'
import {lyricIssue} from './music'
import {check,clean,guard,json,limit,save, type Viewer} from './storage'
import {initialize} from './seed'

const asText=(v:unknown,n=100,required=false)=>{
 check(typeof v==='string'&&v.length<=n,'Проверь длину полей')
 const a=v.trim()
 check(!required||a,'Заполни обязательные поля')
 return a
}
const fold=(s:string)=>s.toLowerCase().replaceAll('ё','е')
const lyricRev='lyricIndexRev'
let lyricIndex:{stamp:string,albums:{id:string,owner:unknown}[],rows:{id:string,album:string,audio:unknown,extra:string,folded:string}[]}|null=null
export function bumpLyricIndex(db:D1Database){
 return db.prepare("INSERT INTO settings(name,value) VALUES(?, '1') ON CONFLICT(name) DO UPDATE SET value=CAST(CAST(settings.value AS INTEGER)+1 AS TEXT)").bind(lyricRev)
}
export function touchLyricIndex(){lyricIndex=null}
async function lyricStamp(db:D1Database){
 const [rev,grants]=await db.batch<Record<string,unknown>>([
  db.prepare('SELECT value FROM settings WHERE name=?').bind(lyricRev),
  db.prepare("SELECT count(*) AS n FROM activity WHERE kind='grant'")
 ])
 return [rev.results[0]?.value||'0',grants.results[0]?.n||0].join(':')
}
async function loadLyricIndex(db:D1Database){
 await initialize(db)
 const stamp=await lyricStamp(db)
 if(lyricIndex?.stamp===stamp)return lyricIndex
 const [albums,tracks]=await db.batch<Record<string,unknown>>([
  db.prepare('SELECT id,owner FROM albums'),
  db.prepare('SELECT id,album,audio,extra,lyrics FROM tracks')
 ])
 lyricIndex={
  stamp,
  albums:albums.results.map(a=>({id:String(a.id),owner:a.owner})),
  rows:tracks.results.map(t=>({id:String(t.id),album:String(t.album),audio:t.audio,extra:String(t.extra||'{}'),folded:fold(String(t.lyrics||''))}))
 }
 return lyricIndex
}
async function readable(db:D1Database,viewer:Viewer,withLyrics=false){
 await initialize(db)
 const [albums,tracks]=await db.batch<Record<string,unknown>>([
  db.prepare('SELECT * FROM albums ORDER BY created DESC'),
  db.prepare(withLyrics
   ?'SELECT t.*, (SELECT count(*) FROM comments c WHERE c.track=t.id) AS count FROM tracks t ORDER BY t.created DESC'
   :'SELECT t.id,t.album,t.title,t.artist,t.duration,t.audio,t.cover,t.background,t.created,t.demo,t.genre,t.position,t.extra, CASE WHEN t.lyrics<>\'\' THEN 1 ELSE 0 END AS hasLyrics, CASE WHEN t.video<>\'\' THEN 1 ELSE 0 END AS hasVideo, (SELECT count(*) FROM comments c WHERE c.track=t.id) AS count FROM tracks t ORDER BY t.created DESC')
 ])
 const own=new Set(albums.results.filter(a=>!!viewer.uid&&(a.owner?a.owner===viewer.uid:viewer.admin)).map(a=>a.id))
 const canRead=await policy(db,viewer)
 const shown=new Set<string>()
 const available=tracks.results.flatMap(({extra,lyrics,hasLyrics,hasVideo,video,...t})=>{
  const meta=JSON.parse(String(extra)) as import('./access').Meta
  const mine=own.has(t.album)
  const owner=albums.results.find(a=>a.id===t.album)?.owner
  if(!canRead(meta,owner)||!t.audio&&!mine&&!viewer.admin)return []
  shown.add(String(t.album))
  const {hash,salt,revision,people,...fields}=meta
  return [{...t,...fields,people:viewer.admin||mine?people:undefined,locked:!isOpen(meta),mine,
   lyrics:withLyrics?String(lyrics||''):'',hasLyrics:withLyrics?!!String(lyrics||''):!!Number(hasLyrics),
   video:'',hasVideo:withLyrics?!!String(video||''):!!Number(hasVideo),
   audio:t.demo?String(t.audio).replace(/^\/sound\/([0-4])\.mp3$/,'/api/demo?id=$1'):t.audio}]
 })
 return {albums:albums.results,own,shown,available}
}
export async function readCatalog(db:D1Database,viewer:Viewer){
 const {uid,admin,role}=viewer
 const [{albums,own,shown,available},likes,profile,portrait,words]=await Promise.all([
  readable(db,viewer),
  db.prepare('SELECT item FROM likes WHERE uid=? ORDER BY created DESC').bind(uid).all<Record<string,unknown>>(),
  db.prepare('SELECT nickname,avatar,background,anonymous FROM profiles WHERE uid=?').bind(uid).all<Record<string,unknown>>(),
  db.prepare("SELECT avatar FROM profiles WHERE uid=(SELECT value FROM settings WHERE name='owner')").all<Record<string,unknown>>(),
  db.prepare("SELECT name FROM settings WHERE name IN ('class:listener','class:artist') AND ?=1").bind(Number(admin)).all<Record<string,unknown>>()
 ])
 const studio=admin||role==='artist'
 return {role,studio,words:words.results.map(w=>String(w.name).slice(6)),albums:albums.filter(a=>admin||own.has(String(a.id))||shown.has(String(a.id))).map(({owner,...a})=>({...a,mine:own.has(a.id)})),
 tracks:available,likes:likes.results.map(v=>v.item),profile:profile.results[0]||null,artistAvatar:portrait.results[0]?.avatar||'/art/blue.webp',admin,signedIn:!!uid}
}
export async function readSongLyrics(db:D1Database,viewer:Viewer,id:string){
 await requireSong(db,viewer,id)
 const row=await db.prepare('SELECT lyrics FROM tracks WHERE id=?').bind(id).first<{lyrics:string}>()
 check(row,'Трек недоступен',404)
 return {id,lyrics:row.lyrics||''}
}
export async function readAlbumLyrics(db:D1Database,viewer:Viewer,albumId:string){
 const album=await db.prepare('SELECT id,owner FROM albums WHERE id=?').bind(albumId).first<{id:string,owner:string}>()
 check(album&&await canSeeAlbum(db,viewer,album),'Релиз не найден',404)
 const {available}=await readable(db,viewer,true)
 return {album:albumId,tracks:available.filter(t=>String((t as unknown as {album:unknown}).album)===albumId).map(t=>({id:String((t as unknown as {id:unknown}).id),lyrics:t.lyrics}))}
}
export async function readSongClip(db:D1Database,viewer:Viewer,id:string){
 await requireSong(db,viewer,id)
 const row=await db.prepare('SELECT video FROM tracks WHERE id=?').bind(id).first<{video:string}>()
 check(row,'Трек недоступен',404)
 return {id,video:row.video||''}
}
export async function searchLyrics(db:D1Database,viewer:Viewer,query:string){
 const needle=fold(query.trim()).slice(0,200)
 if(!needle)return {matches:[] as string[]}
 const index=await loadLyricIndex(db)
 const own=new Set(index.albums.filter(a=>!!viewer.uid&&(a.owner?a.owner===viewer.uid:viewer.admin)).map(a=>a.id))
 const canRead=await policy(db,viewer)
 return {matches:index.rows.filter(t=>{
  const mine=own.has(t.album)
  const owner=index.albums.find(a=>a.id===t.album)?.owner
  if(!canRead(JSON.parse(t.extra),owner)||!t.audio&&!mine&&!viewer.admin)return false
  return t.folded.includes(needle)
 }).map(t=>t.id)}
}
export async function comments(db:D1Database,viewer:Viewer,track:string,before:number){
 await requireSong(db,viewer,track)
 return (await db.prepare('SELECT c.id,c.body,c.created,coalesce(c.uid=?,0) AS mine,p.nickname,p.avatar FROM comments c LEFT JOIN profiles p ON c.uid=p.uid WHERE c.track=? AND c.created<? ORDER BY c.created DESC LIMIT 50')
 .bind(viewer.uid,track,before).all()).results
}
export async function mutate(req:Request,db:D1Database,bucket:R2Bucket,viewer:Viewer){
 guard(req)
 check(req.headers.get('content-type')?.startsWith('application/json'),'Нужен JSON')
 check(Number(req.headers.get('content-length'))<=300000,'Слишком большой запрос',413)
 const {uid,admin}=viewer
 const body=await req.json<Record<string,unknown>>()
 check(body&&typeof body==='object','Некорректный запрос')
 const {action}=body, id=asText(body.id??'',60), now=Date.now(), ok=()=>json({ok:true})
 const sql=(q:string,...args:(string|number|null)[])=>db.prepare(q).bind(...args)
 if(action==='comment'){
  await requireSong(db,viewer,id)
  const message=asText(body.body,1000,true)
  const anon=body.anon===true || !uid
  if(!anon)check(await sql('SELECT uid FROM profiles WHERE uid=?',uid).first(),'Сначала выбери ник',403)
  check(await sql('SELECT id FROM tracks WHERE id=?',id).first(),'Трек удалён',404)
  await limit(db,req,'comments',uid,10,60000)
  await sql('INSERT INTO comments(id,track,uid,body,created) VALUES(?,?,?,?,?)',crypto.randomUUID(),id,anon?null:uid,message,now).run()
  return ok()
 }
 check(uid,'Сначала войди в аккаунт',401)
 if(action==='privacy'){
  await sql('UPDATE profiles SET anonymous=? WHERE uid=?',Number(body.anonymous===true),uid).run()
  return ok()
 }
 if(action==='profile'){
  const nickname=asText(body.nickname,32,true).normalize('NFKC').trim()
  check(/^[\p{L}\d._ -]{2,32}$/u.test(nickname),'Ник от 2 до 32 символов. Подойдут буквы, цифры, пробел, точка, дефис и _')
  const handle=nickname.toLowerCase().replace(/\s+/g,' ')
  check(!['аноним','анонимно','гость'].includes(handle)&& (admin||!['superstimer','admin','админ'].includes(handle)),'Этот ник недоступен')
  check(!await sql('SELECT uid FROM accounts WHERE username=? AND uid<>?',handle,uid).first()&&(handle!=='solitude'||!!await sql("SELECT uid FROM accounts WHERE username='solitude' AND uid=?",uid).first()),'Этот ник зарезервирован')
  const avatar=asText(body.avatar), background=asText(body.background)
  const old=await sql('SELECT * FROM profiles WHERE uid=?',uid).first<Profile>()
  const query=sql('INSERT INTO profiles(uid,nickname,handle,avatar,background) VALUES(?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET nickname=excluded.nickname,handle=excluded.handle,avatar=excluded.avatar,background=excluded.background',uid,nickname,handle,avatar,background)
  await save(db,bucket,query,{avatar,background},old||{},uid,admin?[sql("INSERT OR REPLACE INTO settings(name,value) VALUES('owner',?)",uid)]:[])
  return ok()
 }
 if(action==='like'){
  if(body.active===true){
   const album=await sql('SELECT id,owner FROM albums WHERE id=? AND singles=0',id).first<{id:string,owner:string}>()
   if(album)check(await canSeeAlbum(db,viewer,album),'Релиз не найден',404)
   else await requireSong(db,viewer,id)
   check(album||await sql('SELECT id FROM tracks WHERE id=?',id).first(),'Релиз не найден',404)
   await sql('INSERT OR IGNORE INTO likes(uid,item,created) VALUES(?,?,?)',uid,id,now).run()
  } else await sql('DELETE FROM likes WHERE uid=? AND item=?',uid,id).run()
  return ok()
 }
 if(action==='uncomment'){
  const result=await sql('DELETE FROM comments WHERE id=? AND (uid=? OR ?=1)',id,uid,Number(admin)).run()
  check(result.meta.changes,'Нет доступа или комментарий удалён',403)
  return ok()
 }
 check(admin||viewer.role==='artist','Для публикации нужен доступ исполнителя',403)
 type StoredAlbum=Album & {owner:string}
 async function editable(key:string){
  const a=await sql('SELECT * FROM albums WHERE id=?',key).first<StoredAlbum>()
  check(a,'Альбом не найден',404)
  check(admin||a.owner===uid,'Можно менять только свои релизы',403)
  return a
 }
 if(action==='album'||action==='track'){
  const title=asText(body.title,80,true), artist=asText(body.artist,70,true), cover=asText(body.cover), background=asText(body.background)
  const item=id||crypto.randomUUID()
  if(action==='album'){
   const prev=id?await editable(id):null
   check(!prev?.singles,'Управляй синглами в разделе треков',403)
   const year=Number(body.year)
   check(Number.isInteger(year)&&year>1900&&year<2200,'Неверный год')
   const query=id?sql('UPDATE albums SET title=?,artist=?,year=?,cover=?,background=? WHERE id=?',title,artist,year,cover,background,id)
    :sql('INSERT INTO albums(id,title,artist,year,cover,background,created,owner) VALUES(?,?,?,?,?,?,?,?)',item,title,artist,year,cover,background,now,uid)
   const description=cleanText(body.description??prev?.description,1200)
   const extra=[sql('UPDATE albums SET description=? WHERE id=?',description,item),bumpLyricIndex(db)]
   if(prev)extra.push(event(db,uid,'version',item,{title:prev.title,artist:prev.artist,cover:prev.cover,year:prev.year,description:prev.description,changed:cover!==prev.cover}))
   await save(db,bucket,query,{cover,background},prev||{},uid,extra)
   touchLyricIndex()
  }else{
   const prev=id?await sql('SELECT * FROM tracks WHERE id=?',id).first<Track & {extra:string}>():null
   check(!id||prev,'Трек удалён',404)
   const source=prev?await editable(prev.album):null
   const dest=asText(body.album??'',60)
   const genre=asText(body.genre??prev?.genre??'',32)
   const video=asText(body.video??prev?.video??'')
   const position=dest?Number(body.position??prev?.position??0):0
   check(Number.isSafeInteger(position)&&position>=0&&position<=9999,'Номер трека должен быть от 1 до 9999')
   const meta=await makeMeta(db,body,prev?.extra)
   const draft=meta.mode==='draft'
   const inputAudio=asText(body.audio??'',100,!draft),lyrics=asText(body.lyrics,50000)
   const audio=prev?.demo && inputAudio==='/api/demo?id='+prev.audio.slice(7,8)?prev.audio:inputAudio
   const duration=Number(body.duration)
   check((duration>0||draft&&!audio&&duration===0)&&Number.isFinite(duration),'Не удалось определить длительность')
   const error=lyricIssue(lyrics,duration)
   check(draft||!error,error)
   const repository=source?.owner||uid
   const target=dest?await editable(dest):await sql('SELECT * FROM albums WHERE singles=1 AND owner=? LIMIT 1',repository).first<StoredAlbum>()
   check(!target||(target.owner||uid)===repository,'Перемещать треки можно только между альбомами одного исполнителя',403)
   const album=target?.id||crypto.randomUUID()
   const demo=prev?.demo && prev.audio===audio ? 1:0
   const query=id?sql('UPDATE tracks SET album=?,title=?,artist=?,duration=?,audio=?,cover=?,background=?,lyrics=?,demo=?,genre=?,video=?,position=? WHERE id=?',album,title,artist,duration,audio,cover,background,lyrics,demo,genre,video,position,id)
    :sql('INSERT INTO tracks(id,album,title,artist,duration,audio,cover,background,lyrics,created,genre,video,position) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',item,album,title,artist,duration,audio,cover,background,lyrics,now,genre,video,position)
   const prep=target?[]:[sql("INSERT INTO albums(id,title,artist,year,cover,background,created,owner,singles) VALUES(?,'Синглы',?,?,'','',?,?,1)",album,artist,new Date().getFullYear(),now,repository)]
   const extra=[sql('UPDATE tracks SET extra=? WHERE id=?',JSON.stringify(meta),item),bumpLyricIndex(db)]
   if(!demo)extra.push(sql('UPDATE albums SET demo=0 WHERE id=?',album))
   if(prev){
    const was=JSON.parse(prev.extra)
    if(!isOpen(was)&&isOpen(meta))extra.push(sql('UPDATE tracks SET created=? WHERE id=?',now,item))
    extra.push(event(db,uid,'version',item,{song:true,restricted:!isOpen(was),changed:cover!==prev.cover,title:prev.title,artist:prev.artist,cover:prev.cover,genre:prev.genre,description:was.description,mood:was.mood,album:prev.album}))
    if(prev.album!==album&&isOpen(was))extra.push(event(db,uid,'removed',prev.album,{title:prev.title}))
   }
   if(!prev||prev.album!==album)extra.push(event(db,uid,'added',album,{track:item}))
   await save(db,bucket,query,{cover,background,audio,video},prev||{},uid,extra,prep)
   touchLyricIndex()
  }
  return json({id:item})
 }
 if(action==='dropTrack'||action==='dropAlbum'||action==='clearDemos'){
  const all=action==='clearDemos', single=action==='dropTrack'
  if(all)check(admin,'Только создатель может убрать демо',403)
  else if(single){
   const t=await sql('SELECT album FROM tracks WHERE id=?',id).first<{album:string}>()
   check(t,'Трек удалён',404)
   await editable(t.album)
  }else check(!(await editable(id)).singles,'Удаляй синглы по одному',403)
  const albums=single?[]:(await (all?sql('SELECT * FROM albums WHERE demo=1'):sql('SELECT * FROM albums WHERE id=?',id)).all<Album>()).results
  const songs=(await (all?sql('SELECT * FROM tracks WHERE demo=1'):single?sql('SELECT * FROM tracks WHERE id=?',id):sql('SELECT * FROM tracks WHERE album=?',id)).all<Track>()).results
  const batch=all?[sql('DELETE FROM tracks WHERE demo=1'),sql('DELETE FROM albums WHERE demo=1 AND NOT EXISTS (SELECT 1 FROM tracks WHERE tracks.album=albums.id)')]:
   [single?sql('DELETE FROM tracks WHERE id=?',id):sql('DELETE FROM albums WHERE id=?',id)]
  if(single&&songs.length&&isOpen(JSON.parse((songs[0] as unknown as {extra:string}).extra)))batch.push(event(db,uid,'removed',songs[0].album,{title:songs[0].title}))
  batch.push(sql('DELETE FROM likes WHERE item NOT IN (SELECT id FROM albums UNION SELECT id FROM tracks)'))
  batch.push(bumpLyricIndex(db))
  await db.batch(batch)
  await clean(db,bucket,[...albums,...songs])
  touchLyricIndex()
  return ok()
 }
 return json({error:'Неизвестная команда'},400)
}

