'use client'
import React,{useEffect,useRef,useState} from 'react'
import * as THREE from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readAudio,tapAudio} from './audio-tap'

type Quality='high'|'balanced'|'performance'
function still(){
 return document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches
}
function quality():Quality{
 const cores=navigator.hardwareConcurrency||4
 const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory||4
 if(innerWidth<760||cores<=4||memory<=4)return 'performance'
 if(cores<=8||innerWidth<1200)return 'balanced'
 return 'high'
}
function webgl(){
 try{
  const canvas=document.createElement('canvas')
  return !!canvas.getContext('webgl2')
 }catch{return false}
}

const starVert=`attribute float aScale;attribute float aDepth;uniform float uTime;varying float vDepth;
void main(){vec3 p=position;p.x+=sin(uTime*.04+position.y)*.01;vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=min(3.,aScale*(110./max(2.6,-mv.z)));gl_Position=projectionMatrix*mv;vDepth=aDepth;}`
const starFrag=`varying float vDepth;void main(){vec2 uv=gl_PointCoord-.5;float d=length(uv);if(d>.5)discard;float glow=smoothstep(.5,.08,d);gl_FragColor=vec4(mix(vec3(.78,.88,1.),vec3(1.,.95,.84),vDepth),glow*(.55+vDepth*.4));}`
const planetVert=`varying vec3 vNormal;varying vec3 vView;varying vec2 vUv;void main(){vUv=uv;vNormal=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vView=-mv.xyz;gl_Position=projectionMatrix*mv;}`
const airFrag=`varying vec3 vNormal;varying vec3 vView;varying vec2 vUv;void main(){float f=pow(1.-max(dot(normalize(vNormal),normalize(vView)),0.),2.15);gl_FragColor=vec4(.45,.72,1.,f*.62);}`

function dressTree(tree:THREE.Group,height:number){
 const bulbs=[0xff5d6c,0xffd36a,0x7ec8ff,0x7dffb2,0xff8ad4,0xfff1b0]
 const lights:THREE.Mesh[]=[]
 const count=22
 for(let i=0;i<count;i++){
  const t=i/(count-1)
  const y=-height*.38+t*height*.72
  const radius=height*(.28*(1-t)+.05)
  const a=i*2.15
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(height*.028,8,8),new THREE.MeshBasicMaterial({color:bulbs[i%bulbs.length]}))
  bulb.position.set(Math.cos(a)*radius,y,Math.sin(a)*radius)
  tree.add(bulb)
  lights.push(bulb)
 }
 const ornaments=[0xd7263d,0xf0c14a,0x3d8bfd,0xe85aad,0xf4f7fb]
 for(let i=0;i<12;i++){
  const t=(i+.4)/12
  const y=-height*.32+t*height*.62
  const radius=height*(.24*(1-t)+.04)
  const a=i*1.7+.4
  const ball=new THREE.Mesh(new THREE.SphereGeometry(height*.038,10,10),new THREE.MeshStandardMaterial({color:ornaments[i%ornaments.length],metalness:.45,roughness:.28,emissive:ornaments[i%ornaments.length],emissiveIntensity:.18}))
  ball.position.set(Math.cos(a)*radius,y,Math.sin(a)*radius)
  tree.add(ball)
 }
 const star=new THREE.Mesh(new THREE.OctahedronGeometry(height*.07),new THREE.MeshBasicMaterial({color:0xffe08a}))
 star.position.y=height*.48
 tree.add(star)
 return lights
}

function makeFallbackTree(){
 const tree=new THREE.Group()
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.04,.055,.18,8),new THREE.MeshStandardMaterial({color:0x6a3b22,roughness:.82}))
 trunk.position.y=-.42
 tree.add(trunk)
 const greens=[0x1b6a38,0x217844,0x2a8d4e,0x349a58]
 ;([[.36,.26,-.22],[.29,.24,-.04],[.21,.22,.12],[.13,.18,.26]] as const).forEach(([radius,height,y],i)=>{
  const cone=new THREE.Mesh(new THREE.ConeGeometry(radius,height,12),new THREE.MeshStandardMaterial({color:greens[i],roughness:.68}))
  cone.position.y=y
  tree.add(cone)
 })
 return tree
}

function separateFromEarth(x:number,y:number,px:number,py:number,minDist:number){
 let dx=x-px,dy=y-py
 let dist=Math.hypot(dx,dy)
 if(dist>=minDist)return {x,y}
 if(dist<1e-4){dx=1;dy=.2;dist=Math.hypot(dx,dy)}
 const push=minDist/dist
 return {x:px+dx*push,y:py+dy*push}
}

function boxOf(sel:string){
 const el=document.querySelector(sel)
 return el?el.getBoundingClientRect():null
}

function clamp(n:number,a:number,b:number){
 if(b<a)return (a+b)/2
 return Math.max(a,Math.min(b,n))
}

function dwell(t:number,speed:number){
 const s=Math.sin(t*speed)
 return .5-.5*Math.sign(s||1)*Math.pow(Math.abs(s),.42)
}

export function Stage({audio,playing=false,cover}:{audio?:React.RefObject<HTMLAudioElement|null>,playing?:boolean,cover?:string}){
 const host=useRef<HTMLDivElement>(null)
 const live=useRef({playing,cover})
 live.current={playing,cover}
 const [ready,setReady]=useState(false)
 useEffect(()=>{
  if(still()||!webgl()||!host.current)return
  const root=host.current
  const level=quality()
  root.dataset.quality=level
  const count=level==='high'?680:level==='balanced'?360:180
  let renderer:THREE.WebGLRenderer
  try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:level!=='performance',powerPreference:'high-performance'})}catch{return}
  renderer.setPixelRatio(Math.min(level==='high'?1.75:1.25,devicePixelRatio||1))
  renderer.setClearColor(0x000000,0)
  renderer.outputColorSpace=THREE.SRGBColorSpace
  root.appendChild(renderer.domElement)
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(46,1,.1,40)
  camera.position.set(0,0,6.4)
  scene.add(new THREE.AmbientLight(0xd5e4ff,1.15))
  const key=new THREE.DirectionalLight(0xfff6e4,2.35)
  key.position.set(-2.4,1.6,4.2)
  scene.add(key)
  const fill=new THREE.DirectionalLight(0x8eb6ff,.45)
  fill.position.set(2.6,-.4,2.2)
  scene.add(fill)

  const positions=new Float32Array(count*3)
  const scales=new Float32Array(count)
  const depths=new Float32Array(count)
  for(let i=0;i<count;i++){
   positions[i*3]=(Math.random()-.5)*16
   positions[i*3+1]=(Math.random()-.5)*10
   positions[i*3+2]=-2-Math.random()*6
   scales[i]=.7+Math.random()*1.1
   depths[i]=Math.random()
  }
  const cloud=new THREE.BufferGeometry()
  cloud.setAttribute('position',new THREE.BufferAttribute(positions,3))
  cloud.setAttribute('aScale',new THREE.BufferAttribute(scales,1))
  cloud.setAttribute('aDepth',new THREE.BufferAttribute(depths,1))
  const stars=new THREE.Points(cloud,new THREE.ShaderMaterial({
   uniforms:{uTime:{value:0}},
   vertexShader:starVert,fragmentShader:starFrag,
   transparent:true,depthWrite:false
  }))
  scene.add(stars)

  const radius=level==='performance'?.78:1.02
  const segments=level==='high'?64:level==='balanced'?48:36
  const earthMat=new THREE.MeshPhongMaterial({color:0x2a6cb0,specular:0x6a9ec8,shininess:12,emissive:0x163056,emissiveIntensity:.42})
  const planet=new THREE.Mesh(new THREE.SphereGeometry(radius,segments,Math.round(segments*.75)),earthMat)
  planet.rotation.z=.41
  const cloudMat=new THREE.MeshLambertMaterial({color:0xf4f8ff,transparent:true,opacity:0,depthWrite:false})
  const clouds=new THREE.Mesh(new THREE.SphereGeometry(radius*1.02,Math.max(24,segments-8),Math.max(16,Math.round(segments*.55))),cloudMat)
  const air=new THREE.Mesh(new THREE.SphereGeometry(radius*1.08,32,24),new THREE.ShaderMaterial({
   vertexShader:planetVert,fragmentShader:airFrag,
   transparent:true,depthWrite:false,side:THREE.BackSide
  }))
  const tree=new THREE.Group()
  const fallback=makeFallbackTree()
  tree.add(fallback)
  let lights=dressTree(tree,1.05)
  tree.scale.setScalar(level==='performance'?1.15:1.35)
  scene.add(planet,clouds,air,tree)
  let treeHalfW=.52
  let treeHalfH=.7
  let planetBase=1
  let treeBase=tree.scale.x
  const refreshTreeBounds=()=>{
   const scale=tree.scale.x||1
   tree.scale.setScalar(1)
   const size=new THREE.Box3().setFromObject(tree).getSize(new THREE.Vector3())
   tree.scale.setScalar(scale)
   treeHalfW=Math.max(.36,size.x*.5)
   treeHalfH=Math.max(.48,size.y*.5)
  }
  refreshTreeBounds()

  const shots=Array.from({length:level==='performance'?1:3},()=>{
   const geo=new THREE.BufferGeometry()
   geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3))
   const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xe7f4ff,transparent:true,opacity:0}))
   const head=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshBasicMaterial({color:0xf4fbff,transparent:true,opacity:0}))
   scene.add(line,head)
   return {line,head,life:0,x:0,y:0,vx:0,vy:0}
  })

  let cancelled=false
  const textures:THREE.Texture[]=[]
  const loader=new THREE.TextureLoader()
  const loadTex=(url:string,color:boolean)=>new Promise<THREE.Texture>((resolve,reject)=>{
   loader.load(url,tex=>{
    tex.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace
    tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
    textures.push(tex)
    resolve(tex)
   },undefined,reject)
  })
  Promise.all([
   loadTex('/scene/earth-day.webp',true),
   loadTex('/scene/earth-night.webp',true),
   loadTex('/scene/earth-clouds.webp',false)
  ]).then(([day,night,cloudMap])=>{
   if(cancelled)return
   earthMat.map=day
   earthMat.emissiveMap=night
   earthMat.emissive.set(0xffe6b0)
   earthMat.emissiveIntensity=.55
   earthMat.color.set(0xffffff)
   earthMat.needsUpdate=true
   cloudMap.wrapS=THREE.RepeatWrapping
   cloudMap.wrapT=THREE.ClampToEdgeWrapping
   cloudMat.alphaMap=cloudMap
   cloudMat.opacity=level==='performance'?.42:.5
   cloudMat.needsUpdate=true
  }).catch(()=>{})

  const gltf=new GLTFLoader()
  gltf.setPath('/scene/tree/')
  gltf.load('tree-decorated.glb',pack=>{
   if(cancelled){
    pack.scene.traverse(node=>{
     const mesh=node as THREE.Mesh
     mesh.geometry?.dispose()
     const material=mesh.material as THREE.Material|THREE.Material[]|undefined
     if(Array.isArray(material))material.forEach(item=>item.dispose())
     else material?.dispose()
    })
    return
   }
   tree.remove(fallback)
   fallback.traverse(node=>{
    const mesh=node as THREE.Mesh
    mesh.geometry?.dispose()
    ;(mesh.material as THREE.Material|undefined)?.dispose()
   })
   lights.forEach(bulb=>{tree.remove(bulb);bulb.geometry.dispose();(bulb.material as THREE.Material).dispose()})
   tree.children.slice().forEach(child=>{
    if(child===fallback)return
    tree.remove(child)
    child.traverse(node=>{
     const mesh=node as THREE.Mesh
     mesh.geometry?.dispose()
     const material=mesh.material as THREE.Material|undefined
     material?.dispose()
    })
   })
   const model=pack.scene
   const box=new THREE.Box3().setFromObject(model)
   const size=box.getSize(new THREE.Vector3())
   const center=box.getCenter(new THREE.Vector3())
   model.position.sub(center)
   const fit=1.12/Math.max(.001,size.y)
   model.scale.setScalar(fit)
   model.traverse(node=>{
    const mesh=node as THREE.Mesh
    if(!mesh.isMesh)return
    const material=mesh.material as THREE.MeshStandardMaterial
    material.roughness=.62
    material.metalness=.08
   })
   tree.add(model)
   lights=dressTree(tree,1.12)
   refreshTreeBounds()
  },undefined,()=>{})

  const viewHalf=(z:number)=>{
   const dist=Math.max(.2,camera.position.z-z)
   const halfH=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*dist
   return {halfH,halfW:halfH*camera.aspect}
  }
  const pxPerWorld=(z:number)=>innerHeight/(2*viewHalf(z).halfH)
  const toWorld=(sx:number,sy:number,z:number)=>{
   const {halfH,halfW}=viewHalf(z)
   return {x:(sx/Math.max(1,innerWidth)-.5)*2*halfW,y:(.5-sy/Math.max(1,innerHeight))*2*halfH}
  }
  const toScreen=(x:number,y:number,z:number)=>{
   const {halfH,halfW}=viewHalf(z)
   return {x:innerWidth*(.5+x/(2*halfW)),y:innerHeight*(.5-y/(2*halfH))}
  }

  const treeScaleFor=(heightPx:number,widthPx:number,px:number)=>clamp(Math.min(heightPx/(treeHalfH*2.35*px),widthPx/(treeHalfW*2.6*px)),.12,1.2)
  const place=()=>{
   const mobile=innerWidth<760
   const login=!audio
   const w=innerWidth,h=innerHeight
   const planetPx=pxPerWorld(-.4)
   const treePx=pxPerWorld(-.05)
   if(login&&!mobile){
    const pane=boxOf('.accessPane')
    const tape=boxOf('.gateArt img')
    const topBand=Math.max(58,Math.min(pane?.top??h*.12,(tape?.top??h*.13)-16)-4)
    const radiusPx=clamp((topBand-16)*.5,24,42)
    planetBase=radiusPx/(radius*planetPx)
    const world=toWorld(w-radiusPx-16,radiusPx+8,-.4)
    planet.position.set(world.x,world.y,-.4)
    const lane=Math.max(54,(pane?.left??w*.07)-10)
    const bottomBand=Math.max(46,h-(tape?.bottom??h*.86)-12)
    treeBase=treeScaleFor(Math.min(topBand-20,bottomBand-12),lane-8,treePx)
   }else if(login&&mobile){
    const pane=boxOf('.accessPane')
    const upperTop=Math.max(8,(pane?.top??h*.28)-54)
    const upperBot=(pane?.top??h*.28)-4
    const lowerTop=(pane?.bottom??h*.92)+2
    const lowerBot=h-2
    const upperBand=Math.max(30,upperBot-upperTop)
    const lowerBand=Math.max(28,lowerBot-lowerTop)
    const radiusPx=clamp(upperBand*.46,16,Math.max(16,upperBand/2-2))
    planetBase=radiusPx/(radius*planetPx)
    const world=toWorld(w-radiusPx-14,(upperTop+upperBot)/2,-.4)
    planet.position.set(world.x,world.y,-.4)
    treeBase=treeScaleFor(Math.min(upperBand,lowerBand)-4,Math.min(72,w*.24),treePx)
   }else if(mobile){
    const feature=boxOf('.feature')
    const bond=boxOf('.bondMap')
    const gapTop=(feature?.bottom??h*.5)+4
    const gapBot=(bond?.top??gapTop+70)-4
    const gap=Math.max(52,gapBot-gapTop)
    const radiusPx=clamp(gap*.42,22,32)
    planetBase=radiusPx/(radius*planetPx)
    const world=toWorld(w-radiusPx-14,(gapTop+gapBot)/2,-.4)
    planet.position.set(world.x,world.y,-.4)
    const header=boxOf('.workspace .header')
    treeBase=treeScaleFor(Math.min(gap-12,(header?.height??68)-14),Math.min(52,w*.18),treePx)
   }else{
    const feature=boxOf('.feature')
    const bond=boxOf('.bondMap')
    const bar=boxOf('.workspace .bar')
    const gapTop=(feature?.bottom??h*.42)+6
    const gapBot=(bond?.top??gapTop+88)-6
    const gap=Math.max(64,gapBot-gapTop)
    const radiusPx=clamp(gap*.4,28,40)
    planetBase=radiusPx/(radius*planetPx)
    const world=toWorld(w-radiusPx-26,(gapTop+gapBot)/2,-.4)
    planet.position.set(world.x,world.y,-.4)
    const lowerBand=Math.max(52,(bar?.top??h-96)-(bond?.bottom??h*.78)-10)
    treeBase=treeScaleFor(Math.min(lowerBand,gap-12),88,treePx)
   }
   tree.scale.setScalar(treeBase)
   planet.scale.setScalar(planetBase)
   clouds.scale.setScalar(planetBase)
   air.scale.setScalar(planetBase)
   clouds.position.copy(planet.position)
   air.position.copy(planet.position)
   clouds.rotation.z=planet.rotation.z
  }
  place()

  const pointer=new THREE.Vector2()
  const onPointer=(e:PointerEvent)=>{pointer.set((e.clientX/innerWidth)*2-1,-(e.clientY/innerHeight)*2+1)}
  addEventListener('pointermove',onPointer,{passive:true})
  const fit=()=>{
   const w=root.clientWidth||innerWidth,h=root.clientHeight||innerHeight
   renderer.setSize(w,h,false)
   camera.aspect=w/Math.max(1,h)
   camera.updateProjectionMatrix()
   place()
  }
  fit()
  addEventListener('resize',fit)
  setReady(true)

  let frame=0,nextShot=.7
  const clock=new THREE.Clock()
  const loop=()=>{
   frame=requestAnimationFrame(loop)
   if(document.hidden||still())return
   if(live.current.playing&&audio?.current)tapAudio(audio.current)
   const sound=readAudio(!!live.current.playing)
   const t=clock.getElapsedTime()
   const bass=sound.live?sound.bass:0
   ;(stars.material as THREE.ShaderMaterial).uniforms.uTime.value=t
   planet.rotation.y=t*.045
   clouds.rotation.y=t*.062
   if(cloudMat.alphaMap)cloudMat.alphaMap.offset.x=t*.006
   place()
   planet.scale.setScalar(planetBase*(1+bass*.03))
   clouds.scale.copy(planet.scale)
   air.scale.copy(planet.scale)
   tree.scale.setScalar(treeBase)
   const login=!audio
   const mobile=innerWidth<760
   const w=innerWidth,h=innerHeight
   const treePx=pxPerWorld(-.05)
   const planetPx=pxPerWorld(-.4)
   const treeW=treeHalfW*2.3*treeBase*treePx
   const treeH=treeHalfH*2.15*treeBase*treePx
   const earth=toScreen(planet.position.x,planet.position.y,-.4)
   const earthR=radius*1.08*planet.scale.x*planetPx
   const clearR=earthR+Math.max(treeW,treeH)*.42+10
   let sx=w*.5,sy=h*.5
   let minX=treeW/2+8,maxX=w-treeW/2-8,minY=treeH/2+8,maxY=h-treeH/2-8
   if(login&&!mobile){
    const pane=boxOf('.accessPane')
    const tape=boxOf('.gateArt img')
    const topBand=Math.min(pane?.top??h*.12,(tape?.top??h*.13)-16)-4
    const topY=clamp(treeH/2+8,treeH/2+8,Math.max(treeH/2+8,topBand-treeH/2-4))
    const botY=clamp((tape?.bottom??h*.84)+treeH/2+8,treeH/2+8,h-treeH/2-10)
    const lane=pane?.left??w*.07
    const leftX=clamp(treeW/2+14,treeW/2+12,Math.max(treeW/2+12,lane-treeW/2-6))
    const topRight=clamp(earth.x-clearR-8,leftX+10,w-treeW/2-12)
    const botLeft=clamp((pane?.right??w*.42)+treeW/2+12,treeW/2+8,w-treeW/2-12)
    const botRight=clamp(w-treeW/2-14,botLeft,w-treeW/2-10)
    const phase=(t*.05)%1
    if(phase<.32){
     const k=phase/.32
     sx=leftX+(topRight-leftX)*k
     sy=topY
    }else if(phase<.5){
     const k=(phase-.32)/.18
     sx=leftX
     sy=topY+(botY-topY)*k
    }else if(phase<.82){
     const k=(phase-.5)/.32
     sx=botLeft+(botRight-botLeft)*k
     sy=botY
    }else{
     const k=(phase-.82)/.18
     sx=leftX
     sy=botY+(topY-botY)*k
    }
    minX=treeW/2+6;maxX=w-treeW/2-8;minY=treeH/2+4;maxY=h-treeH/2-6
   }else if(login&&mobile){
    const pane=boxOf('.accessPane')
    const upperTop=Math.max(8,(pane?.top??h*.28)-54)
    const upperBot=(pane?.top??h*.28)-4
    const lowerTop=(pane?.bottom??h*.92)+2
    const lowerBot=h-2
    const high=dwell(t,.22)<.5
    const bandTop=high?upperTop:lowerTop
    const bandBot=high?upperBot:lowerBot
    sy=clamp((bandTop+bandBot)/2,bandTop+treeH/2+1,bandBot-treeH/2-1)
    minX=treeW/2+8
    maxX=high?Math.min(w-treeW/2-8,earth.x-clearR):w-treeW/2-8
    if(maxX<minX+8)maxX=minX+8
    minY=bandTop+treeH/2
    maxY=Math.max(minY,bandBot-treeH/2)
    const span=Math.max(8,maxX-minX)
    sx=minX+span*(.12+.76*dwell(t,.17))
   }else if(mobile){
    const header=boxOf('.workspace .header')
    const feature=boxOf('.feature')
    const bond=boxOf('.bondMap')
    const topY=clamp(treeH/2+6,treeH/2+6,Math.max(treeH/2+6,(header?.bottom??70)-treeH/2-4))
    const lowY=clamp((bond?.top??h*.58)-treeH/2-8,Math.max(treeH/2+8,(feature?.bottom??h*.5)+treeH/2+4),h-treeH/2-8)
    const heading=boxOf('.bondSection h2')
    minX=treeW/2+18;maxX=w-treeW/2-18
    minY=treeH/2+6;maxY=Math.max(lowY,topY)
    const high=dwell(t,.28)<.5
    sy=high?topY:lowY
    if(high){
     const mark=boxOf('.workspace .header button')
     minX=Math.max(minX,(mark?.right??46)+treeW/2+6)
     maxX=Math.min(maxX,96-treeW/2)
     if(maxX<minX){minX=treeW/2+8;maxX=minX}
    }else{
     minX=Math.max(minX,(heading?.right??w*.58)+treeW/2+8)
     maxX=Math.min(maxX,earth.x-clearR)
    }
    if(maxX<minX)maxX=minX
    const span=Math.max(8,maxX-minX)
    sx=high?minX+span*(.2+.58*dwell(t,.19)):minX+span*(.2+.6*dwell(t,.17))
   }else{
    const bar=boxOf('.workspace .bar')
    const rail=boxOf('.workspace .rail')
    const feature=boxOf('.feature')
    const bond=boxOf('.bondMap')
    const sideRail=!!rail&&rail.height>rail.width
    const left=sideRail?rail.right:16
    minX=left+treeW/2+16
    maxX=w-treeW/2-18
    const gapTop=(feature?.bottom??h*.42)+treeH/2+4
    const gapBot=(bond?.top??gapTop+80)-treeH/2-4
    const topY=clamp((gapTop+Math.max(gapTop,gapBot))/2,treeH/2+10,h-treeH/2-10)
    const lowTop=(bond?.bottom??h*.78)+treeH/2+8
    const lowBot=(bar?.top??h-90)-treeH/2-8
    const lowY=clamp((lowTop+lowBot)/2,Math.min(lowTop,lowBot),Math.max(lowTop,lowBot))
    minY=treeH/2+8;maxY=h-treeH/2-8
    const high=dwell(t,.3)<.5
    sy=high?topY:lowY
    if(high)minX=Math.max(minX,Math.min(680,maxX-treeW))
    maxX=Math.min(maxX,earth.x-clearR)
    if(maxX<minX+8)maxX=minX+8
    const span=Math.max(8,maxX-minX)
    sx=minX+span*(.1+.72*dwell(t,.2))
   }
   ;({x:sx,y:sy}=separateFromEarth(sx,sy,earth.x,earth.y,clearR))
   sx=clamp(sx,minX,maxX)
   sy=clamp(sy,minY,maxY)
   ;({x:sx,y:sy}=separateFromEarth(sx,sy,earth.x,earth.y,clearR))
   sx=clamp(sx,minX,maxX)
   sy=clamp(sy,minY,maxY)
   const world=toWorld(sx,sy,-.05)
   tree.position.set(world.x,world.y,-.05)
   tree.rotation.y=t*.22
   tree.rotation.z=Math.sin(t*.35)*.07
   tree.rotation.x=Math.sin(t*.18)*.04
   lights.forEach((bulb,i)=>{
    const mat=bulb.material as THREE.MeshBasicMaterial
    const pulse=.55+.45*Math.sin(t*2.4+i*.7)
    mat.color.setHSL((i%6)/6,.75,.52+.18*pulse)
   })
   if(t>nextShot){
    const shot=shots.find(item=>item.life<=0)
    if(shot){
     shot.life=1
     shot.x=-3.2+Math.random()*1.4
     shot.y=1.2+Math.random()*1.4
     shot.vx=1.6+Math.random()*.5
     shot.vy=-.7-Math.random()*.3
    }
    nextShot=t+2.4+Math.random()*2.2
   }
   for(const shot of shots){
    const mat=shot.line.material as THREE.LineBasicMaterial
    const headMat=shot.head.material as THREE.MeshBasicMaterial
    if(shot.life<=0){mat.opacity=0;headMat.opacity=0;continue}
    shot.life-=.018
    shot.x+=shot.vx*.018
    shot.y+=shot.vy*.018
    const pos=shot.line.geometry.getAttribute('position') as THREE.BufferAttribute
    pos.setXYZ(0,shot.x,shot.y,-1.5)
    pos.setXYZ(1,shot.x-.22,shot.y+.09,-1.5)
    pos.needsUpdate=true
    mat.opacity=Math.max(0,shot.life)*.85
    headMat.opacity=Math.max(0,shot.life)
    shot.head.position.set(shot.x,shot.y,-1.5)
   }
   camera.position.x+=(pointer.x*.12-camera.position.x)*.03
   camera.position.y+=(pointer.y*.08-camera.position.y)*.03
   camera.lookAt(0,0,0)
   renderer.render(scene,camera)
  }
  frame=requestAnimationFrame(loop)
  return ()=>{
   cancelled=true
   cancelAnimationFrame(frame)
   removeEventListener('pointermove',onPointer)
   removeEventListener('resize',fit)
   cloud.dispose()
   ;(stars.material as THREE.Material).dispose()
   planet.geometry.dispose();earthMat.dispose()
   clouds.geometry.dispose();cloudMat.dispose()
   air.geometry.dispose();(air.material as THREE.Material).dispose()
   textures.forEach(tex=>tex.dispose())
   tree.traverse(node=>{
    const mesh=node as THREE.Mesh
    if(mesh.geometry)mesh.geometry.dispose()
    const material=mesh.material as THREE.Material|THREE.Material[]|undefined
    if(Array.isArray(material))material.forEach(item=>item.dispose())
    else material?.dispose()
   })
   shots.forEach(shot=>{shot.line.geometry.dispose();(shot.line.material as THREE.Material).dispose();shot.head.geometry.dispose();(shot.head.material as THREE.Material).dispose()})
   renderer.dispose()
   renderer.domElement.remove()
   setReady(false)
  }
 },[audio])
 return <div className={'stage'+(ready?' on':'')} ref={host} aria-hidden/>
}

export function SpatialViz({audio,live,cover}:{audio:React.RefObject<HTMLAudioElement|null>,live:boolean,cover:string}){
 const host=useRef<HTMLDivElement>(null)
 const state=useRef({live,cover})
 state.current={live,cover}
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
  if(still()||!webgl()||!host.current){setFailed(true);return}
  const root=host.current
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(1.4,devicePixelRatio||1))
  renderer.setClearColor(0x000000,0)
  root.appendChild(renderer.domElement)
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(42,1,.1,20)
  camera.position.z=4.2
  const pmrem=new THREE.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture
  scene.add(new THREE.AmbientLight(0xffffff,.4))
  const lamp=new THREE.PointLight(0x9ad4ff,12,10)
  lamp.position.set(1.2,1.4,2)
  scene.add(lamp)
  const glass=new THREE.MeshPhysicalMaterial({color:0xc5ddff,transmission:.92,thickness:.4,roughness:.05,ior:1.4,transparent:true,opacity:.22})
  const shell=new THREE.Mesh(new THREE.TorusGeometry(1.12,.045,12,80),glass)
  scene.add(shell)
  const bars=Array.from({length:36},(_,i)=>{
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(.05,.22,.05),new THREE.MeshStandardMaterial({color:i%2?0x55c8ff:0x8eb6ff,emissive:0x12325a,metalness:.3,roughness:.35}))
   const a=i/36*Math.PI*2
   mesh.position.set(Math.cos(a)*1.42,Math.sin(a)*1.42,0)
   mesh.rotation.z=a-Math.PI/2
   scene.add(mesh)
   return mesh
  })
  shell.renderOrder=1
  const art=new THREE.Mesh(new THREE.CircleGeometry(.78,48),new THREE.MeshBasicMaterial({color:0x0b1224,transparent:true}))
  art.position.z=.18
  art.renderOrder=2
  scene.add(art)
  const loader=new THREE.TextureLoader()
  let tex:THREE.Texture|undefined
  let loaded=''
  const fit=()=>{
   const size=Math.max(180,Math.min(root.clientWidth,root.clientHeight)||320)
   renderer.setSize(size,size,false)
  }
  fit()
  let frame=0
  const clock=new THREE.Clock()
  const loop=()=>{
   frame=requestAnimationFrame(loop)
   if(document.hidden)return
   if(state.current.live&&audio.current)tapAudio(audio.current)
   const sound=readAudio(state.current.live)
   if(state.current.cover!==loaded){
    loaded=state.current.cover
    loader.load(loaded,next=>{
     next.colorSpace=THREE.SRGBColorSpace
     tex?.dispose();tex=next
     const mat=art.material as THREE.MeshBasicMaterial
     mat.map=next;mat.color.set(0xffffff);mat.needsUpdate=true
    })
   }
   const t=clock.getElapsedTime()
   bars.forEach((mesh,i)=>{
    const value=sound.live?sound.bins[i%sound.bins.length]/255:0
    mesh.scale.y=1+value*3.4
   })
   shell.rotation.y=t*.2
   shell.scale.setScalar(1.08+(sound.live?sound.bass:0)*.1)
   art.rotation.z=Math.sin(t*.3)*.03
   lamp.intensity=8+(sound.live?sound.energy:0)*18
   renderer.render(scene,camera)
  }
  frame=requestAnimationFrame(loop)
  addEventListener('resize',fit)
  return ()=>{
   cancelAnimationFrame(frame)
   removeEventListener('resize',fit)
   tex?.dispose()
   bars.forEach(mesh=>{mesh.geometry.dispose();(mesh.material as THREE.Material).dispose()})
   shell.geometry.dispose();glass.dispose()
   art.geometry.dispose();(art.material as THREE.Material).dispose()
   scene.environment?.dispose()
   pmrem.dispose()
   renderer.dispose()
   renderer.domElement.remove()
  }
 },[audio])
 if(failed)return <div className="screenArt"><img src={cover} className="bigArt" alt="Обложка трека"/></div>
 return <div className="screenArt spatialViz" ref={host}><img src={cover} className="bigArt spatialCover" alt="Обложка трека"/></div>
}
