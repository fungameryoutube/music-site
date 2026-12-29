import {env} from 'cloudflare:workers'
import {authenticate,identity,needsOwner,isPublic} from '@/lib/accounts'
import {handleError,json} from '@/lib/storage'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 try{
  const me=await identity(env.DB!,req.headers)
  const recovery=!!me.uid&&!!await env.DB!.prepare('SELECT 1 FROM settings WHERE name=?').bind('recovery:'+me.uid).first()
  return json({recovery,signedIn:!!me.uid,admin:me.admin,first:await needsOwner(env.DB!),publicMusic:isPublic(env)})
 }catch(err){return handleError(err)}
}
export async function POST(req:Request){
 try{return await authenticate(req,env)}
 catch(err){return handleError(err)}
}
