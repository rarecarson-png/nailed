import {dayNames,hoursOn,time,dateLabel} from './model.js'

export const weekday=d=>new Date(d+'T12:00Z').getUTCDay()
export const validHours=h=>h===null||(h.every(Number.isInteger)&&h[0]>=240&&h[0]<=1380&&h[1]>=300&&h[1]<=1439&&h[0]<h[1])
export const rangeLabel=h=>!h?'Closed':validHours(h)?time(h[0])+' – '+time(h[1]):'Check times'
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export const breaksOn=(c,d)=>c.blocks.filter(b=>b.date===d).sort((a,b)=>a.start-b.start)
export function describeDay(c,d){
 const blocks=breaksOn(c,d).map(b=>time(b.start)+' – '+time(b.start+b.mins))
 return rangeLabel(hoursOn(c,d))+(blocks.length?' · Blocked '+blocks.join(', '):'')
}
// Compare the actual rules, so navigating, reversing edits and reordering blocks do not create changes.
export function changes(saved,draft){
 const result=[]
 if(saved.open!==draft.open)result.push({id:'open',label:'Online booking',before:saved.open?'On':'Paused',after:draft.open?'On':'Paused'})
 draft.hours.forEach((h,i)=>{
   if(!same(h,saved.hours[i]))result.push({id:'week'+i,label:'Every '+dayNames[i],before:rangeLabel(saved.hours[i]),after:rangeLabel(h)})
 })
 const dates=new Set([saved,draft].flatMap(c=>[...Object.keys(c.dateHours),...c.blocks.map(b=>b.date)]))
 for(const d of [...dates].sort()){
   if(same(saved.dateHours[d],draft.dateHours[d])&&same(breaksOn(saved,d),breaksOn(draft,d)))continue
   const before=describeDay(saved,d),after=describeDay(draft,d)
   result.push({id:d,label:dateLabel(d),before,after:after+(before===after?(Object.hasOwn(draft.dateHours,d)?' · Custom':' · Weekly hours'):'')})
 }
 return result
}
export function undoChange(saved,draft,id){
 if(id==='open')draft.open=saved.open
 else if(id.startsWith('week'))draft.hours[id.at(-1)]=structuredClone(saved.hours[id.at(-1)])
 else{
   if(Object.hasOwn(saved.dateHours,id))draft.dateHours[id]=structuredClone(saved.dateHours[id])
   else delete draft.dateHours[id]
   draft.blocks=draft.blocks.filter(b=>b.date!==id).concat(structuredClone(breaksOn(saved,id)))
 }
}
// Keep a custom shift when a day is closed and reopened before Save.
export function flipDay(c,d,previous){
 const h=hoursOn(c,d),usual=c.hours[weekday(d)]
 if(h){
   previous.set(d,h)
   if(usual)c.dateHours[d]=null
   else delete c.dateHours[d]
 }else{
   const next=previous.get(d)||usual||[600,1080]
   if(same(next,usual))delete c.dateHours[d]
   else c.dateHours[d]=[...next]
 }
}
