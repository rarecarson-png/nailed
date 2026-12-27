import {randomUUID} from 'node:crypto'
import {dateLabel,time,duration,formatted,money,clock} from '../public/model.js'
import {visitKey} from './guest.js'
import {relay} from './mailbox.js'
import {read,update} from './storage.js'

export const site='https://nailedbyniyahh.vercel.app/'
const studio='https://nailedbyniyahh-admin.vercel.app/admin'
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
function calendar(b){
 const noon=Date.parse(b.date+'T12:00Z')
 const start=noon+(b.start-clock(new Date(noon)).minutes)*60000
 const from=stamp(start),to=stamp(start+b.mins*60000)
 // Calendar providers never receive a location, guest token or client data.
 const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nailed by Niyah//Bookings//EN',
   'BEGIN:VEVENT','UID:'+b.id+'@nailedbyniyahh.vercel.app','SEQUENCE:'+b.version,
   'DTSTAMP:'+stamp(Date.now()),'DTSTART:'+from,'DTEND:'+to,'SUMMARY:Nailed by Niyah',
   'END:VEVENT','END:VCALENDAR',''].join('\r\n')
 return {ics,url:'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:'Nailed by Niyah',dates:from+'/'+to})}
}

export function messagesFor(db,job,b){
 const phone=db.config.phone
 const changed=job.kind==='rescheduled',canceled=job.kind==='canceled',pending=b.status==='Pending'
 const title=canceled?'Appointment canceled':changed?'Appointment rescheduled':pending?'Request received':'Appointment confirmed'
 const date=dateLabel(b.date,{weekday:'long',month:'long',day:'numeric',year:'numeric'})
 const when=time(b.start)+' – '+time(b.start+b.mins)+' ET'
 const detail=[b.service,b.detail].filter(Boolean).join(' · ')
 const guest=b.selfService?site+'#visit='+visitKey(db,b):''
 const owner=db.mail.owner
 const card=(admin)=>{
   const heading=admin&&job.kind==='requested'?'New appointment request':title
   const price=money(b.price,b.max)
   const name=b.name.trim().replace(/\s+/g,' ')
   const lines=[
     [admin?'Client':'For',name],
     ['Service',detail],
     ['Date',date],['Time',when+' · '+duration(b.mins)],
     ...(changed&&b.lastChange?[['Previously',dateLabel(b.lastChange.date)+' at '+time(b.lastChange.start)+' ET']]:[]),
     ...(canceled?[]:[['Estimate',price],['Deposit',money(b.deposit)+(b.depositReceived?' received':' due')]])
   ]
   if(admin)lines.push(['Contact',formatted(b.phone)])
   const note=admin?(job.byClient?'The client made this change online.':'Your schedule has been updated.') :
     canceled?'This time has been released. Text Aniyah if you have questions.':
     (pending?'Your request is pending. Send your '+money(b.deposit)+' non-refundable deposit by Zelle or Apple Pay to '+formatted(phone)+'. Aniyah will confirm your appointment once she verifies payment.':'Your appointment is confirmed. Thank you for booking with me!')+
     (b.place==='Winthrop University'?' Text Aniyah your building name and design inspiration.':' Text Aniyah for the address.')
   const cal=!admin&&!pending&&!canceled?calendar(b):null
   const links=admin?[['View in Nailed Admin',studio+'#visit='+b.id]]:canceled?[['Book another appointment',site+'book']]:
     [['View appointment',guest],['Reschedule',guest+'&do=reschedule'],['Cancel appointment',guest+'&do=cancel']]
   if(cal)links.push(['Add to Google Calendar',cal.url])
   if(!admin)links.push([(!canceled&&b.place!=='Winthrop University'?'Text Aniyah for the address':'Text Aniyah')+' · '+formatted(phone),'sms:+1'+phone])
   const footer=admin?'Sign in to view your schedule.':canceled?'Nailed by Niyah':'Keep your links private. No account is needed. Changes require confirmation on the website.'+(cal?' Open the attached calendar file for Apple Calendar or Outlook.':'')
   const body=['Nailed by Niyah',heading,...lines.map(row=>row.join(' · ')),note,...links.map(link=>link.join(' — ')),footer].join('\n\n')
   const html=`<!doctype html><html lang="en"><body style="margin:0;background:#fff6f8;color:#151515;font:16px/1.5 Arial,sans-serif">
   <div style="max-width:510px;margin:0 auto;background:#fff">
   <div style="padding:20px 25px;background:#131313;color:white;font:20px Georgia,serif;letter-spacing:2px"><i style="color:#ef9fb9">N</i> &nbsp;NAILED <i style="font-size:16px;letter-spacing:0">by Niyah</i></div>
   <div style="padding:24px"><h1 style="margin:0 0 20px;font:32px Georgia,serif">${heading}</h1>
   <table role="presentation" width="100%" style="border-collapse:collapse">${lines.map(([label,value])=>`<tr><td style="padding:9px 12px 9px 0;border-top:1px solid #eadfe2;color:#595154;vertical-align:top;font-size:13px">${label}</td><td style="border-top:1px solid #eadfe2;padding:9px 0;overflow-wrap:anywhere">${escape(value)}</td></tr>`).join('')}</table>
   <p>${escape(note)}</p>${links.map(([text,href],index)=>`<a href="${escape(href)}" style="display:block;border:1px solid #171717;margin:10px 0;padding:13px 8px;text-align:center;text-decoration:none;font-weight:bold;font-size:15px;background:${index?'white':'#131313'};color:${index?'#131313':'white'}">${escape(text)}</a>`).join('')}
   <p style="font-size:13px;color:#595154">${footer}</p></div></div></body></html>`
   return {id:job.id+(admin?'-admin':'-guest'),to:admin?owner:b.email,subject:'Nailed by Niyah · '+heading+' · '+dateLabel(b.date),body,html,...(cal?{ics:cal.ics}:{})}
 }
 const clients=b.selfService&&b.email?[card(false)]:[]
 return [...clients,card(true)]
}

// Store only event references, atomically with the appointment. The newest
// status supersedes unsent copies for that visit. No external calls in writes.
export function queueMail(db,b,kind,byClient=false){
 if(!db.mail||!kind)return
 db.mailJobs??={}
 if(kind==='completed'){delete db.mailJobs[b.id];return}
 const id=randomUUID()
 db.mailJobs[b.id]={id,kind,byClient,created:Date.now(),attempts:0}
 return b.id
}

export function mailForChange(db,b,before,contact,byClient=false){
 if(b.phone!==before.phone){
   delete b.email
   delete b.lookup
   delete b.selfService
   if(db.mailJobs)delete db.mailJobs[b.id]
 }
 if(contact)return queueMail(db,b,contact.lastChange.kind==='moved'?'rescheduled':'canceled',byClient)
 if(b.status===before.status)return
 if(b.status==='Canceled'||b.status==='Completed')return queueMail(db,b,'completed')
 return queueMail(db,b,b.status==='Pending'?'requested':'confirmed')
}

export async function sendQueued(visitId,post=relay){
 if(!visitId)return
 try{
   const {db}=await read()
   const job=db.mailJobs?.[visitId],b=db.bookings.find(x=>x.id===visitId)
   if(!db.mail||!job||!b)return
   let ok=false
   if(Date.now()-job.created<86400000){
     try{await post(db.mail,{id:job.id,messages:messagesFor(db,job,b)});ok=true}catch{}
   }
   await update(data=>{
     const current=data.mailJobs?.[visitId]
     if(current?.id!==job.id)return
     if(ok||Date.now()-job.created>=86400000)delete data.mailJobs[visitId]
     else current.attempts++
   })
   return ok
 }catch{return false}
}
export async function retryMail(db,manual=false){
 if(!db.mail)return
 const ids=Object.entries(db.mailJobs||{}).filter(([,j])=>(manual||j.attempts<5||Date.now()-j.created>=86400000)&&Date.now()-j.created>20000)
 await Promise.all(ids.slice(0,3).map(([id])=>sendQueued(id)))
}
