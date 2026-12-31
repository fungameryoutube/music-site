'use client'
import React,{lazy,Suspense} from 'react'
import {type Catalog} from '@/lib/music'
import {type Change,type Layer,type Notify,type Open} from './ui'

const Tools=lazy(()=>import('./editor').then(m=>({default:m.Tools})))
const listening=new Set(['queue','comments','lyrics','film','full'])

export function LibraryStudio({data,layer,change,open,notify,pause}:{data:Catalog,layer:Layer|null,change:Change,open:Open,notify:Notify,pause:()=>void}){
 if(!layer||layer.kind==='invitation'||listening.has(layer.kind))return null
 return <Suspense fallback={null}><Tools key={layer.kind+layer.id} data={data} layer={layer} change={change} open={open} notify={notify} pause={pause}/></Suspense>
}
