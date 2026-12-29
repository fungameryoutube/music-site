'use client'
import React,{useEffect,useRef,useState} from 'react'
import {AudioLines,RotateCcw} from 'lucide-react'
import type {Player} from './player'
type Gains=[number,number,number]
type Graph={context:AudioContext,filters:BiquadFilterNode[],pre:GainNode}
const bands=['Низкие','Вокал','Высокие']
const flat:Gains=[0,0,0]
export function useTone(audio:React.RefObject<HTMLAudioElement|null>){
 const graph=useRef<Graph|null>(null)
 const [values,set]=useState<Gains>(flat),[issue,warn]=useState('')
 function apply(gains:Gains){
  const current=graph.current
  if(!current)return
  const {context,filters,pre}=current,now=context.currentTime
  filters.forEach((f,i)=>f.gain.setTargetAtTime(gains[i],now,.018))
  pre.gain.setTargetAtTime(Math.pow(10,-Math.max(0,...gains)/20),now,.018)
  set(gains)
 }
 async function adjust(gains:Gains){
  warn('')
  try{
   if(!graph.current){
    const el=audio.current
    if(!el)return
    const Context=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
    if(!Context)throw Error()
    const ctx=new Context()
    try{
     const pre=ctx.createGain(),filters=[110,2300,8500].map((hz,i)=>{
      const f=ctx.createBiquadFilter()
      f.type=i===0?'lowshelf':i===1?'peaking':'highshelf'
      f.frequency.value=hz
      f.Q.value=.85
      return f
     })
     pre.connect(filters[0]).connect(filters[1]).connect(filters[2]).connect(ctx.destination)
     ctx.createMediaElementSource(el).connect(pre)
     graph.current={context:ctx,pre,filters}
    }catch(error){void ctx.close();throw error}
   }
   apply(gains)
   await wake()
  }catch{warn('Эквалайзер недоступен в этом браузере')}
 }
 async function wake(){
  const ctx=graph.current?.context
  if(ctx&&ctx.state!=='running')await ctx.resume().catch(()=>warn('Нажми «Играть», чтобы включить звук'))
 }
 useEffect(()=>()=>{const ctx=graph.current?.context;graph.current=null;void ctx?.close().catch(()=>{})},[])
 return {values,adjust,wake,issue}
}
export function MixPanel({p,id}:{p:Player,id:string}){
 const {values,adjust,issue}=p.tone
 const [tempo,write]=useState(''),[count,setCount]=useState(0)
 const taps=useRef<number[]>([])
 useEffect(()=>{
  try{write(localStorage.getItem('stm.tempo.'+id)||'')}catch{}
  taps.current=[];setCount(0)
 },[id])
 function save(value:string){
  write(value)
  try{if(!value)localStorage.removeItem('stm.tempo.'+id);else if(+value>=30&&+value<=300)localStorage.setItem('stm.tempo.'+id,value)}catch{}
 }
 function tap(){
  const now=performance.now()
  if(now-(taps.current.at(-1)||0)>2200)taps.current=[]
  const list=taps.current=[...taps.current.slice(-7),now]
  setCount(list.length)
  if(list.length<3)return
  const bpm=60000*(list.length-1)/(now-list[0])/(p.playing&&p.current?.id===id?p.speed:1)
  if(bpm>=30&&bpm<=300)save(String(Math.round(bpm)))
 }
 const base=Number(tempo),valid=base>=30&&base<=300
 return <div className="mixer">
  <div className="spread"><b><AudioLines size={18}/> Эквалайзер</b><button type="button" className="link" onClick={()=>{if(values.some(Boolean))void adjust(flat);p.rate(1)}}><RotateCcw size={15}/> Сбросить</button></div>
  {bands.map((name,i)=><label className="band" key={name}>{name}
   <input type="range" min={-10} max={10} value={values[i]} step={1} aria-label={name} onChange={e=>{
    const v:Gains=[...values];v[i]=Number(e.target.value);void adjust(v)
   }}/><output>{values[i]>0?'+':''}{values[i]} дБ</output></label>)}
  <small>«Вокал» меняет середину микса вместе с инструментами в этом диапазоне.</small>
  {issue&&<p role="alert">{issue}</p>}
  <div className="spread"><b>Темп</b><output>{valid?Math.round(base*p.speed)+' BPM · ':''}{+p.speed.toFixed(3)}×</output></div>
  <div className="tempoInput"><input type="number" aria-label="Исходный BPM" placeholder="Исходный BPM" min="30" max="300" value={tempo} onChange={e=>save(e.target.value)}/>
   <button type="button" className="secondary compact" onClick={tap}>В такт{count?' · '+count:''}</button></div>
  <small>{valid?'Меняй темп ползунком. Высота голоса сохраняется, если это поддерживает браузер.':'Введи исходный BPM от 30 до 300 или нажми «В такт» хотя бы три раза под бит.'}</small>
  <input type="range" aria-label="Темп воспроизведения" min={valid?Math.ceil(base/2):50} max={valid?base*2:200} step={1} value={Math.round((valid?base:100)*p.speed)} onChange={e=>p.rate(Number(e.target.value)/(valid?base:100))}/>
 </div>
}
