import {QueueClient} from '@vercel/queue'
import {retryMail} from './booking-mail.js'
import {read,update} from './storage.js'
import {hash} from './rules.js'
import {deliver,pushKeys} from './push.js'
import {clock,plusDay,pushTitle,time} from '../public/model.js'

const minute=60000, hour=60*minute
const topic='nailed-admin-alerts'
export const queue=new QueueClient({region:process.env.VERCEL_REGION||'iad1'})

// Studio visits start at 4 AM or later, after the Eastern clock change.
// UTC noon falls on the same local date and has that day's business-hours offset.
function easternStart(date,minutes){
 const noon=Date.parse(date+'T12:00Z')
 return noon+(minutes-clock(new Date(noon)).minutes)*minute
}

function* upcoming(bookings,now){
 const {today}=clock(new Date(now)),through=plusDay(today,2)
 for(const b of bookings){
   if(b.archived||!['Confirmed','Pending'].includes(b.status)||b.date<today||b.date>through)continue
   const start=easternStart(b.date,b.start)
   if(start<=now)continue
   // A calendar day keeps the same local time even across a daylight saving change.
   const day=easternStart(plusDay(b.date,-1),b.start)
   for(const [kind,at] of [['day',day],['hour',start-hour]]){
     if(at<now-45*minute||at>now+2*hour||at<(b.slotChangedAt??b.created??0))continue
     if(kind==='day'&&b.date===today)continue
     yield {b,at,kind,start}
   }
 }
}

// Queue only a time. No names, contact details or device credentials leave the
// private schedule. Several visits can share one wake-up.
export async function planAlerts(bookings,now=Date.now(),send=queue.send){
 const times=new Set(Array.from(upcoming(bookings,now),x=>x.at))
 await Promise.all([...times].map(at=>{
   const delaySeconds=Math.max(0,Math.ceil((at-now)/1000))
   return send(topic,{at},{delaySeconds,retentionSeconds:delaySeconds+3600,idempotencyKey:'studio-'+at})
 }))
}

// Short-notice bookings and moves may arrive between scheduler runs. Don't fail
// an already saved booking if the queue is temporarily unavailable.
export async function planAfterSave(bookings){
 if(process.env.VERCEL_ENV!=='production'||!bookings?.length)return
 try{await planAlerts(bookings)}
 catch{console.error('Could not queue an admin reminder. The next scheduled check will retry.')}
}

function reminder({b,kind,start,at},now){
 const left=Math.ceil((start-now)/minute)
 const when=kind==='day'?'tomorrow':left===60?'in 1 hour':'in '+left+' minutes'
 const name=b.name.replace(/\s+/g,' ')
 const service=b.service+(b.place==='Winthrop University'?' · Winthrop':'')
 const intro=b.status==='Pending'?'Deposit pending. '+name+'’s appointment is':'Get ready for '+name+'’s appointment'
 return {title:pushTitle,body:intro+' '+when+' at '+time(b.start)+' ET · '+service,
   tag:'studio-'+b.id+'-'+kind+'-'+at,visitId:b.id}
}

// Claim each device separately under the same conditional write as the live
// booking check. A short lease allows retries if the worker stops mid-send.
function reserve(db,at,now){
 const log=db.adminAlertLog??={},jobs=[]
 for(const [key,until] of Object.entries(log))if(until<=now)delete log[key]
 for(const visit of upcoming(db.bookings,now)){
   if(visit.at!==at)continue
   const payload=reminder(visit,now)
   const ttl=visit.kind==='hour'?300:Math.min(3600,Math.ceil((easternStart(plusDay(visit.b.date,-1),1440)-now)/1000))
   for(const device of db.devices){
     const key=hash(payload.tag+'|'+device.endpoint)
     if(log[key])continue
     log[key]=now+45000
     jobs.push({device,payload,key,ttl:Math.max(1,ttl)})
   }
 }
 return jobs
}

export async function sendDue(at,now=Date.now(),write=update,send=deliver){
 if(!Number.isSafeInteger(at)||at<now-45*minute)return
 if(at>now)throw Error('This reminder is not due yet')
 const jobs=await write(db=>reserve(db,at,now))
 if(!jobs.length)return
 const accepted=await Promise.all(jobs.map(job=>send([job])))
 await write(db=>{
   for(const [i,{key}] of jobs.entries()){
     if(db.adminAlertLog?.[key]!==now+45000)continue
     if(accepted[i])db.adminAlertLog[key]=at+2*hour
     else delete db.adminAlertLog[key]
   }
 })
 if(accepted.some(n=>!n))throw Error('Retry unaccepted admin alerts')
}

export async function handleAlert(message){
 if(process.env.VERCEL_ENV!=='production')return
 if(Number.isSafeInteger(message?.at)){
   if(!pushKeys().privateKey)throw Error('Admin notifications are unavailable')
   return sendDue(message.at)
 }
 // Recurring Vercel schedule events plan overlapping windows. Delayed queue
 // messages trigger the actual send at the minute chosen for each visit.
 const {db}=await read()
 await Promise.all([retryMail(db),db.devices.length&&planAlerts(db.bookings)])
}
