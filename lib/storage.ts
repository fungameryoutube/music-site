export class Failure extends Error {
 constructor(message:string,public status=400){super(message)}
}
export function check(value:unknown,message:string,status=400):asserts value{
 if(!value)throw new Failure(message,status)
}
export function json(data:unknown,status=200){
 return Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
}
export function handleError(err:unknown){
 if(err instanceof Failure)return json({error:err.message},err.status)
 if(String(err).includes('UNIQUE constraint failed: profiles.handle'))return json({error:'Этот ник уже занят'},409)
 if(String(err).includes('FOREIGN KEY constraint failed'))return json({error:'Запись уже удалена. Обнови страницу'},409)
 console.error('Music server:',err instanceof Error?err.message:'request failed')
 return json({error:'Не удалось выполнить запрос. Попробуй ещё раз'},500)
}
export type Viewer={uid:string,admin:boolean,role?:string}
export const endpoint='/api/media?key='
export function guard(req:Request){
 check(req.headers.get('x-music-client')==='studio-v1' && req.headers.get('sec-fetch-site')!=='cross-site','Запрос с другого сайта отклонён',403)
}
export async function limit(db:D1Database,req:Request,purpose:string,uid:string,max:number,period:number){
 const source=req.headers.get('cf-connecting-ip')||uid||'unknown'
 const slot=Math.floor(Date.now()/period)
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(purpose+'|'+source+'|'+slot))),x=>x.toString(16).padStart(2,'0')).join('')
 const result=await db.prepare('INSERT INTO throttle (id,until,hits) VALUES (?,?,1) ON CONFLICT(id) DO UPDATE SET hits=hits+1 WHERE hits<?').bind(id,(slot+1)*period,max).run()
 check(result.meta.changes>0,'Слишком много запросов. Попробуй чуть позже',429)
 if(Math.random()<.08)await db.prepare('DELETE FROM throttle WHERE until < ?').bind(Date.now()).run()
}
type Saved = {avatar?:string,cover?:string,background?:string,audio?:string,video?:string}
function keys(obj:Saved){
 return [obj.avatar,obj.cover,obj.background,obj.audio,obj.video].filter((x):x is string=>!!x&&x.startsWith(endpoint)).map(x=>x.slice(endpoint.length))
}
export async function clean(db:D1Database,bucket:R2Bucket,prev:Saved[],keep:Saved={}){
 const safe=new Set(keys(keep)), gone=prev.flatMap(keys).filter(x=>!safe.has(x))
 if(!gone.length)return
 try{
  for(let n=0;n<gone.length;n+=50){
   const ids=gone.slice(n,n+50)
   await bucket.delete(ids)
   await db.batch(ids.map(k=>db.prepare('DELETE FROM media WHERE id=?').bind(k)))
  }
 }catch(e){console.error('Не удалось очистить старые файлы')}
}
export async function save(db:D1Database,bucket:R2Bucket,query:D1PreparedStatement,record:Saved,prev:Saved,uid:string,extras:D1PreparedStatement[]=[],before:D1PreparedStatement[]=[]){
 const batch=[...before,query,...extras],seen=new Set<string>()
 for(const key of ['cover','avatar','background','audio','video'] as const){
  const value=record[key]
  if(!value||value===prev[key])continue
  check(value.startsWith(endpoint),'Загрузи файл заново')
  const id=value.slice(endpoint.length)
  check(!seen.has(id),'Файл уже выбран')
  seen.add(id)
  const kind=key==='audio'||key==='video'?key:'image'
  const f=await db.prepare('SELECT id FROM media WHERE id=? AND uid=? AND kind=? AND used=0').bind(id,uid,kind).first()
  check(f,'Выбери файл заново')
  // Only one save may consume a temporary upload. NULL violates NOT NULL and rolls back a racing save.
  batch.push(db.prepare('UPDATE media SET used=CASE WHEN used=0 THEN 1 ELSE NULL END WHERE id=?').bind(id))
 }
 await db.batch(batch)
 await clean(db,bucket,[{...prev,cover:undefined}],record)
}
export async function upload(req:Request,db:D1Database,bucket:R2Bucket,viewer:Viewer){
 guard(req)
 check(viewer.uid,'Сначала войди',401)
 const k=new URL(req.url).searchParams.get('kind')
 const kind=k==='audio'||k==='video'?k:'image'
 check(kind==='image'||viewer.admin||viewer.role==='artist','Для загрузки музыки нужен доступ исполнителя',403)
 const type=req.headers.get('content-type')?.split(';')[0]||''
 const length=Number(req.headers.get('content-length')||req.headers.get('x-file-size'))
 const size=kind==='image'?10:90
 // Finish near-limit image requests without buffering so clients receive the 413
 // instead of a connection reset while the last chunks are still in flight.
 if(req.body&&kind==='image'&&length>size*1048576&&length<=(size+1)*1048576){
  await limit(db,req,'oversize-image',viewer.uid,12,3600000)
  const reader=req.body.getReader()
  let bytes=0
  try{
   while(bytes<=length){
    const chunk=await reader.read()
    if(chunk.done)break
    bytes+=chunk.value.byteLength
   }
  }finally{reader.releaseLock()}
 }
 check(req.body&&Number.isSafeInteger(length)&&length>0&&length<=size*1048576,'Размер файла должен быть до '+size+' МБ',413)
 const types=kind==='video'?['video/mp4','video/webm']:kind==='audio'?['audio/mp3','audio/mpeg','audio/flac','audio/x-flac','audio/ogg','audio/mp4','audio/x-m4a','audio/aac','audio/x-wav','audio/wav','audio/webm']:['image/jpeg','image/webp','image/png','image/gif','image/avif','image/bmp']
 check(types.includes(type),'Неподдерживаемый тип файла')
 await limit(db,req,kind,viewer.uid,viewer.admin?300:viewer.role==='artist'?60:12,3600000)
 const id=crypto.randomUUID()
 const stream=new FixedLengthStream(length)
 const transfer=req.body.pipeTo(stream.writable)
 // Prevent an early disconnect from becoming an unhandled rejection while R2 is reading.
 transfer.catch(()=>{})
 let body:ArrayBuffer|ReadableStream=stream.readable
 if(kind==='image'){
  body=await new Response(stream.readable).arrayBuffer()
  const b=new Uint8Array(body), chars=(start:number,n:number)=>String.fromCharCode(...b.slice(start,start+n))
  check(type==='image/jpeg' ? b[0]===255&&b[1]===216&&b[2]===255 : type==='image/png' ? b[0]===137&&chars(1,3)==='PNG' : type==='image/gif'?['GIF87a','GIF89a'].includes(chars(0,6)):
   type==='image/bmp'?chars(0,2)==='BM':type==='image/avif'?chars(4,4)==='ftyp'&&/avif|avis/.test(chars(8,40)):
   chars(0,4)==='RIFF'&&chars(8,4)==='WEBP','Это не изображение')
 }
 await Promise.all([bucket.put(id,body,{httpMetadata:{contentType:type}}),transfer])
 try{
  await db.prepare('INSERT INTO media (id,uid,kind,created) VALUES (?,?,?,?)').bind(id,viewer.uid,kind,Date.now()).run()
 }catch(err){await bucket.delete(id);throw err}
 const old=await db.prepare('SELECT id FROM media WHERE used=0 AND created<? LIMIT 15').bind(Date.now()-86400000).all<{id:string}>()
 if(old.results.length) await clean(db,bucket,old.results.map(x=>({cover:endpoint+x.id})))
 return json({url:endpoint+id})
}
export async function stream(req:Request,bucket:R2Bucket){
 const key=new URL(req.url).searchParams.get('key')
 check(key&&/^[a-f0-9-]{36}$/.test(key),'Нет файла',404)
 const file=await bucket.head(key)
 check(file,'Файл не найден',404)
 const headers=new Headers({
  'Cache-Control':'private, no-store', ETag:file.httpEtag,
  'Content-Type':file.httpMetadata?.contentType||'application/octet-stream',
  'Content-Length':String(file.size),'X-Content-Type-Options':'nosniff',
  'Accept-Ranges':'bytes','Content-Security-Policy':"default-src 'none'; media-src 'self'; sandbox"
 })
 if(req.method==='HEAD')return new Response(null,{headers})
 const range=req.headers.get('range')
 let options:R2GetOptions|undefined
 if(range){
  const match=range.match(/^bytes=(\d*)-(\d*)$/)
  const start=match?.[1]?Number(match[1]):Math.max(file.size-Number(match?.[2]),0)
  const end=match?.[1]&&match[2]?Math.min(Number(match[2]),file.size-1):file.size-1
  if(!match||!Number.isSafeInteger(start)||start>end||start>=file.size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+file.size}})
  options={range:{offset:start,length:end-start+1}}
  headers.set('Content-Length',String(end-start+1))
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+file.size)
 }
 const obj=await bucket.get(key,options)
 check(obj&&'body' in obj,'Файл не найден',404)
 return new Response(obj.body,{headers,status:options?206:200})
}

