import {get,put,del,BlobPreconditionFailedError} from '@vercel/blob'
import {readFile,writeFile,rename,mkdir,unlink} from 'node:fs/promises'
import {startConfig} from '../public/model.js'
const key=process.env.VERCEL_ENV==='production'?'studio/v1.json':'preview/v1.json'
const local=process.env.NAILED_DEV==='1'&&!process.env.VERCEL
function portraitPath(id){
 if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid portrait ID')
 return (local?'.local/':key.slice(0,key.indexOf('/')+1))+'artist-'+id+'.webp'
}
export async function putPortrait(id,bytes){
 const path=portraitPath(id)
 if(local){
   await mkdir('.local',{recursive:true})
   return writeFile(path,bytes,{flag:'wx',mode:0o600})
 }
 await put(path,bytes,{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'image/webp'})
}
export async function getPortrait(id){
 const path=portraitPath(id)
 if(local)return readFile(path)
 const result=await get(path,{access:'private',useCache:false})
 if(!result?.stream)throw Error('Portrait unavailable')
 return Buffer.from(await new Response(result.stream).arrayBuffer())
}
export async function removePortrait(id){
 const path=portraitPath(id)
 if(local)return unlink(path)
 return del(path)
}
export const initial=()=>({config:structuredClone(startConfig),bookings:[],devices:[],account:null,sessions:[],attempts:{}})
function migrate(db){
 if(db.config.revision===1)db.config.services=structuredClone(startConfig.services)
 // Index 0 represents skipping nail art. Only replace unchanged stock copy.
 if(db.config.designs[0].name==='Solid color'){
   db.config.designs[0].name=startConfig.designs[0].name
   const originals={
     acrylic:'A full set of acrylic extensions shaped to your preference, with cuticle prep and one gel color. Choose short, medium or long, then add a nail art tier for French tips, patterns or charms.',
     poly:'Lightweight polygel extensions with a sculpted shape and smooth gel finish. Includes prep and a solid color. Choose your length and add a design to personalize your set.'
   }
   for(const s of db.config.services){
     if(Object.hasOwn(originals,s.id)&&s.description===originals[s.id])s.description=startConfig.services.find(x=>x.id===s.id).description
   }
   db.config.revision++
 }
 if(!db.guestPolicyUpdated){
   if(db.config.policies[3]==='Book fills 2–3 weeks after your last appointment. Please come alone.'){
     db.config.policies[3]=startConfig.policies[3]
     db.config.revision++
   }
   db.guestPolicyUpdated=true
 }
 db.config.about??=structuredClone(startConfig.about)
 db.config.dateHours??={}
 // Previous full days off were stored as 24-hour blocks.
 db.config.blocks=db.config.blocks.filter(b=>{
   if(b.mins!==1440)return true
   if(!Object.hasOwn(db.config.dateHours,b.date))db.config.dateHours[b.date]=null
   return false
 })
 db.config.announcements??=structuredClone(startConfig.announcements)
 return db
}
export async function read(){
 if(local){
   try{return {db:migrate(JSON.parse(await readFile('.local/records.json','utf8')))}}
   catch(e){if(e.code!=='ENOENT')throw e;return {db:initial()}}
 }
 if(!process.env.BLOB_READ_WRITE_TOKEN)throw Error('Storage is not connected')
 // Request the uncompressed representation so the ETag stays strong for ifMatch.
 const r=await get(key,{access:'private',useCache:false,headers:{'Accept-Encoding':'identity'}})
 if(!r)return {db:initial()}
 if(!r.blob.etag||r.blob.etag.startsWith('W/')||!r.stream)throw Error('Could not read the current version')
 return {db:migrate(await new Response(r.stream).json()),etag:r.blob.etag}
}
let queue=Promise.resolve()
async function change(op){
 for(let n=0;n<5;n++){
   const {db,etag}=await read()
   const result=await op(db)
   if(local){
     await mkdir('.local',{recursive:true})
     await writeFile('.local/staging',JSON.stringify(db),{mode:0o600})
     await rename('.local/staging','.local/records.json')
     return result
   }
   try{
     await put(key,JSON.stringify(db),{access:'private',addRandomSuffix:false,contentType:'application/json',...(etag?{ifMatch:etag,allowOverwrite:true}:{allowOverwrite:false})})
     return result
   }catch(e){
     if(!(e instanceof BlobPreconditionFailedError||(!etag&&/exists|overwrite|precondition/i.test(e.message))))throw e
   }
 }
 throw Object.assign(new Error('Your schedule just changed. Refresh and try again.'),{status:409})
}
export function update(op){
 const p=queue.then(()=>change(op))
 queue=p.catch(()=>{})
 return p
}
