import {mediaGate,requireSong} from '@/lib/access'
import {env} from 'cloudflare:workers'
import {Buffer} from 'node:buffer'
import {identity,requireAccess} from '@/lib/accounts'
import {check,handleError} from '@/lib/storage'
export const dynamic='force-dynamic'
const audio=[
 ()=>import('../../../private/audio/0.mp3?inline'),
 ()=>import('../../../private/audio/1.mp3?inline'),
 ()=>import('../../../private/audio/2.mp3?inline'),
 ()=>import('../../../private/audio/3.mp3?inline'),
 ()=>import('../../../private/audio/4.mp3?inline')
]
export async function GET(req:Request){
 try{
  const viewer=await identity(env.DB!,req.headers)
  requireAccess(viewer,env)
  const id=new URL(req.url).searchParams.get('id')
  check(id&&/^[0-4]$/.test(id),'Нет трека',404)
  const demo=await env.DB!.prepare("SELECT id FROM tracks WHERE demo=1 AND audio=?").bind('/sound/'+id+'.mp3').first()
  check(demo,'Этот трек удалён',404)
  await requireSong(env.DB!,viewer,String(demo.id))
  const encoded=(await audio[Number(id)]()).default
  const body=Buffer.from(encoded.slice(encoded.indexOf(',')+1),'base64')
  const h=new Headers({'Content-Type':'audio/mpeg','Content-Length':String(body.length),'Cache-Control':'private, no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'})
  if(req.method==='HEAD')return new Response(null,{headers:h})
  const range=req.headers.get('range')
  if(!range)return new Response(body,{headers:h})
  const m=range.match(/^bytes=(\d*)-(\d*)$/)
  const from=m?.[1]?Number(m[1]):Math.max(0,body.length-Number(m?.[2]))
  const to=m?.[1]&&m[2]?Math.min(body.length-1,Number(m[2])):body.length-1
  if(!m||!Number.isSafeInteger(from)||from>to)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+body.length}})
  h.set('Content-Length',String(to-from+1))
  h.set('Content-Range','bytes '+from+'-'+to+'/'+body.length)
  return new Response(body.subarray(from,to+1),{headers:h,status:206})
 }catch(err){return handleError(err)}
}
export const HEAD=GET
