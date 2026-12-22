import {amend,archiveVisit} from './rules.js'
import {devicesFor,rewardUpdates} from './members.js'
import {deliver} from './push.js'
import {clock,pushTitle} from '../public/model.js'
import {visitTime} from '../public/visit-message.js'

const active=status=>status==='Confirmed'||status==='Pending'

// Runs inside the version-checked appointment write. Build the message from
// the stored times and recipient. No external delivery inside a retried write.
export function changeVisit(db,f,now=Date.now()){
 const prior=db.bookings.find(x=>x.id===f.id)
 const {date,start,status}=prior||{}
 const local=clock(new Date(now))
 const b=f.action==='archiveVisit'?archiveVisit(db,f):amend(db,f,local)
 if(f.action==='amend'||status!==b.status)rewardUpdates(db,b,status)
 const result={reminders:db.devices.length&&active(b.status)?[b]:[]}
 const moved=active(b.status)&&(date!==b.date||start!==b.start)
 const canceled=active(status)&&b.status==='Canceled'
 if(!moved&&!canceled){
   if(b.status==='Completed'||(!active(status)&&active(b.status)))delete b.lastChange
   return result
 }
 // Removing old entries from the schedule shouldn't contact past clients.
 if(f.action==='archiveVisit'&&(date<local.today||date===local.today&&start+b.mins<=local.minutes)){
   delete b.lastChange
   return result
 }
 b.lastChange={kind:moved?'moved':'canceled',date,start}
 const member=b.memberId&&db.members?.find(m=>m.id===b.memberId&&m.phone===b.phone&&!m.invitation)
 const devices=member?devicesFor(member,now):[]
 const endpoints=new Set(db.devices.map(d=>d.endpoint))
 const payload={title:pushTitle,client:true,visitId:b.id,tag:'change-'+b.id,body:moved?
   'Your appointment moved to '+visitTime(b)+'. Tap to confirm the new time with Aniyah or request another time.':
   'Your appointment on '+visitTime(b)+' was canceled. Tap to find another time with Aniyah.'}
 result.jobs=[]
 for(const device of devices){
   if(endpoints.has(device.endpoint))continue
   endpoints.add(device.endpoint)
   result.jobs.push({device,payload})
 }
 result.contact={name:b.name,phone:b.phone,date:b.date,start:b.start,lastChange:b.lastChange,linked:!!member}
 return result
}

export async function notifyChange({contact,jobs},send=deliver){
 if(!contact)return
 let accepted=0
 if(jobs.length){
   try{accepted=await send(jobs)}
   catch{console.error('Appointment update push failed')}
 }
 return {...contact,devices:jobs.length,accepted}
}
