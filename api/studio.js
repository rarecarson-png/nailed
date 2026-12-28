import {enableGuestLink,visitOptions,editVisit} from '../lib/guest.js'
import {recipient,mailboxStatus,startMailbox,checkMailbox,requestCode,confirmMailbox,stopMailbox} from '../lib/mailbox.js'
import {queueMail,mailForChange,sendQueued,retryMail} from '../lib/booking-mail.js'
import {stamp,preferences,authenticate,memberFor,memberLifetime,requireMember,profile,rosterMember,issueReset,cancelReset,linkVisit,provisionClient,revokeInvitation,attachMember,subscribeClient,logoutMember} from '../lib/members.js'
import {read,update,getPortrait} from '../lib/storage.js'
import {saveSettings} from '../lib/portrait.js'
import {planAfterSave} from '../lib/admin-reminders.js'
import {changeVisit,notifyChange} from '../lib/visit-updates.js'
import {check,hash,book,scheduleClient,receipt} from '../lib/rules.js'
import {publicData,pushTitle} from '../public/model.js'
import {beginLogin,completeLogin,verifyResetCode,isAdmin,lifetime,challengeLifetime} from '../lib/auth.js'
import {notify,bookingAlert,pushKeys,adminPushState,reserveCampaign,deliver} from '../lib/push.js'
function requireAdmin(db,s){check(isAdmin(db,s),'Please sign in to the studio.',401)}
function cookie(name,value,seconds){
 return name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?seconds:0)+(process.env.VERCEL?'; Secure':'')
}
function subValid(d){
 try{
   const url=new URL(d.endpoint)
   return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
    /^(?:[a-z0-9-]+\.)*push\.apple\.com$|^fcm\.googleapis\.com$|^(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com$|^(?:[a-z0-9-]+\.)*notify\.windows\.com$/.test(url.hostname)&&
    Buffer.from(d.keys.p256dh,'base64url').length===65&&Buffer.from(d.keys.auth,'base64url').length===16
 }catch{return false}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const send=(data,code=200)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 try{
   const s=(req.headers.cookie||'').match(/(?:^|;\s*)nailed_session=([a-zA-Z0-9_-]+)/)?.[1]||''
   const client=(req.headers.cookie||'').match(/(?:^|;\s*)nailed_client=([a-zA-Z0-9_-]+)/)?.[1]||''
   const ip=hash((process.env.NAILED_SETUP_HASH||'')+(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'local').split(',')[0])
   if(req.method==='GET'){
     const {db}=await read()
     const id=new URL(req.url,'https://local').searchParams.get('portrait')
     if(id!==null){
       check(id===db.config.about?.portrait&&/^[a-f0-9]{32}$/.test(id),'Photo unavailable.',404)
       const bytes=await getPortrait(id)
       res.setHeader('Content-Type','image/webp')
       res.setHeader('Cache-Control','public, max-age=300')
       return res.end(bytes)
     }
     if(new URL(req.url,'https://local').searchParams.has('member')){
       const m=memberFor(db,client)
       return send({...profile(db,m,client),vapid:m?pushKeys().publicKey:undefined})
     }
     if(new URL(req.url,'https://local').searchParams.has('admin')){
       if(!isAdmin(db,s))return send({auth:false,setup:!db.account})
       const {messaging,registered}=adminPushState(db)
       return send({...publicData(db),config:db.config,cards:Object.fromEntries(Object.entries(db.cards||{}).map(([p,x])=>[p,x.count])),
         auth:true,mailbox:mailboxStatus(db),messaging,vapid:pushKeys().publicKey,hiddenClients:db.hiddenClients||{},
         members:(db.members||[]).map(m=>({...rosterMember(db,m),notifications:registered.get(m.id)??null})),
         bookings:db.bookings.map(({lookup,origin,...b})=>({...b,pushActive:!!b.memberId&&registered.has(b.memberId)}))})
     }
     return send({...publicData(db),emailEnabled:!!db.mail})
   }
   check(req.method==='POST','Method unavailable.',405)
   check(req.headers['content-type']?.split(';')[0]==='application/json'&&req.headers['x-nailed']==='1'&&(!req.headers.origin||new URL(req.headers.origin).host===req.headers.host),'Use the studio website.',403)
   const f=req.body
   if(f?.action==='save'){
     const {portrait,...settings}=f
     check(JSON.stringify(settings).length<60000)
     await saveSettings(f,db=>requireAdmin(db,s))
     return send({ok:true})
   }
   check(f&&typeof f==='object'&&JSON.stringify(f).length<60000)
   if(['join','clientLogin','recoverClient'].includes(f.action)){
     const result=await update(db=>authenticate(db,f,ip))
     check(result,f.action==='join'?'Unable to join. Try signing in with your number.':'Check your mobile number and credentials.',401)
     if(result.requiresPassword)return send({requiresPassword:true})
     res.setHeader('Set-Cookie',cookie('nailed_client',result.session,memberLifetime))
     return send({ok:true,recovery:result.recovery})
   }
   if(['clientLogout','clientSubscribe','clientUnsubscribe'].includes(f.action)){
     const subscribe=f.action==='clientSubscribe'
     const saved=await update(db=>{
       const m=requireMember(db,client)
       if(f.action==='clientLogout')return logoutMember(m,client)
       if(!subscribe){m.devices=m.devices.filter(x=>x.key!==hash(client));return}
       check(subValid(f.subscription),'Unable to register this device.')
       const {endpoint,keys:{p256dh,auth}}=f.subscription
       check(!db.devices.some(x=>x.endpoint===endpoint),'Use the client site for these notifications.')
       return subscribeClient(db,m,client,{endpoint,keys:{p256dh,auth}},f.allowAll)
     })
     if(f.action==='clientLogout')res.setHeader('Set-Cookie',cookie('nailed_client','',0))
     return send({ok:true,preferences:saved})
   }
   if(f.action==='login'||f.action==='verify'){
     const first=f.action==='login'
     const proof=(req.headers.cookie||'').match(/(?:^|;\s*)nailed_proof=([a-zA-Z0-9_-]+)/)?.[1]||''
     const result=await update(db=>first?beginLogin(db,f,ip):completeLogin(db,proof,f))
     check(result,first?'Check your password or one-time setup code.':f.recovery?'Check your unused backup code.':'Use a fresh six-digit code from Google Authenticator.',first?401:422)
     const {session,challenge,...payload}=result
     if(challenge){
       res.setHeader('Set-Cookie',cookie('nailed_proof',challenge,challengeLifetime))
       return send({next:'verify',...payload})
     }
     res.setHeader('Set-Cookie',[cookie('nailed_session',session,lifetime),cookie('nailed_proof','',0)])
     return send({ok:true,...payload})
   }
   if(f.action==='startMailbox'||f.action==='confirmMailbox'||f.action==='stopMailbox'){
     const result=await update(db=>{
       requireAdmin(db,s)
       if(f.action==='startMailbox')return startMailbox(db,f.replace===true)
       if(f.action==='stopMailbox')return stopMailbox(db)
       return confirmMailbox(db,f.code)
     })
     check(result,'Check the six-digit code in the sending inbox.',422)
     return send(result)
   }
   if(f.action==='checkMailbox'){
     const {db}=await read()
     requireAdmin(db,s)
     return send(await checkMailbox(db,f))
   }
   if(f.action==='mailboxCode')return send(await requestCode(update,db=>requireAdmin(db,s),f))
   if(f.action==='retryMail'){
     const {db}=await read()
     requireAdmin(db,s)
     await retryMail(db,true)
     const current=(await read()).db
     requireAdmin(current,s)
     return send(mailboxStatus(current))
   }
   if(f.action==='book'){
     const {b,secret,devices,mail}=await update(db=>{
       const {b,devices}=book(db,f,ip)
       attachMember(db,b,f,client)
       if(db.mail){
         check(f.email!==undefined,'Please reload to add an email for this booking.',409)
         b.email=recipient(f.email)
         check(db.bookings.filter(x=>x.email?.toLowerCase()===b.email.toLowerCase()&&x.created>Date.now()-3600000).length<=4,'Text Aniyah for help booking another appointment.',429)
       }
       return {b,devices,secret:enableGuestLink(db,b),mail:queueMail(db,b,'requested')}
     })
     const [emailed]=await Promise.all([sendQueued(mail),devices.length&&notify(devices,bookingAlert(b)).catch(()=>{}),devices.length&&planAfterSave([b])])
     return send({receipt:receipt(b),secret,emailed},201)
   }
   if(f.action==='visitOptions'){
     const {db}=await read()
     return send(visitOptions(db,f,memberFor(db,client)))
   }
   if(f.action==='editVisit'){
     const {b,reminders,devices,alert,mail}=await update(db=>{
       const result=editVisit(db,f,memberFor(db,client))
       return {...result,mail:queueMail(db,result.b,f.intent==='cancel'?'canceled':'rescheduled',true)}
     })
     const [emailed]=await Promise.all([sendQueued(mail),devices.length&&notify(devices,alert).catch(()=>{}),planAfterSave(reminders)])
     return send({receipt:receipt(b),emailed})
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
     const sent=await notify(db.devices.filter(x=>x.endpoint===f.endpoint),{title:pushTitle,body:'Booking alerts are on for this device.',tag:'test'})
     check(sent,'Could not deliver a test. Turn alerts back on and try again.',422)
     return send({sent})
   }
   if(f.action==='alertPreferences'){
     const prefs=await update(db=>{
       const m=requireMember(db,client)
       check(typeof f.weekly==='boolean'&&typeof f.offers==='boolean','Check the notification options.')
       m.preferences={weekly:f.weekly,offers:f.offers}
       return preferences(m)
     })
     return send(prefs)
   }
   if(f.action==='sendCampaign'){
     const jobs=await update(db=>{
       requireAdmin(db,s)
       check(pushKeys().privateKey,'Notifications are unavailable.',503)
       return reserveCampaign(db,f)
     })
     const accepted=await deliver(jobs)
     await update(db=>{
       const record=db.campaigns?.find(x=>x.id===f.requestId)
       if(record)record.accepted=accepted
     })
     return send({accepted,devices:jobs.length})
   }
   if(f.action==='issueReset'){
     const result=await update(db=>{
       if(!verifyResetCode(db,s,f.otp))return null
       return issueReset(db,f)
     })
     check(result,'Enter a fresh Google Authenticator code. If you just used one, wait for the next code.',422)
     return send(result)
   }
   if(f.action==='provisionClient'){
     return send(await update(db=>{
       requireAdmin(db,s)
       return provisionClient(db,f)
     }))
   }
   if(f.action==='archiveVisit'||f.action==='amend'){
     const result=await update(db=>{
       requireAdmin(db,s)
       const b=db.bookings.find(x=>x.id===f.id)
       const before={status:b?.status,phone:b?.phone}
       const result=changeVisit(db,f)
       return {...result,mail:mailForChange(db,b,before,result.contact)}
     })
     const [contact,,emailed]=await Promise.all([notifyChange(result),planAfterSave(result.reminders),sendQueued(result.mail)])
     return send({ok:true,contact,emailed})
   }
   const reminders=await update(db=>{
     requireAdmin(db,s)
     switch(f.action){
       case 'logout':
         db.sessions=db.sessions.filter(x=>x.key!==hash(s))
         db.devices=db.devices.filter(x=>x.endpoint!==f.endpoint)
         break
       case 'stamp':return stamp(db,f)
       case 'cancelReset':cancelReset(db,f);break
       case 'revokeInvitation':revokeInvitation(db,f);break
       case 'linkVisit':linkVisit(db,f);break
       case 'scheduleClient':scheduleClient(db,f);break
       case 'manual':{
         const {b,devices}=book(db,f,ip,undefined,true)
         return devices.length?[b]:[]
       }
       case 'subscribe':{
         const d=f.subscription
         check(subValid(d)&&pushKeys().privateKey,'Unable to register this device.')
         db.devices=db.devices.filter(x=>x.endpoint!==d.endpoint).slice(-7)
         db.devices.push({endpoint:d.endpoint,keys:{p256dh:d.keys.p256dh,auth:d.keys.auth}})
         return db.bookings
       }
       case 'unsubscribe':db.devices=db.devices.filter(x=>x.endpoint!==f.endpoint);break
       default:check(false,'Unknown action.')
     }
   })
   if(['manual','subscribe'].includes(f.action))await planAfterSave(reminders)
   if(f.action==='logout')res.setHeader('Set-Cookie',[cookie('nailed_session','',0),cookie('nailed_proof','',0)])
   send({ok:true})
 }catch(e){
   if(!e.status)console.error('Studio error',e.name,e.code||'')
   send({error:e.status?e.message:'Couldn’t reach the studio. Try again in a moment.'},e.status||503)
 }
}
