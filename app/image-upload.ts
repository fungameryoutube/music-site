// Keep a stable in-memory copy while the editor is open. Some mobile pickers
// revoke access to the first file when the second picker opens.
const pending=new WeakMap<File,Promise<ArrayBuffer|null>>()
export function keepPicture(file:File){
 if(!file.size||file.size>10*1048576)throw Error('Выбери непустой файл до 10 МБ')
 if(!pending.has(file))pending.set(file,file.arrayBuffer().catch(()=>null))
 return pending.get(file)!
}

const sent=new WeakMap<File,{url:string,at:number}>()
export async function uploadPicture(file:File,progress?:(percent:number)=>void){
 const previous=sent.get(file)
 if(previous&&Date.now()-previous.at<3600000)return previous.url
 const bytes=await keepPicture(file)
 if(!bytes||bytes.byteLength!==file.size){
  pending.delete(file)
  throw Error('Не удалось прочитать фото. Выбери его заново из памяти устройства')
 }
 for(let attempt=0;attempt<2;attempt++){
  if(attempt){
   progress?.(-1)
   await new Promise(resolve=>setTimeout(resolve,700))
  }else progress?.(0)
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),90000)
  try{
   let response:Response,raw:string
   try{
    response=await fetch('/api/media?kind=image',{
     method:'POST',credentials:'same-origin',signal:controller.signal,
     headers:{'Content-Type':file.type,'x-music-client':'studio-v1','x-file-size':String(bytes.byteLength)},
     body:bytes
    })
    raw=await response.text()
   }catch{
    if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('Устройство без сети. Подключись и повтори сохранение')
    if(!attempt)continue
    throw Error(controller.signal.aborted?'Сервер долго не отвечает. Повтори сохранение':'Передача фото прервалась. Повтори сохранение или выбери файл заново')
   }
   if(!attempt&&[408,502,503,504].includes(response.status))continue
   let data:{url?:string,error?:string}={}
   try{data=JSON.parse(raw)||{}}catch{}
   if(response.ok&&typeof data.url==='string'&&data.url.startsWith('/api/media?key=')){
    sent.set(file,{url:data.url,at:Date.now()})
    progress?.(100)
    return data.url
   }
   if(response.status===401)throw Error('Сессия истекла. Войди снова')
   if(response.status===413)throw Error('Сервер отклонил размер фото. Попробуй файл поменьше')
   throw Error(data.error||'Сервер не принял фото (HTTP '+response.status+'). Повтори сохранение')
  }finally{clearTimeout(timer)}
 }
 throw Error('Не удалось загрузить фото')
}
