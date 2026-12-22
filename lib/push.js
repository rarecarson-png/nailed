import webpush from 'web-push'
import {update} from './storage.js'
import {check,hash} from './rules.js'
import {devicesFor,preferences} from './members.js'
import {clock,plusDay,time,dateLabel,pushTitle} from '../public/model.js'
export const pushKeys=()=>JSON.parse(process.env.NAILED_VAPID||'{}')

export async function deliver(jobs,send=webpush.sendNotification.bind(webpush),keys=pushKeys()){
 if(!keys.privateKey||!jobs.length)return 0
 const expired=new Set()
 let accepted=0
 for(let i=0;i<jobs.length;i+=20){
  await Promise.all(jobs.slice(i,i+20).map(async({device,payload,ttl=3600})=>{
   try{
    await send(device,JSON.stringify({...payload,title:pushTitle}),{timeout:5000,TTL:ttl,vapidDetails:{subject:'https://nailedbyniyahh.vercel.app',...keys}})
    accepted++
   }catch(e){if([404,410].includes(e.statusCode))expired.add(device.endpoint)}
  }))
 }
 if(expired.size)await update(db=>{
   db.devices=db.devices.filter(d=>!expired.has(d.endpoint))
   for(const m of db.members||[])m.devices=m.devices.filter(d=>!expired.has(d.subscription.endpoint))
 }).catch(()=>{})
 return accepted
}
export function bookingAlert(b){
 return {title:pushTitle,body:b.name.replace(/\s+/g,' ')+' requested '+dateLabel(b.date)+' at '+time(b.start)+' ET · '+b.service,tag:b.id,visitId:b.id}
}
export const notify=(devices,payload)=>deliver(devices.map(device=>({device,payload})))
function recipients(db,now){
 const seen=new Set(),list=[]
 for(const m of db.members||[]){
  if(m.invitation)continue
  const devices=devicesFor(m,now).filter(d=>{
   if(seen.has(d.endpoint))return false
   seen.add(d.endpoint)
   return true
  })
  if(devices.length)list.push({m,devices,...preferences(m)})
 }
 return list
}
function audience(list){
 const clients=list.filter(x=>x.offers)
 const devices=clients.flatMap(x=>x.devices)
 const key=hash(JSON.stringify(devices.map(d=>d.endpoint).sort()))
 return {clients:clients.length,devices,key}
}
// Use the same active, deduplicated subscriptions for counts, client badges and delivery.
export function adminPushState(db,now=Date.now()){
 const list=recipients(db,now),target=audience(list)
 const registered=new Map(list.map(({m,devices,weekly,offers})=>[m.id,{devices:devices.length,weekly,offers}]))
 const messaging={subscribers:list.length,weekly:list.filter(x=>x.weekly).length,offers:target.clients,key:target.key,
  history:(db.campaigns||[]).slice(0,8),lastRun:db.lastReminderDay}
 return {registered,messaging}
}
export const pushSummary=(db,now)=>adminPushState(db,now).messaging
// Reserve each send in the same conditional write that checks membership.
// A storage retry cannot send a notification, and a second request cannot claim it.
export function reserveCampaign(db,f,now=Date.now()){
 check(typeof f.body==='string'&&f.body.trim()&&f.body.length<=220,'Enter a message of up to 220 characters.')
 check(typeof f.requestId==='string'&&/^[0-9a-f-]{36}$/i.test(f.requestId)&&f.confirmed===true,'Preview the message before sending.')
 const target=audience(recipients(db,now))
 check(target.clients>0&&target.key===f.key,'The audience changed. Refresh and preview again.',409)
 const title=pushTitle,body=f.body.trim()
 const history=db.campaigns??=[]
 check(!history.some(x=>x.id===f.requestId||x.title===title&&x.body===body&&now-x.at<60000),'This message was already submitted.',409)
 const record={id:f.requestId,at:now,title,body,clients:target.clients,devices:target.devices.length}
 history.unshift(record)
 db.campaigns=history.slice(0,30)
 const payload={title,body,client:true,booking:true,tag:'promotion-'+record.id}
 return target.devices.map(device=>({device,payload}))
}
export function reserveReminders(db,now=new Date()){
 const {today}=clock(now)
 if(db.lastReminderDay===today)return []
 db.lastReminderDay=today
 const tomorrow=plusDay(today,1),sunday=new Date(today+'T12:00Z').getUTCDay()===0,jobs=[]
 const appointments=new Map()
 for(const b of db.bookings){
   if(b.date!==tomorrow||b.status!=='Confirmed'||!b.memberId||b.archived)continue
   const times=appointments.get(b.memberId)||[]
   times.push(b.start)
   appointments.set(b.memberId,times)
 }
 for(const {m,devices,weekly} of recipients(db,now.getTime())){
   const times=appointments.get(m.id)
   for(const device of devices){
     if(times)jobs.push({device,payload:{client:true,title:pushTitle,body:'Your appointment is tomorrow at '+times.sort((a,b)=>a-b).map(time).join(' and ')+' ET. Tap for your appointment details.',tag:'appointment-'+tomorrow}})
     if(sunday&&weekly)jobs.push({device,payload:{client:true,booking:true,title:pushTitle,body:'Time for a fill-in? If it’s been 2–3 weeks since your last set, tap to book with Aniyah.',tag:'fill-'+today}})
   }
 }
 return jobs
}
