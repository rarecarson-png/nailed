import test from 'node:test'
import assert from 'node:assert/strict'
import {initial} from '../lib/storage.js'
import {changeVisit,notifyChange} from '../lib/visit-updates.js'
import {visitMessage} from '../public/visit-message.js'
import {profile} from '../lib/members.js'
import {receipt} from '../lib/rules.js'
import {publicData} from '../public/model.js'

const now=Date.parse('2026-12-21T16:00Z')
const move={action:'amend',id:'a',version:1,status:'Confirmed',date:'2026-12-29',start:810}
function fixture(){
 const db=initial()
 const phone='2025550109'
 const member={id:'client',phone,coupons:[],sessions:[{key:'one',until:now+1},{key:'old',until:now}],
   devices:['phone','phone','tablet','owner','expired'].map(endpoint=>({key:endpoint==='expired'?'old':'one',subscription:{endpoint}})),
   preferences:{weekly:false,offers:false}}
 db.members=[member,{...member,id:'other',devices:[{key:'one',subscription:{endpoint:'other'}}]}]
 db.devices=[{endpoint:'owner'}]
 db.bookings=[{id:'a',version:1,status:'Confirmed',date:'2026-12-28',start:630,mins:90,name:'Taylor Example',phone,memberId:'client',notes:'Private',service:'Gel'}]
 return db
}

test('Moving a visit reaches only current linked devices and prepares the saved times for text',async()=>{
 const db=fixture(),result=changeVisit(db,move,now)
 assert.deepEqual(result.jobs.map(x=>x.device.endpoint),['phone','tablet'])
 const {payload}=result.jobs[0]
 assert.equal(payload.title,'Nailed !')
 assert.equal(payload.client,true)
 assert.equal(payload.visitId,'a')
 assert.match(payload.body,/Tue, Dec 29, 2026 at 1:30 PM ET/)
 assert.doesNotMatch(JSON.stringify(payload),/Taylor|2025550109|Private/)
 const report=await notifyChange(result,async jobs=>jobs.length)
 assert.equal(report.phone,'2025550109')
 assert.deepEqual([report.devices,report.accepted],[2,2])
 assert.match(visitMessage(report),/Hi Taylor.*Mon, Dec 28, 2026 at 10:30 AM ET.*Tue, Dec 29, 2026 at 1:30 PM ET.*reply YES/)
 assert.deepEqual(profile(db,db.members[0],'session').member.appointments[0].lastChange,report.lastChange)
 assert.equal('lastChange' in receipt(db.bookings[0]),false)
 assert.doesNotMatch(JSON.stringify(publicData(db)),/lastChange|Taylor|Private/)
 assert.throws(()=>changeVisit(db,move,now),/changed/)
})
test('Cancel and remove use the saved time, ask about rebooking, and never notify a second time on restore',async()=>{
 for(const action of ['archiveVisit','amend']){
   const db=fixture()
   const result=changeVisit(db,{...move,action,status:'Canceled',archived:true},now)
   assert.equal(db.bookings[0].status,'Canceled')
   assert.match(result.jobs[0].payload.body,/Mon, Dec 28, 2026 at 10:30 AM ET was canceled/)
   const report=await notifyChange(result,async()=>0)
   assert.equal(report.accepted,0)
   assert.match(visitMessage(report),/cancel.*10:30 AM ET.*reschedule/)
   assert.ok(!result.reminders.length)
   const next=changeVisit(db,{...move,action,status:'Canceled',version:2,archived:false},now)
   assert.equal(next.contact,undefined)
 }
})
test('Guests, inactive subscriptions and unlinked or mismatched accounts get a text draft only',async()=>{
 for(const update of [db=>delete db.bookings[0].memberId,db=>db.members[0].sessions=[],db=>db.members[0].invitation={},db=>db.members[0].phone='2025550155']){
   const db=fixture()
   update(db)
   const result=changeVisit(db,move,now)
   assert.deepEqual(result.jobs,[])
   const contact=await notifyChange(result,()=>assert.fail())
   assert.equal(contact.phone,db.bookings[0].phone)
   assert.equal(contact.devices,0)
   assert.match(visitMessage(contact),/new time work/)
 }
})
test('Only actual schedule changes notify, never price, note or deposit edits, old removals or rejected slots',()=>{
 const db=fixture(),b=db.bookings[0]
 const same={...move,date:b.date,start:b.start}
 assert.equal(changeVisit(db,{...same,change:{...b,price:55,notes:'hello'}},now).jobs,undefined)
 assert.equal(changeVisit(db,{...same,version:2,status:'Pending'},now).jobs,undefined)
 assert.throws(()=>changeVisit(db,{...move,start:60,version:3},now),/unavailable/)
 assert.equal(b.lastChange,undefined)
 const result=changeVisit(db,{...same,version:3,start:690,status:'Pending'},now)
 assert.match(result.jobs[0].payload.body,/11:30 AM/)
 assert.equal(changeVisit(db,{action:'archiveVisit',id:b.id,version:4,archived:true},Date.parse('2027-01-01')).jobs,undefined)
})
