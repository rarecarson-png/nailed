import {createHmac} from 'node:crypto'
import {check,hash,receipt,token} from './rules.js'
import {changeVisit} from './visit-updates.js'
import {clock,plusDay,slots,pushTitle} from '../public/model.js'
import {visitTime} from '../public/visit-message.js'

// Use an independent key for booking links so disconnecting the sender does
// not lock clients out. The random booking ID on its own never grants access.
export function visitKey(db,b){
 return createHmac('sha256',db.visitKey).update(JSON.stringify([b.id,b.created,b.phone,b.email])).digest('base64url')
}
export function enableGuestLink(db,b){
 db.visitKey??=token()
 const secret=visitKey(db,b)
 b.lookup=hash(secret)
 b.selfService=true
 return secret
}

export function findVisit(db,f,member){
 let b
 if(typeof f.secret==='string'&&/^[\w-]{43}$/.test(f.secret)){
   const lookup=hash(f.secret)
   b=db.bookings.find(x=>x.lookup===lookup)
 }else if(!f.secret&&member&&typeof f.id==='string'){
   b=db.bookings.find(x=>x.id===f.id&&x.memberId===member.id&&x.phone===member.phone)
 }
 check(b,'We couldn’t find this booking. Use the link in your latest email or text Aniyah.',404)
 return b
}

// Studio hours start after 4 AM ET. Noon has the correct offset on DST dates.
function startMs(date,start){
 const noon=Date.parse(date+'T12:00Z')
 return noon+(start-clock(new Date(noon)).minutes)*60000
}
function cutoff(db,now){
 const hours=Number(db.config.policies[0].match(/\b(\d{1,3})\s*(?:hours?|hrs?)\b/i)?.[1]??48)
 return now+hours*3600000
}
function active(b){return !b.archived&&['Pending','Confirmed'].includes(b.status)}
function canEdit(db,b,now){
 return active(b)&&startMs(b.date,b.start)>=cutoff(db,now)&&startMs(b.date,b.start)>now
}
export function visitOptions(db,f,member,now=Date.now()){
 const b=findVisit(db,f,member)
 const result={receipt:receipt(b),version:b.version,openings:{},canEdit:false}
 if(!b.selfService&&f.secret)return result // old shared status links remain read-only
 result.canEdit=canEdit(db,b,now)
 const local=clock(new Date(now))
 result.now=local
 if(!result.canEdit||!db.config.open)return result
 const busy=db.bookings.filter(x=>x!==b)
 const earliest=cutoff(db,now)
 for(let d=local.today;d<=local.through;d=plusDay(d,1)){
   const dayStart=startMs(d,0)
   const times=slots(db.config,busy,d,b.mins,local).filter(t=>(d!==b.date||t!==b.start)&&dayStart+t*60000>=earliest)
   if(times.length)result.openings[d]=times
 }
 return result
}
export function editVisit(db,f,member,now=Date.now()){
 const b=findVisit(db,f,member)
 check(!f.secret||b.selfService,'This is a view-only link. Please text Aniyah.',403)
 check(b.version===f.version&&active(b),'This visit changed. Please check the current details.',409)
 check(canEdit(db,b,now),'Online changes are closed. Please text Aniyah.',409)
 const cancel=f.intent==='cancel'
 check(cancel||f.intent==='reschedule','Choose a change.')
 const before=visitTime(b)
 const date=cancel?b.date:f.date,start=cancel?b.start:f.start
 const recent=(b.clientMoves||[]).filter(t=>t>now-3600000)
 if(!cancel){
   check(recent.length<4,'Please text Aniyah for help changing this visit again.',429)
   check(db.config.open&&typeof date==='string'&&/^20\d\d-\d\d-\d\d$/.test(date)&&
    Number.isFinite(Date.parse(date+'T12:00Z'))&&plusDay(date,0)===date&&Number.isInteger(start)&&start>=0&&start<1440&&
    (date!==b.date||start!==b.start)&&startMs(date,start)>=cutoff(db,now),
    'Choose another available time.',409)
 }
 // Never forward arbitrary client-supplied appointment fields to the admin editor.
 const {reminders}=changeVisit(db,{action:'amend',id:b.id,version:b.version,date,start,status:cancel?'Canceled':b.status},now)
 if(!cancel)b.clientMoves=[...recent,now]
 b.lastChange.byClient=true
 const body=b.name.replace(/\s+/g,' ')+(cancel?' canceled '+before:' moved from '+before+' to '+visitTime(b))+' · '+b.service
 return {b,reminders,devices:db.devices,alert:{title:pushTitle,body,tag:'guest-'+b.id,visitId:b.id}}
}
