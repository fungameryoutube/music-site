import {strict as assert} from 'node:assert'
import {keepPicture,uploadPicture} from '../app/image-upload.ts'

const original=globalThis.fetch
const create=()=>new File(['test-image'],'photo.jpg',{type:'image/jpeg'})
const first=create(),second=create()
let requests=0
try{
 globalThis.fetch=async (url,options)=>{
  requests++
  assert.equal(url,'/api/media?kind=image')
  assert.equal(options.body.byteLength,first.size)
  assert.equal(options.headers['Content-Type'],'image/jpeg')
  assert.equal(options.headers['x-music-client'],'studio-v1')
  if(requests===1)throw new TypeError('Network interrupted')
  if(requests===3)return new Response('Bad Gateway',{status:502})
  if(requests===4)return Response.json({error:'Фон недоступен'},{status:400})
  return Response.json({url:'/api/media?key='+requests})
 }
 await keepPicture(first)
 first.arrayBuffer=async()=>{throw Error('Picker permission expired')}
 assert.equal(await uploadPicture(first),'/api/media?key=2')
 await assert.rejects(uploadPicture(second),/Фон недоступен/)
 assert.equal(requests,4)
 assert.equal(await uploadPicture(first),'/api/media?key=2')
 assert.equal(requests,4)
 assert.equal(await uploadPicture(second),'/api/media?key=5')
 const missing=create()
 missing.arrayBuffer=async()=>{throw Error('No file')}
 await assert.rejects(uploadPicture(missing),/прочитать фото/)
 assert.equal(requests,5)
 globalThis.fetch=async()=>new Response('Too large',{status:413})
 await assert.rejects(uploadPicture(create()),/размер фото/)
 console.log('PASS Temporary picker, retries, preserved cover, unreadable file and size errors')
}finally{globalThis.fetch=original}
