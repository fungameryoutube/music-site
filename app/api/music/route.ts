import {env} from 'cloudflare:workers'
import {identity,requireAccess,isPublic} from '@/lib/accounts'
import {comments,mutate,readAlbumLyrics,readCatalog,readSongClip,readSongLyrics,searchLyrics} from '@/lib/catalog'
import {handleError,json} from '@/lib/storage'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 try{
  const viewer=await identity(env.DB!,req.headers)
  requireAccess(viewer,env)
  const params=new URL(req.url).searchParams
  const track=params.get('track')
  if(track)return json(await comments(env.DB!,viewer,track,Number(params.get('before'))||Date.now()+10000))
  const song=params.get('song')
  if(song)return json(await readSongLyrics(env.DB!,viewer,song))
  const clip=params.get('clip')
  if(clip)return json(await readSongClip(env.DB!,viewer,clip))
  const album=params.get('album')
  if(album)return json(await readAlbumLyrics(env.DB!,viewer,album))
  if(params.has('q'))return json(await searchLyrics(env.DB!,viewer,params.get('q')||''))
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
