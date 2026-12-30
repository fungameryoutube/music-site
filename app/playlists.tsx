'use client'
import React,{useState} from 'react'
import {ChevronUp,ChevronDown,GripVertical,Plus,ListMusic,Play,X} from 'lucide-react'
import {imageFor,numTracks,type Track} from '@/lib/music'
import {Icon} from './ui'
import type {WorldProps} from './world'

export type Playlist={id:string,name:string,version:number,ids:string[]}

export function Grip({index,move,disabled=false}:{index:number,move:(i:number,delta:number)=>void,disabled?:boolean}){
 const hover=(el:HTMLElement,y:number)=>{
  const rows=Array.from(el.parentElement!.parentElement!.children)
  const target=rows.findIndex(row=>row.getBoundingClientRect().bottom>=y)
  return rows[target<0?rows.length-1:target] as HTMLElement
 }
 const clear=(el:HTMLElement)=>el.parentElement?.parentElement?.querySelectorAll('.dropTarget').forEach(r=>r.classList.remove('dropTarget'))
 return <button className="grip" disabled={disabled} title="Перетащить или переместить стрелками" aria-label="Переместить трек"
 onKeyDown={e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();move(index,e.key==='ArrowUp'?-1:1)}}}
 onPointerDown={e=>{if(e.button===0)e.currentTarget.setPointerCapture(e.pointerId)}}
 onPointerMove={e=>{
  const el=e.currentTarget
  if(!el.hasPointerCapture(e.pointerId))return
  clear(el);hover(el,e.clientY).classList.add('dropTarget')
  const box=el.closest('.queueRows, .playlistRows')||document.scrollingElement
  if(box){const rect=box.getBoundingClientRect(),limit=Math.min(innerHeight,rect.bottom)
   box.scrollBy(0,e.clientY>limit-75?16:e.clientY<Math.max(0,rect.top)+55?-16:0)}
 }}
 onLostPointerCapture={e=>clear(e.currentTarget)} onPointerCancel={e=>clear(e.currentTarget)}
 onPointerUp={e=>{
  const el=e.currentTarget
  if(!el.hasPointerCapture(e.pointerId))return
  const to=hover(el,e.clientY);clear(el)
  const target=Array.from(to.parentElement!.children).indexOf(to)
  if(index!==target)move(index,target-index)
 }}><GripVertical size={18}/></button>
}

export function Playlists({w,data,p,go,notify,addId}:WorldProps&{addId:string}){
 const lists=w.playlists||[]
 const [picked,select]=useState('')
 const [query,filter]=useState('')
 const current=lists.find(l=>l.id===picked)||lists[0]
 const all=data.tracks.filter(t=>t.audio)
 const song=all.find(t=>t.id===addId)
 const list=current?.ids.map(id=>all.find(t=>t.id===id)).filter((t):t is Track=>!!t)||[]
 const save=async(l:Playlist,ids:string[],message:string,remove=false,name=l.name)=>{
  if(await w.send('playlist',{ref:l.id,version:l.version,ids,name,remove})){
   select(remove?'':l.id);notify(message)
   if(song)go('world/playlists')
  }
 }
 const move=(i:number,d:number)=>{
  if(!current||i+d<0||i+d>=list.length||w.busy)return
  const ids=current.ids.slice()
  ids.splice(i+d,0,ids.splice(i,1)[0])
  void save(current,ids,'Порядок сохранён')
 }
 const create=async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault()
  const form=e.currentTarget,name=new FormData(form).get('name')
  const result=await w.send('playlist',{name,ids:song?[song.id]:[]})
  if(result){select(result.id);form.reset();notify(song?'Плейлист создан, трек добавлен':'Плейлист создан');if(song)go('world/playlists')}
 }
 const choices=all.filter(t=>!t.locked&&!current?.ids.includes(t.id)&&(t.artist+' '+t.title).toLowerCase().includes(query.trim().toLowerCase()))
 return <>
  {song&&<h2>Куда добавить «{song.title}»?</h2>}
  {!lists.length&&<h3>Создай свой первый плейлист</h3>}
  <form className="listForm" onSubmit={create}><input name="name" aria-label="Название плейлиста" placeholder="Название плейлиста" maxLength={70} required/><button className="primary" disabled={w.busy}><Plus size={18}/>{song?'Создать и добавить':'Создать'}</button></form>
  <div className="listTabs">{lists.map(l=><button key={l.id} disabled={w.busy||!!song&&l.ids.includes(song.id)} aria-pressed={!song&&current===l} onClick={()=>song?save(l,[...l.ids,song.id],'Трек добавлен'):select(l.id)}><ListMusic size={19}/>{l.name}<small>{song&&l.ids.includes(song.id)?'Уже есть':numTracks(l.ids.length)}</small></button>)}</div>
  {song&&<button className="link" onClick={()=>go('world/playlists')}>К плейлистам</button>}
  {!song&&current&&<div key={current.id} className="listDetail">
   <div className="spread"><h2>{current.name}</h2>{!!list.length&&<button className="primary compact" onClick={()=>p.start(list[0],list,0)}><Play size={16}/>Слушать</button>}</div>
   {!list.length&&<p>Здесь пока нет треков. Выбери первый из фонотеки</p>}
   <div className="playlistRows">{list.map((t,i)=><div className="playlistRow flex" key={t.id}>
    <Grip index={i} move={move} disabled={w.busy}/>
    <button className="song flex" onClick={()=>p.toggle(t,list)}><img alt="" src={imageFor(t,data.albums.find(a=>a.id===t.album))} loading="lazy"/><span className="info"><strong>{t.title}</strong><small>{t.artist}</small></span></button>
    <Icon title={'Выше · '+t.title} disabled={!i||w.busy} onClick={()=>move(i,-1)}><ChevronUp size={18}/></Icon>
    <Icon title={'Ниже · '+t.title} disabled={i===list.length-1||w.busy} onClick={()=>move(i,1)}><ChevronDown size={18}/></Icon>
    <Icon title={'Убрать · '+t.title} disabled={w.busy} onClick={()=>save(current,current.ids.filter(id=>id!==t.id),'Трек убран')}><X size={17}/></Icon>
   </div>)}</div>
   <details open={!list.length}><summary>Добавить треки</summary><div className="worldFields"><input placeholder="Найти трек или исполнителя" aria-label="Фильтр треков" value={query} onChange={e=>filter(e.target.value)}/></div>
    {!choices.length&&<p>Больше нет подходящих треков</p>}
    {choices.map(t=><button key={t.id} disabled={w.busy} className="lineW" onClick={()=>save(current,[...current.ids,t.id],'Трек добавлен')}><span className="info"><strong>{t.title}</strong><small>{t.artist}</small></span><Plus size={19}/></button>)}
   </details>
   <details><summary>Настроить плейлист</summary><form className="listForm" onSubmit={e=>{e.preventDefault();void save(current,current.ids,'Название сохранено',false,String(new FormData(e.currentTarget).get('name')))}}><input required name="name" maxLength={70} defaultValue={current.name} aria-label="Новое название"/><button className="secondary" disabled={w.busy}>Сохранить</button></form>
   <button className="link danger" disabled={w.busy} onClick={()=>{if(confirm('Удалить плейлист «'+current.name+'»? Треки останутся в фонотеке.'))void save(current,[],'Плейлист удалён',true)}}>Удалить плейлист</button></details>
  </div>}
 </>
}
