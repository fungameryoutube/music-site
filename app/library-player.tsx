'use client'
import {type Catalog,type Track} from '@/lib/music'
import {PlayerBar,Listening,type Player} from './player'
import {type Change,type Layer,type Open} from './ui'

const listening=new Set(['queue','comments','lyrics','film','full'])

export function LibraryPlayerBar({data,player,open,favorite}:{data:Catalog,player:Player,open:Open,favorite:(id:string)=>void}){
 return <PlayerBar data={data} p={player} open={open} favorite={favorite}/>
}

export function LibraryListening({layer,data,player,open,change,favorite,context}:{layer:Layer|null,data:Catalog,player:Player,open:Open,change:Change,favorite:(id:string)=>void,context:Track[]}){
 if(!layer||!listening.has(layer.kind))return null
 return <Listening key={layer.kind+layer.id} layer={layer} data={data} p={player} open={open} change={change} favorite={favorite} context={context}/>
}
