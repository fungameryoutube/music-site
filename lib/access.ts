import {createHash,randomBytes,scrypt} from 'node:crypto'
import {check,endpoint,type Viewer} from './storage'
export type Meta={mode:string,description:string,mood:string,until:number,people:string[],hash?:string,salt?:string,challenge?:string,revision?:string}
export const cleanText=(x:unknown,n=120)=>typeof x==='string'?x.trim().slice(0,n):''
export function word(code:string,salt:string){
 return new Promise<string>((resolve,reject)=>scrypt(code,salt,32,{N:16384,r:8,p:1},(err,out)=>err?reject(err):resolve(out.toString('hex'))))
}
export function event(db:D1Database,uid:string,kind:string,ref:string,payload:unknown,key:string=crypto.randomUUID(),replace=false){
 return db.prepare('INSERT OR '+(replace?'REPLACE':'IGNORE')+' INTO activity(key,kind,ref,uid,payload,at) VALUES (?,?,?,?,?,?)').bind(key,kind,ref,uid,JSON.stringify(payload),Date.now())
}
export const isOpen=(m:Partial<Meta>)=>!m.mode||m.mode==='public'||m.mode==='schedule'&&Number(m.until)<=Date.now()
export async function makeMeta(db:D1Database,b:Record<string,unknown>,old?:string){
 const prev:Partial<Meta>=JSON.parse(old||'{}')
 const mode=cleanText(b.mode||prev.mode||'public')
 check(['public','draft','schedule','code','link','people','challenge'].includes(mode),'Выбери тип доступа')
 const m:Meta={mode,mood:cleanText(b.mood??prev.mood,30),description:cleanText(b.description??prev.description,1200),people:[],until:0}
 if(mode==='schedule'){
  m.until=Number(b.until)
  check(Number.isSafeInteger(m.until)&&m.until>0&&(m.until>Date.now()||prev.until===m.until),'Выбери дату в будущем')
 }
 if(mode==='people'||mode==='draft'){
  const users=cleanText(b.people,500).toLowerCase().split(/[,\s]+/).filter(Boolean)
  const {results}=await db.prepare('SELECT username FROM accounts').all<{username:string}>()
  check(users.every(u=>results.some(r=>r.username===u)),'Проверь логины приглашённых')
  check(users.length||mode==='draft','Введи логины для доступа')
  m.people=users
 }
 if(['code','link','challenge'].includes(mode)){
  const token=cleanText(b.code,160).normalize('NFKC').toLowerCase()
  if(mode==='challenge'){
   m.challenge=cleanText(b.challenge,160)
   check(m.challenge,'Введи вопрос')
  }
  if(!token&&prev.mode===mode&&prev.hash){
   m.salt=prev.salt;m.hash=prev.hash;m.revision=prev.revision
  }else{
   check(token.length>=(mode==='challenge'?1:mode==='link'?24:6),'Введи код минимум из 6 символов')
   m.salt=randomBytes(16).toString('hex');m.hash=await word(token,m.salt)
   m.revision=crypto.randomUUID()
  }
 }
 return m
}
export function policy(db:D1Database,user:Viewer){
 return db.prepare("SELECT username, (SELECT json_group_array(payload) FROM activity WHERE kind='grant' AND uid=accounts.uid) AS grants FROM accounts WHERE uid=?").bind(user.uid).first<{username:string,grants:string}>().then(row=>{
  const allowed=new Set<string>(JSON.parse(row?.grants||'[]').map((x:string)=>JSON.parse(x)))
  return (m:Partial<Meta>,owner:unknown)=>isOpen(m)||user.admin||!!user.uid&&(owner===user.uid||!!row&&!!m.people?.includes(row.username)||!!m.revision&&allowed.has(m.revision))
 })
}
export async function requireSong(db:D1Database,user:Viewer,id:string){
 const t=await db.prepare('SELECT t.extra,a.owner FROM tracks t JOIN albums a ON t.album=a.id WHERE t.id=?').bind(id).first<{extra:string,owner:string}>()
 check(t&&(await policy(db,user))(JSON.parse(t.extra),t.owner),'Трек недоступен',404)
}
export async function canSeeAlbum(db:D1Database,user:Viewer,album:{id:string,owner:unknown}){
 if(user.admin||!!user.uid&&album.owner===user.uid)return true
 const can=await policy(db,user)
 const songs=await db.prepare('SELECT extra FROM tracks WHERE album=?').bind(album.id).all<{extra:string}>()
 return songs.results.some(song=>can(JSON.parse(song.extra),album.owner))
}
export async function mediaGate(db:D1Database,user:Viewer,key:string|null){
 if(!key||user.admin)return
 const url=endpoint+key
 const t=await db.prepare('SELECT id FROM tracks WHERE audio=? OR cover=? OR video=? OR background=?').bind(url,url,url,url).first<{id:string}>()
 if(t){await requireSong(db,user,t.id);return}
 const old=await db.prepare("SELECT ref,json_extract(payload,'$.restricted') AS restricted,uid FROM activity WHERE kind='version' AND json_extract(payload,'$.cover')=? AND json_extract(payload,'$.song')=1 LIMIT 1").bind(url).first<{ref:string,restricted:number,uid:string}>()
 if(old){check(!old.restricted||old.uid===user.uid,'Нет файла',404);await requireSong(db,user,old.ref);return}
 const album=await db.prepare('SELECT id,owner FROM albums WHERE cover=? OR background=?').bind(url,url).first<{id:string,owner:string}>()
 if(album){check(await canSeeAlbum(db,user,album),'Нет файла',404);return}
 const albumVersion=await db.prepare("SELECT ref FROM activity WHERE kind='version' AND json_extract(payload,'$.cover')=? AND coalesce(json_extract(payload,'$.song'),0)=0 LIMIT 1").bind(url).first<{ref:string}>()
 if(albumVersion){
  const previous=await db.prepare('SELECT id,owner FROM albums WHERE id=?').bind(albumVersion.ref).first<{id:string,owner:string}>()
  check(previous&&await canSeeAlbum(db,user,previous),'Нет файла',404)
  return
 }
 const pending=await db.prepare('SELECT uid FROM media WHERE id=? AND used=0').bind(key).first<{uid:string}>()
 check(!pending||pending.uid===user.uid,'Нет файла',404)
}
export const fingerprint=(v:string)=>createHash('sha256').update(v).digest('hex').slice(0,20)

