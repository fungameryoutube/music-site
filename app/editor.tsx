'use client'
import {keepPicture} from './image-upload'
import {VideoPreview} from './video'
import {AccountOptions,SignForm,Access,ProfileMenu,Privacy} from './account'
import React,{useEffect,useRef,useState} from 'react'
import {Clapperboard,Plus,BookOpen,Trash2,Pencil,Music2,LogOut,UserRound,ImagePlus,FileMusic,FileText,Clock3,Download,RotateCcw,LoaderCircle,X,Mic2,ChevronDown,ChevronRight,CloudUpload} from 'lucide-react'
import {type Catalog,genres,moods,accessNames,albumOrder,imageFor,bgFor,numTracks,clock,stamp,example,lyricIssue,parseLyrics,cueIndex,hasClip} from '@/lib/music'
import {canSaveEditedLyrics,lyricsAlreadyLoaded,lyricsStateAfterLoad} from '@/lib/lyrics-cache'
import {type Change,type Layer,type Open,type Notify,Modal,Icon,msg,upload,About,inputDate,stampDate,read} from './ui'
type Props={data:Catalog,change:Change,open:Open,layer:Layer,notify:Notify,pause:()=>void}
const fileTypes='image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp'
function useLocal(file:File|null,fallback:string){
 const [url,set]=useState('')
 useEffect(()=>{if(!file){set('');return}const v=URL.createObjectURL(file);set(v);return()=>URL.revokeObjectURL(v)},[file])
 return file?url:fallback
}
function Picture({title,src,file,set,clear,round,fail}:{title:string,src:string,file:File|null,set:(v:File)=>void,clear:()=>void,round?:boolean,fail:Notify}){
 const url=useLocal(file,src)
 return <div className="picture">
  <label className="inputPic">
   {url?<img alt="" className={round?'round':''} src={url}/>:<span className={round?'round':''}><ImagePlus size={23}/></span>}
   <span className="info"><strong>{title}</strong><small>{url?'Заменить':'Выбрать файл'}</small></span>
   <input type="file" aria-label={title} accept={fileTypes} onChange={e=>{
    const f=e.target.files?.[0]
    e.target.value=''
    if(!f)return
    if(f.size>10485760||!fileTypes.split(',').includes(f.type)){fail('Выбери PNG, JPG, WebP, GIF, AVIF или BMP до 10 МБ');return}
    if(!f.size){fail(title+' · Файл пуст. Выбери другое фото');return}
    void keepPicture(f)
    fail('');set(f)
   }}/>
  </label>
  {url&&<Icon title={'Убрать изображение · '+title} onClick={clear}><X size={15}/></Icon>}
 </div>
}
function Instructions(){
 return <div className="instructions">
  <h3>Как добавить субтитры</h3>
  <ol>
   <li>В разделе «Мои релизы» нажми «Добавить трек». Готовые треки можно открыть в студии</li>
   <li>Загрузи аудио и вставь текст песни. Раздели текст на строки так, как они должны появляться в плеере</li>
   <li>Включи запись в редакторе и нажимай «Отметить строку» в момент, когда она начинается. Кнопка «Отменить метку» уберёт последнюю отметку</li>
   <li>Проверь время и нажми «Сохранить». В плеере нажми на микрофон. На телефоне нажми на обложку в нижней панели и выбери «Текст»</li>
  </ol>
  <h3>Как сделать видео</h3>
  <p>В редакторе нажми «Предпросмотр видео» или открой альбом в студии и нажми «Видео» у трека. Проверь синхронизацию и выбери «Скачать видео». В ролике останутся звук, обложка и текст. Без меток строки будут сменяться через равные интервалы</p>
  <h3>Если таймкоды уже есть</h3>
  <p>Импортируй файл LRC, SRT, VTT или TXT в кодировке UTF-8. Также можно вставить текст с таймкодами вручную</p>
  <pre>{example}</pre>
  <p>В LRC метка [00:04.50] означает 4,5 секунды от начала. Строка подсвечивается до следующей метки. Текст без меток можно читать без подсветки</p>
  <a className="link blue" download="subtitles.lrc" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(example)}><Download size={17}/> Скачать пример LRC</a>
 </div>
}
function Lyrics({value,set,source,pause,error,duration,playerRef:el}:{playerRef:React.RefObject<HTMLAudioElement|null>,value:string,set:(v:string)=>void,source:string,pause:()=>void,error:Notify,duration:number}){
 const [t,setT]=useState(0)
 const [marks,setMarks]=useState<string[]>([])
 const lines=value.split('\n')
 const index=lines.findIndex(x=>x.trim()&&!/^\[/.test(x.trim()))
 const active=cueIndex(parseLyrics(value),t)
 const srt=value.includes('-->')
 const guide=useRef<HTMLDetailsElement>(null)
 const update=(v:string)=>{set(v);setMarks([]);error('')}
 const mark=()=>{
  if(!el.current||index<0||srt)return
  const last=parseLyrics(value).at(-1)
  if(last&&last.at>=0&&el.current.currentTime<=last.at){error('Включи аудио и дождись начала следующей строки');return}
  setMarks([...marks,value])
  lines[index]=stamp(el.current.currentTime)+lines[index].trim()
  set(lines.join('\n'));error('')
 }
 return <div className="lyricsEditor">
  <div className="spread"><h3><Mic2 size={18}/> Текст и субтитры</h3>
   <label className="import link blue"><FileText size={17}/> Импорт
    <input type="file" accept=".vtt,.srt,.lrc,.txt" aria-label="Импорт субтитров" onChange={async e=>{
     const f=e.target.files?.[0];e.target.value=''
     if(!f)return
     if(f.size>200000){error('Файл слишком большой');return}
     try{
      const text=(await f.text()).replace(/^\uFEFF/,'').replace(/\r/g,'')
      if(text.includes('\uFFFD')||text.length>50000)error('Нужен файл UTF-8 до 50 000 символов')
      else update(text)
     }catch{error('Не удалось прочитать файл')}
    }}/>
   </label>
  </div>
  <textarea value={value} aria-label="Текст и субтитры" maxLength={50000} onChange={e=>update(e.target.value)} rows={5} placeholder={'Вставь текст построчно или добавь таймкоды\n'+example}/>
  {source&&<>
   <audio ref={el} controls controlsList="nodownload" preload="metadata" src={source} onPlay={pause} onTimeUpdate={e=>setT(e.currentTarget.currentTime)}/>
   {index>=0&&!srt?<div className="spread mark"><span className="info"><small>Следующая строка</small><strong>{lines[index]}</strong></span>
    <button type="button" className="secondary compact" onClick={mark}><Clock3 size={16}/> Отметить строку</button></div>:
     value&&<div className="previewLine">{active>=0?parseLyrics(value)[active].line:!lyricIssue(value,duration)&&parseLyrics(value)[0]?.at>=0?'Включи аудио для проверки синхронизации':'Текст без подсветки'}</div>}
   {marks.length>0&&<button type="button" className="link" onClick={()=>{set(marks[marks.length-1]);setMarks(marks.slice(0,-1))}}><RotateCcw size={16}/> Отменить метку</button>}
  </>}
  <details ref={guide}><summary><BookOpen size={17}/> Как добавить субтитры <ChevronDown size={16}/></summary><Instructions/></details>
 </div>
}
function Editor({data,layer,open,change,notify,pause}:Props){
 const song=layer.kind==='track',profile=layer.kind==='settings',album=layer.kind==='album'
 const oldTrack=song?data.tracks.find(t=>t.id===layer.id):undefined
 const oldAlbum=album?data.albums.find(a=>a.id===layer.id):undefined
 const old=oldTrack||oldAlbum
 const available=data.albums.filter(a=>!a.singles&&(oldTrack&&!oldTrack.mine?data.admin&&oldTrack.album===a.id:a.mine))
 const [target,setTarget]=useState(available.find(a=>a.id===(oldTrack?.album||layer.album))?.id||'')
 const [mode,setMode]=useState(oldTrack?.mode||'public')
 const [people,setPeople]=useState(oldTrack?.people?.join(', ')||'')
 const [until,setUntil]=useState(inputDate(oldTrack?.until||0))
 const [code,setCode]=useState('')
 const [challenge,setChallenge]=useState(oldTrack?.challenge||'')
 const [description,setDescription]=useState(old?.description||'')
 const [mood,setMood]=useState(oldTrack?.mood||'')
 const [shareURL,setShareURL]=useState('')
 const [dims,setDims]=useState('')
 const [genre,setGenre]=useState(oldTrack?.genre||'')
 const [position,setPosition]=useState(oldTrack?.position||0)
 const [clip,setClip]=useState(oldTrack?.video||'')
 const [clipLoad,setClipLoad]=useState(()=>!song||!layer.id||!!oldTrack?.video||!oldTrack?.hasVideo?lyricsStateAfterLoad(true):{ready:false,failed:false})
 const [clipError,setClipError]=useState('')
 const [vf,setVF]=useState<File|null>(null)
 const clipSrc=useLocal(vf,clip)
 const audioRef=useRef<HTMLAudioElement>(null)
 const clipRef=useRef<HTMLVideoElement>(null)

 const base=data.albums.find(a=>a.id===target)
 const [title,setTitle]=useState(profile?data.profile?.nickname||(data.admin?'superstimer':''):old?.title||'')
 const [artist,setArtist]=useState(old?.artist||(song&&base?.artist)||data.profile?.nickname||data.username||'')
 const [year,setYear]=useState(oldAlbum?.year||new Date().getFullYear())
 const [cover,setCover]=useState(profile?data.profile?.avatar||'':old?.cover||'')
 const [background,setBackground]=useState(profile?data.profile?.background||'':old?.background||'')
 const [lyrics,setLyrics]=useState(oldTrack?.lyrics||'')
 const [lyricsLoad,setLyricsLoad]=useState(()=>lyricsAlreadyLoaded(oldTrack)||!song||!layer.id?lyricsStateAfterLoad(true):{ready:false,failed:false})
 const [lyricsError,setLyricsError]=useState('')
 useEffect(()=>{
  if(!song||!layer.id||lyricsAlreadyLoaded(oldTrack)){
   if(oldTrack?.lyrics)setLyrics(current=>current||oldTrack.lyrics||'')
   setLyricsLoad(lyricsStateAfterLoad(true));setLyricsError('');return
  }
  let stop=false
  setLyricsLoad({ready:false,failed:false})
  setLyricsError('')
  void read<{id:string,lyrics:string}>('/api/music?song='+encodeURIComponent(layer.id)).then(row=>{
   if(!stop){setLyrics(row.lyrics||'');setLyricsLoad(lyricsStateAfterLoad(true));setLyricsError('')}
  }).catch(e=>{
   if(!stop){
    const message=msg(e)
    notify(message)
    setLyricsError(message)
    setLyricsLoad(lyricsStateAfterLoad(false))
   }
  })
  return ()=>{stop=true}
 },[song,layer.id,oldTrack?.hasLyrics,oldTrack?.lyrics])
 useEffect(()=>{
  if(!song||!layer.id||oldTrack?.video||!oldTrack?.hasVideo){
   if(oldTrack?.video)setClip(current=>current||oldTrack.video||'')
   setClipLoad(lyricsStateAfterLoad(true));setClipError('');return
  }
  let stop=false
  setClipLoad({ready:false,failed:false})
  setClipError('')
  void read<{id:string,video:string}>('/api/music?clip='+encodeURIComponent(layer.id)).then(row=>{
   if(!stop){setClip(row.video||'');setClipLoad(lyricsStateAfterLoad(true));setClipError('')}
  }).catch(e=>{
   if(!stop){
    const message=msg(e)
    notify(message)
    setClipError(message)
    setClipLoad(lyricsStateAfterLoad(false))
   }
  })
  return ()=>{stop=true}
 },[song,layer.id,oldTrack?.hasVideo,oldTrack?.video])
 const [cf,setCf]=useState<File|null>(null),[bf,setBf]=useState<File|null>(null),[file,setFile]=useState<File|null>(null)
 const src=useLocal(file,oldTrack?.audio||'')
 const [preview,setPreview]=useState(false)
 const movieCover=useLocal(cf,cover||base?.cover||'/art/blue.webp')
 useEffect(()=>{
  if(!cf||!movieCover)return
  const i=new Image()
  i.onload=()=>setDims(i.width+' × '+i.height+(i.width!==i.height?' · Будет обрезано до квадрата':i.width<600?' · Лучше от 600 пикселей':' · Квадратная'))
  i.onerror=()=>setError('Обложка не читается')
  i.src=movieCover
  return()=>{i.onload=null;i.onerror=null}
 },[cf,movieCover])
 const movieBackground=useLocal(bf,background||base?.background||movieCover)
 const [duration,setDuration]=useState(oldTrack?.duration||0)
 const [busy,setBusy]=useState('')
 const [error,setError]=useState('')
 const [confirm,setConfirm]=useState(false)
 const [newInAlbum,setNewInAlbum]=useState('')
 const back=()=>open(profile?{kind:'profile'}:{kind:'studio',album:target||oldAlbum?.id})
 const heading=profile?'Настройки профиля':song?(old?'Изменить трек':'Добавить трек'):(old?'Изменить альбом':'Новый альбом')
 const alert=useRef<HTMLParagraphElement>(null)
 useEffect(()=>{if(error)alert.current?.scrollIntoView({block:'nearest'})},[error])
 useEffect(()=>{
  if(!file||!src)return
  const el=document.createElement('audio')
  el.onloadedmetadata=()=>{
   if(!Number.isFinite(el.duration)||!el.duration){
    el.currentTime=1e8
   }else setDuration(el.duration)
  }
  el.ondurationchange=()=>{if(Number.isFinite(el.duration)&&el.duration>0)setDuration(el.duration)}
  el.onerror=()=>setError('Браузер не смог открыть аудио. Попробуй MP3')
  el.preload='metadata';el.src=src
  return()=>{el.onerror=null;el.removeAttribute('src');el.load()}
 },[src,file])
 const remove=async()=>{
  setBusy('Удаляю…')
  try{await change(song?'dropTrack':'dropAlbum',{id:layer.id});open({kind:'studio',album:song?target:undefined});notify(song?'Трек удалён':'Альбом удалён')}
  catch(e){setError(msg(e))}finally{setBusy('')}
 }
 async function save(e:React.FormEvent){
  e.preventDefault();if(busy)return
  setError('')
  if(song&&layer.id&&!canSaveEditedLyrics(lyricsLoad)){setError(lyricsLoad.failed?(lyricsError||'Не удалось загрузить текст'):'Дождись загрузки текста');return}
  if(song&&layer.id&&!canSaveEditedLyrics(clipLoad)){setError(clipLoad.failed?(clipError||'Не удалось загрузить клип'):'Дождись загрузки клипа');return}
  if(song&&file&&!duration){setError('Проверь аудиофайл');return}
  if(song&&mode!=='draft'){
   if(!src||!duration){setError('Выбери аудиофайл и дождись определения длительности');return}
   const issue=lyricIssue(lyrics,duration)
   if(issue){setError(issue);return}
  }
  if(song&&oldTrack?.locked&&mode==='public'&&!window.confirm('Открыть трек всему классу?'))return
  setBusy('Сохраняю…')
  try{
   const sendPicture=async(f:File,label:string)=>{
    try{
     return await upload(f,false,n=>setBusy(label+(n<0?' · Повторная отправка…':' · Загружаю…')))
    }catch(err){throw Error(label+' · '+msg(err))}
   }
   const first=cf?await sendPicture(cf,profile?'Аватар':'Обложка'):cover
   const second=bf?await sendPicture(bf,'Фон'):background
   const video=vf?await upload(vf,'video',v=>setBusy('Загружаю клип · '+v+'%')):clip
   const audio=file?await upload(file,true,v=>setBusy('Загружаю аудио · '+v+'%')):oldTrack?.audio
   setBusy('Сохраняю…')
   const token=mode==='link'?crypto.randomUUID():code
   const res=await change(layer.kind,profile?{nickname:title,avatar:first,background:second}:
    {id:layer.id,title,artist,cover:first,background:second,year,album:target,lyrics,audio,duration,genre,video,position,mode,mood,people,description,code:token,challenge,until:until?new Date(until).getTime():0})
   if(song&&res.id&&(mode==='link'||people&&(mode==='people'||mode==='draft')&&audio)){
    setShareURL(location.origin+'/#'+(mode==='link'?'unlock/'+res.id+'/'+token:'song/'+res.id));return
   }
   if(album&&!old&&res.id){setNewInAlbum(res.id);return}
   notify(profile?'Профиль сохранён':song?'Трек сохранён':'Альбом сохранён')
   open(profile?null:{kind:'studio',album:song?target:oldAlbum?.id})
  }catch(e){setError(msg(e))}finally{setBusy('')}
 }
 if(shareURL)return <Modal title="Ссылка на прослушивание" close={()=>open(null)}><div className="stack">
  <p>{mode==='link'?'Скопируй сейчас. При следующем сохранении ссылка сменится.':'Открыть трек смогут только выбранные аккаунты.'}</p>
  <input readOnly className="worldField" value={shareURL} onFocus={e=>e.target.select()}/>
  <button className="primary" onClick={()=>navigator.clipboard.writeText(shareURL).then(()=>open(null)).catch(()=>window.prompt('Ссылка',shareURL))}>Скопировать ссылку</button>
 </div></Modal>
 if(newInAlbum)return <Modal title="Альбом создан" close={()=>open(null)}>
  <div className="stack"><p>«{title}» уже в каталоге. Теперь можно добавить в него музыку</p><button className="primary" onClick={()=>open({kind:'track',album:newInAlbum})}><Plus/>Добавить трек</button><button className="secondary" onClick={()=>open({kind:'studio',album:newInAlbum})}>В студию</button></div></Modal>
 return <><Modal title={heading} close={()=>open(null)} wide={!profile} locked={!!busy}>
  <form className="editForm" onSubmit={save}>
   <fieldset disabled={!!busy}>
    {profile&&!data.profile&&<p>Выбери имя для комментариев</p>}
    {profile&&background&&!bf&&<img alt="Фон профиля" className="profileBg" src={background}/>}
    {song&&<>
     <label>Релиз<div className="select"><select value={target} onChange={e=>{const id=e.target.value;setTarget(id);setPosition(0);if(artist===base?.artist||artist===data.profile?.nickname)setArtist(available.find(a=>a.id===id)?.artist||data.profile?.nickname||artist)}}><option value="">Сингл без альбома</option>{available.map(a=><option value={a.id} key={a.id}>{a.title}</option>)}</select><ChevronDown size={18}/></div></label>
     <label className="inputPic audioPick">
      <span><FileMusic size={25}/></span>
      <span className="info"><strong>{file?.name|| (old?'Заменить аудио':'Выбрать аудиофайл')}</strong><small>{src&&duration?clock(duration)+' · ':''}MP3, WAV, FLAC, M4A, AAC, OGG, OPUS, WebM · до 90 МБ</small></span><CloudUpload size={23}/>
      <input type="file" aria-label="Аудиофайл" accept=".mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.webm" onChange={e=>{
       const f=e.target.files?.[0]; e.target.value=''
       if(!f)return
       if(f.size>90*1048576){setError('Аудиофайл больше 90 МБ');return}
       setError('');setDuration(0);setFile(f)
       if(!title)setTitle(f.name.replace(/\.[^.]+$/,'').slice(0,80))
      }}/>
     </label>
    </>}
    <label>{profile?'Никнейм':song?'Название трека':'Название альбома'}<input value={title} placeholder={profile?'Твой ник':album?'Например, После полуночи':'Как называется трек?'} required minLength={profile?2:1} maxLength={profile?32:80} onChange={e=>setTitle(e.target.value)}/></label>
    {!profile&&<div className="splitArtist"><label>Исполнитель<input value={artist} onChange={e=>setArtist(e.target.value)} required maxLength={70}/></label>
     {album&&<label>Год<input type="number" value={year||''} min={1901} max={2199} required onChange={e=>setYear(+e.target.value)}/></label>}</div>}
    {song&&<div className="splitArtist"><label>Жанр<div className="select">
     <select value={genre} onChange={e=>setGenre(e.target.value)}><option value="">Без жанра</option>
     {Array.from(new Set([...genres,genre])).filter(Boolean).map(g=><option key={g} value={g}>{g}</option>)}</select><ChevronDown size={18}/></div></label>
     {!!target&&<label>Порядок<input aria-label="Номер в альбоме" type="number" min={1} max={9999} placeholder="Авто" value={position||''} onChange={e=>setPosition(+e.target.value)}/></label>}
    </div>}
    {!profile&&<label>Описание<textarea rows={2} maxLength={1200} value={description} onChange={e=>setDescription(e.target.value)}/></label>}
    {song&&<label>Настроение<select value={mood} onChange={e=>setMood(e.target.value)}><option value="">Не выбрано</option>{moods.map(m=><option key={m}>{m}</option>)}</select></label>}
    <div><div className="split">
     <Picture title={profile?'Аватар':'Обложка'} round={profile} src={cover} file={cf} set={setCf} clear={()=>{setCf(null);setCover('')}} fail={setError}/>
     <Picture title={profile?'Фон профиля':'Фон'} src={background} file={bf} set={setBf} clear={()=>{setBf(null);setBackground('')}} fail={setError}/>
    </div><small className="hint">JPG, PNG, WebP, GIF, AVIF, BMP · до 10 МБ{song?target?' · По умолчанию как у альбома':'':album?' · Обложка 1:1, фон 3:1':''}</small></div>
    {!profile&&<details><summary>Обложка в каталоге и плеере</summary>
     <div className="artLab"><img src={movieCover} alt="Карточка"/><div style={{backgroundImage:'linear-gradient(#05081266,#050812ee),url("'+movieBackground+'")'}}><img src={movieCover} alt="В альбоме"/><b>{title||'Релиз'}</b></div></div>
     <div className="flex"><img src={movieCover} alt="Плеер" width={42} height={42}/><span className="info"><strong>{title}</strong><small>{artist}</small></span><Music2/></div>
     {cf&&<small>{dims}</small>}
    </details>}
    {song&&<>
     <div className="clipEditor stack">
      <label className="inputPic audioPick">
       <span><Clapperboard size={23}/></span>
       <span className="info"><strong>{vf?.name||(clip?'Заменить клип':'Загрузить клип')}</strong><small>MP4, WebM · до 90 МБ · по желанию</small></span><CloudUpload size={23}/>
       <input type="file" aria-label="Видеоклип" accept="video/mp4,video/webm,.mp4,.webm" onChange={e=>{
        const f=e.target.files?.[0];e.target.value=''
        if(!f)return
        if(f.size>90*1048576||!f.name.match(/\.(webm|mp4)$/i)){setError('Выбери MP4 или WebM до 90 МБ');return}
        setVF(f);setError('')
       }}/>
      </label>
      {clipSrc&&<><video className="clipPlayer" ref={clipRef} src={clipSrc} controls playsInline preload="metadata" onPlay={()=>{pause();audioRef.current?.pause()}} onError={()=>setError('Не удалось воспроизвести клип. Попробуй MP4')}/>
       <button className="link" type="button" onClick={()=>{setVF(null);setClip('');setError('')}}><X size={15}/> Убрать клип</button></>}
     </div>
     <Lyrics value={lyrics} set={setLyrics} source={src} duration={duration} playerRef={audioRef} pause={()=>{pause();clipRef.current?.pause()}} error={setError}/>
     {layer.id&&!canSaveEditedLyrics(lyricsLoad)&&<p className={lyricsLoad.failed?'error':'muted'} role={lyricsLoad.failed?'alert':'status'}>{lyricsLoad.failed?(lyricsError||'Не удалось загрузить текст'):'Загружаем текст…'}</p>}
     {layer.id&&!canSaveEditedLyrics(clipLoad)&&<p className={clipLoad.failed?'error':'muted'} role={clipLoad.failed?'alert':'status'}>{clipLoad.failed?(clipError||'Не удалось загрузить клип'):'Загружаем клип…'}</p>}
     <button type="button" className="secondary" disabled={!duration||!src} onClick={()=>{
      const issue=lyricIssue(lyrics,duration);setError(issue)
      if(!issue){pause();audioRef.current?.pause();clipRef.current?.pause();setPreview(true)}
     }}><Clapperboard size={18}/>Предпросмотр видео с текстом</button>
    </>}
    {song&&<>
     <label>Публикация<select value={mode} onChange={e=>{setMode(e.target.value);setCode('')}}>{Object.entries(accessNames).map(([v,n])=><option value={v} key={v}>{n}</option>)}</select></label>
     {mode==='schedule'&&<label>Дата и время на устройстве<input required type="datetime-local" value={until} onChange={e=>setUntil(e.target.value)}/></label>}
     {(mode==='draft'||mode==='people')&&<label>Логины для предпросмотра через запятую<input required={mode==='people'} placeholder="Кому разрешить слушать" value={people} onChange={e=>setPeople(e.target.value)}/></label>}
     {mode==='challenge'&&<label>Вопрос для открытия трека<input required maxLength={160} value={challenge} onChange={e=>setChallenge(e.target.value)}/></label>}
     {(mode==='code'||mode==='challenge')&&<label>{mode==='code'?'Код доступа':'Ответ'}<input type="text" required={oldTrack?.mode!==mode} autoComplete="off" maxLength={160} minLength={mode==='code'?6:1} value={code} placeholder={oldTrack?.mode===mode?'Оставь пустым, чтобы сохранить прежний':''} onChange={e=>setCode(e.target.value)}/></label>}
     {mode==='link'&&<small>После сохранения появится новая секретная ссылка. Предыдущая перестанет работать.</small>}
     <small>{title.trim()?'✓':'○'} Название　{artist.trim()?'✓':'○'} Исполнитель　{duration>0?'✓':'○'} Аудио</small>
    </>}
    {error&&<p ref={alert} className="error" role="alert">{error}</p>}
    {confirm?<div className="confirm">
     <p>Удалить «{old?.title}»{album?' вместе со всеми треками':''} и комментариями? Отменить это действие нельзя</p>
     <div className="flex"><button type="button" className="secondary" onClick={()=>setConfirm(false)}>Отмена</button><button type="button" className="primary dangerBg" onClick={remove}>Удалить</button></div>
    </div>:<div className="spread formActions">
     {old?<button type="button" className="link danger" onClick={()=>setConfirm(true)}><Trash2 size={17}/> Удалить</button>:profile?<button type="button" className="link" onClick={back}>Отмена</button>:<button type="button" className="link" onClick={back}>Отмена</button>}
     <button type="submit" className="primary" disabled={!!busy||(song&&!!layer.id&&(!canSaveEditedLyrics(lyricsLoad)||!canSaveEditedLyrics(clipLoad)))}>{busy?<><LoaderCircle className="spin" size={18}/>{busy}</>:profile&&!data.profile?'Создать профиль':album&&!old?'Создать альбом':song?mode==='draft'?'Сохранить черновик':mode==='schedule'?'Запланировать':mode==='public'&&(!old||oldTrack?.locked)?'Опубликовать':'Сохранить':'Сохранить'}</button>
    </div>}
   </fieldset>
  </form>
 </Modal>
 {preview&&<VideoPreview song={{title,artist,duration,lyrics,audio:src,cover:movieCover,background:movieBackground}} close={()=>setPreview(false)}/>}
 </>
}


function Studio({data,layer,open,change,notify,pause}:Props){
 const [id,expand]=useState(layer.album||'')
 const [confirm,ask]=useState(false)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const demos=data.admin&&(data.albums.some(a=>a.demo)||data.tracks.some(t=>t.demo))
 const releases=data.albums.filter(a=>a.mine&&(!a.singles||data.tracks.some(t=>t.album===a.id)))
 async function clear(){
  setBusy(true)
  try{await change('clearDemos');notify('Демо удалены');ask(false)}
  catch(e){setError(msg(e))}finally{setBusy(false)}
 }
 return <Modal title="Студия" close={()=>open(null)} wide locked={busy}>
  <div className="studio stack">
   <div className="flex studioControls"><button className="primary" onClick={()=>open({kind:'album'})}><Plus size={19}/> Новый альбом</button>
    <button className="secondary" onClick={()=>open({kind:'track',album:id})}><Music2 size={17}/> Добавить трек</button>
   </div>

   {data.tracks.filter(t=>t.mine&&t.locked).map(t=><button key={t.id} className="libraryRow" onClick={()=>open({kind:'track',id:t.id})}><Pencil size={18}/><span className="info"><strong>{t.title}</strong><small>{accessNames[t.mode||'draft']} {t.until?stampDate(t.until):''}</small></span></button>)}
   <div>
    {releases.map(a=>{
     const tracks=albumOrder(data.tracks.filter(t=>t.album===a.id&&!t.locked))
     return <div key={a.id} className="studioRows">
      <div className="flex">
       <button className="libraryRow" onClick={()=>expand(id===a.id?'':a.id)} aria-expanded={id===a.id}>
        {id===a.id?<ChevronDown size={16}/>:<ChevronRight size={16}/>}
        <img src={a.cover||'/art/blue.webp'} alt=""/><span className="info"><strong>{a.title}</strong><small>{numTracks(tracks.length)}{!!a.demo?' · Демо':''}</small></span>
       </button>
       <Icon title={'Добавить трек · '+a.title} onClick={()=>open({kind:'track',album:a.id})}><Plus size={20}/></Icon>
       {!a.singles&&<Icon title={'Изменить альбом · '+a.title} onClick={()=>open({kind:'album',id:a.id})}><Pencil size={17}/></Icon>}
      </div>
      {id===a.id&&<div className="studioSongs">
       {tracks.map(t=><div key={t.id} className="flex studioSong"><button className="libraryRow" onClick={()=>open({kind:'track',id:t.id})}>
        <Music2 size={17}/><span className="info"><strong>{t.title}</strong><small>{clock(t.duration)}{(t.hasLyrics||t.lyrics)?' · С текстом':''}{t.demo?' · Демо':''}</small></span><Pencil size={16}/>
       </button>
       <button type="button" className="link blue" aria-label={'Видео · '+t.title} onClick={()=>{pause();open({kind:'video',id:t.id,album:a.id})}}><Clapperboard size={17}/>Видео</button>
       </div>)}
       <button className="link blue" onClick={()=>open({kind:'track',album:a.id})}><Plus size={16}/>Добавить трек</button>
      </div>}
     </div>
    })}
   </div>
   {!releases.length&&<p>Загрузи сингл или создай альбом для нескольких треков</p>}
   {demos&&!confirm&&<button className="link danger" onClick={()=>ask(true)}><Trash2 size={17}/> Убрать все демо</button>}
   {confirm&&<div className="confirm"><p>Удалить демотреки и комментарии к ним? Твоя загруженная музыка останется</p>
    <div className="flex"><button disabled={busy} className="secondary" onClick={()=>ask(false)}>Отмена</button><button disabled={busy} onClick={clear} className="primary dangerBg">Убрать демо</button></div>
    {error&&<p role="alert" className="error">{error}</p>}
   </div>}
  </div>
 </Modal>
}
function ClipPlayer({track,close,pause}:{track?:Catalog['tracks'][number],close:()=>void,pause:()=>void}){
 const [src,setSrc]=useState(track?.video||'')
 const [error,setError]=useState('')
 useEffect(()=>{
  if(!track||src||!hasClip(track))return
  let stop=false
  void read<{id:string,video:string}>('/api/music?clip='+encodeURIComponent(track.id)).then(row=>{
   if(!stop){setSrc(row.video||'');setError(row.video?'':'Этот клип сейчас недоступен')}
  }).catch(e=>{if(!stop)setError(msg(e)||'Этот клип сейчас недоступен')})
  return ()=>{stop=true}
 },[track?.id,track?.video,track?.hasVideo,src])
 if(!track||(!hasClip(track)&&!src))return <Modal title="Клип" close={close}><p className="empty small">Этот клип сейчас недоступен</p></Modal>
 if(error&&!src)return <Modal title={track.title} close={close}><p className="empty small">{error}</p></Modal>
 if(!src)return <Modal title={track.title} close={close}><p className="muted">Загружаем клип…</p></Modal>
 return <Modal title={track.title} close={close} wide><video className="clipPlayer" controls autoPlay playsInline src={src} onPlay={pause}/></Modal>
}
export function Tools(props:Props){
 const {data,layer,open}=props
 if(layer.kind==='auth')return <Modal title="superstimer" close={()=>open(null)}><SignForm publicMode/></Modal>
 if(layer.kind==='about')return <About close={()=>open(null)}/>
 if(layer.kind==='profile'&&data.signedIn)return <ProfileMenu {...props}/>
 if(layer.kind==='settings'&&data.signedIn)return <Editor {...props}/>
 if(layer.kind==='security'&&data.signedIn)return <Modal title="Безопасность" close={()=>open({kind:'profile'})}><AccountOptions username={data.username}/></Modal>
 if(layer.kind==='privacy'&&data.signedIn)return <Privacy {...props}/>
 if(layer.kind==='access'&&data.signedIn)return <Access {...props}/>
 if(layer.kind==='clip'){
  const t=data.tracks.find(track=>track.id===layer.id)
  return <ClipPlayer track={t} close={()=>open(null)} pause={props.pause}/>
 }
 if(layer.kind==='video'&&data.studio){
  const t=data.tracks.find(track=>track.id===layer.id)
  if(!t)return <Modal title="Видео" close={()=>open(null)}><p className="empty small">Этот трек сейчас недоступен</p></Modal>
  const a=data.albums.find(album=>album.id===t.album)
  return <VideoPreview song={{...t,cover:imageFor(t,a),background:bgFor(t,a)}} close={()=>open(layer.album?{kind:'studio',album:layer.album}:{kind:'full'})}/>
 }
 if(layer.kind==='studio'&&data.studio)return <Studio {...props}/>
 if(data.studio&&['track','album'].includes(layer.kind))return <Editor {...props}/>
 return null
}

