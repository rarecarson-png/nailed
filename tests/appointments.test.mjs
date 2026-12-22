import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startConfig,startBlocks,splitVisits,publicData,clock} from '../public/model.js'

const now={today:'2026-12-22',through:'2027-03-22',minutes:660}
test('Openings include all half-hour start blocks, distinguish adjusted hours and exclude conflicts for the full service',()=>{
 const config=structuredClone(startConfig)
 const date='2026-12-26'
 const live={now,config,busy:[{date,start:720,mins:60}]}
 assert.deepEqual(startBlocks(live,date,60),[])
 config.dateHours[date]=[600,960]
 config.blocks=[{date,start:870,mins:30}]
 const starts=mins=>startBlocks(live,date,mins).filter(b=>b.open).map(b=>b.start)
 assert.equal(startBlocks(live,date,60).length,12)
 assert.deepEqual(starts(60),[600,630,660,780,810,900])
 assert.deepEqual(starts(120),[600])
 assert.deepEqual(starts(180),[])
 assert.equal(startBlocks(live,now.today,60).find(x=>x.open).start,690)
 config.open=false
 assert.deepEqual(starts(60),[])
})
test('My appointments sorts upcoming visits and excludes ended or canceled visits even if the owner has not marked completion',()=>{
 const b={date:now.today,mins:60,status:'Confirmed'}
 const list=[{...b,start:780},{...b,start:540},{...b,start:630},{...b,start:840,status:'Canceled'},{...b,start:720,status:'Pending'},{...b,start:600,date:'2026-12-24'}]
 const {upcoming,previous}=splitVisits(list,now)
 assert.deepEqual(upcoming.map(x=>x.start),[630,720,780,600])
 assert.deepEqual(previous.map(x=>x.start),[840,540])
})
test('Guests see anonymous occupied blocks without client information',()=>{
 const visit={date:clock().today,start:720,mins:90}
 const bookings=[{...visit,name:'Sample',phone:'2025550101',notes:'Private',id:'private-id',status:'Pending'},{...visit,start:900,status:'Canceled'}]
 assert.deepEqual(publicData({config:startConfig,bookings}).busy,[visit])
})
