'use client'
import React,{useEffect,useMemo,useState} from 'react'
import {clock,vocalCues,type Track} from '@/lib/music'
import {usePlayerTime,type Player} from './player'

const peaks=new Map<string,number[]>()
async function decode(t:Track,signal:AbortSignal){
 const res=await fetch(t.audio,{signal,credentials:'same-origin'})
 if(!res.ok||Number(res.headers.get('content-length'))>32*1024*1024||t.duration>900){
  await res.body?.cancel()
  throw Error('timeline')
 }
 const bytes=await res.arrayBuffer()
 if(signal.aborted)return []
 const audio=await new OfflineAudioContext(1,1,11025).decodeAudioData(bytes)
 const bins=new Array<number>(160).fill(0)
 for(let channel=0;channel<audio.numberOfChannels;channel++){
  const samples=audio.getChannelData(channel)
  for(let i=0;i<samples.length;i+=Math.max(1,Math.floor(samples.length/350000))){
   const j=Math.floor(i*bins.length/samples.length)
   bins[j]=Math.max(bins[j],Math.abs(samples[i]))
  }
 }
 const peak=Math.max(.001,...bins)
 return bins.map(n=>Math.max(3,Math.sqrt(n/peak)*100))
}
export function Waveform({t,p}:{t:Track,p:Player}){
 const key=t.id+'|'+t.audio+'|'+t.duration
 const [bars,set]=useState<number[]|undefined>(peaks.get(key))
 const cues=useMemo(()=>vocalCues(t.lyrics||''),[t.lyrics])
 const live=p.current?.id===t.id
 const now=usePlayerTime(p)
 const time=live?now:0
 const jump=(v:number)=>live?p.seek(v):p.start(t,[t],v)
 useEffect(()=>{
  if(peaks.has(key)){set(peaks.get(key));return}
  const controller=new AbortController()
  decode(t,controller.signal).then(result=>{
   if(controller.signal.aborted)return
   if(peaks.size>=16)peaks.delete(peaks.keys().next().value!)
   peaks.set(key,result);set(result)
  }).catch(()=>{if(!controller.signal.aborted)set([])})
  return ()=>controller.abort()
 },[key])
 return <>
  <div className={'waveTrack'+(!bars?' skeleton':'')}>
   {bars?.length?<div aria-hidden>{bars.map((v,i)=><i key={i} style={{height:v+'%',background:i<time/t.duration*bars.length?'#7cd9ff':'#506797'}}/>)}</div>:<progress value={time} max={t.duration}/>}
   <input type="range" min="0" max={t.duration} step=".1" value={Math.min(time,t.duration)} aria-label="Перемотка по звуковой волне" aria-valuetext={clock(time)} onChange={e=>jump(+e.target.value)}/>
  </div>
  <div className="spread waveTimes"><time>{clock(time)}</time>{!bars?'Строим звуковую волну…':!bars.length?'Шкала времени':''}<time>{clock(t.duration)}</time></div>
  {t.lyrics&&<details><summary>Текст трека</summary><div className="wordsList">{cues.map((c,i)=>c.at<0?<p key={i}>{c.line}</p>:<button key={i} aria-current={live&&time>=c.at&&time<(cues[i+1]?.at??Infinity)} onClick={()=>jump(c.at)}><time>{clock(c.at)}</time>{c.line||'♪'}</button>)}</div></details>}
 </>
}
