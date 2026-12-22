import {randomBytes,randomInt,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {hash,token,check,receipt} from './rules.js'
import {clientPasswordMin,digits} from '../public/model.js'
import {discount} from '../public/rewards.js'

const derive=promisify(scrypt)
const passwordKey=(value,salt)=>derive(value,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024})
export const memberLifetime=30*86400
export function memberFor(db,session,now=Date.now()){
 if(!session)return
 const key=hash(session)
 return db.members?.find(m=>!m.invitation&&m.sessions.some(x=>x.key===key&&x.until>now))
}
export function requireMember(db,session){
 const m=memberFor(db,session)
 check(m,'Please sign in to My Nailed again.',401)
 return m
}
function issue(m,type){
 const coupon={id:randomUUID(),type,created:Date.now()}
 m.coupons.push(coupon)
 return coupon
}
function createMember(db,phone,name,now,inviter=null){
 check(typeof name==='string'&&name.trim().length>=2&&name.length<=70,'Enter the client’s full name.')
 const members=db.members??=[]
 let code
 do{code=randomBytes(4).toString('hex').toUpperCase()}while(members.some(x=>x.code===code))
 const m={id:randomUUID(),name:name.trim(),phone,code,inviter,coupons:[],joined:now,sessions:[],devices:[]}
 members.push(m)
 for(const reward of db.cards?.[phone]?.earned||[])reward.id=issue(m,reward.type).id
 return m
}
async function setPassword(m,password){
 delete m.passwordReset
 m.salt=token()
 m.secret=(await passwordKey(password,m.salt)).toString('hex')
 m.sessions=[];m.devices=[]
}
function temporaryPassword(){
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
 return Array.from({length:12},()=>alphabet[randomInt(alphabet.length)]).join('')
}
function resetMember(db,f){
 const m=db.members?.find(m=>m.phone===f.phone&&m.code===f.code)
 check(m&&!m.invitation&&(m.passwordReset?.id??null)===f.resetId,'Account details changed. Refresh Clients and try again.',409)
 return m
}
// The temporary password is shown only when issued. Keep the real password and
// current sessions valid until the client completes the change.
export async function issueReset(db,f,now=Date.now()){
 const m=resetMember(db,f)
 const password=temporaryPassword(),until=now+15*60*1000
 const secret=(await passwordKey(password,m.salt)).toString('hex')
 m.passwordReset={id:randomUUID(),until,secret}
 return {name:m.name,phone:m.phone,password,until,id:m.passwordReset.id}
}
export function cancelReset(db,f){
 const m=resetMember(db,f)
 check(m.passwordReset,'No password reset is pending.',409)
 delete m.passwordReset
}
// Only the authenticated studio may provision a new account or replace a pending invitation.
export async function provisionClient(db,f,now=Date.now()){
 const phone=digits(f.phone)
 check(/^\d{10}$/.test(phone),'Enter a 10-digit phone number.')
 let m=db.members?.find(x=>x.phone===phone)
 if(f.invitationId){
   check(m?.invitation?.id===f.invitationId,'This invitation changed or the account is active. Refresh Clients.',409)
 }else{
   check(!m,'This number already has an account. Search Clients by phone number.',409)
   const links=f.visits??[]
   check(Array.isArray(links)&&links.length<=100,'Check the selected visits.')
   const selected=links.map(v=>{
     const b=db.bookings.find(x=>x.id===v?.id)
     check(b&&b.version===v.version&&b.phone===phone&&!b.memberId&&['Confirmed','Pending'].includes(b.status),'A selected visit changed. Refresh Clients.',409)
     return b
   })
   m=createMember(db,phone,f.name,now)
   m.studioCreated=true
   for(const b of selected){b.memberId=m.id;b.version++}
 }
 const password=temporaryPassword()
 await setPassword(m,password)
 m.invitation={id:randomUUID(),until:now+86400000}
 return {name:m.name,phone,password,until:m.invitation.until,id:m.invitation.id}
}
// An account with a matching phone number alone cannot claim an existing visit.
export function linkVisit(db,f){
 const m=db.members?.find(x=>x.phone===f.phone&&x.code===f.code)
 const b=db.bookings.find(x=>x.id===f.id)
 check(m&&b&&b.version===f.version&&b.phone===m.phone&&!b.memberId&&!b.archived&&
   ['Pending','Confirmed'].includes(b.status),'The appointment or client changed. Refresh and try again.',409)
 b.memberId=m.id
 b.version++
}
export function revokeInvitation(db,f){
 const m=db.members?.find(x=>x.phone===f.phone)
 check(m?.invitation&&m.invitation.id===f.invitationId,'This invitation is no longer pending. Refresh Clients.',409)
 for(const b of db.bookings)if(b.memberId===m.id){delete b.memberId;b.version++}
 db.members=db.members.filter(x=>x!==m)
}
export function rosterMember(db,m){
 const reset=m.passwordReset
 return {name:m.name,phone:m.phone,code:m.code,joined:m.joined,studioCreated:!!m.studioCreated,
  passwordReset:reset?{id:reset.id,until:reset.until}:null,
  invitation:m.invitation,activated:m.activated,...memberStats(db,m)}
}
function validPassword(value){
 check(typeof value==='string'&&value.length>=clientPasswordMin&&value.length<=180,`Use a password of at least ${clientPasswordMin} characters.`)
}
export async function authenticate(db,f,ip,now=Date.now()){
 const phone=digits(f.phone),join=f.action==='join',recover=f.action==='recoverClient'
 const members=db.members??=[]
 check(/^\d{10}$/.test(phone),'Enter a 10-digit phone number.')
 validPassword(f.password)
 db.memberLimits=Object.fromEntries(Object.entries(db.memberLimits||{}).filter(([,x])=>x.until>now))
 const gate=k=>db.memberLimits[k]??={count:0,until:now+15*60*1000}
 const ipLimit=gate(hash(ip)),accountLimit=gate(hash('phone:'+phone))
 check(ipLimit.count<20&&accountLimit.count<7,'Too many attempts. Try again in 15 minutes.',429)
 let m=members.find(x=>x.phone===phone)
 const failed=()=>{ipLimit.count++;accountLimit.count++;return null}
 let recovery,newPassword
 if(join||recover){
   if(join){
     if(m)return failed()
     const ref=String(f.ref||'').trim().toUpperCase(),parent=ref?members.find(x=>x.code===ref&&!x.invitation):null
     check(!ref||parent,'That referral code isn’t valid. Double-check it with your friend.')
     m=createMember(db,phone,f.name,now,parent?.id)
     if(parent){
       issue(m,'welcome')
       const n=members.filter(x=>x.inviter===parent.id).length
       if(n%5===0){
         issue(parent,'referral')
       }
     }
     ipLimit.count++
   }else if(!m||m.invitation||hash(String(f.key||'').replace(/[\s-]/g,'').toUpperCase())!==m.recovery)return failed()
   newPassword=f.password
 }else{
   const key=await passwordKey(f.password,m?.salt||token())
   if(!m)return failed()
   const primary=timingSafeEqual(key,Buffer.from(m.secret,'hex'))
   const reset=m.passwordReset&&timingSafeEqual(key,Buffer.from(m.passwordReset.secret,'hex'))
   if(!primary&&!reset)return failed()
   if(m.invitation||reset){
     check((m.invitation??m.passwordReset).until>now,'Your temporary password expired. Ask Aniyah for a new one.',401)
     if(f.newPassword===undefined)return {requiresPassword:true}
     validPassword(f.newPassword)
     check(f.password!==f.newPassword,'Choose a different password from the temporary one.')
     newPassword=f.newPassword
     if(m.invitation){
       m.activated=now
       delete m.invitation
     }
   }else{
     check(f.newPassword===undefined,'This account is active. Sign in again.',409)
     delete m.passwordReset
   }
 }
 if(newPassword){
   await setPassword(m,newPassword)
   recovery=randomBytes(12).toString('hex').toUpperCase().match(/.{4}/g).join('-')
   m.recovery=hash(recovery.replaceAll('-',''))
 }
 delete db.memberLimits[hash('phone:'+phone)]
 const session=token()
 m.sessions=m.sessions.filter(s=>s.until>now).slice(-5)
 m.sessions.push({key:hash(session),until:now+memberLifetime*1000})
 return {session,recovery}
}
export function logoutMember(m,session){
 const key=hash(session)
 m.sessions=m.sessions.filter(s=>s.key!==key)
 m.devices=m.devices.filter(d=>d.key!==key)
}
export const preferences=m=>({weekly:m.preferences?.weekly!==false,offers:m.preferences?.offers??!!m.devices?.length})
export function devicesFor(m,now=Date.now()){
 const keys=new Set(m.sessions.filter(s=>s.until>now).map(s=>s.key))
 return m.devices.filter(d=>keys.has(d.key)).map(d=>d.subscription)
}
export function subscribeClient(db,m,session,subscription,allowAll=false){
 const key=hash(session)
 for(const x of db.members)x.devices=x.devices.filter(d=>d.subscription.endpoint!==subscription.endpoint&&(x!==m||d.key!==key))
 m.devices.push({key,subscription})
 // The combined Allow action turns on both categories. Other registrations
 // use the subscription default and respect an explicitly saved opt-out.
 if(allowAll===true)m.preferences={weekly:true,offers:true}
 return preferences(m)
}
// The new booking is already in db.bookings inside the transaction.
function firstAppointment(db,m,booking){
 return !db.bookings.some(b=>b!==booking&&b.status!=='Canceled'&&(b.memberId===m.id||b.phone===m.phone))
}
function availableCoupons(db,m,booking){
 const unused=m.coupons.filter(x=>!x.used)
 const welcome=unused.find(x=>x.type==='welcome')
 if(!welcome)return unused
 const others=unused.filter(x=>x.type!=='welcome')
 return firstAppointment(db,m,booking)?[welcome,...others]:others
}
export const memberStats=(db,m)=>({
 referrals:db.members.filter(x=>x.inviter===m.id).length,
 stamps:db.cards?.[m.phone]?.count||0,
 coupons:availableCoupons(db,m).map(({id,type})=>({id,type}))
})
export function profile(db,m,session){
 if(!m)return {member:null}
 return {member:{name:m.name,phone:m.phone,code:m.code,...memberStats(db,m),
   appointments:db.bookings.filter(b=>b.memberId===m.id).map(b=>({...receipt(b),lastChange:b.lastChange})),
   preferences:preferences(m),alerts:m.devices.some(d=>d.key===hash(session))}}
}
export function attachMember(db,b,f,session){
 if(!f.member&&!f.coupon)return
 const m=requireMember(db,session)
 check(m.phone===b.phone,'Use the mobile number on your account or sign out to book as a guest.')
 b.memberId=m.id
 const available=availableCoupons(db,m,b)
 const first=available.find(x=>x.type==='welcome')
 if(first||f.coupon){
   const coupon=first||available.find(x=>x.id===f.coupon)
   check(coupon,'That coupon is no longer available. Refresh your rewards.',409)
   Object.assign(b,discount(b,coupon,b.place==='Winthrop University'?db.config.travel.price:0))
   coupon.used=b.id
   b.couponId=coupon.id
 }
}
export function rewardUpdates(db,b,previous){
 const m=db.members?.find(x=>x.id===b.memberId)
 if(!m)return []
 const coupon=m.coupons.find(x=>x.id===b.couponId)
 if(b.couponId&&previous==='Canceled'&&b.status!=='Canceled')check(coupon,'The coupon was removed. Create a new visit instead.',409)
 if(coupon){
   if(b.status==='Canceled'&&coupon.used===b.id)delete coupon.used
   else if(previous==='Canceled'&&b.status!=='Canceled'){
     check(coupon.type!=='welcome'||firstAppointment(db,m,b),'The friend discount is only valid on a first appointment.',409)
     check(!coupon.used,'That coupon is already on another booking. Create a new visit instead.',409)
     coupon.used=b.id
   }
 }
}

export function stamp(db,f){
 const {phone,delta}=f
 const member=db.members?.find(m=>m.phone===phone)
 check(typeof phone==='string'&&/^\d{10}$/.test(phone)&&(delta===1||delta===-1)&&(member||db.bookings.some(x=>x.phone===phone)),'Choose a client.')
 db.cards??={}
 const card=db.cards[phone]??={count:0,earned:[]}
 check(f.count===card.count,'This card changed. Refresh to see the current total.',409)
 check(card.count+delta>=0,'There are no stars to remove.')
 if(delta<0){
   const last=card.earned.at(-1)
   if(last&&last.count===card.count){
     const coupon=member?.coupons.find(x=>x.id===last.id)
     check(!coupon?.used,'That reward is already on an appointment.',409)
     if(coupon)member.coupons.splice(member.coupons.indexOf(coupon),1)
     card.earned.pop()
   }
 }
 card.count+=delta
 const type='loyalty'
 const unlock=delta>0&&card.count%6===0
 if(unlock){
   const coupon=member&&issue(member,type)
   card.earned.push({type,count:card.count,id:coupon?.id})
 }

}
