import {randomBytes} from 'node:crypto'
import {check,validateConfig} from './rules.js'
import {update,putPortrait,removePortrait} from './storage.js'

// The editor sends a cropped JPEG. Decode only a bounded, single square image,
// then encode a fresh WebP without file metadata or an original filename.
export async function encodePortrait(data){
 const message='Please choose a different photo. This one could not be processed.'
 check(typeof data==='string'&&data.length<1500000&&data.startsWith('data:image/jpeg;base64,/9j/'),message)
 const bytes=Buffer.from(data.slice(23),'base64')
 const {default:sharp}=await import('sharp')
 try{
   const img=sharp(bytes,{limitInputPixels:1024*1024,failOn:'error'})
   const meta=await img.metadata()
   if(meta.format==='jpeg'&&meta.width===meta.height&&meta.width>=80){
     return await img.resize(800,800,{withoutEnlargement:true}).webp({quality:90}).toBuffer()
   }
 }catch{}
 check(false,message)
}

export async function saveSettings(f,authorize){
 let uploaded
 const previous=await update(async db=>{
   authorize(db)
   const current=db.config
   const next=validateConfig(structuredClone(f.config),current,db.bookings)
   if(f.portrait==='original')delete next.about.portrait
   else if(f.portrait!==undefined){
     // An unrelated concurrent booking may cause the storage update to retry.
     if(!uploaded){
       const id=randomBytes(16).toString('hex')
       await putPortrait(id,await encodePortrait(f.portrait))
       uploaded=id
     }
     next.about.portrait=uploaded
   }
   db.config=next
   if(next.about.portrait!==current.about?.portrait)return current.about?.portrait
 })
 if(previous)await removePortrait(previous).catch(()=>console.warn('Previous portrait cleanup deferred'))
}
