import test from 'node:test'
import assert from 'node:assert/strict'
import {initial} from '../lib/storage.js'
import {pushSummary} from '../lib/push.js'
import {hash,amend,book,receipt} from '../lib/rules.js'
import {publicData} from '../public/model.js'
import {authenticate,memberFor,attachMember,rewardUpdates,stamp,profile,memberStats,logoutMember,subscribeClient,devicesFor} from '../lib/members.js'
import {discount,filled} from '../public/rewards.js'
const ownerPhone='2025550146',session='local test only'
const join={action:'join',name:'Sample Member',phone:ownerPhone,password:'test example password'}
const account=()=>({id:'unique',name:join.name,phone:ownerPhone,code:'11223344',coupons:[],devices:[],sessions:[{key:hash(session),until:Date.now()+60000}]})
const visit={id:'visit',phone:ownerPhone,price:50,max:70,status:'Pending'}
test('client signup, login and password reset accept eight characters and reject seven',async()=>{
 const db=initial()
 const auth=(action,password,key)=>authenticate(db,{...join,action,password,key},'test')
 for(const action of ['join','clientLogin','recoverClient']){
   await assert.rejects(auth(action,'1234567'),/at least 8 characters/)
 }
 const created=await auth('join','test1234')
 const client=memberFor(db,created.session)
 assert.equal(memberFor(db,(await auth('clientLogin','test1234')).session),client)
 const reset=await auth('recoverClient','test5678',created.recovery)
 assert.equal(memberFor(db,reset.session),client)
 assert.equal(memberFor(db,(await auth('clientLogin','test5678')).session),client)
})
test('only new signups count toward consecutive referral rewards',async()=>{
 const db=initial(),m=account()
 db.members=[m]
 await assert.rejects(authenticate(db,{...join,phone:'2025550147',ref:'missing'},'test'))
 assert.equal(await authenticate(db,{...join,ref:m.code},'test'),null)
 for(let i=0;i<10;i++){
   const f={...join,phone:'202555010'+i,ref:m.code}
   const auth=await authenticate(db,f,'friend-'+i)
   const friend=memberFor(db,auth.session)
   assert.equal(friend.coupons.length,1)
   assert.equal(friend.coupons[0].type,'welcome')
   assert.equal(await authenticate(db,f,'friend-'+i),null)
   assert.equal(m.coupons.length,Math.floor((i+1)/5))
 }
 assert.deepEqual(m.coupons.map(x=>x.type),['referral','referral'])
 assert.equal(memberStats(db,m).referrals,10)
 assert.equal(JSON.stringify(publicData(db)).includes(ownerPhone),false)
})
test('guest stars carry over to a new account without sharing past bookings',async()=>{
 const db=initial()
 db.bookings.push({...visit})
 for(let count=0;count<7;count++)stamp(db,{phone:ownerPhone,count,delta:1})
 const {session:s,recovery}=await authenticate(db,join,'test')
 const m=memberFor(db,s)
 assert.equal(filled(m&&memberStats(db,m).stamps),1)
 const {member}=profile(db,m,s)
 assert.equal(member.coupons[0].type,'loyalty')
 assert.deepEqual(member.appointments,[])
 for(const key of ['secret','salt','sessions','recovery','devices'])assert.equal(key in member,false)
 const recovered=await authenticate(db,{...join,action:'recoverClient',key:recovery,password:'new example password'},'test')
 assert.equal(memberFor(db,s),undefined)
 assert.equal(memberFor(db,recovered.session).id,m.id)
 assert.equal(await authenticate(db,{...join,action:'recoverClient',key:recovery},'test'),null)
})
test('stars reset at 6 and 12 and cannot be duplicated by a stale admin tab',()=>{
 const db=initial(),m=account()
 db.members=[m]
 const add=(count,delta=1)=>stamp(db,{phone:m.phone,count,delta})
 for(let i=0;i<12;i++){
  add(i)
  assert.equal(filled(memberStats(db,m).stamps),(i+1)%6)
  assert.throws(()=>add(i))
 }
 assert.equal(m.coupons.length,2)
 add(12,-1)
 assert.equal(m.coupons.length,1)
 add(11)
 assert.equal(m.coupons.length,2)
 const b={...visit}
 attachMember(db,b,{member:true,coupon:m.coupons.at(-1).id},session)
 assert.throws(()=>add(12,-1))
 assert.equal(b.price,42.5)
})
test('discounts cover the service and art range only and never change the deposit',()=>{
 const q={price:60,max:80,deposit:15}
 for(const [type,price,max] of [['welcome',52.5,69.5],['referral',47.5,62.5],['loyalty',52.5,69.5]]){
   const result=discount(q,{type},10)
   assert.deepEqual([result.price,result.max,result.deposit],[price,max,15])
 }
})
test('only the coupon owner can redeem once and cancellation releases it',()=>{
 const m=account(),db=initial()
 m.coupons.push({id:'gift',type:'referral'})
 db.members=[m]
 const f={member:true,coupon:'gift'},b={...visit}
 assert.throws(()=>attachMember(db,b,f,''))
 assert.throws(()=>attachMember(db,b,{...f,coupon:'invalid'},session))
 attachMember(db,b,f,session)
 assert.equal(b.price,37.5)
 assert.throws(()=>attachMember(db,{...visit},f,session))
 b.status='Canceled'
 rewardUpdates(db,b,'Pending')
 attachMember(db,{...visit,id:'new'},f,session)
 assert.throws(()=>rewardUpdates(db,{...b,status:'Pending'},'Canceled'))
})
test('notification destinations follow the active client session only',()=>{
 const m=account(),db=initial(),sub={endpoint:'test'}
 db.members=[m]
 subscribeClient(db,m,session,sub)
 assert.deepEqual(devicesFor(m),[sub])
 assert.deepEqual(db.devices,[])
 logoutMember(m,session)
 assert.deepEqual(devicesFor(m),[])
 assert.equal(memberFor(db,session),undefined)
})
test('deposit checkbox confirms or reopens pending, cancellation keeps payment history',()=>{
 const db=initial(),now={today:'2026-12-22',through:'2027-03-01',minutes:0}
 const {b}=book(db,{...join,date:'2026-12-24',start:600,service:'gel',cat:1,design:0,length:0,remove:false,accepted:true,revision:1},'test',now)
 assert.equal(receipt(b).depositReceived,false)
 for(const status of ['Confirmed','Pending','Confirmed','Canceled']){
  amend(db,{...b,status},now)
  assert.equal(receipt(b).depositReceived,status!=='Pending')
 }
})

test('friend discount applies automatically on first booking and restores on cancellation',()=>{
 const db=initial(),m=account(),welcome={id:'intro',type:'welcome'}
 m.coupons.push({id:'stars',type:'loyalty'},welcome)
 db.members=[m]
 const first={...visit},f={member:true}
 assert.equal(profile(db,m,session).member.coupons[0].type,'welcome')
 db.bookings.push(first)
 attachMember(db,first,f,session)
 assert.deepEqual([first.price,first.max,first.discount,receipt(first).discountPercent],[42.5,59.5,'welcome',15])
 assert.deepEqual(memberStats(db,m).coupons.map(x=>x.id),['stars'])
 assert.throws(()=>attachMember(db,{...visit,id:'repeat'},{...f,coupon:welcome.id},session))
 first.status='Canceled'
 rewardUpdates(db,first,'Pending')
 assert.equal(memberStats(db,m).coupons[0].type,'welcome')
 const rebook={...visit,id:'new'}
 db.bookings.push(rebook)
 attachMember(db,rebook,f,session)
 assert.equal(rebook.price,42.5)
 assert.equal(welcome.used,rebook.id)
 const second={...visit,id:'second'}
 db.bookings.push(second)
 attachMember(db,second,f,session)
 assert.equal(second.price,50)
 assert.equal(second.discount,undefined)
})
test('existing appointments block a first-visit discount even if originally booked as a guest',()=>{
 for(const previous of [{phone:ownerPhone,status:'Completed'},{phone:ownerPhone,status:'Pending'},{memberId:'unique',status:'Confirmed'}]){
  const db=initial(),m=account()
  db.members=[m]
  m.coupons.push({id:'intro',type:'welcome'})
  db.bookings.push(previous)
  assert.deepEqual(memberStats(db,m).coupons,[])
  assert.throws(()=>attachMember(db,{...visit},{member:true,coupon:'intro'},session))
  const b={...visit}
  attachMember(db,b,{member:true},session)
  assert.equal(b.price,50)
 }
})

test('The combined client Allow action saves both preferences with registration and includes the client in the promotion audience',()=>{
 const db=initial(),m=account(),sub={endpoint:'subscriber'}
 db.members=[m]
 assert.equal(profile(db,m,session).member.preferences.offers,false)
 assert.equal(pushSummary(db).offers,0)
 const saved=subscribeClient(db,m,session,sub,true)
 assert.deepEqual(saved,{offers:true,weekly:true})
 const after=profile(db,m,session).member
 assert.equal(after.alerts,true)
 assert.deepEqual(after.preferences,saved)
 assert.equal(pushSummary(db).offers,1)
 assert.equal(pushSummary(db).weekly,1)
 assert.equal(pushSummary(db).subscribers,1)
 subscribeClient(db,m,session,sub,true)
 assert.equal(m.devices.length,1)
 logoutMember(m,session)
 assert.equal(pushSummary(db).offers,0)
})

test('Existing registrations without a preference default promotions on and respect a saved opt-out',()=>{
 const db=initial(),m=account(),sub={endpoint:'subscriber'}
 db.members=[m]
 subscribeClient(db,m,session,sub)
 assert.equal(profile(db,m,session).member.preferences.offers,true)
 assert.equal(pushSummary(db).offers,1)
 m.preferences={weekly:false}
 assert.equal(profile(db,m,session).member.preferences.offers,true)
 m.preferences={weekly:false,offers:false}
 subscribeClient(db,m,session,sub,'true')
 assert.deepEqual(profile(db,m,session).member.preferences,{offers:false,weekly:false})
 assert.equal(pushSummary(db).offers,0)
 assert.equal(pushSummary(db).weekly,0)
 assert.deepEqual(subscribeClient(db,m,session,sub,true),{offers:true,weekly:true})
})
