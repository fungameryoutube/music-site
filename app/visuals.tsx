'use client'
import React,{useEffect,useRef,useState} from 'react'
export const styles=['Обложка','Винил','Кольца','Жидкий эквалайзер','Тоннель','Частицы','Горизонт','Объём']
function still(){
 return document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches
}
export function Atmosphere({art}:{art?:string}){
 return <div className="atmos" aria-hidden>{art&&<img src={art} alt=""/>}</div>
}
export function Garland({place}:{place:'player'|'top'}){
 const count=place==='player'?22:16
 const colors=['#ff5d6c','#ffd36a','#7dffb2','#7ec8ff']
 return <div className={'garland '+place} aria-hidden>
  <svg viewBox="0 0 360 16" preserveAspectRatio="none"><path d="M0 5 Q45 11 90 5 T180 5 T270 5 T360 5" fill="none" stroke="#e4cf8a" strokeWidth="1.4"/></svg>
  {Array.from({length:count},(_,i)=>{
   const color=colors[i%4]
   return <i key={i} style={{left:((i+.5)/count*100)+'%',background:color,color,animationDelay:(i%6)*.18+'s'}}/>
  })}
 </div>
}
export function Visualizer({audio,cover,index,live}:{audio:React.RefObject<HTMLAudioElement|null>,cover:string,index:number,live:boolean}){
 const ref=useRef<HTMLCanvasElement>(null)
 const [ambient,setAmbient]=useState(false)
 useEffect(()=>{
  const canvas=ref.current,el=audio.current
  if(!el||!canvas||index<2||document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const c=ctx
  let frame=0,last=-100,ac:AudioContext|undefined,source:MediaStream|undefined,meter:AnalyserNode|undefined
  // Analyse a tap. The media element keeps its own output device even if capture fails.
  try{
   if(live&&'captureStream' in el){
    source=(el as HTMLAudioElement & {captureStream:()=>MediaStream}).captureStream()
    if(source.getAudioTracks().length){
     ac=new AudioContext()
     meter=ac.createAnalyser();meter.fftSize=256;meter.smoothingTimeConstant=.83
     ac.createMediaStreamSource(source).connect(meter)
     void ac.resume().catch(()=>setAmbient(true))
    }
   }
  }catch{meter=undefined}
  setAmbient(!meter)
  const data=new Uint8Array(128)
  const tau=Math.PI*2
  const interval=navigator.hardwareConcurrency<=4?72:38
  function loop(ms:number){
   if(live)frame=requestAnimationFrame(loop)
   if(document.hidden||ms-last<interval)return
   last=ms
   const t=live?el!.currentTime:0
   if(meter)meter.getByteFrequencyData(data)
   const level=(i:number)=>meter?data[i%88]/255:.3+.18*Math.sin(t*2+i*.15)
   const bass=level(3)
   c.clearRect(0,0,640,640);c.save();c.translate(320,320)
   c.lineWidth=2;c.shadowBlur=7;c.shadowColor='#1677ff'
   if(index===2||index===4){
    for(let i=0;i<(index===2?4:12);i++){
     const radius=index===2?207+i*21+level(4*i)*24:34+((t/16+i/12)%1)*300
     c.strokeStyle='rgba(85,200,255,'+(.35+level(i)*.56)+')'
     c.beginPath()
     for(let k=0;k<=128;k++){
      const a=k*tau/128,r=radius+Math.sin(5*a+t)*11+level(k%64)*15
      c.lineTo(Math.cos(a)*r,Math.sin(a)*r)
     }
     c.closePath();c.stroke()
    }
   }else if(index===5){
    c.shadowBlur=0
    for(let i=0;i<95;i++){
     const a=i*2.39+t*.24,r=180+(i*29%100)+level(i)*36
     c.strokeStyle='rgba(102,206,255,'+(.3+level(i)*.68)+')'
     c.lineWidth=i%3+1;c.beginPath();c.arc(0,0,r,a,a+.04+bass*.14);c.stroke()
    }
   }else{
    c.translate(0,index===3?186:154)
    for(let i=0;i<7;i++){
     c.beginPath();c.strokeStyle=i%2?'#55c8ff88':'#886aff99'
     for(let k=0;k<=128;k++){
      const x=k/128,y=Math.sin(Math.PI*x)*(Math.sin(x*11+t+i*.3)*(19+bass*56)+level(Math.round(74*x))*(index===3?-126:44))
      c.lineTo(x*620-310,y+i*7)
     }
     c.stroke()
     if(index===3){c.lineTo(310,100);c.lineTo(-310,100);c.fillStyle='#1677ff19';c.fill()}
    }
   }
   c.restore()
  }
  loop(0)
  return ()=>{cancelAnimationFrame(frame);source?.getTracks().forEach(x=>x.stop());void ac?.close().catch(()=>{})}
 },[audio,index,live,cover])
 return <div className={'screenArt visual'+index+(live?' turning':'')}>
  <img key={cover} src={cover} className="bigArt" alt="Обложка трека"/>
  {index>1&&<canvas width="640" height="640" ref={ref} aria-hidden/>}
  {index>1&&ambient&&live&&<small>Фоновая анимация</small>}
 </div>
}
