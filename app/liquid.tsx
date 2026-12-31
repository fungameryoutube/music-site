'use client'
import React,{useEffect,useRef} from 'react'

// Liquid Lab v3, Clear. Sample the rounded edge normal once per element size.
// A backdrop displacement map lets tracks move behind the lens without copying the DOM.
const curve=new Float32Array(257)
const profile=(x:number)=>Math.pow(1-Math.pow(1-Math.max(.0001,Math.min(.9999,x)),4),.25)
for(let i=0;i<curve.length;i++){
 const t=i/256,a=Math.atan((profile(t+.008)-profile(t-.008))/.016*.61)
 curve[i]=Math.tan(a-Math.asin(Math.sin(a)/1.48))*2.7
}

function paint(ctx:CanvasRenderingContext2D,login:boolean){
 const {width:w,height:h}=ctx.canvas
 ctx.save()
 ctx.scale(w/1200,h/640)
 const base=ctx.createLinearGradient(0,0,1200,640)
 ;['#092b50','#2158a5','#8299e4','#f3be9c'].forEach((v,i)=>base.addColorStop(i/3,v))
 ctx.fillStyle=base
 ctx.fillRect(0,0,1200,640)
 const bands=['#0b2d42','#164c74','#3677bc','#b1deed','#f6ac80','#db6681']
 function ribbon(y:number){
  ctx.beginPath()
  ctx.moveTo(-50,y+240)
  ctx.bezierCurveTo(180,y+340,390,y-175,680,y-5)
  ctx.bezierCurveTo(850,y+88,1020,y-185,1270,y-75)
 }
 for(let i=0;i<7;i++){
  const y=95+i*67,grad=ctx.createLinearGradient(280,y,1160,y+130)
  grad.addColorStop(0,bands[i%6]);grad.addColorStop(.52,bands[(i+2)%6]);grad.addColorStop(1,bands[i%6])
  ribbon(y)
  ctx.lineTo(1270,y-5)
  ctx.bezierCurveTo(1030,y-120,870,y+150,680,y+67)
  ctx.bezierCurveTo(400,y-100,200,y+410,-50,y+300)
  ctx.closePath()
  ctx.fillStyle=grad;ctx.fill()
  ribbon(y)
  ctx.strokeStyle='#fdfaffb0';ctx.lineWidth=1.6;ctx.stroke()
 }
 for(let i=0;i<12;i++){
  const x=650+i*45
  ctx.beginPath()
  ctx.moveTo(x-280,-30)
  ctx.bezierCurveTo(x-220,140,x+40,225,x-25,410)
  ctx.quadraticCurveTo(x-100,565,x+160,750)
  ctx.strokeStyle=i%3?'#fdfaff35':'#fdfaff88';ctx.lineWidth=i%3?1.2:2.3;ctx.stroke()
 }
 ctx.strokeStyle='#fdfaff8c';ctx.lineWidth=3;ctx.beginPath()
 ctx.moveTo(20,37);ctx.bezierCurveTo(350,110,720,-15,1250,66);ctx.stroke()
 const shade=ctx.createLinearGradient(0,0,1150,400)
 shade.addColorStop(0,login?'#031330a6':'#030c24bf')
 shade.addColorStop(.52,login?'#09183e55':'#030c24c9')
 shade.addColorStop(1,login?'#05184166':'#030c2499')
 ctx.fillStyle=shade;ctx.fillRect(0,0,1200,640)
 ctx.restore()
}

function forEdges(w:number,h:number,r:number,step:number,visit:(x:number,y:number,dx:number,dy:number)=>void){
 const {min,max,sqrt,abs,round}=Math,hw=w/2,hh=h/2,bevel=min(24,hw,hh)
 for(let row=0;row*step<h;row++){
  const y=(row+.5)*step-hh,qy=abs(y)-hh+r,oy=max(qy,0)
  for(let col=0;col*step<w;col++){
   const x=(col+.5)*step-hw,qx=abs(x)-hw+r,ox=max(qx,0)
   if(max(qx,qy)<r-bevel){col=Math.max(col,Math.floor((w-bevel)/step)-1);continue}
   const len=sqrt(ox*ox+oy*oy),d=len+min(max(qx,qy),0)-r
   if(d>=0)continue
   const nx=Math.sign(x)*(len>.0001?ox/len:+(qx>qy))
   const ny=Math.sign(y)*(len>.0001?oy/len:+(qy>=qx))
   const shift=curve[round(min(1,-d/bevel)*256)]*bevel*1.4
   visit(col,row,-nx*shift,-ny*shift)
  }
 }
}

const ns='http://www.w3.org/2000/svg'
function filterFor(id:string,w:number,h:number,r:number,dispersion:boolean){
 const c=document.createElement('canvas'),step=Math.max(1,Math.sqrt(w*h/210000))
 c.width=Math.ceil(w/step);c.height=Math.ceil(h/step)
 const ctx=c.getContext('2d')
 if(!ctx)return
 const maxShift=Math.min(24,w/2,h/2)*1.4*curve[0]
 ctx.fillStyle='rgb(128,128,0)';ctx.fillRect(0,0,c.width,c.height)
 const image=ctx.getImageData(0,0,c.width,c.height)
 forEdges(w,h,r,step,(x,y,dx,dy)=>{
  const k=4*(y*c.width+x)
  image.data[k]=128+127*dx/maxShift
  image.data[k+1]=128+127*dy/maxShift
 })
 ctx.putImageData(image,0,0)
 const filter=document.createElementNS(ns,'filter')
 filter.id=id
 const box={x:'0',y:'0',width:String(w),height:String(h)}
 function attrs(el:Element,data:Record<string,string>){
  for(const [key,value] of Object.entries(data))el.setAttribute(key,value)
 }
 attrs(filter,{...box,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'})
 function add(tag:string,data:Record<string,string>){
  const node=document.createElementNS(ns,tag)
  attrs(node,data);filter.appendChild(node)
 }
 add('feImage',{...box,href:c.toDataURL(),preserveAspectRatio:'none',result:'normal'})
 function displace(delta:number){
  add('feDisplacementMap',{in:'SourceGraphic',in2:'normal',xChannelSelector:'R',yChannelSelector:'G',scale:String(2*(maxShift+delta))})
 }
 if(dispersion){
  for(let i=0;i<3;i++){
   displace((i-1)*2)
   const matrix=Array(20).fill(0)
   matrix[i*6]=1;matrix[18]=1
   add('feColorMatrix',{type:'matrix',values:matrix.join(' '),result:'band'+i})
  }
  add('feBlend',{in:'band0',in2:'band1',mode:'screen',result:'rg'})
  add('feBlend',{in:'rg',in2:'band2',mode:'screen'})
 }else displace(0)
 return filter
}

const fixed='.accessPane,.rail,.bar'
const lenses=fixed+',.feature,.albumHead,.searchBox,.mobileField,.profile,.entry,.ring,.primary,.secondary,.mixItem,.bondMap,.tabStrip,.worldSplash,.tools>.icon,dialog,.toast,.floatingVol'
const active='.navigation [aria-current],.railWorld .selected,.tabStrip :is([aria-selected=true],[aria-pressed=true])'
const radius=(el:HTMLElement)=>Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius)||0,el.offsetWidth/2,el.offsetHeight/2)

export function Liquid(){
 const canvas=useRef<HTMLCanvasElement>(null),defs=useRef<SVGDefsElement>(null)
 useEffect(()=>{
  const scene=canvas.current!,root=scene.parentElement!,svg=defs.current!
  const ctx=scene.getContext('2d',{alpha:false,willReadFrequently:true})
  const login=root.classList.contains('entrance')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const moves=()=>!reduced.matches&&!document.querySelector('[data-motion=off]')
  const chrome='chrome' in window && CSS.supports('backdrop-filter','url("#lens")')
  const watched=new Set<HTMLElement>(),cache=new Map<string,SVGFilterElement>()
  const previous=new WeakMap<Element,HTMLElement>()
  let seq=0,frame=0,lastPaint='',over:HTMLElement|undefined
  function draw(){
   frame=0
   const low=!!document.querySelector('[data-gfx=performance]')||navigator.hardwareConcurrency<=2
   const useSvg=chrome
   const w=scene.clientWidth,h=scene.clientHeight
   if(!w||!h)return
   const scale=useSvg?Math.min(window.devicePixelRatio,1.5,Math.sqrt(3000000/(w*h))):1
   const fallback:HTMLElement[]=[]
   const used=new Set<string>()
   for(const el of watched){
    if(!el.isConnected){observer.unobserve(el);watched.delete(el);continue}
    const ew=el.offsetWidth,eh=el.offsetHeight
    if(!ew||!eh){el.style.removeProperty('--lens');continue}
    if(!useSvg){
     el.style.removeProperty('--lens')
     if(el.matches(fixed))fallback.push(el)
     continue
    }
    const r=radius(el),rgb=!low&&el.matches(fixed),key=[ew,eh,r,rgb].join(':')
    let filter=cache.get(key)
    if(!filter){
     filter=filterFor('liquid-'+(++seq),ew,eh,r,rgb)
     if(!filter)continue
     svg.appendChild(filter);cache.set(key,filter)
    }
    used.add(key)
    el.style.setProperty('--lens','url("#'+filter.id+'")')
   }
   for(const [key,f] of cache)if(!used.has(key)){f.remove();cache.delete(key)}
   const rects=fallback.map(el=>[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight,radius(el)])
   const key=JSON.stringify([w,h,scale,rects])
   if(!ctx||lastPaint===key)return
   lastPaint=key
   scene.width=Math.round(w*scale);scene.height=Math.round(h*scale)
   paint(ctx,login)
   // WebKit and Firefox can refract the canvas directly without SVG backdrop support.
   if(rects.length){
    const src=ctx.getImageData(0,0,w,h),dest=ctx.getImageData(0,0,w,h)
    for(const [left,top,width,height,r] of rects){
     forEdges(width,height,r,1,(u,v,dx,dy)=>{
      const x=u+left,y=v+top
      if(x<0||x>=w||y<0||y>=h)return
      const k=(y*w+x)*4
      for(let j=0;j<3;j++){
       const factor=1+(j-1)*.025
       const sx=Math.max(0,Math.min(w-1,Math.round(x+dx*factor)))
       const sy=Math.max(0,Math.min(h-1,Math.round(y+dy*factor)))
       dest.data[k+j]=src.data[(sy*w+sx)*4+j]
      }
     })
    }
    ctx.putImageData(dest,0,0)
   }
  }
  const queue=()=>{if(!frame)frame=requestAnimationFrame(draw)}
  const observer=new ResizeObserver(queue)
  observer.observe(scene)
  function register(el:HTMLElement){
   if(watched.has(el))return
   watched.add(el);observer.observe(el);queue()
  }
  let releasedOffset=0
  function segment(el:HTMLElement){
   const group=el.closest('.rail,.tabStrip')
   if(!group)return
   const old=previous.get(group)
   previous.set(group,el)
   if(!old||old===el||!moves()||!old.isConnected||!el.offsetWidth||!old.offsetWidth)return
   const a=old.getBoundingClientRect(),b=el.getBoundingClientRect()
   const x=a.left-b.left+(a.width-b.width)/2,y=a.top-b.top+(a.height-b.height)/2
   const start=x+releasedOffset
   releasedOffset=0
   el.animate([{transform:'translate('+start+'px,'+y+'px) scale('+a.width/b.width+',1)'},{transform:'scale(1.06,1.03)',offset:.78},{transform:'none'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)',pseudoElement:'::after'})
  }
  function scan(node:Element){
   if(node.matches(lenses))register(node as HTMLElement)
   node.querySelectorAll<HTMLElement>(lenses).forEach(register)
   node.querySelectorAll<HTMLElement>(active).forEach(segment)
  }
  const changes=new MutationObserver(records=>{
   for(const record of records){
    const el=record.target as HTMLElement
    if(svg.contains(el))continue
    if(record.type==='attributes'){
     if(el.matches(active))segment(el)
     if(el.matches('[data-gfx],dialog'))queue()
    }else{
     for(const child of record.addedNodes)if(child instanceof HTMLElement)scan(child)
     for(const child of record.removedNodes)if(child instanceof HTMLElement)queue()
    }
   }
  })
  scan(root)
  changes.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-current','aria-selected','aria-pressed','class','open']})
  changes.observe(document.documentElement,{attributes:true,attributeFilter:['data-gfx']})
  // Drag the selected lens across the mobile dock or a segmented control.
  // Leave taps, keyboard activation and vertical scrolling to the native controls.
  let drag:{id:number,group:HTMLElement,from:HTMLElement,x:number,offset:number}|undefined
  function down(e:PointerEvent){
   if(!e.isPrimary||e.button!==0||!moves())return
   const from=(e.target as Element).closest<HTMLElement>(active)
   const group=from?.closest<HTMLElement>('.navigation,.tabStrip')
   if(!from||!group||(group.matches('.navigation')&&innerWidth>760))return
   drag={id:e.pointerId,group,from,x:e.clientX,offset:0}
  }
  function finish(e:PointerEvent){
   if(!drag||drag.id!==e.pointerId)return
   const {group,from,offset}=drag
   drag=undefined
   from.style.removeProperty('--slide')
   if(!offset||e.type!=='pointerup')return
   const next=document.elementFromPoint(e.clientX,e.clientY)?.closest('button')
   if(next&&next!==from&&group.contains(next)){
    releasedOffset=offset
    next.click()
    requestAnimationFrame(()=>{releasedOffset=0})
   }
  }
  function move(e:PointerEvent){
   if(drag&&drag.id===e.pointerId&&e.buttons){
    const {group,from,x}=drag
    if(!drag.offset&&Math.abs(e.clientX-x)<6)return
    if(!group.hasPointerCapture(e.pointerId))group.setPointerCapture(e.pointerId)
    const a=from.getBoundingClientRect(),b=group.getBoundingClientRect()
    drag.offset=Math.max(b.left-a.left,Math.min(e.clientX-x,b.right-a.right))
    from.style.setProperty('--slide',drag.offset+'px')
    return
   }
   if(!moves()||e.pointerType==='touch')return
   const el=(e.target as Element)?.closest<HTMLElement>('.tile,.sleeve,.bondCore,.bondLinks button,.feature,.searchBox,.bar,.rail,.accessPane,.primary,.secondary,.tabStrip,.ring,.mixItem')
   if(over!==el&&over)for(const p of ['--sx','--sy','--rx','--ry'])over.style.removeProperty(p)
   over=el||undefined
   if(!el)return
   const box=el.getBoundingClientRect()
   const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height
   el.style.setProperty('--sx',x*100+'%');el.style.setProperty('--sy',y*100+'%')
   if(el.matches('.tile,.sleeve,.bondCore,.bondLinks button')){
    el.style.setProperty('--rx',(.5-y)*12+'deg');el.style.setProperty('--ry',(x-.5)*14+'deg')
   }
  }
  root.addEventListener('pointerdown',down)
  root.addEventListener('pointermove',move,{passive:true})
  window.addEventListener('pointerup',finish)
  window.addEventListener('pointercancel',finish)
  return ()=>{
   root.removeEventListener('pointerdown',down)
   root.removeEventListener('pointermove',move)
   window.removeEventListener('pointerup',finish)
   window.removeEventListener('pointercancel',finish)
   changes.disconnect();observer.disconnect();cancelAnimationFrame(frame);svg.replaceChildren()
  }
 },[])
 return <><canvas className="labScene" ref={canvas} aria-hidden="true"/><svg width="1" height="1" aria-hidden="true" style={{position:'absolute',pointerEvents:'none'}}><defs ref={defs}/></svg></>
}
