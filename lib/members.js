import {randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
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
 return db.members?.find(m=>m.sessions.some(x=>x.key===key&&x.until>now))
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
export async function authenticate(db,f,ip,now=Date.now()){
 const phone=digits(f.phone),join=f.action==='join',recover=f.action==='recoverClient'
 const members=db.members??=[]
 check(/^\d{10}$/.test(phone),'Enter a 10-digit phone number.')
 check(typeof f.password==='string'&&f.password.length>=clientPasswordMin&&f.password.length<=180,`Use a password of at least ${clientPasswordMin} characters.`)
 db.memberLimits=Object.fromEntries(Object.entries(db.memberLimits||{}).filter(([,x])=>x.until>now))
 const gate=k=>db.memberLimits[k]??={count:0,until:now+15*60*1000}
 const ipLimit=gate(hash(ip)),accountLimit=gate(hash('phone:'+phone))
 check(ipLimit.count<20&&accountLimit.count<7,'Too many attempts. Try again in 15 minutes.',429)
 let m=members.find(x=>x.phone===phone)
 const failed=()=>{ipLimit.count++;accountLimit.count++;return null}
 let recovery,notify
 if(join||recover){
   if(join){
     check(typeof f.name==='string'&&f.name.trim().length>=2&&f.name.length<=70,'Enter your full name.')
     if(m)return failed()
     const ref=String(f.ref||'').trim().toUpperCase(),parent=ref?members.find(x=>x.code===ref):null
     check(!ref||parent,'That referral code isn’t valid. Double-check it with your friend.')
     let code
     do{code=randomBytes(4).toString('hex').toUpperCase()}while(members.some(x=>x.code===code))
     m={id:randomUUID(),name:f.name.trim(),phone,code,inviter:parent?.id||null,coupons:[],joined:now}
     members.push(m)
     if(parent){
       issue(m,'welcome')
       const n=members.filter(x=>x.inviter===parent.id).length
       if(n%5===0){
         issue(parent,'referral')
         notify={devices:devicesFor(parent),message:'You earned 25% off for five referrals.'}
       }
     }
     for(const reward of db.cards?.[phone]?.earned||[]){
       const coupon=issue(m,reward.type)
       reward.id=coupon.id
     }
     ipLimit.count++
   }else if(!m||hash(String(f.key||'').replace(/[\s-]/g,'').toUpperCase())!==m.recovery)return failed()
   recovery=randomBytes(12).toString('hex').toUpperCase().match(/.{4}/g).join('-')
   m.recovery=hash(recovery.replaceAll('-',''))
   m.salt=token();m.secret=(await passwordKey(f.password,m.salt)).toString('hex')
   m.sessions=[];m.devices=[]
 }else{
   const key=await passwordKey(f.password,m?.salt||token())
   if(!m||!timingSafeEqual(key,Buffer.from(m.secret,'hex')))return failed()
 }
 delete db.memberLimits[hash('phone:'+phone)]
 const session=token()
 m.sessions=m.sessions.filter(s=>s.until>now).slice(-5)
 m.sessions.push({key:hash(session),until:now+memberLifetime*1000})
 return {session,recovery,notify}
}
export function logoutMember(m,session){
 const key=hash(session)
 m.sessions=m.sessions.filter(s=>s.key!==key)
 m.devices=m.devices.filter(d=>d.key!==key)
}
export function devicesFor(m){
 const keys=new Set(m.sessions.filter(s=>s.until>Date.now()).map(s=>s.key))
 return m.devices.filter(d=>keys.has(d.key)).map(d=>d.subscription)
}
export function subscribeClient(db,m,session,subscription){
 const key=hash(session)
 for(const x of db.members)x.devices=x.devices.filter(d=>d.subscription.endpoint!==subscription.endpoint&&(x!==m||d.key!==key))
 m.devices.push({key,subscription})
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
   appointments:db.bookings.filter(b=>b.memberId===m.id).map(receipt),
   alerts:m.devices.some(d=>d.key===hash(session))}}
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
 return [{devices:devicesFor(m),message:b.status==='Confirmed'&&previous==='Pending'?'Deposit received. Your appointment is confirmed.':'Your appointment has been updated.'}]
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
 return member&&delta>0?[{devices:devicesFor(member),message:unlock?'You unlocked a six-star coupon in My Nailed.':'Aniyah added a star to your loyalty card.'}]:[]
}
