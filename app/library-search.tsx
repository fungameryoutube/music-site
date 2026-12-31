'use client'
import React,{useEffect,useState} from 'react'
import {Search,X} from 'lucide-react'
import {Icon,read} from './ui'

export function normalize(s:string){return s.toLowerCase().replaceAll('ё','е').trim()}

export function useLyricHits(searching:boolean,filter:string,q:string){
 const [lyricHits,setLyricHits]=useState<string[]>([])
 useEffect(()=>{
  if(!searching||!filter){setLyricHits([]);return}
  let stop=false
  const timer=setTimeout(()=>{
   void read<{matches:string[]}>('/api/music?q='+encodeURIComponent(q)).then(row=>{if(!stop)setLyricHits(Array.isArray(row.matches)?row.matches:[])}).catch(()=>{if(!stop)setLyricHits([])})
  },80)
  return ()=>{stop=true;clearTimeout(timer)}
 },[searching,filter,q])
 return lyricHits
}

export function SearchBox({search,q,focus,setFocus,find}:{search:React.RefObject<HTMLInputElement|null>,q:string,focus:boolean,setFocus:(v:boolean)=>void,find:(term:string)=>void}){
 return <div className={'searchBox'+(focus?' focus':'')}>
  <Search size={20}/><input ref={search} value={q} placeholder="Трек, альбом, исполнитель" aria-label="Поиск музыки" autoComplete="off" onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)} onChange={e=>find(e.target.value)}/>
  {q?<Icon title="Очистить поиск" onClick={()=>{find('');search.current?.focus()}}><X size={17}/></Icon>:<kbd>/</kbd>}
 </div>
}
