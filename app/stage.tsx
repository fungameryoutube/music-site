'use client'
import React,{useEffect,useRef,useState} from 'react'
import * as THREE from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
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

const particleVert=`attribute float aScale;attribute float aDepth;uniform float uBass;uniform float uTime;varying float vDepth;
void main(){vec3 p=position;p.x+=sin(uTime*.17+position.y*1.7)*.08;p.y+=cos(uTime*.13+position.x*1.3)*.06;vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=aScale*(1.+uBass*1.6)*(140./max(1.,-mv.z));gl_Position=projectionMatrix*mv;vDepth=aDepth;}`
const particleFrag=`varying float vDepth;uniform float uEnergy;void main(){vec2 uv=gl_PointCoord-.5;float d=length(uv);if(d>.5)discard;float glow=smoothstep(.5,0.,d);vec3 col=mix(vec3(.28,.48,1.),vec3(.55,.86,1.),vDepth);gl_FragColor=vec4(col,glow*(.22+vDepth*.5+uEnergy*.35));}`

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
  const count=level==='high'?1800:level==='balanced'?780:260
  let renderer:THREE.WebGLRenderer
  try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:level!=='performance',powerPreference:'high-performance'})}catch{return}
  renderer.setPixelRatio(Math.min(level==='high'?1.6:1.15,devicePixelRatio||1))
  renderer.setClearColor(0x000000,0)
  renderer.outputColorSpace=THREE.SRGBColorSpace
  root.appendChild(renderer.domElement)
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(48,1,.1,40)
  camera.position.set(0,0,6.2)
  const pmrem=new THREE.PMREMGenerator(renderer)
  const env=pmrem.fromScene(new RoomEnvironment(),.04).texture
  scene.environment=env
  scene.add(new THREE.AmbientLight(0x8eb6ff,.55))
  const key=new THREE.PointLight(0x7ec8ff,18,16)
  key.position.set(2.4,1.6,3)
  scene.add(key)
  const fill=new THREE.PointLight(0x6a5cff,10,14)
  fill.position.set(-2.2,-1.2,2)
  scene.add(fill)

  const positions=new Float32Array(count*3)
  const scales=new Float32Array(count)
  const depths=new Float32Array(count)
  const seeds=new Float32Array(count)
  for(let i=0;i<count;i++){
   positions[i*3]=(Math.random()-.5)*12
   positions[i*3+1]=(Math.random()-.5)*8
   positions[i*3+2]=(Math.random()-.5)*8-1
   scales[i]=level==='performance'?1.1:1.4+Math.random()*2.2
   depths[i]=Math.random()
   seeds[i]=Math.random()*Math.PI*2
  }
  const cloud=new THREE.BufferGeometry()
  cloud.setAttribute('position',new THREE.BufferAttribute(positions,3))
  cloud.setAttribute('aScale',new THREE.BufferAttribute(scales,1))
  cloud.setAttribute('aDepth',new THREE.BufferAttribute(depths,1))
  const dust=new THREE.Points(cloud,new THREE.ShaderMaterial({
   uniforms:{uBass:{value:0},uTime:{value:0},uEnergy:{value:0}},
   vertexShader:particleVert,fragmentShader:particleFrag,
   transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  }))
  scene.add(dust)

  const glassMat=new THREE.MeshPhysicalMaterial({
   color:0xb9d7ff,metalness:.04,roughness:.06,transmission:level==='performance'?0:.88,
   thickness:1.1,ior:1.46,iridescence:.85,iridescenceIOR:1.25,clearcoat:1,transparent:true,
   opacity:level==='performance'?.28:.72,envMapIntensity:1.35
  })
  const orb=new THREE.Mesh(new THREE.SphereGeometry(level==='performance'?.42:.62,level==='high'?48:24,level==='high'?32:16),glassMat)
  orb.position.set(innerWidth<760?.2:2.15,.15,.2)
  scene.add(orb)
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.92,.035,12,80),glassMat)
  ring.position.copy(orb.position)
  ring.rotation.x=1.15
  scene.add(ring)

  const rings=Array.from({length:level==='performance'?3:5},(_,i)=>{
   const mesh=new THREE.Mesh(new THREE.TorusGeometry(.78+i*.22,.012,8,64),new THREE.MeshBasicMaterial({color:i%2?0x55c8ff:0x8aa7ff,transparent:true,opacity:.35}))
   mesh.position.copy(orb.position)
   mesh.rotation.x=Math.PI/2.4
   scene.add(mesh)
   return mesh
  })


  const pointer=new THREE.Vector2()
  const onPointer=(e:PointerEvent)=>{pointer.set((e.clientX/innerWidth)*2-1,-(e.clientY/innerHeight)*2+1)}
  addEventListener('pointermove',onPointer,{passive:true})
  const fit=()=>{
   const w=root.clientWidth||innerWidth,h=root.clientHeight||innerHeight
   renderer.setSize(w,h,false)
   camera.aspect=w/Math.max(1,h)
   camera.updateProjectionMatrix()
   const mobile=w<760
   orb.position.x=mobile?.15:2.15
   ring.position.x=orb.position.x
   rings.forEach(mesh=>{mesh.position.x=orb.position.x})
  }
  fit()
  addEventListener('resize',fit)
  setReady(true)

  let frame=0
  const clock=new THREE.Clock()
  const loop=()=>{
   frame=requestAnimationFrame(loop)
   if(document.hidden||still())return
   if(live.current.playing&&audio?.current)tapAudio(audio.current)
   const sound=readAudio(!!live.current.playing)
   const t=clock.getElapsedTime()
   const bass=sound.live?sound.bass:0
   const energy=sound.live?sound.energy:0
   const mat=dust.material as THREE.ShaderMaterial
   mat.uniforms.uTime.value=t
   mat.uniforms.uBass.value=bass
   mat.uniforms.uEnergy.value=energy
   const attr=cloud.getAttribute('position') as THREE.BufferAttribute
   const pull=level==='performance'?.0:.018
   for(let i=0;i<count;i++){
    let x=attr.getX(i),y=attr.getY(i)
    x+=Math.sin(t*.2+seeds[i])*.0015
    y+=Math.cos(t*.16+seeds[i])*.0012+(sound.live?bass*.004:0)
    if(pull){
     const dx=pointer.x*3.2-x,dy=pointer.y*2.1-y
     const dist=Math.hypot(dx,dy)
     if(dist<1.6){x+=dx*pull;y+=dy*pull}
    }
    if(y>4.2)y=-4.2
    attr.setXY(i,x,y)
   }
   attr.needsUpdate=true
   orb.rotation.y=t*.18+pointer.x*.25
   orb.rotation.x=pointer.y*.18
   orb.scale.setScalar(1+bass*.18)
   ring.rotation.z=t*.25
   ring.rotation.y=pointer.x*.3
   rings.forEach((mesh,i)=>{
    const band=sound.live?sound.bins[2+i*3]/255:0
    mesh.scale.setScalar(1+band*.28)
    mesh.rotation.z=t*(.12+i*.03)
    ;(mesh.material as THREE.MeshBasicMaterial).opacity=.18+band*.55
   })
   camera.position.x+=(pointer.x*.28-camera.position.x)*.045
   camera.position.y+=(pointer.y*.16-camera.position.y)*.045
   camera.position.z=6.2-Math.min(1.1,scrollY*.0008)-energy*.25
   camera.lookAt(pointer.x*.15,pointer.y*.08,0)
   key.intensity=12+bass*16
   renderer.render(scene,camera)
  }
  frame=requestAnimationFrame(loop)
  return ()=>{
   cancelAnimationFrame(frame)
   removeEventListener('pointermove',onPointer)
   removeEventListener('resize',fit)
   cloud.dispose()
   ;(dust.material as THREE.Material).dispose()
   glassMat.dispose()
   orb.geometry.dispose()
   ring.geometry.dispose()
   rings.forEach(mesh=>{mesh.geometry.dispose();(mesh.material as THREE.Material).dispose()})
   env.dispose()
   pmrem.dispose()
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
