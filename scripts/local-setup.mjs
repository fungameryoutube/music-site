import {mkdir,writeFile} from 'node:fs/promises'
import {randomBytes,createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'

async function create(file,body){
 try{await writeFile(file,body,{flag:'wx',mode:0o600});return true}
 catch(e){if(e.code!=='EEXIST')throw e;return false}
}
await mkdir('private/audio',{recursive:true})
// One silent, 36 ms MPEG-2 Layer III frame. No recordings are distributed.
const frame=Buffer.from('//MoxMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV','base64')
for(const [i,s] of [39.6,29,28.35,31.63,22.6].entries()){
 await create('private/audio/'+i+'.mp3',Buffer.concat(Array(Math.ceil(s/.036)).fill(frame)))
}
const code=randomBytes(16).toString('hex').toUpperCase()
if(await create('.dev.vars','MUSIC_ENROLL_HASH='+createHash('sha256').update(code).digest('hex')+'\n')){
 console.log('Код первого локального входа (сохрани у себя): '+code)
}
const config='local-db.json'
await mkdir('.wrangler',{recursive:true})
await writeFile('.wrangler/'+config,JSON.stringify({name:'music-local',compatibility_date:'2026-05-15',d1_databases:[{binding:'DB',database_name:'site-creator-d1',database_id:'00000000-0000-4000-8000-000000000000',migrations_dir:'../drizzle'}]}))
const r=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply','DB','--config','.wrangler/'+config,'--local','--persist-to',resolve('.wrangler/state')],{stdio:'inherit'})
if(r.status!==0)process.exit(r.status||1)
