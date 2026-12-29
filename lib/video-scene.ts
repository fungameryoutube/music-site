import {vocalCues,leadIn, type Track} from './music'

export type VideoSong = Pick<Track,'title'|'artist'|'audio'|'cover'|'background'|'duration'|'lyrics'>
export const width=1280, height=720, fps=24
export type Scene = (canvas:HTMLCanvasElement,time:number,length:number)=>void

export function videoLyrics(text:string){
 const cues=vocalCues(text)
 const plain=cues[0]?.at===-1
 const lines=plain?cues.filter(c=>c.line.trim()):cues
 return {lines,plain}
}

async function picture(src:string){
 const image=new Image()
 image.src=src
 try{await image.decode()}catch{throw new Error('Не удалось открыть изображение. Проверь обложку и фон трека')}
 return image
}

type Ctx=CanvasRenderingContext2D
function crop(c:Ctx,img:HTMLImageElement,x:number,y:number,w:number,h:number){
 const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight)
 const sw=w/scale,sh=h/scale
 c.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h)
}

const font=(size:number,weight=700)=>weight+' '+size+'px Inter, Arial, sans-serif'

// Wrap at words, then characters for long words and unbroken text.
function wrap(c:Ctx,text:string,maxWidth:number){
 const rows:string[]=[]
 for(const paragraph of text.split('\n')){
  let row=''
  for(const word of paragraph.trim().split(/\s+/)){
   const combined=row?row+' '+word:word
   if(c.measureText(combined).width<=maxWidth){row=combined;continue}
   if(row)rows.push(row)
   row=''
   for(const char of word){
    if(c.measureText(row+char).width>maxWidth){rows.push(row);row=''}
    row+=char
   }
  }
  if(row)rows.push(row)
 }
 return rows
}

function fit(c:Ctx,text:string,maxWidth:number,maxHeight:number,initial:number){
 for(let size=initial;;size-=3){
  c.font=font(size)
  const rows=wrap(c,text,maxWidth),step=size*1.17
  if(step*rows.length<=maxHeight||size<=17)return {rows,step,size,h:step*Math.max(1,rows.length)}
 }
}

function paintLines(c:Ctx,layout:ReturnType<typeof fit>,x:number,y:number){
 c.font=font(layout.size)
 layout.rows.forEach((s,j)=>c.fillText(s,x,y+layout.step*(j-(layout.rows.length-1)/2)))
}

// Preview and encoder draw the same frame at the same media time.
export async function makeScene(song:Pick<VideoSong,'title'|'artist'|'cover'|'background'|'lyrics'>):Promise<Scene>{
 const {lines,plain}=videoLyrics(song.lyrics)
 const cover=picture(song.cover)
 const [art,bg]=await Promise.all([cover,song.background&&song.background!==song.cover?picture(song.background):cover,
  document.fonts.load('700 48px Inter','Текст').catch(()=>{}),document.fonts.load('400 28px Inter','Текст').catch(()=>{})])
 const base=document.createElement('canvas')
 base.width=width;base.height=height
 const g=base.getContext('2d',{alpha:false})!
 g.fillStyle='#101522';g.fillRect(0,0,width,height)
 g.save()
 g.filter='blur(14px) saturate(135%)'
 crop(g,bg,-36,-36,width+72,height+72)
 g.restore()
 const shade=g.createLinearGradient(0,0,width,height*.25)
 shade.addColorStop(0,'rgba(6,9,20,.43)');shade.addColorStop(.52,'rgba(5,8,17,.72)');shade.addColorStop(1,'rgba(4,6,14,.86)')
 g.fillStyle=shade;g.fillRect(0,0,width,height)
 const x=78,side=454,y=lines.length?74:133,right=615,space=width-right-62
 g.save()
 g.beginPath();if(g.roundRect)g.roundRect(x,y,side,side,24);else g.rect(x,y,side,side)
 g.shadowColor='#0009';g.shadowBlur=54;g.shadowOffsetY=18
 g.fillStyle='#0c0e18';g.fill()
 g.shadowColor='transparent';g.clip()
 crop(g,art,x,y,side,side)
 g.strokeStyle='#ffffff38';g.lineWidth=2;g.stroke()
 g.restore()
 g.textBaseline='middle'
 const title=song.title.trim()||'Без названия'
 const titleBox=fit(g,title,lines.length?side:space,lines.length?78:330,lines.length?36:62)
 const tx=lines.length?x:right,ty=lines.length?553+titleBox.h/2:height/2-29
 g.fillStyle='#fff'
 paintLines(g,titleBox,tx,ty)
 g.font=font(lines.length?26:33,400)
 g.fillStyle='#ffffffb8'
 g.fillText(song.artist.trim(),tx,ty+titleBox.h/2+27,lines.length?side:space)
 const barY=lines.length?678:ty+titleBox.h/2+84
 const barWidth=lines.length?side:space
 g.fillStyle='#ffffff38';g.fillRect(tx,barY,barWidth,4)

 const layouts=new Map<number,ReturnType<typeof fit>>()
 const layout=(index:number)=>{
  let result=layouts.get(index)
  if(!result){
   result=fit(g,lines[index].line,space,350,48)
   if(result.h>550)throw Error('Слишком много текста в одной строке. Раздели её на несколько строк в редакторе')
   layouts.set(index,result)
  }
  return result
 }
 for(let i=0;i<lines.length;i++)layout(i)
 const start=(index:number,length:number)=>plain?index*length/lines.length:lines[index].at
 return (canvas,time,length)=>{
  const c=canvas.getContext('2d',{alpha:false})!
  c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
  c.drawImage(base,0,0)
  c.fillStyle='#fff'
  c.fillRect(tx,barY,barWidth*Math.min(1,Math.max(0,time/length)),4)
  if(!lines.length)return
  const intro=leadIn(lines[0].at,time)
  if(intro){
   c.save()
   c.fillStyle='#b4d7ff'
   c.font=font(94)
   c.textAlign='center';c.textBaseline='middle'
   c.fillText(intro,right+space/2,height/2)
   c.restore()
   return
  }
  let lo=0,hi=lines.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(start(mid,length)<=time)lo=mid+1
   else hi=mid
  }
  const i=Math.max(0,lo-1)
  const current=lines[i]
  const on=lo>0&&time<(current.until??Infinity)&&!!current.line.trim()
  const at=start(i,length)
  const slide=i>0?Math.pow(1-Math.min(1,Math.max(0,(time-at)/.38)),3):0
  const gap=34
  let center=height/2
  if(slide)center+=slide*((layout(i-1).h+layout(i).h)/2+gap)
  c.save()
  c.textBaseline='middle'
  c.beginPath();c.rect(right-36,28,width-right+36,height-56);c.clip()
  function line(index:number,cy:number){
   const block=layout(index)
   const distance=Math.abs(index-i+slide)
   const opacity=distance<1?(on?1:.47)-distance*(on?.58:.1):Math.max(0,.42-(distance-1)*.23)
   const edge=Math.min(1,Math.max(0,(Math.min(cy,height-cy)-block.h/2-25)/66))
   if(edge<=0||opacity<=0)return
   c.globalAlpha=opacity*edge
   paintLines(c,block,right,cy)
  }
  for(const dir of [-1,1]){
   let cy=center
   for(let j=i+dir;j>=0&&j<lines.length&&Math.abs(j-i)<=3;j+=dir){
    cy+=dir*((layout(j-dir).h+layout(j).h)/2+gap)
    line(j,cy)
   }
  }
  if(on||lo===0)line(i,center)
  else{
   c.globalAlpha=.6
   for(let j=0;j<3;j++){c.beginPath();c.arc(right+6+22*j,center,5,0,Math.PI*2);c.fill()}
  }
  c.restore()
 }
}
