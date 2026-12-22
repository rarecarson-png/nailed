import {read,update} from '../lib/storage.js'
import {check,hash,token,book,amend,receipt,validateConfig} from '../lib/rules.js'
import {publicData,dateLabel,time} from '../public/model.js'
import {scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import webpush from 'web-push'
const derive=promisify(scrypt)
const cookieName='nailed_session'
const age=30*86400
const pushKeys=()=>JSON.parse(process.env.NAILED_VAPID||'{}')
const isAdmin=(db,s)=>db.sessions.some(x=>x.key===hash(s)&&x.until>Date.now())
function requireAdmin(db,s){check(isAdmin(db,s),'Please sign in to the studio.',401)}
function cookie(res,v){
 res.setHeader('Set-Cookie',cookieName+'='+v+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(v?age:0)+(process.env.VERCEL?'; Secure':''))
}
async function authenticate(db,f,ip){
 const now=Date.now()
 db.attempts=Object.fromEntries(Object.entries(db.attempts).filter(([,v])=>v.exp>now))
 const a=db.attempts[ip]??={count:0,exp:now+900000}
 check(a.count<8,'Too many sign-in attempts. Try again in 15 minutes.',429)
 const pass=f.password
 check(typeof pass==='string'&&pass.length<=180&&pass.length>=12,'Use a password of at least 12 characters.')
 if(db.account){
   const key=await derive(pass,db.account.salt,64)
   if(!timingSafeEqual(key,Buffer.from(db.account.key,'hex'))){a.count++;return null}
 }else{
   check(process.env.NAILED_SETUP_HASH,'Owner setup is unavailable.',503)
   if(typeof f.code!=='string'||hash(f.code.trim())!==process.env.NAILED_SETUP_HASH){a.count++;return null}
   const salt=token()
   db.account={salt,key:(await derive(pass,salt,64)).toString('hex')}
 }
 delete db.attempts[ip]
 const session=token()
 db.sessions=db.sessions.filter(x=>x.until>now).slice(-7)
 db.sessions.push({key:hash(session),until:now+age*1000})
 return session
}
function subValid(d){
 try{
   const url=new URL(d.endpoint)
   return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
    /^(?:[a-z0-9-]+\.)*push\.apple\.com$|^fcm\.googleapis\.com$|^(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com$|^(?:[a-z0-9-]+\.)*notify\.windows\.com$/.test(url.hostname)&&
    Buffer.from(d.keys.p256dh,'base64url').length===65&&Buffer.from(d.keys.auth,'base64url').length===16
 }catch{return false}
}
async function notify(devices,body){
 const keys=pushKeys()
 if(!keys.privateKey)return 0
 const expired=[]
 const results=await Promise.allSettled(devices.map(async d=>{
   try{await webpush.sendNotification(d,JSON.stringify(body),{timeout:5000,TTL:3600,vapidDetails:{subject:'https://nailedbyniyahh.vercel.app',...keys}})}
   catch(e){if([404,410].includes(e.statusCode))expired.push(d.endpoint);throw e}
 }))
 if(expired.length)await update(db=>{db.devices=db.devices.filter(d=>!expired.includes(d.endpoint))}).catch(()=>{})
 return results.filter(x=>x.status==='fulfilled').length
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const send=(data,code=200)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 try{
   const s=(req.headers.cookie||'').match(/(?:^|;\s*)nailed_session=([a-zA-Z0-9_-]+)/)?.[1]||''
   const ip=hash((process.env.NAILED_SETUP_HASH||'')+(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'local').split(',')[0])
   if(req.method==='GET'){
     const {db}=await read()
     if(new URL(req.url,'https://local').searchParams.has('admin')){
       if(!isAdmin(db,s))return send({auth:false,setup:!db.account})
       return send({...publicData(db),auth:true,vapid:pushKeys().publicKey,bookings:db.bookings.map(({lookup,origin,...b})=>b)})
     }
     return send(publicData(db))
   }
   check(req.method==='POST','Method unavailable.',405)
   check(req.headers['content-type']?.split(';')[0]==='application/json'&&req.headers['x-nailed']==='1'&&(!req.headers.origin||new URL(req.headers.origin).host===req.headers.host),'Use the studio website.',403)
   const f=req.body
   check(f&&typeof f==='object'&&JSON.stringify(f).length<60000)
   if(f.action==='login'){
     const session=await update(db=>authenticate(db,f,ip))
     check(session,'Check your password or one-time setup code.',401)
     cookie(res,session)
     return send({ok:true})
   }
   if(f.action==='book'){
     const {b,secret,devices}=await update(db=>book(db,f,ip))
     if(devices.length)await notify(devices,{title:'New appointment request',body:dateLabel(b.date)+' at '+time(b.start)+' · '+b.service,tag:b.id}).catch(()=>{})
     return send({receipt:receipt(b),secret},201)
   }
   if(f.action==='lookup'){
     const {db}=await read()
     const b=db.bookings.find(x=>x.lookup===hash(String(f.secret)))
     check(b,'Appointment not found.',404)
     return send({receipt:receipt(b)})
   }
   if(f.action==='test'){
     const {db}=await read()
     requireAdmin(db,s)
     const sent=await notify(db.devices.filter(x=>x.endpoint===f.endpoint),{title:'Nailed',body:'Booking alerts are on for this device.',tag:'test'})
     check(sent,'Could not deliver a test. Turn alerts back on and try again.',422)
     return send({sent})
   }
   await update(db=>{
     requireAdmin(db,s)
     switch(f.action){
       case 'logout':
         db.sessions=db.sessions.filter(x=>x.key!==hash(s))
         db.devices=db.devices.filter(x=>x.endpoint!==f.endpoint)
         break
       case 'save':db.config=validateConfig(f.config,db.config,db.bookings);break
       case 'amend':amend(db,f);break
       case 'manual':book(db,f,ip,undefined,true);break
       case 'subscribe':{
         const d=f.subscription
         check(subValid(d)&&pushKeys().privateKey,'Unable to register this device.')
         db.devices=db.devices.filter(x=>x.endpoint!==d.endpoint).slice(-7)
         db.devices.push({endpoint:d.endpoint,keys:{p256dh:d.keys.p256dh,auth:d.keys.auth}})
         break
       }
       case 'unsubscribe':db.devices=db.devices.filter(x=>x.endpoint!==f.endpoint);break
       default:check(false,'Unknown action.')
     }
   })
   if(f.action==='logout')cookie(res,'')
   send({ok:true})
 }catch(e){
   if(!e.status)console.error('Studio error',e.name,e.code||'')
   send({error:e.status?e.message:'Couldn’t reach the studio. Try again in a moment.'},e.status||503)
 }
}
