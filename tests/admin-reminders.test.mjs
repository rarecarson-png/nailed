import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {initial} from '../lib/storage.js'
import {planAlerts,sendDue} from '../lib/admin-reminders.js'
import {publicData} from '../public/model.js'
import {deliver} from '../lib/push.js'

const min=60000
const visit={date:'2026-12-28',start:630,id:'a',status:'Confirmed',name:'Taylor  Example',service:'Acrylic full set',phone:'2025550140',notes:'private'}
const day=Date.parse('2026-12-27T15:30:00Z'),hour=Date.parse('2026-12-28T14:30:00Z')
function example(...bookings){
 const db=initial()
 db.bookings=structuredClone(bookings.length?bookings:[visit])
 db.devices=[{endpoint:'admin'}]
 db.members=[{id:'member',devices:[{subscription:{endpoint:'client'}}]}]
 const sent=[]
 const send=async jobs=>{sent.push(...jobs);return jobs.length}
 const write=fn=>fn(db)
 const run=(at,now=at)=>sendDue(at,now,write,send)
 return {db,sent,send,write,run}
}
async function planned(bookings,now){
 const events=[]
 await planAlerts(bookings,now,(topic,payload,options)=>events.push({topic,payload,...options}))
 return events
}
test('Private queue and planner target the same topic, and existing daily client reminders stay separate',async()=>{
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url)))
 const [event]=await planned([visit],day-45000)
 assert.deepEqual(event,{topic:'nailed-admin-alerts',payload:{at:day},delaySeconds:45,retentionSeconds:3645,idempotencyKey:'studio-'+day})
 assert.equal(config.schedules['plan-admin-alerts'].topic,event.topic)
 assert.deepEqual(config.functions['api/booking-alerts.js'].experimentalTriggers,[{type:'queue/v2beta',topic:event.topic}])
 assert.deepEqual(config.crons,[{path:'/api/reminders',schedule:'0 15 * * *'}])
 assert.equal((await planned([visit],hour-45000))[0].payload.at,hour)
 assert.equal((await planned([visit],hour-130*min)).length,0)
})

test('Admins get both alerts for a guest visit, including the current name, service and Eastern time',async()=>{
 const {db,sent,run}=example()
 await run(day)
 await run(day,day+10*min)
 db.bookings[0].name='Updated'
 await run(hour,hour+2200)
 assert.equal(sent.length,2)
 assert.match(sent[0].payload.body,/Get ready for Taylor Example’s appointment tomorrow at 10:30 AM ET · Acrylic full set/)
 assert.match(sent[1].payload.body,/Updated’s appointment in 1 hour at 10:30 AM ET/)
 assert.notEqual(sent[0].payload.tag,sent[1].payload.tag)
 assert.ok(sent.every(j=>j.device.endpoint==='admin'&&j.payload.visitId==='a'&&j.payload.title==='Nailed !'&&!j.payload.client))
 assert.doesNotMatch(JSON.stringify(sent),/private|2025550140|client/)
 assert.ok(!('adminAlertLog' in publicData(db)))
 const ttls=[]
 await deliver(sent,async(d,p,o)=>ttls.push(o.TTL),{privateKey:'mock'})
 assert.deepEqual(ttls,[3600,300])
})
test('One wake-up can cover a pending manual appointment and a confirmed member visit',async()=>{
 const other={...visit,date:'2026-12-27',start:690,status:'Pending',manual:true,place:'Winthrop University',id:'b'}
 const {sent,run,db}=example({...visit,memberId:'member'},other)
 assert.equal((await planned(db.bookings,day-1000)).length,1)
 await run(day)
 assert.equal(sent.length,2)
 assert.match(sent[1].payload.body,/Deposit pending.*in 1 hour at 11:30 AM ET.*Winthrop/)
 assert.notEqual(sent[0].payload.tag,sent[1].payload.tag)
})
test('The daily reminder follows the wall clock across daylight saving, the hour reminder follows elapsed time',async()=>{
 for(const [date,previous,oneHour] of [
  ['2027-03-14','2027-03-13T15:30:00Z','2027-03-14T13:30:00Z'],
  ['2027-11-07','2027-11-06T14:30:00Z','2027-11-07T14:30:00Z'],
  ['2027-01-01','2026-12-31T15:30:00Z','2027-01-01T14:30:00Z']
 ]){
  const {run,sent}=example({...visit,date})
  await run(Date.parse(previous))
  await run(Date.parse(oneHour))
  assert.equal(sent.length,2)
  assert.match(sent[0].payload.body,/tomorrow at 10:30 AM ET/)
  assert.match(sent[1].payload.body,/in 1 hour at 10:30 AM ET/)
 }
})
test('Rechecking the visit drops stale, canceled, completed, archived and already-passed alerts',async()=>{
 for(const changes of [{archived:true},{status:'Canceled'},{status:'Completed'},{created:hour+1000},{slotChangedAt:hour+1000}]){
  const {run,sent,db}=example()
  Object.assign(db.bookings[0],changes)
  await run(hour,hour+2*min)
  assert.equal(sent.length,0)
 }
 const {db,sent,run}=example()
 db.bookings[0].start+=30
 await run(hour)
 assert.equal(sent.length,0)
 await run(hour+30*min)
 assert.match(sent[0].payload.body,/11:00 AM ET/)
 db.devices=[]
 await run(day+30*min)
 assert.equal(sent.length,1)
})
test('No early, very late or duplicate pushes. Late alerts give the actual time remaining',async()=>{
 const {run,sent}=example()
 await assert.rejects(run(hour,hour-1000),/not due/)
 await run(day,day+46*min)
 assert.equal(sent.length,0)
 await Promise.all([run(hour,hour+7*min),run(hour,hour+7*min)])
 assert.equal(sent.length,1)
 assert.match(sent[0].payload.body,/in 53 minutes/)
 await run(hour,hour+25*min)
 assert.equal(sent.length,1)
})
test('A failed delivery retries only the affected device',async()=>{
 const {db,sent,write,run}=example()
 db.devices.push({endpoint:'tablet'})
 await assert.rejects(sendDue(day,day,write,async([job])=>Number(job.device.endpoint==='admin')),/Retry/)
 await run(day,day+min)
 assert.deepEqual(sent.map(x=>x.device.endpoint),['tablet'])
 await run(day,day+2*min)
 assert.equal(sent.length,1)
})
