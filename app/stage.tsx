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

const starVert=`attribute float aScale;attribute float aDepth;uniform float uTime;varying float vDepth;
void main(){vec3 p=position;p.x+=sin(uTime*.04+position.y)*.01;vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=min(3.,aScale*(110./max(2.6,-mv.z)));gl_Position=projectionMatrix*mv;vDepth=aDepth;}`
const starFrag=`varying float vDepth;void main(){vec2 uv=gl_PointCoord-.5;float d=length(uv);if(d>.5)discard;float glow=smoothstep(.5,.08,d);gl_FragColor=vec4(mix(vec3(.78,.88,1.),vec3(1.,.95,.84),vDepth),glow*(.55+vDepth*.4));}`
const planetVert=`varying vec3 vNormal;varying vec3 vView;varying vec2 vUv;void main(){vUv=uv;vNormal=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vView=-mv.xyz;gl_Position=projectionMatrix*mv;}`
const planetFrag=`uniform float uTime;varying vec3 vNormal;varying vec3 vView;varying vec2 vUv;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));vec2 u=f*f*(3.-2.*f);return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.07+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
 vec3 N=normalize(vNormal),V=normalize(vView);
 float fres=pow(1.-max(dot(N,V),0.),2.6);
 vec2 uv=vec2(vUv.x+uTime*.01,vUv.y);
 float land=fbm(uv*vec2(5.5,3.2));
 float detail=fbm(uv*vec2(18.,10.));
 float coast=smoothstep(.49,.535,land+detail*.16);
 float ice=smoothstep(.34,.46,abs(vUv.y-.5)+detail*.04);
 float cloud=smoothstep(.5,.72,fbm(uv*vec2(9.,5.)+vec2(uTime*.015,0.)));
 vec3 ocean=mix(vec3(.03,.12,.32),vec3(.07,.32,.58),detail);
 vec3 ground=mix(vec3(.12,.34,.2),vec3(.46,.38,.22),smoothstep(.4,.75,detail));
 ground=mix(ground,vec3(.28,.26,.22),smoothstep(.62,.8,fbm(uv*vec2(28.,16.)))*.55);
 vec3 surface=mix(ocean,ground,coast);
 surface=mix(surface,vec3(.9,.93,.96),ice);
 surface=mix(surface,vec3(.9,.93,.97),cloud*.62);
 vec3 L=normalize(vec3(-.42,.5,.75));
 float lit=.22+.78*max(dot(N,L),0.);
 float spec=pow(max(dot(reflect(-L,N),V),0.),64.)*(1.-coast);
 vec3 color=surface*lit+vec3(.45,.72,1.)*fres*.9+vec3(.85,.93,1.)*spec*.55;
 gl_FragColor=vec4(color,1.);
}`

function makeTree(){
 const tree=new THREE.Group()
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,.16,8),new THREE.MeshStandardMaterial({color:0x6a3b22,roughness:.8}))
 trunk.position.y=-.34
 tree.add(trunk)
 const greens=[0x1c6b3c,0x218246,0x2a9450]
 ;([[.34,.28,-.16],[.26,.24,.02],[.17,.2,.18]] as const).forEach(([radius,height,y],i)=>{
  const cone=new THREE.Mesh(new THREE.ConeGeometry(radius,height,10),new THREE.MeshStandardMaterial({color:greens[i],roughness:.7}))
  cone.position.y=y
  tree.add(cone)
 })
 const star=new THREE.Mesh(new THREE.OctahedronGeometry(.045),new THREE.MeshBasicMaterial({color:0xffe08a}))
 star.position.y=.34
 tree.add(star)
 const bulbs=[0xff5d6c,0xffd36a,0x7ec8ff,0x7dffb2,0xff8ad4]
 for(let i=0;i<7;i++){
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(.028,8,8),new THREE.MeshBasicMaterial({color:bulbs[i%bulbs.length]}))
  const a=i/7*Math.PI*2
  bulb.position.set(Math.cos(a)*.16, -.02+(i%3)*.08, Math.sin(a)*.12)
  tree.add(bulb)
 }
 tree.scale.setScalar(2.05)
 return tree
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
  scene.add(new THREE.AmbientLight(0x9eb6e8,.7))
  const key=new THREE.DirectionalLight(0xfff1d2,1.4)
  key.position.set(-2,2.4,3)
  scene.add(key)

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

  const planetMat=new THREE.ShaderMaterial({uniforms:{uTime:{value:0}},vertexShader:planetVert,fragmentShader:planetFrag})
  const planet=new THREE.Mesh(new THREE.SphereGeometry(level==='performance'?.58:.86,level==='high'?80:48,level==='high'?56:32),planetMat)
  const air=new THREE.Mesh(new THREE.SphereGeometry(level==='performance'?.62:.92,32,24),new THREE.ShaderMaterial({
   vertexShader:planetVert,
   fragmentShader:'varying vec3 vNormal;varying vec3 vView;varying vec2 vUv;void main(){float f=pow(1.-max(dot(normalize(vNormal),normalize(vView)),0.),2.2);gl_FragColor=vec4(.45,.72,1.,f*.55);}',
   transparent:true,depthWrite:false,side:THREE.BackSide
  }))
  const ring=new THREE.Mesh(new THREE.RingGeometry(.92,1.08,80),new THREE.MeshBasicMaterial({color:0xd5e4f8,transparent:true,opacity:.42,side:THREE.DoubleSide}))
  const ring2=new THREE.Mesh(new THREE.RingGeometry(1.14,1.2,80),new THREE.MeshBasicMaterial({color:0x9eb6dc,transparent:true,opacity:.22,side:THREE.DoubleSide}))
  ring.rotation.x=1.18
  ring2.rotation.x=1.18
  const tree=makeTree()
  scene.add(planet,air,ring,ring2,tree)

  const shots=Array.from({length:level==='performance'?1:3},()=>{
   const geo=new THREE.BufferGeometry()
   geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3))
    const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xe7f4ff,transparent:true,opacity:0}))
   const head=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshBasicMaterial({color:0xf4fbff,transparent:true,opacity:0}))
   scene.add(line,head)
   return {line,head,life:0,x:0,y:0,vx:0,vy:0}
  })

  const place=()=>{
   const mobile=innerWidth<760
   const login=!audio
   planet.position.set(login?(mobile?.2:.35):(mobile?.7:2.15),login?(mobile?-.7:-1.25):(mobile?.35:-.72),-.2)
   air.position.copy(planet.position)
   ring.position.copy(planet.position)
   ring2.position.copy(planet.position)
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
   planetMat.uniforms.uTime.value=t
   planet.rotation.y=t*.08
   planet.scale.setScalar(1+bass*.04)
   ring.rotation.z=t*.04
   ring2.rotation.z=-t*.03
   tree.position.set(Math.sin(t*.11)*2.4,(audio?-1.22:.05)+Math.sin(t*.32)*.08,-.35)
   tree.rotation.y=t*.15
   tree.rotation.z=Math.sin(t*.4)*.08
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
   cancelAnimationFrame(frame)
   removeEventListener('pointermove',onPointer)
   removeEventListener('resize',fit)
   cloud.dispose()
   ;(stars.material as THREE.Material).dispose()
   planet.geometry.dispose();planetMat.dispose()
   air.geometry.dispose();(air.material as THREE.Material).dispose()
   ring.geometry.dispose();(ring.material as THREE.Material).dispose()
   ring2.geometry.dispose();(ring2.material as THREE.Material).dispose()
   tree.traverse(node=>{
    const mesh=node as THREE.Mesh
    if(mesh.geometry)mesh.geometry.dispose()
    const material=mesh.material as THREE.Material|undefined
    material?.dispose()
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
