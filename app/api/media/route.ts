import {mediaGate,requireSong} from '@/lib/access'
import {env} from 'cloudflare:workers'
import {handleError,stream,upload} from '@/lib/storage'
import {identity,requireAccess} from '@/lib/accounts'
export const dynamic='force-dynamic'
export async function POST(req:Request){
 try{
  const who=await identity(env.DB!,req.headers)
  requireAccess(who,env)
  return await upload(req,env.DB!,env.BUCKET!,who)
 }catch(err){return handleError(err)}
}
export async function GET(req:Request){
 try{
  const viewer=await identity(env.DB!,req.headers)
  requireAccess(viewer,env)
  await mediaGate(env.DB!,viewer,new URL(req.url).searchParams.get('key'))
  return await stream(req,env.BUCKET!)
 }catch(err){return handleError(err)}
}
export const HEAD=GET
