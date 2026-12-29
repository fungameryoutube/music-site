import {env} from 'cloudflare:workers'
import {headers} from 'next/headers'
import {readCatalog} from '@/lib/catalog'
import {identity,isPublic,needsOwner,canListen} from '@/lib/accounts'
import type {Catalog} from '@/lib/music'
import Library from './library'
import {Gate} from './account'
export const dynamic='force-dynamic'
export default async function Page(){
 const viewer=await identity(env.DB!,await headers())
 if(!canListen(viewer,env))return <Gate first={await needsOwner(env.DB!)} />
 const data=await readCatalog(env.DB!,viewer)
 return <Library initial={{...data,username:viewer.username,publicMusic:isPublic(env)} as unknown as Catalog} />
}
