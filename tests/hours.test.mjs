import test from 'node:test'
import assert from 'node:assert/strict'
import {startConfig,hoursOn} from '../public/model.js'
import {changes,undoChange,flipDay,validHours} from '../public/hours.js'

test('preview a month of edits and undo any date without publishing the others',()=>{
 const c=structuredClone(startConfig),draft=structuredClone(c),memory=new Map()
 const fri='2026-12-25',sat='2026-12-26',jan='2027-01-04'
 for(const date of [fri,sat,jan])flipDay(draft,date,memory)
 draft.blocks.push({date:sat,start:750,mins:30})
 const review=changes(c,draft)
 assert.deepEqual(review.map(r=>r.id),[fri,sat,jan])
 assert.match(review[1].after,/Blocked 12:30 PM/)
 assert.equal(hoursOn(c,sat),null)
 undoChange(c,draft,sat)
 assert.equal(draft.blocks.length,0)
 assert.deepEqual(changes(c,draft).map(r=>r.id),[fri,jan])
 for(const d of [fri,jan])flipDay(draft,d,memory)
 assert.deepEqual(changes(c,draft),[])
})
test('custom hours survive closing and reopening before save',()=>{
 const c=structuredClone(startConfig),d='2026-12-24',memory=new Map()
 c.dateHours[d]=[670,990]
 const draft=structuredClone(c)
 flipDay(draft,d,memory)
 assert.equal(hoursOn(draft,d),null)
 flipDay(draft,d,memory)
 assert.deepEqual(changes(c,draft),[])
 assert.deepEqual(hoursOn(draft,d),[670,990])
})
test('invalid times cannot be saved and recurring changes undo independently',()=>{
 for(const h of [[660,630],[600,null],[600,1440],[120,600]])assert.equal(validHours(h),false)
 const c=structuredClone(startConfig),draft=structuredClone(c)
 draft.open=false;draft.hours[2]=null
 assert.deepEqual(changes(c,draft).map(r=>r.id),['open','week2'])
 undoChange(c,draft,'week2')
 assert.deepEqual(changes(c,draft).map(r=>r.id),['open'])
})
