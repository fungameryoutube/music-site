'use client'
import React,{useEffect,useRef,useState} from 'react'
import {makeScene} from '@/lib/video-scene'
import type {Track} from '@/lib/music'
import {msg} from './ui'
import type {Player} from './player'

// The film shares playback, seeking, EQ and the room clock with the library.
export function LyricFilm({song,cover,background,p,play}:{song:Track,cover:string,background:string,p:Player,play:()=>void}){
 const ref=useRef<HTMLCanvasElement>(null)
 const [error,fail]=useState(''),[ready,show]=useState(false)
 const active=p.current?.id===song.id
 const following=useRef(active)
 following.current=active
 const repaint=useRef<()=>void>(()=>{})
 useEffect(()=>{repaint.current()},[active])
 const {title,artist,lyrics,duration}=song
 useEffect(()=>{
  const screen=ref.current,el=p.audio.current
  if(!screen||!el)return
  let done=false,frame=0,last=-1,dispose=()=>{}
  const light=screen.clientWidth<620||navigator.hardwareConcurrency<=4
  const motion=document.documentElement.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
  screen.width=light?864:1280;screen.height=screen.width*9/16
  fail('');show(false)
  makeScene({title,artist,cover,background,lyrics}).then(scene=>{
   if(done)return
   const paint=()=>{
    if(done||document.hidden)return
    const t=following.current?el.currentTime:0
    const key=Math.floor(t*(motion?(light?24:48):5))
    if(last!==key){last=key;scene(screen,t,duration)}
   }
   function tick(){
    paint()
    if(following.current&&!el!.paused&&!document.hidden&&!done)frame=requestAnimationFrame(tick)
   }
   function restart(){cancelAnimationFrame(frame);tick()}
   const events=['playing','pause','seeked','loadedmetadata','ended']
   for(const event of events)el.addEventListener(event,restart)
   document.addEventListener('visibilitychange',restart)
   dispose=()=>{for(const event of events)el.removeEventListener(event,restart);document.removeEventListener('visibilitychange',restart)}
   repaint.current=restart;restart();show(true)
  }).catch(e=>{if(!done)fail(msg(e))})
  return ()=>{done=true;repaint.current=()=>{};cancelAnimationFrame(frame);dispose()}
 },[title,artist,cover,background,lyrics,duration,p.audio])
 return <div className="filmBox">
  <button type="button" onClick={play} aria-label={active&&p.playing?'Приостановить видео':'Включить видео с текстом'}><canvas ref={ref} width={864} height={486}/></button>
  {!ready&&<span role="status">{error||'Готовлю видео…'}</span>}
 </div>
}
