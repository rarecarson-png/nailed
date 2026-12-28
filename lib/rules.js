import {startConfig,clock,quote,slots,digits,collides,plusDay} from '../public/model.js'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
export function check(ok,msg='Please check your entries.',status=400){
 if(!ok)throw Object.assign(new Error(msg),{status})
}
export const token=()=>randomBytes(32).toString('base64url')
export const hash=x=>createHash('sha256').update(x).digest('hex')
const num=(n,a=0,b=999)=>Number.isSafeInteger(n)&&n>=a&&n<=b
const str=(s,max,min=1)=>typeof s==='string'&&s.trim().length>=min&&s.length<=max
const date=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00Z'))&&plusDay(d,0)===d
export function validateConfig(c,current,bookings){
 check(c&&c.revision===current.revision,'Settings changed elsewhere. Reload before editing.',409)
 check(typeof c.open==='boolean'&&num(c.deposit,0,300)&&/^\d{10}$/.test(c.phone),'Check your deposit and phone number.')
 for(const key of ['lengths','policies','hours']){
   check(Array.isArray(c[key])&&c[key].length===startConfig[key].length)
 }
 // Older menus and open admin tabs may only contain solid color and tiers 1–3.
 check(Array.isArray(c.designs)&&[4,5].includes(c.designs.length)&&c.designs.every(d=>d&&typeof d==='object'&&!Array.isArray(d)),'Check your nail art tiers.')
 if(c.designs.length===4&&current.designs[4])c.designs.push(structuredClone(current.designs[4]))
 const tier=c.designs[4]
 if(tier){
   check(str(tier.name,40),'Enter a name for Tier 4.')
   tier.name=tier.name.trim()
   const blank=[tier.price,tier.max,tier.mins].every(n=>n==='')
   check(blank||(num(tier.price,1)&&num(tier.max,tier.price)&&num(tier.mins,1,300)),'For Tier 4, enter a minimum price, a matching or higher maximum, and 1–300 minutes. Leave all three blank to keep it hidden.')
 }
 check(c.policies.every(p=>str(p,450)),'Enter each booking policy.')
 const validRange=h=>h===null||(Array.isArray(h)&&h.length===2&&num(h[0],240,1380)&&num(h[1],300,1439)&&h[0]<h[1])
 c.hours.forEach(h=>check(validRange(h),'Check each opening and closing time.'))
 if(c.dateHours===undefined)c.dateHours=current.dateHours??{}
 check(c.dateHours&&Object.getPrototypeOf(c.dateHours)===Object.prototype,'Check the dates you changed.')
 for(const [d,h] of Object.entries(c.dateHours)){
   check(date(d)&&validRange(h),'Choose a valid day and hours between 4 AM and 11:59 PM. Closing must be after opening.')
 }
 check(Array.isArray(c.blocks)&&c.blocks.length<=500)
 c.blocks.forEach(b=>{
   check(date(b.date)&&num(b.start,0,1439)&&num(b.mins,1,1440-b.start),'Choose a valid date and time range.')
   if(!current.blocks.some(x=>x.date===b.date&&x.start===b.start&&x.mins===b.mins))
    check(!bookings.some(x=>x.status!=='Canceled'&&collides(b,x)),'An appointment overlaps this block. Move or cancel it first.',409)
 })
 // An older open admin tab may save another setting without an About section.
 if(c.about===undefined)c.about=structuredClone(current.about??startConfig.about)
 const about=c.about
 check(about&&str(about.heading,60)&&str(about.bio,1200)&&str(about.contact,40),'Enter a heading, a bio and a contact button label in About Aniyah.')
 c.about={heading:about.heading.trim(),bio:about.bio.trim(),contact:about.contact.trim()}
 // Only the portrait upload can set this reference. Keep it on ordinary settings saves.
 if(current.about?.portrait)c.about.portrait=current.about.portrait
 const a=c.announcements
 check(a&&(a.joinPrompt===undefined||typeof a.joinPrompt==='boolean')&&[a.enabled,a.bookingDialog,a.once].every(x=>typeof x==='boolean')&&str(a.title,65,a.enabled?1:0)&&str(a.message,650,a.enabled?1:0)&&str(a.button,35,a.enabled?1:0)&&str(a.bookingNote,450,0)&&str(a.afterNote,450,0),'Check the pop-up title, message and button label.')
 check(Array.isArray(c.services)&&c.services.length<=40,'The menu supports up to 40 services.')
 const ids=new Set(),names=new Set()
 for(const s of c.services){
   check(s&&typeof s.id==='string'&&/^[a-z0-9-]{1,50}$/.test(s.id)&&!ids.has(s.id)&&[0,1,3].includes(s.group),'Choose a valid service category.')
   check(str(s.name,65)&&str(s.description,650)&&typeof s.active==='boolean'&&num(s.price,c.deposit)&&num(s.mins,15,720),'Each service needs a name, description, price covering the deposit and 15–720 minutes.')
   for(const key of ['lengths','art','campus','removal'])check(s[key]===undefined||typeof s[key]==='boolean')
   const name=s.name.trim().toLowerCase()
   check(!names.has(name),'A service already has that name. Choose a different one.')
   ids.add(s.id);names.add(name)
 }
 if(c.open)check(c.services.some(s=>s.active),'Keep at least one service visible or pause online bookings under Hours first.')
 const ranges=[...c.hours,...Object.values(c.dateHours)]
 if(c.open)check(ranges.some(h=>h&&c.services.some(s=>s.active&&s.mins<=h[1]-h[0])),'Open a day long enough for one service or pause bookings.')
 for(const a of [...c.lengths,...c.designs.slice(0,4),c.travel,c.removal])check(num(a.price)&&num(a.mins,0,300),'Check add-on prices and times.')
 check(typeof c.travel.active==='boolean'&&typeof c.removal.active==='boolean')
 check(c.lengths.every((l,i)=>l.name===startConfig.lengths[i].name&&(i?l.mins>c.lengths[i-1].mins:l.mins===0&&l.price===0)),'Longer lengths must reserve more time.')
 check(c.designs.slice(0,4).every((d,i)=>str(d.name,40)&&num(d.max,d.price)&&(i||d.price+d.max+d.mins===0)),'Each design maximum must cover the minimum.')
 c.revision++
 return c
}
export function book(db,f,ip,now=clock(),manual=false){
 const c=db.config
 check(manual||c.open,'Online booking is paused. Text Aniyah to check availability.',409)
 check(manual||f.accepted===true,'Review and accept the policies first.')
 check(c.revision===f.revision,'The menu changed. Please review the current prices and policies.',409)
 const q=quote(c,f)
 check(q,'Choose an available service and length.')
 check(date(f.date)&&slots(c,db.bookings,f.date,q.mins,now).includes(f.start),'That time is unavailable. Please pick another opening.',409)
 const phone=digits(f.phone)
 check(str(f.name,70,2)&&/^\d{10}$/.test(phone)&&str(f.notes??'',500,0)&&!f.company,'Enter your name and a valid 10-digit phone number.')
 const pending=db.bookings.filter(x=>x.status==='Pending'&&x.date>=now.today)
 check(manual||(pending.filter(x=>x.phone===phone).length<2&&pending.filter(x=>x.origin===ip&&x.created>Date.now()-3600000).length<6),'Please text Aniyah to arrange another request.',429)
 const secret=token()
 const b={...q,id:randomUUID(),created:Date.now(),version:1,origin:ip,lookup:hash(secret),name:f.name.trim(),phone,notes:(f.notes??'').trim(),date:f.date,start:f.start,status:manual&&f.confirmed?'Confirmed':'Pending',depositReceived:!!(manual&&f.confirmed),revision:c.revision,manual}
 db.bookings.push(b)
 if(db.hiddenClients)delete db.hiddenClients[phone]
 return {b,secret,devices:db.devices}
}
export function scheduleClient(db,f){
 const {phone,hidden}=f
 check(typeof phone==='string'&&/^\d{10}$/.test(phone)&&typeof hidden==='boolean'&&
   (db.members?.some(m=>m.phone===phone)||db.bookings.some(b=>b.phone===phone)),'Select a client.')
 db.hiddenClients??={}
 if(hidden)db.hiddenClients[phone]=true
 else delete db.hiddenClients[phone]
}
export function archiveVisit(db,f){
 const b=db.bookings.find(x=>x.id===f.id)
 check(b&&f.version===b.version&&typeof f.archived==='boolean'&&!!b.archived!==f.archived,'This appointment changed. Refresh the schedule.',409)
 if(f.archived&&['Pending','Confirmed'].includes(b.status)){
   amend(db,{id:b.id,version:b.version,date:b.date,start:b.start,status:'Canceled'})
 }else b.version++
 b.archived=f.archived
 return b
}
export function amend(db,f,now=clock()){
 const b=db.bookings.find(x=>x.id===f.id)
 check(b&&!b.archived&&f.version===b.version,'This appointment changed. Refresh before editing.',409)
 check(['Confirmed','Pending','Canceled','Completed'].includes(f.status))
 check(date(f.date)&&num(f.start,0,1439))
 if(f.change){
   const {name,phone,notes,price,mins}=f.change
   check(str(name,70,2)&&/^\d{10}$/.test(digits(phone))&&str(notes,500,0)&&Number.isSafeInteger(Math.round(price*100))&&price>=0&&price<=9999&&Math.round(price*100)/100===price&&num(mins,15,1440),'Check the contact details, price and duration.')
   check(!b.memberId||b.phone===digits(phone),'This visit is linked to a client account. Keep its original number.')
   if(b.mins!==mins)check(slots(db.config,db.bookings.filter(x=>x.id!==f.id),f.date,mins,now).includes(f.start),'There isn’t enough time for this change.',409)
   Object.assign(b,{name:name.trim(),phone:digits(phone),notes:notes.trim(),mins})
   if(price!==b.price||f.change.final)b.price=b.max=price
 }
 if(f.status!=='Canceled'&&(b.date!==f.date||b.start!==f.start||b.status==='Canceled')){
   check(slots(db.config,db.bookings.filter(x=>x.id!==f.id),f.date,b.mins,now).includes(f.start),'That time is unavailable. Pick another opening.',409)
   b.slotChangedAt=Date.now()
 }
 if(f.status!=='Canceled'){b.date=f.date;b.start=f.start}
 if(f.status==='Canceled')b.depositReceived=paid(b)
 else b.depositReceived=f.status!=='Pending'
 b.status=f.status
 b.version++
 return b
}
export const paid=b=>b.depositReceived??['Confirmed','Completed'].includes(b.status)
export function receipt(b){
 const {id,service,detail,place,date,start,price,max,mins,deposit,status}=b
 return {id,service,detail,place,date,start,price,max,mins,deposit,status,depositReceived:paid(b),...(b.discount?{discount:b.discount,discountPercent:b.discountPercent,original:b.original,originalMax:b.originalMax}:{})}
}

