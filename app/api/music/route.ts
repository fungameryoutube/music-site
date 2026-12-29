import {env} from 'cloudflare:workers'
import {identity,requireAccess,isPublic} from '@/lib/accounts'
import {comments,mutate,readCatalog} from '@/lib/catalog'
import {handleError,json} from '@/lib/storage'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 try{
  const viewer=await identity(env.DB!,req.headers)
  requireAccess(viewer,env)
  const params=new URL(req.url).searchParams
  const track=params.get('track')
  if(track)return json(await comments(env.DB!,viewer,track,Number(params.get('before'))||Date.now()+10000))
  return json({...await readCatalog(env.DB!,viewer),username:viewer.username,publicMusic:isPublic(env)})
 }catch(err){return handleError(err)}
}
export async function POST(req:Request){
 try{
  const viewer=await identity(env.DB!,req.headers)
  requireAccess(viewer,env)
  return await mutate(req,env.DB!,env.BUCKET!,viewer)
 }catch(err){return handleError(err)}
}
