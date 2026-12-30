'use client'
import {uploadPicture} from './image-upload'
import React,{useEffect,useRef} from 'react'
import {Heart,Pause,Play,X,UserRound} from 'lucide-react'
export type Notify=(message:string)=>void
export type Change=(action:string,data?:Record<string,unknown>)=>Promise<{id?:string}>
export type Layer={kind:'film'|'invitation'|'world'|'auth'|'profile'|'album'|'track'|'studio'|'video'|'settings'|'security'|'privacy'|'access'|'about'|'options'|'clip'|'lyrics'|'comments'|'queue'|'more'|'full',id?:string,album?:string,at?:number}
export type Open=(v:Layer|null)=>void
export async function read<T>(path='/api/music',options?:RequestInit):Promise<T>{
 const res=await fetch(path,{cache:'no-store',...options})
 if(!res.headers.get('content-type')?.includes('json'))throw Error(res.status===413?'Файл слишком большой':'Нет связи с сервером. Обнови страницу')
 const payload=await res.json() as T & {error?:string}
 if(!res.ok)throw Error(payload.error||'Не удалось сохранить')
 return payload
}
export const post=(action:string,data:Record<string,unknown>={})=>read<{id?:string}>('/api/music',{method:'POST',headers:{'Content-Type':'application/json','x-music-client':'studio-v1'},body:JSON.stringify({...data,action})})
export function upload(file:File,audio:boolean|'video'=false,progress?:(p:number)=>void):Promise<string>{
 if(!audio)return uploadPicture(file,progress)
 return new Promise((resolve,reject)=>{
  const max=90
  if(file.size>max*1048576){reject(Error('Размер файла должен быть до '+max+' МБ'));return}
  const xhr=new XMLHttpRequest()
  xhr.open('POST','/api/media?kind='+(audio==='video'?'video':audio?'audio':'image'))
  xhr.setRequestHeader('x-music-client','studio-v1')
  let type=file.type
  if(audio==='video')type=file.name.toLowerCase().endsWith('.webm')?'video/webm':'video/mp4'
  else if(audio){
   const ext=file.name.split('.').pop()?.toLowerCase()||''
   type=({mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',flac:'audio/flac',ogg:'audio/ogg',opus:'audio/ogg',webm:'audio/webm',aac:'audio/aac'} as Record<string,string>)[ext]||type
  }
  xhr.setRequestHeader('Content-Type',type)
  xhr.setRequestHeader('x-file-size',String(file.size))
  xhr.upload.onprogress=e=>{if(e.lengthComputable)progress?.(Math.round(100*e.loaded/e.total))}
  xhr.onload=()=>{
   try{
    const r=JSON.parse(xhr.responseText)
    if(xhr.status>=200&&xhr.status<300&&r.url)resolve(r.url)
    else reject(Error(r.error||'Не удалось загрузить файл'))
   }catch{reject(Error(xhr.status===413?'Превышен размер файла':'Сбой при загрузке файла'))}
  }
  xhr.onerror=()=>reject(Error(navigator.onLine===false?'Устройство без сети':'Загрузка прервалась. Повтори сохранение'))
  xhr.send(file)
 })
}
export function Icon({title,children,onClick,active=false,className='',disabled=false}:{title:string,children:React.ReactNode,onClick?:()=>void,active?:boolean,className?:string,disabled?:boolean}){
 return <button type="button" className={'icon '+className+(active?' active':'')} aria-label={title} title={title} onClick={onClick} disabled={disabled}>{children}</button>
}
export function Like({active,click,style=''}:{active:boolean,click:()=>void,style?:string}){
 return <Icon title={active?'Убрать из избранного':'В избранное'} onClick={click} active={active} className={'like '+style}><Heart size={21} fill={active?'currentColor':'none'}/></Icon>
}
export function State({playing,size=20}:{playing:boolean,size?:number}){
 return playing?<Pause size={size} fill="currentColor" strokeWidth={2.5}/>:<Play size={size} fill="currentColor" strokeWidth={2.2} style={{transform:'translateX(1px)'}}/>
}
export const artFallback='/art/blue.webp'
export function keepArt(e:React.SyntheticEvent<HTMLImageElement>){
 const el=e.currentTarget
 if(!el.src.endsWith(artFallback))el.src=artFallback
}
export function Avatar({url,name}:{url?:string|null,name?:string|null}){
 const [broken,setBroken]=React.useState(false)
 React.useEffect(()=>setBroken(false),[url])
 return url&&!broken?<img className="avatar" src={url} alt="" onError={()=>setBroken(true)}/>:<span className="avatar">{name?name.charAt(0).toUpperCase():<UserRound size={19}/>}</span>
}
export function Modal({title,children,close,wide=false,extra='',locked=false}:{title:string,children:React.ReactNode,close:()=>void,wide?:boolean,extra?:string,locked?:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const el=ref.current!
  el.showModal()
  const previous=document.body.style.overflow
  document.body.style.overflow='hidden'
  return ()=>{el.close();document.body.style.overflow=previous}
 },[])
 return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!locked)close()}} onClick={e=>{if(e.target===ref.current&&!locked)close()}} className={(wide?'wide ':'')+extra}>
  <div className="inside">
   <div className="dialogHead"><h2>{title}</h2><Icon className="close" title="Закрыть" onClick={close} disabled={locked}><X size={21}/></Icon></div>
   {children}
  </div>
 </dialog>
}
export const msg=(err:unknown)=>err instanceof Error?err.message:'Ошибка. Попробуй ещё раз'


export function About({close}:{close:()=>void}){
 return <Modal title="О проекте" close={close} extra="aboutDialog">
  <img src="/art/tape.webp" className="aboutArt" alt="Кассета superstimer"/>
  <div className="stack">
   <h3>superstimer — закрытая фонотека</h3>
   <p>Здесь мы собираем свои треки и альбомы. Слушай, читай текст в такт музыке и оставляй комментарии. Сердечко сохранит трек или альбом в твоём избранном.</p>
   <p>Для регистрации нужен код приглашения или секретное слово класса. Слово исполнителя открывает студию, где можно выпустить свой сингл или собрать альбом.</p>
   <small>© superstimer</small>
  </div>
 </Modal>
}

export type Bag=Record<string,any>
export const worldPost=(op:string,fields:Bag={})=>read<Bag>('/api/world',{method:'POST',headers:{'Content-Type':'application/json','x-music-client':'studio-v1'},body:JSON.stringify({...fields,op})})
export const stampDate=(ms:number)=>new Date(ms).toLocaleString('ru-RU',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
export const inputDate=(ms:number)=>ms?new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16):''
