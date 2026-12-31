'use client'
import React,{lazy,Suspense,useEffect,useState} from 'react'
import {Info,ChevronRight,Settings2,ShieldCheck,Lock,AudioLines,Eye,EyeOff,KeyRound,LoaderCircle,LockKeyhole,LogOut,UserRound,Check} from 'lucide-react'
import {Liquid} from './liquid'
const Stage=lazy(()=>import('./stage').then(m=>({default:m.Stage})))
import {Avatar,Modal,read,msg,type Change,type Open,type Notify} from './ui'
import {roleName,type Catalog} from '@/lib/music'

type Mode='recover'|'register'|'login'|'password'
const session=(body:Record<string,unknown>)=>read<{ok:boolean}>('/api/session',{method:'POST',headers:{'Content-Type':'application/json','x-music-client':'studio-v1'},body:JSON.stringify(body)})
function Password({id,label,auto}:{id:string,label:string,auto:string}){
 const [show,set]=useState(false)
 return <label className="accountField">{label}
  <span className="entry"><LockKeyhole size={18}/><input name={id} type={show?'text':'password'} placeholder={auto==='off'?'От 16 символов':auto==='new-password'?'Минимум 10 символов':'Введи пароль'} maxLength={128} minLength={auto==='off'?16:auto==='new-password'?10:1} required autoComplete={auto}/>
   <button type="button" className="icon" aria-label={show?'Скрыть пароль':'Показать пароль'} onClick={()=>set(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button>
  </span>
 </label>
}
export function SignForm({first=false,publicMode=false,password=false}:{first?:boolean,publicMode?:boolean,password?:boolean}){
 const [mode,change]=useState<Mode>(password?'password':first?'register':'login')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [inviteOpen,setInviteOpen]=useState(false)
 const [ok,setOk]=useState(false)
 const registering=mode==='register',recover=mode==='recover'
 const [login,setLogin]=useState('')
 useEffect(()=>{
  if(password)return
  const visit=()=>{
   const [route,raw]=location.hash.split('/')
   if(route==='#register'){
    change('register');setInviteOpen(true)
    try{setLogin(decodeURIComponent(raw||'').slice(0,30))}catch{setLogin('')}
   }else if(route==='#recover')change('recover')
   else if(route==='#login')change('login')
   setError('')
  }
  visit()
  window.addEventListener('hashchange',visit)
  return ()=>window.removeEventListener('hashchange',visit)
 },[password,publicMode])
 function swap(m:Mode){
  if(busy)return
  setError('');change(m)
  if(!publicMode)history.replaceState(null,'','#'+m)
 }
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const form=new FormData(e.currentTarget)
  setError('')
  const params=Object.fromEntries(form.entries()) as Record<string,string>
  if(mode!=='login'&&params.password!==params.confirmation){setError('Пароли не совпали');return}
  delete params.confirmation
  setBusy(true)
  try{
   await session({...params,action:mode})
   const check=await read<{signedIn:boolean}>('/api/session')
   if(!check.signedIn)throw Error('Разреши cookies для этого сайта и войди снова')
   if(password)setOk(true)
   else{
    if(/^#(register|login|recover)/.test(window.location.hash))history.replaceState(null,'',recover?'/#renew-recovery':'/')
    window.location.reload()
   }
  }catch(err){setError(msg(err))}finally{setBusy(false)}
 }
 if(ok)return <p className="success"><Check size={19}/> Пароль изменён. На остальных устройствах выполнен выход</p>
 return <div className="signForm">
  {!password&&<>
   <h1>{registering?'Регистрация':recover?'Новый пароль':'Вход'}</h1>
   <p>{recover?'Введи личную фразу из раздела «Безопасность». После смены пароля задай новую фразу.':registering?publicMode?'Придумай логин и пароль':first?'Для первого входа нужен код владельца':'Введи код приглашения или секретное слово класса':publicMode?'Войди, чтобы сохранить избранное':'Войди, чтобы слушать треки и собирать плейлисты'}</p>
  </>}
  <form method="post" key={mode} onSubmit={submit}>
   {!password&&<label className="accountField">Логин
    <span className="entry"><UserRound size={18}/><input name="username" value={login} onChange={e=>setLogin(e.target.value)} placeholder={registering?'Придумай логин':'Введи логин'} required minLength={3} maxLength={30} autoComplete="username" autoCapitalize="none" spellCheck={false}/></span>
   </label>}
   {password&&<Password id="previous" label="Текущий пароль" auto="current-password"/>}
   {recover&&<Password id="phrase" label="Личная фраза восстановления" auto="off"/>}
   <Password id="password" label={password||recover?'Новый пароль':'Пароль'} auto={mode==='login'?'current-password':'new-password'}/>
   {mode!=='login'&&<Password id="confirmation" label="Повтори пароль" auto="new-password"/>}
   {registering&&publicMode&&!inviteOpen&&<button type="button" className="link" onClick={()=>setInviteOpen(true)}>У меня есть приглашение</button>}
   {registering&&(!publicMode||inviteOpen)&&<label className="accountField">{first?'Код владельца':'Код приглашения'}
    <span className="entry"><KeyRound size={18}/><input name="invite" type="text" autoComplete="one-time-code" placeholder="Код или секретное слово" maxLength={64} required spellCheck={false} autoCapitalize="none"/></span>
   </label>}
   {error&&<p role="alert" className="error">{error}</p>}
   <button type="submit" disabled={busy} className="primary">{busy?<LoaderCircle className="spin" size={19}/>:null}{registering?'Создать аккаунт':recover?'Восстановить доступ':password?'Сохранить пароль':'Войти'}</button>
  </form>
  {mode==='login'&&<button type="button" className="switchAccount" onClick={()=>swap('recover')}>Забыл пароль?</button>}
  {recover&&<button type="button" className="switchAccount" onClick={()=>swap('login')}>Вернуться ко входу</button>}
  {!password&&!recover&&<button type="button" className="switchAccount" onClick={()=>swap(registering?'login':'register')}>{registering?'Уже есть аккаунт? ':'Есть приглашение? '}<b>{registering?'Войти':'Регистрация'}</b></button>}
 </div>
}
export function Gate({first}:{first:boolean}){

 return <main className="entrance">
  <Liquid/>
  <Suspense fallback={null}><Stage/></Suspense>
  <div className="gateArt" aria-hidden="true"><img src="/art/tape.webp" alt="" fetchPriority="high"/></div>
  <div className="accessPane">
   <div className="brand"><img src="/favicon.svg" alt=""/>superstimer</div>
   <SignForm first={first}/>
   <div className="gateFoot spread"><span className="privateStamp"><LockKeyhole size={15}/> Закрытая фонотека</span>
   </div>
  </div>

 </main>
}
export function AccountOptions({username}:{username?:string}){
 return <div className="stack privacy">
  <Recovery/>
  <h3>Изменить пароль</h3>
  {username&&<small>Твой логин — {username}</small>}
  <SignForm password/>
 </div>
}

type AccountProps={data:Catalog,open:Open,change:Change,notify:Notify}
export function ProfileMenu({data,open}:AccountProps){
 const user=data.profile
 const [error,setError]=useState('')
 const [busy,wait]=useState(false)
 const logout=async()=>{
  wait(true)
  try{await session({action:'logout'});window.location.replace('/')}
  catch(e){setError(msg(e));wait(false)}
 }
 return <Modal title="Профиль" close={()=>open(null)} extra="profilePanel">
  <div className="accountBanner" style={{backgroundImage:'linear-gradient(0deg,#060a18ea,transparent),url("'+(user?.background||'/art/night.webp')+'")'}}>
   <Avatar url={user?.avatar} name={user?.nickname}/>
   <div className="info"><strong>{user?.nickname||data.username}</strong><small>{roleName(data.role)}</small></div>
  </div>
  <div className="menu stack">
   <button onClick={()=>open({kind:'world',album:'profile'})}><AudioLines/>Музыкальный профиль<ChevronRight/></button>
   <button onClick={()=>open({kind:'world',album:'settings'})}><Settings2/>Главная и анимации<ChevronRight/></button>
   {data.studio&&<button onClick={()=>open({kind:'studio'})}><AudioLines/>Студия<ChevronRight/></button>}
   <button onClick={()=>open({kind:'settings'})}><Settings2/>Настройки профиля<ChevronRight/></button>
   <button onClick={()=>open({kind:'security'})}><ShieldCheck/>Безопасность<ChevronRight/></button>
   <button onClick={()=>open({kind:'privacy'})}><Lock/>Конфиденциальность<ChevronRight/></button>
   {(data.admin||!data.studio)&&<button onClick={()=>open({kind:'access'})}><KeyRound/>{data.admin?'Доступ для класса':'Стать исполнителем'}<ChevronRight/></button>}
   <button onClick={()=>open({kind:'about'})}><Info/>О проекте<ChevronRight/></button>
   <button disabled={busy} className="danger" onClick={logout}><LogOut/>Выйти</button>
  </div>
  {error&&<p role="alert" className="error">{error}</p>}
 </Modal>
}
export function Privacy({data,open,change,notify}:AccountProps){
 const [busy,setBusy]=useState(false),[error,set]=useState('')
 const enabled=!!data.profile?.anonymous
 async function save(){
  setBusy(true)
  try{await change('privacy',{anonymous:!enabled});set('')}
  catch(e){set(msg(e))}finally{setBusy(false)}
 }
 const [cleared,clear]=useState(false)
 return <Modal title="Конфиденциальность" close={()=>open({kind:'profile'})}>
  <div className="stack privacy">
   <div className="spread"><b>Анонимные комментарии</b><button role="switch" aria-label="Анонимные комментарии" aria-checked={enabled} disabled={busy} className="switch" onClick={save}><i/></button></div>
   <p>Новые комментарии по умолчанию {enabled?'скрывают твой ник и аватар':'показывают твой ник и аватар'}. Это можно изменить перед отправкой.</p>
   <h3>Подборки</h3>
   <p>Подборки учитывают избранное и недавние прослушивания на этом устройстве. Избранное видно только тебе.</p>
   <button type="button" className="secondary" disabled={cleared} onClick={()=>{
    try{localStorage.removeItem('stm.recent.'+data.username);window.dispatchEvent(new Event('stm-clear-recent'));clear(true);notify('История очищена')}
    catch{set('Не удалось очистить историю')}
   }}>{cleared?'История очищена':'Очистить историю на устройстве'}</button>
   {error&&<p role="alert" className="error">{error}</p>}
  </div>
 </Modal>
}
export function Access({data,open}:AccountProps){
 const [role,setRole]=useState('artist')
 const [words,setWords]=useState(data.words)
 const [word,update]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const active=words.includes(role)
 async function save(disable=false){
  if(busy)return
  setBusy(true);setError('');setNotice('')
  try{
   if(!data.admin){
    await session({action:'unlock',word})
    window.location.replace('/#mine');window.location.reload();return
   }
   await session({action:'classWord',role,word,disable})
   // Always reflect the current server setting after a change.
   const latest=await read<Catalog>()
   setWords(latest.words)
   window.dispatchEvent(new CustomEvent('stm-words',{detail:latest.words}))
   update('')
   setNotice(disable?'Регистрация по этому слову закрыта':'Слово сохранено. Передай его только тем, кого хочешь пригласить')
  }catch(e){setError(msg(e))}
  finally{setBusy(false)}
 }
 return <Modal title={data.admin?'Доступ для класса':'Стать исполнителем'} close={()=>open({kind:'profile'})} locked={busy}>
  {data.admin&&<Invitations/>}
  <form className="stack privacy" onSubmit={e=>{e.preventDefault();save()}}>
   {data.admin?<><div className="segments">
    {['artist','listener'].map(r=><button type="button" key={r} aria-pressed={r===role} disabled={busy} onClick={()=>{setRole(r);update('');setNotice('');setError('')}}>{roleName(r)}</button>)}
   </div>
   <p>{role==='artist'?'Исполнители слушают музыку и могут загружать, менять и удалять свои треки и альбомы.':'Слушатели могут слушать, комментировать и добавлять музыку в избранное.'}</p>
   <b>Регистрация по слову {active?'открыта':'закрыта'}</b>
   <p>По одному слову смогут зарегистрироваться несколько человек. Если отключить или сменить слово, созданные аккаунты сохранят доступ.</p></>:<p>Введи слово исполнителя от создателя фонотеки. Откроется студия для твоих треков и альбомов.</p>}
   <label className="accountField">{active?'Новое секретное слово':'Секретное слово'}
    <span className="entry"><KeyRound size={18}/><input autoComplete="off" type="text" required minLength={10} maxLength={64} placeholder="Минимум 10 символов" value={word} onChange={e=>update(e.target.value)}/></span>
   </label>
   {error&&<p role="alert" className="error">{error}</p>}
   {notice&&<p role="status" className="success">{notice}</p>}
   <button disabled={busy} className="primary">{!data.admin?'Открыть студию':active?'Сменить слово':'Открыть регистрацию по слову'}</button>
   {data.admin&&active&&<button disabled={busy} type="button" className="link danger" onClick={()=>save(true)}>Отключить слово</button>}
  </form>
 </Modal>
}
export function InvitationGate({name,username,close}:{name:string,username?:string,close:()=>void}){
 const [joining,join]=useState(false)
 const same=name&&name.toLowerCase()===username?.toLowerCase()
 return <Modal title="Приглашение в superstimer" close={close} extra="inviteGate">
  {joining||!username?<SignForm/>:<div className="stack privacy">
   <h3>Сейчас ты в аккаунте @{username}</h3>
   <p>{same?'Ты уже вошёл под этим логином. Повторно регистрироваться не нужно.':'Здесь можно '+(name?'зарегистрировать @'+name:'создать новый аккаунт')+'. После успешной регистрации браузер переключится на новый аккаунт.'}</p>
   {!same&&<button className="primary" onClick={()=>join(true)}>Перейти к регистрации</button>}
   <button className="secondary" onClick={close}>Остаться в @{username}</button>
  </div>}
 </Modal>
}
function Recovery(){
 const [active,set]=useState<boolean>(),[busy,wait]=useState(false),[error,fail]=useState(''),[note,tell]=useState('')
 useEffect(()=>{read<{recovery:boolean}>('/api/session').then(r=>set(r.recovery)).catch(e=>fail(msg(e)))},[])
 return <details className="safeBox" open={active===false||!!note||!!error}>
  <summary>Фраза восстановления {active?'· настроена':active===false?'· не задана':''}</summary>
  <form className="stack" onSubmit={async e=>{
   e.preventDefault()
   const el=e.currentTarget,fields=new FormData(el)
   fail('');tell('')
   if(fields.get('phrase')!==fields.get('repeat')){fail('Фразы не совпадают');return}
   wait(true)
   try{
    await session({action:'recoveryKey',previous:fields.get('previous'),phrase:fields.get('phrase')})
    set(true);el.reset();tell('Фраза сохранена. Старая больше не действует.')
    el.closest('details')?.setAttribute('open','')
   }catch(e){fail(msg(e))}finally{wait(false)}
  }}>
   <p>Придумай несколько случайных слов, от 16 символов. Сохрани их в надёжном месте. Фраза действует один раз. Слово класса знают другие, здесь его использовать нельзя.</p>
   <Password id="previous" label="Текущий пароль" auto="current-password"/>
   <Password id="phrase" label="Личная фраза" auto="off"/>
   <Password id="repeat" label="Повтори фразу" auto="off"/>
   <button className="secondary" disabled={busy}>{active?'Заменить фразу':'Сохранить фразу'}</button>
  </form>
  {note&&<p role="status" className="success">{note}</p>}
  {error&&<p role="alert" className="error">{error}</p>}
 </details>
}
function Invitations(){
 const [name,set]=useState(''),[result,save]=useState<{name:string,code:string,expires:number}>()
 const [busy,wait]=useState(false),[message,notify]=useState('')
 async function issue(revoke=false){
  if(!name.trim()||busy)return
  if(revoke&&!window.confirm('Отозвать приглашение для '+name+'?'))return
  wait(true);notify('')
  try{
   const next=await read<{name:string,code:string,expires:number}>('/api/session',{method:'POST',headers:{'Content-Type':'application/json','x-music-client':'studio-v1'},body:JSON.stringify({action:'invitation',username:name,revoke})})
   save(revoke?undefined:next)
   if(revoke)notify('Активного приглашения для этого логина больше нет')
  }catch(e){notify(msg(e))}finally{wait(false)}
 }
 const url=result?location.origin+'/#register/'+encodeURIComponent(result.name):''
 return <details className="safeBox">
  <summary>Личное приглашение исполнителя</summary>
  <form className="stack" onSubmit={e=>{e.preventDefault();issue()}}>
   <p>Только для нового логина. Действует 7 дней и заменяет предыдущий код для этого логина. Скопируй его до закрытия окна.</p>
   <label className="accountField">Логин исполнителя<span className="entry"><UserRound size={18}/><input autoComplete="off" disabled={busy} minLength={3} maxLength={30} required value={name} onChange={e=>{set(e.target.value);save(undefined);notify('')}}/></span></label>
   {result?<><b>{result.code}</b><small>{url}</small><button type="button" className="primary" onClick={async()=>{try{await navigator.clipboard.writeText(url+'\n'+result.code);notify('Ссылка и код скопированы')}catch{notify('Выдели и скопируй ссылку и код вручную')}}}>Скопировать приглашение</button></>:<button className="primary" disabled={busy}>Создать одноразовый код</button>}
   {name&&<button className="link" type="button" disabled={busy} onClick={()=>issue(true)}>Отозвать код</button>}
   {message&&<p role="status">{message}</p>}
  </form>
 </details>
}
