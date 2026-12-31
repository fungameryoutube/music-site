export type Album = {description?:string,mine:boolean, singles:number, id:string, title:string, artist:string, year:number, cover:string, background:string, demo:number, created:number}
export type Track = {description?:string,mood?:string,mode?:string,until?:number,people?:string[],challenge?:string,locked?:boolean,mine:boolean, genre:string, video:string, hasVideo?:boolean, position:number, id:string, album:string, title:string, artist:string, cover:string, background:string, audio:string, duration:number, demo:number, created:number, count:number, lyrics:string, hasLyrics?:boolean}
export function hasClip(track:{video?:string,hasVideo?:boolean}|null|undefined){return !!(track?.hasVideo||track?.video)}
export type Profile = { anonymous:number, nickname:string, avatar:string, background:string }
export type CommentRow = {id:string, nickname:string|null, avatar:string|null, body:string, created:number, mine:number}
export type Catalog = {
 albums:Album[], tracks:Track[], likes:string[], admin:boolean, signedIn:boolean, studio:boolean,
 role:string, words:string[],
 profile:Profile|null, artistAvatar:string, username?:string, publicMusic?:boolean
}
export type Cue = {at:number, until?:number, line:string}
export const example = '[00:00.00]Город засыпает\n[00:04.50]В окнах гаснет свет\n[00:08.00]Мы с тобой ещё на связи'
export function stamp(t:number){
 const n=Math.floor(Math.max(0,t)*100), pad=(x:number)=>String(x).padStart(2,'0')
 return '['+pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100)+']'
}
export function clock(t:number){
 const n=Number.isFinite(t)?Math.max(Math.floor(t),0):0
 return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
}
export function parseLyrics(raw:string):Cue[]{
 const src=raw.replace(/^\uFEFF/,'').replace(/\r/g,'').trim()
 if(!src) return []
 const out:Cue[]=[]
 if(src.includes('-->')){
  const toSec=(s:string)=>s.replace(',','.').split(':').reduce((n,x)=>n*60+Number(x),0)
  for(const block of src.split(/\n\s*\n/)){
   const list=block.split('\n'), i=list.findIndex(l=>l.includes('-->'))
   if(i<0)continue
   const match=list[i].match(/((?:\d+:)?\d{1,2}:\d\d(?:[.,]\d+)?)\s*-->\s*((?:\d+:)?\d{1,2}:\d\d(?:[.,]\d+)?)/)
   if(!match) continue
   const line=list.slice(i+1).join('\n').replace(/<[^>]*>/g,'').trim()
   if(line && toSec(match[1])<toSec(match[2]))out.push({at:toSec(match[1]),until:toSec(match[2]),line})
  }
 }else{
  const time=/\[(\d{1,4}):([0-5]\d(?:[.,:]\d{1,3})?)\]/g
  const offset=Number(src.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000
  for (const str of src.split('\n')){
   const tags=Array.from(str.matchAll(time))
   const line=str.replace(time,'').trim()
   for (const m of tags)out.push({at:Math.max(0,Number(m[1])*60+Number(m[2].replace(/[,:]/,'.'))+offset),line})
  }
 }
 if(!out.length)return src.split('\n').map(line=>({at:-1,line}))
 return out.sort((a,b)=>a.at-b.at)
}
export function cueIndex(cues:Cue[], t:number){
 if(!cues.length||cues[0].at<0)return -1
 let lo=0, hi=cues.length
 while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid].at<=t)lo=mid+1;else hi=mid}
 if(!lo||t>=(cues[lo-1].until??Infinity))return -1
 return lo-1
}
export function lyricIssue(text:string,duration:number){
 if(!text.trim())return ''
 if(text.length>50000)return 'Сократи текст до 50 000 символов'
 const cues=parseLyrics(text)
 if(cues[0]?.at===-1 && /-->|^\[\d+:/m.test(text))return 'Не удалось прочитать время. Проверь формат по примеру'
 if(cues[0]?.at>=0 && !text.includes('-->')){
  const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!/^\[(ar|ti|al|au|by|length|offset|re|ve):/i.test(x))
  const index=lines.findIndex(x=>!/^\[\d{1,4}:[0-5]\d(?:[.,:]\d{1,3})?\]/.test(x))
  if(index!==-1)return 'Нет корректной метки времени у строки «'+lines[index].slice(0,34)+'»'
 }
 if(cues.some(c=>c.at>duration+.1))return 'Одна из меток позже конца трека ('+clock(duration)+')'
 return ''
}
export function numTracks(x:number){return x+' '+(x%100>=11&&x%100<=14?'треков':x%10===1?'трек':x%10>=2&&x%10<=4?'трека':'треков')}
export function imageFor(t:Track,a?:Album){return t.cover||a?.cover||'/art/blue.webp'}
export function bgFor(t:Track,a?:Album){return t.background||a?.background||imageFor(t,a)}


export function albumOrder(list:Track[]){
 const tracks=[...list].sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id))
 const unnumbered=tracks.filter(t=>!t.position)
 const numbered=tracks.filter(t=>t.position).sort((a,b)=>a.position-b.position||a.created-b.created)
 let placed=0
 for(const t of numbered){
  const at=Math.max(t.position-1,placed)
  unnumbered.splice(at,0,t)
  placed=at+1
 }
 return unnumbered
}
export const roleName=(role:string)=>role==='owner'?'Создатель':role==='artist'?'Исполнитель':'Слушатель'
export const genres=['Хип-хоп','Рэп','Трэп','Поп','Рок','Инди','Электроника','Дабстеп','Джаз','R&B','Фонк','Другое']
// Preserve authored cues for editing. Hide only a timed countdown at the start of a song.
export function vocalCues(raw:string){
 const cues=parseLyrics(raw)
 if(!cues.length||cues[0].at<0)return cues
 const first=cues.findIndex(c=>!/^\s*[♪♫♬🎵🎶·•.\s]*$/u.test(c.line))
 if(first<0)return cues
 const intro=cues.slice(first,first+3)
 const countdown=intro.map(c=>c.line.trim()).join('|')
 if((countdown==='3|2|1'||countdown==='1|2|3')&&cues[first+3]&&cues[first+3].at-intro[0].at<=4)return cues.slice(first+3)
 return cues.slice(first)
}
export function leadIn(first:number,time:number){
 const left=Math.round((first-Math.max(0,time))*1000)/1000
 if(first<=0||left<=0)return null
 return left<=3&&first>=3?String(Math.ceil(left)):'♪'
}

export const moods=['Спокойствие','Энергия','Ностальгия','Ночь','Эксперимент','Веселье','Меланхолия','Неизвестное']
export const accessNames:Record<string,string>={public:'Для всей фонотеки',draft:'Черновик',schedule:'По расписанию',people:'Для выбранных',code:'По коду',link:'По секретной ссылке',challenge:'За ответ на вопрос'}
