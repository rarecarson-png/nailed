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
 for(const key of ['services','lengths','designs','policies','hours']){
   check(Array.isArray(c[key])&&c[key].length===startConfig[key].length)
 }
 check(c.policies.every(p=>str(p,450)),'Enter each booking policy.')
 c.hours.forEach(h=>check(h===null||(Array.isArray(h)&&h.length===2&&num(h[0],240,1380)&&num(h[1],300,1439)&&h[0]<h[1]),'Check each opening and closing time.'))
 check(Array.isArray(c.blocks)&&c.blocks.length<=500)
 c.blocks.forEach(b=>{
   check(date(b.date)&&num(b.start,0,1439)&&num(b.mins,1,1440-b.start),'Choose a valid date and time range.')
   if(!current.blocks.some(x=>x.date===b.date&&x.start===b.start&&x.mins===b.mins))
    check(!bookings.some(x=>x.status!=='Canceled'&&collides(b,x)),'An appointment overlaps this block. Move or cancel it first.',409)
 })
 for(const [i,s] of c.services.entries()){
   const o=startConfig.services[i]
   check(s.id===o.id&&s.group===o.group&&str(s.name,65)&&str(s.description,240)&&typeof s.active==='boolean'&&num(s.price,c.deposit)&&num(s.mins,15,720),'Check service names, prices and times. Each price must cover the deposit.')
 }
 for(const a of [...c.lengths,...c.designs,c.travel,c.removal])check(num(a.price)&&num(a.mins,0,300),'Check add-on prices and times.')
 check(typeof c.travel.active==='boolean'&&typeof c.removal.active==='boolean')
 check(c.lengths.every((l,i)=>l.name===startConfig.lengths[i].name&&(i?l.mins>c.lengths[i-1].mins:l.mins===0&&l.price===0)),'Longer lengths must reserve more time.')
 check(c.designs.every((d,i)=>str(d.name,40)&&num(d.max,d.price)&&(i||d.price+d.max+d.mins===0)),'Each design maximum must cover the minimum.')
 c.revision++
 return c
}
export function book(db,f,ip,now=clock()){
 const c=db.config
 check(c.open,'Online booking is paused. Text Aniyah to check availability.',409)
 check(f.accepted===true,'Review and accept the policies first.')
 check(c.revision===f.revision,'The menu changed. Please review the current prices and policies.',409)
 const q=quote(c,f)
 check(q,'Choose an available service and length.')
 check(date(f.date)&&slots(c,db.bookings,f.date,q.mins,now).includes(f.start),'That time is unavailable. Please pick another opening.',409)
 const phone=digits(f.phone)
 check(str(f.name,70,2)&&/^\d{10}$/.test(phone)&&str(f.notes,500,0)&&!f.company,'Enter your name and a valid 10-digit phone number.')
 const pending=db.bookings.filter(x=>x.status==='Pending'&&x.date>=now.today)
 check(pending.filter(x=>x.phone===phone).length<2&&pending.filter(x=>x.origin===ip&&x.created>Date.now()-3600000).length<6,'Please text Aniyah to arrange another request.',429)
 const secret=token()
 const b={...q,id:randomUUID(),created:Date.now(),version:1,origin:ip,lookup:hash(secret),name:f.name.trim(),phone,notes:f.notes.trim(),date:f.date,start:f.start,status:'Pending',revision:c.revision}
 db.bookings.push(b)
 return {b,secret,devices:db.devices}
}
export function amend(db,f,now=clock()){
 const b=db.bookings.find(x=>x.id===f.id)
 check(b&&f.version===b.version,'This appointment changed. Refresh before editing.',409)
 check(['Confirmed','Pending','Canceled','Completed'].includes(f.status))
 check(date(f.date)&&num(f.start,0,1439))
 if(f.status!=='Canceled'&&(b.date!==f.date||b.start!==f.start||b.status==='Canceled')){
   check(slots(db.config,db.bookings.filter(x=>x.id!==f.id),f.date,b.mins,now).includes(f.start),'That time is unavailable. Pick another opening.',409)
 }
 if(f.status!=='Canceled'){b.date=f.date;b.start=f.start}
 b.status=f.status
 b.version++
 return b
}
export function receipt(b){
 const {id,service,detail,place,date,start,price,max,mins,deposit,status}=b
 return {id,service,detail,place,date,start,price,max,mins,deposit,status}
}

