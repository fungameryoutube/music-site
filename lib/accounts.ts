import {randomBytes,timingSafeEqual,scrypt,createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
import {check,guard,json,limit,Failure,type Viewer} from './storage'

export type Identity=Viewer & {username?:string}
type Account={uid:string,username:string,salt:string,verifier:string,role:string}
const cookie='__Host-stm_session'
const lifetime=60*60*24*30
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
const guest={uid:'',admin:false}
const token=(headers:Headers)=>headers.get('cookie')?.match(/(?:^|;\s*)__Host-stm_session=([a-f0-9]{64})(?:;|$)/)?.[1]
const setCookie=(value:string)=>cookie+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(value?lifetime:0)
const verify=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
const derive=(pass:string,salt:string)=>new Promise<string>((resolve,reject)=>{
 scrypt(pass,Buffer.from(salt,'hex'),32,{N:16384,r:8,p:5,maxmem:33554432},(err,out)=>err?reject(err):resolve(out.toString('hex')))
})
const random=(size:number)=>randomBytes(size).toString('hex')
export function isPublic(env:Cloudflare.Env){return env.MUSIC_PUBLIC==='yes'}
export async function identity(db:D1Database,headers:Headers):Promise<Identity>{
 const value=token(headers)
 if(!value)return guest
 const row=await db.prepare('SELECT a.uid, a.role, a.username FROM signins s JOIN accounts a ON s.uid=a.uid WHERE s.digest=? AND s.expires>?').bind(digest(value),Date.now()).first<Account>()
 return row?{uid:row.uid,admin:row.role==='owner',role:row.role,username:row.username}:guest
}
export function canListen(user:Viewer,env:Cloudflare.Env){
 return isPublic(env)||!!user.uid&&(user.admin||user.role==='artist'||user.role==='listener')
}
export function requireAccess(user:Viewer,env:Cloudflare.Env){
 check(canListen(user,env),'Войди, чтобы открыть музыку',401)
}
export async function needsOwner(db:D1Database){
 return !await db.prepare("SELECT uid FROM accounts WHERE role='owner' LIMIT 1").first()
}
// The class stays closed until the owner sets a word for either role.
const classKey=(role:string)=>'class:'+role
const normalizeWord=(word:string)=>word.normalize('NFKC').trim().toLowerCase()
async function classAccess(db:D1Database,word:string,role:string){
 const key=classKey(role)
 const row=await db.prepare('SELECT value FROM settings WHERE name=?').bind(key).first<{value:string}>()
 if(!row||!word)return null
 const [salt,hash]=row.value.split('.')
 if(!verify(await derive(normalizeWord(word),salt),hash))return null
 // Check that the word hasn't been disabled or rotated while hashing.
 return db.prepare('INSERT OR REPLACE INTO settings(name,value) SELECT ?, (SELECT value FROM settings WHERE name=? AND value=?)').bind(key,key,row.value)
}
async function requestBody(req:Request){
 check(req.headers.get('content-type')?.split(';')[0]==='application/json' && req.body,'Ожидается форма входа')
 const reader=req.body.getReader(), chunks:Uint8Array[]=[]
 let bytes=0
 while(true){
  const next=await reader.read()
  if(next.done)break
  bytes+=next.value.byteLength
  if(bytes>4096){await reader.cancel();throw new Failure('Слишком длинные поля',413)}
  chunks.push(next.value)
 }
 try{
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(!data||typeof data!=='object')throw Error()
  return data as Record<string,unknown>
 }catch{throw new Failure('Заполни форму заново')}
}
export async function authenticate(req:Request,env:Cloudflare.Env){
 guard(req)
 const db=env.DB!
 const body=await requestBody(req)
 const action=body.action
 const existing=token(req.headers)
 if(action==='logout'){
  if(existing)await db.prepare('DELETE FROM signins WHERE digest=?').bind(digest(existing)).run()
  const res=json({ok:true})
  res.headers.set('Set-Cookie',setCookie(''))
  return res
 }
 if(action==='invitation'){
  const who=await identity(db,req.headers)
  check(who.admin,'Только создатель выдаёт приглашения',403)
  await limit(db,req,'invitation',who.uid,12,60000)
  const name=String(body.username||'').normalize('NFKC').trim().toLowerCase()
  check(/^[\p{L}\d._-]{3,30}$/u.test(name)&&!['solitude','superstimer','admin','админ','гость','аноним','анонимно'].includes(name),'Выбери свободный логин от 3 до 30 символов')
  const key='artist-invite:'+name
  if(body.revoke===true){
   await db.prepare('DELETE FROM settings WHERE name=?').bind(key).run()
   return json({ok:true})
  }
  check(!await db.prepare('SELECT uid FROM accounts WHERE username=?').bind(name).first(),'Этот логин занят',409)
  const code=random(15).toUpperCase(),expires=Date.now()+7*86400000
  await db.prepare('INSERT OR REPLACE INTO settings(name,value) VALUES(?,?)').bind(key,expires+'.'+digest(code)).run()
  return json({ok:true,name,code:code.match(/.{5}/g)!.join('-'),expires})
 }
 if(action==='recoveryKey'){
  const current=await identity(db,req.headers)
  check(current.uid,'Войди ещё раз',401)
  await limit(db,req,'setup-recovery',current.uid,5,60000)
  const account=await db.prepare('SELECT * FROM accounts WHERE uid=?').bind(current.uid).first<Account>()
  const old=body.previous
  check(account&&typeof old==='string'&&old.length<=128&&verify(await derive(old,account.salt),account.verifier),'Проверь текущий пароль',403)
  const phrase=typeof body.phrase==='string'?normalizeWord(body.phrase):''
  check(phrase.length>=16&&phrase.length<=128&&phrase!==normalizeWord(old)&&phrase!==current.username,'Придумай отдельную фразу от 16 до 128 символов')
  check(!await classAccess(db,phrase,'artist')&&!await classAccess(db,phrase,'listener'),'Личная фраза должна отличаться от слова класса')
  const salt=random(16),hash=await derive(phrase,salt)
  const saved=await db.prepare('INSERT OR REPLACE INTO settings(name,value) SELECT ?,? FROM accounts WHERE uid=? AND verifier=?').bind('recovery:'+account.uid,salt+'.'+hash,account.uid,account.verifier).run()
  check(saved.meta.changes,'Пароль изменился. Войди ещё раз',409)
  return json({ok:true})
 }
 if(action==='classWord'||action==='unlock'){
  const who=await identity(db,req.headers)
  check(who.uid,'Сначала войди',401)
  const word=typeof body.word==='string'?normalizeWord(body.word):''
  check(word.length<=64,'Слово слишком длинное')
  await limit(db,req,'words',who.uid,10,60000)
  if(action==='unlock'){
   check(who.role==='listener'||who.role==='member','Студия уже доступна')
   const guard=await classAccess(db,word,'artist')
   check(guard,'Проверь слово исполнителя',403)
   await db.batch([guard,db.prepare("UPDATE accounts SET role='artist' WHERE uid=? AND role IN ('listener','member')").bind(who.uid)])
  }else{
   check(who.admin,'Только создатель меняет доступ',403)
   const role=body.role
   check(role==='artist'||role==='listener','Выбери роль')
   const key=classKey(role)
   if(body.disable===true){
    await db.prepare("DELETE FROM settings WHERE name=?").bind(key).run()
   }else{
    check(word.length>=10,'Минимум 10 символов')
    check(!await classAccess(db,word,role==='artist'?'listener':'artist'),'Для разных ролей нужны разные слова')
    const salt=random(16)
    await db.prepare('INSERT OR REPLACE INTO settings(name,value) VALUES(?,?)').bind(key,salt+'.'+await derive(word,salt)).run()
   }
  }
  return json({ok:true})
 }
 check(['register','login','password','recover'].includes(String(action)),'Неизвестное действие')
 await limit(db,req,'auth', '', 16, 60000)
 const pass=body.password
 check(typeof pass==='string' && pass.length>=1 && pass.length<=128,'Введи пароль до 128 символов')
 if(action!=='login')check(pass.trim().length>=10,'Пароль должен содержать минимум 10 символов')
 const next=random(32)
 const now=Date.now()
 const sql=(q:string,...args:(string|number)[])=>db.prepare(q).bind(...args)
 const pending:D1PreparedStatement[]=[]
 let uid:string
 if(action==='password'){
  const current=await identity(db,req.headers)
  check(current.uid,'Сессия истекла. Войди ещё раз',401)
  const account=await sql('SELECT * FROM accounts WHERE uid=?',current.uid).first<Account>()
  const old=body.previous
  check(account&&typeof old==='string'&&old.length<=128&&verify(await derive(old,account.salt),account.verifier),'Проверь старый пароль',403)
  uid=account.uid
  const salt=random(16)
  pending.push(sql('INSERT OR REPLACE INTO settings(name,value) SELECT ?, (SELECT uid FROM accounts WHERE uid=? AND verifier=?)','change:'+uid,uid,account.verifier),sql('DELETE FROM settings WHERE name=?','change:'+uid),sql('UPDATE accounts SET verifier=?,salt=? WHERE uid=?',await derive(pass,salt),salt,uid),sql('DELETE FROM signins WHERE uid=?',uid))
 }else{
  const username=typeof body.username==='string'?body.username.normalize('NFKC').trim():''
  check(/^[\p{L}\d._-]{3,30}$/u.test(username),'В логине нужно от 3 до 30 символов. Подойдут буквы, цифры, дефис, точка и _')
  const name=username.toLowerCase()
  if(action==='recover'){
   await limit(db,req,'recover',name,5,900000)
   await limit(db,new Request(req.url),'recover-login',name,8,900000)
   const row=await sql("SELECT a.uid,a.role,s.value FROM accounts a JOIN settings s ON s.name='recovery:'||a.uid WHERE a.username=?",name).first<{uid:string,role:string,value:string}>()
   const [key,expected]=(row?.value||random(16)+'.'+random(32)).split('.')
   const phrase=typeof body.phrase==='string'?normalizeWord(body.phrase):''
   const correct=verify(await derive(phrase.slice(0,128),key),expected)
   check(row&&correct&&phrase.length<=128,'Проверь логин и личную фразу восстановления',403)
   check(normalizeWord(pass)!==phrase,'Пароль и фраза должны отличаться')
   check(canListen({uid:row.uid,role:row.role,admin:row.role==='owner'},env),'Нет доступа к фонотеке',403)
   uid=row.uid
   const salt=random(16),nameKey='recovery:'+uid
   pending.push(sql('INSERT OR REPLACE INTO settings(name,value) SELECT ?, (SELECT value FROM settings WHERE name=? AND value=?)',nameKey,nameKey,row.value),
    sql('DELETE FROM settings WHERE name=?',nameKey),
    sql('UPDATE accounts SET verifier=?,salt=? WHERE uid=?',await derive(pass,salt),salt,uid),
    sql('DELETE FROM signins WHERE uid=?',uid))
  }else if(action==='register'){
   const invite=typeof body.invite==='string'?body.invite.replace(/[\s-]/g,'').toUpperCase():''
   const word=typeof body.invite==='string'?body.invite:''
   const owner=!!invite&&!!env.MUSIC_ENROLL_HASH&&verify(digest(invite),env.MUSIC_ENROLL_HASH)
   const solo=!!invite&&!!env.MUSIC_ARTIST_HASH&&verify(digest(invite),env.MUSIC_ARTIST_HASH)
   check(name!=='solitude'||solo,'Для этого логина нужно личное приглашение',403)
   const key='artist-invite:'+name
   const personal=await sql('SELECT value FROM settings WHERE name=?',key).first<{value:string}>()
   let role='member'
   if(owner){
    check(await needsOwner(db),'Код уже использован. Войди с паролем',409)
    role='owner'
   }else if(solo){
    check(name==='solitude','Логин не совпадает с приглашением',403)
    role='artist'
   }else if(personal&&Number(personal.value.split('.')[0])>now){
    check(verify(digest(invite),personal.value.split('.')[1]),'Для этого логина нужно личное приглашение',403)
    pending.push(sql('INSERT OR REPLACE INTO settings(name,value) SELECT ?, (SELECT value FROM settings WHERE name=? AND value=?)',key,key,personal.value),sql('DELETE FROM settings WHERE name=?',key))
    role='artist'
   }else if(!isPublic(env)||word){
    const studio=await classAccess(db,word,'artist')
    const allowed=studio||await classAccess(db,word,'listener')
    check(allowed,'Проверь код приглашения',403)
    role=studio?'artist':'listener'
    pending.push(allowed)
   }
   check(!['аноним','анонимно','гость'].includes(name)&&(owner||!['superstimer','admin','админ'].includes(name)),'Выбери другой логин')
   const previous=owner?await sql("SELECT value FROM settings WHERE name='owner'").first<{value:string}>():null
   uid=previous?.value||'local-'+random(16)
   const salt=random(16)
   const verifier=await derive(pass,salt)
   // A unique row serializes all attempts to use the one-time invitation.
   if(owner||solo)pending.push(sql("INSERT INTO settings (name,value) VALUES (?,?)",owner?'owner-enrolled':'artist-enrolled',uid))
   pending.push(sql('INSERT INTO accounts(uid,username,salt,verifier,role,created) VALUES(?,?,?,?,?,?)',uid,name,salt,verifier,role,now))
   if(!previous)pending.push(sql("INSERT INTO profiles(uid,nickname,handle,avatar,background) VALUES (?,?,?,'','')",uid,username,name))
   if(owner)pending.push(sql("INSERT OR REPLACE INTO settings(name,value) VALUES('owner',?)",uid))
  }else{
   const account=await sql('SELECT * FROM accounts WHERE username=?',name).first<Account>()
   const verifier=await derive(pass,account?.salt||random(16))
   check(account&&verify(verifier,account.verifier),'Неверный логин или пароль',401)
   check(canListen({...account,admin:account.role==='owner'},env),'Для входа нужен доступ к фонотеке',403)
   uid=account.uid
  }
 }
 if(existing)pending.push(sql('DELETE FROM signins WHERE digest=?',digest(existing)))
 pending.push(sql('DELETE FROM signins WHERE expires<=?',now),sql('INSERT INTO signins(digest,uid,expires) VALUES (?,?,?)',digest(next),uid,now+lifetime*1000))
 try{await db.batch(pending)}
 catch(e){
  if(String(e).includes('NOT NULL constraint failed: settings.value'))throw new Failure('Данные уже изменились. Повтори вход',403)
  if(String(e).includes('UNIQUE constraint failed: settings.name'))throw new Failure('Код уже использован. Войди с паролем',409)
  if(String(e).includes('UNIQUE constraint failed:'))throw new Failure('Этот логин уже занят',409)
  throw e
 }
 const res=json({ok:true})
 res.headers.set('Set-Cookie',setCookie(next))
 return res
}

