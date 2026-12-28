import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {createHmac} from 'node:crypto'
import {initial} from '../lib/storage.js'
import {publicData} from '../public/model.js'
import {receipt} from '../lib/rules.js'
import {visitOptions,editVisit,enableGuestLink} from '../lib/guest.js'
import {mailForChange,messagesFor,queueMail} from '../lib/booking-mail.js'
import {startMailbox,confirmMailbox,stopMailbox,mailboxStatus,recipient,relay,checkMailbox,requestCode} from '../lib/mailbox.js'
import {changeVisit} from '../lib/visit-updates.js'
const now=Date.parse('2026-12-28T15:00Z')
const url='https://script.google.com/macros/s/'+'X'.repeat(45)+'/exec'
function fixture(){
 const db=initial()
 db.mail={owner:'artist@example.org',key:'local-fixture',url}
 db.devices=[{endpoint:'owner-device'}]
 const b={id:'appointment',created:now,version:1,service:'Full set',detail:'Long · Solid color',
   place:'555 Hidden Street',name:'Example Client',notes:'Sensitive detail',phone:'2025550110',
   status:'Confirmed',depositReceived:true,deposit:15,email:'customer@example.org',price:50,max:50,
   date:'2026-12-30',start:600,mins:90}
 db.bookings=[b]
 return {db,b,secret:enableGuestLink(db,b)}
}
test('Guest links read only one record and give no personal contact information, even without an account',()=>{
 const {db,b,secret}=fixture()
 const f={secret,intent:'cancel',version:1}
 const before=JSON.stringify(db)
 const response=visitOptions(db,f,null,now)
 assert.deepEqual(response.receipt,receipt(b))
 assert.equal(response.canEdit,true)
 assert.equal(JSON.stringify(db),before)
 for(const s of [b.name,b.notes,b.email,b.phone,secret,db.visitKey,db.mail.key])assert(!JSON.stringify([response,publicData(db)]).includes(s))
 for(const bad of [{secret:'bad'},{id:b.id},{secret:b.lookup},{secret:secret.slice(1)}])assert.throws(()=>editVisit(db,{...bad,version:1,intent:'cancel'},null,now))
 b.selfService=false
 assert.equal(visitOptions(db,f,null,now).canEdit,false)
 assert.throws(()=>editVisit(db,f,null,now),/view-only/)
 b.memberId='member'
 assert.throws(()=>visitOptions(db,{id:b.id},{id:'other',phone:b.phone},now))
 assert(visitOptions(db,{id:b.id},{id:'member',phone:b.phone},now).canEdit)
})
test('48h cutoff, overlap protection, no arbitrary edits, price and paid status preserved, stale links checked',()=>{
 const {db,b,secret}=fixture()
 const move={secret,version:1,intent:'reschedule',date:'2026-12-31',start:690,change:{price:0},status:'Canceled'}
 const data=visitOptions(db,move,null,now)
 assert(!data.openings[b.date].includes(b.start))
 assert(data.openings[move.date].includes(move.start))
 assert.throws(()=>editVisit(db,move,null,now+1),/closed/)
 assert.throws(()=>editVisit(db,{...move,intent:'cancel'},null,now+1),/closed/)
 assert.throws(()=>editVisit(db,{...move,date:'2026-12-29'},null,now))
 db.config.blocks=[{date:move.date,start:750,mins:30}]
 assert.throws(()=>editVisit(db,move,null,now),/unavailable/)
 db.config.blocks=[]
 db.bookings.push({id:'other',date:move.date,start:750,mins:30,status:'Pending'})
 assert.throws(()=>editVisit(db,move,null,now),/unavailable/)
 db.bookings.pop()
 const res=editVisit(db,move,null,now)
 assert.deepEqual([b.date,b.start,b.status,b.price,b.depositReceived],[move.date,690,'Confirmed',50,true])
 assert.equal(res.devices[0].endpoint,'owner-device')
 assert.match(res.alert.body,/Example Client moved.*Dec 30.*Dec 31/)
 assert.throws(()=>editVisit(db,move,null,now),/changed/)
 const canceled=editVisit(db,{secret,version:2,intent:'cancel'},null,now)
 assert.equal(b.status,'Canceled')
 assert.match(canceled.alert.body,/Example Client canceled/)
 assert(!visitOptions(db,{secret},null,now).canEdit)
 assert.throws(()=>editVisit(db,{...move,version:3},null,now))
})
test('Mail keeps owner and guest links separate. No place, notes, or private link in the calendar',()=>{
 const {db,b,secret}=fixture()
 b.name='Jane <a href="bad">X</a>'
 for(const status of ['Pending','Confirmed','Canceled']){
   b.status=status
   const id=queueMail(db,b,status==='Canceled'?'canceled':'requested')
   const [client,owner]=messagesFor(db,db.mailJobs[id],b)
   assert.equal(client.to,b.email)
   assert.equal(owner.to,db.mail.owner)
   assert(!JSON.stringify(owner).includes(secret))
   assert(!JSON.stringify(client).includes('/admin'))
   assert(!client.html.includes('<a href="bad"'))
   assert(!JSON.stringify([client,owner]).includes(b.place))
   assert(!JSON.stringify([client,owner]).includes(b.notes))
   if(status==='Canceled'){
     assert(!client.body.includes(secret))
     assert(!client.ics)
   }else{
     assert(client.body.includes('#visit='+secret+'&do=reschedule'))
     assert(client.body.includes('#visit='+secret+'&do=cancel'))
     assert.match(client.body,/Text Aniyah for the address/)
     assert.match(client.html,/sms:\+19082660209/)
   }
   if(status==='Confirmed'){
     assert.match(client.ics,/DTSTART:20261230T150000Z/)
     assert.match(client.ics,/DTEND:20261230T163000Z/)
     assert(!client.ics.includes(secret))
     assert(!client.ics.includes('LOCATION'))
   }else assert(!client.ics)
 }
})
test('Only current guest email survives changes, and a phone reassignment revokes the prior link',()=>{
 const {db,b,secret}=fixture()
 const before={...b}
 let result=changeVisit(db,{id:b.id,version:1,action:'amend',date:b.date,start:b.start,status:'Confirmed'},now)
 assert.equal(mailForChange(db,b,before,result.contact),undefined)
 b.phone='2025550199'
 mailForChange(db,b,before)
 assert.equal(b.email,undefined)
 assert.throws(()=>visitOptions(db,{secret},null,now))
})
test('Validate a single recipient. Sender setup needs verification and can be disconnected',async()=>{
 for(const address of ['x@','<x@example.org>','x@example.org,joe@x.com','x@a.org\nBcc:y@b.com','a@x.com;z@a.com'])assert.throws(()=>recipient(address))
 assert.equal(recipient(' guest+one@example.org '),'guest+one@example.org')
 const db=initial()
 const {script}=startMailbox(db)
 let sentCode
 const status=await requestCode(fn=>fn(db),()=>{},{url},async(s,data)=>{
   assert(script.includes(s.key))
   sentCode=data.code
   return 'sender@example.org'
 })
 assert.equal(status.verify,'sender@example.org')
 assert.equal(db.mail,undefined)
 assert.equal(confirmMailbox(db,'bad'),null)
 assert.equal(confirmMailbox(db,sentCode).owner,'sender@example.org')
 assert.equal(JSON.stringify(mailboxStatus(db)).includes(db.mail.key),false)
 assert.throws(()=>confirmMailbox(db,sentCode))
 stopMailbox(db)
 assert(!db.mail)
})
test('Mock Google sender validates requests, works through Google response redirect and deduplicates retries',async()=>{
 const {db,b}=fixture()
 const {script}=startMailbox({}),key=script.match(/const key = '([^']+)'/)[1]
 const sent=[],props={}
 const handle=runInNewContext(script+';doPost',{
   LockService:{getScriptLock:()=>({tryLock:()=>true,hasLock:()=>false})},
   ContentService:{createTextOutput:s=>({setMimeType:()=>s}),MimeType:{}},
   Session:{getEffectiveUser:()=>({getEmail:()=>db.mail.owner})},
   PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],getProperties:()=>props,setProperty:(k,v)=>props[k]=v})},
   Utilities:{Charset:{},base64Encode:b=>b.toString('base64'),computeHmacSha256Signature:(s,key)=>createHmac('sha256',key).update(s).digest(),newBlob:s=>s},
   MailApp:{getRemainingDailyQuota:()=>99,sendEmail:(m,subject,body)=>sent.push(subject?{to:m,subject,body}:m)}
 })
 let answer
 const fake=async(address,options)=>{
   if(options.method==='GET'){
     assert.equal(address,'https://script.googleusercontent.com/answer')
     return new Response(answer)
   }
   answer=handle({postData:{contents:options.body}})
   return Response.redirect('https://script.googleusercontent.com/answer')
 }
 queueMail(db,b,'confirmed')
 const job=db.mailJobs[b.id]
 const payload={id:job.id,messages:messagesFor(db,job,b)}
 await assert.rejects(relay(db.mail,payload,fake))
 assert.equal(sent.length,0)
 db.mail.key=key
 for(let i=0;i<2;i++)assert.equal(await relay(db.mail,payload,fake),db.mail.owner)
 assert.deepEqual(sent.map(x=>x.to),[b.email,db.mail.owner])
 assert.equal(sent[0].name,'Nailed by Niyah')
 assert.equal(sent[0].attachments.length,1)
 const verify={id:'verification',code:'123456'}
 assert.equal(await relay({key,url},verify,fake),db.mail.owner)
 assert.equal(sent[2].to,db.mail.owner)
 assert.match(sent[2].body,/123456/)
 assert.equal(sent.length,3)
 await assert.rejects(relay({...db.mail,url:'https://example.org/exec'},payload,fake))
})
test('Client cancel returns an applied discount once and releases the slot without changing deposit history',()=>{
 const {db,b,secret}=fixture()
 b.memberId='client1'
 b.couponId='discount1'
 db.members=[{id:b.memberId,phone:b.phone,coupons:[{id:b.couponId,used:b.id}],sessions:[],devices:[]}]
 editVisit(db,{version:1,secret,intent:'cancel'},null,now)
 assert.equal(db.members[0].coupons[0].used,undefined)
 assert.equal(b.depositReceived,true)
 assert.equal(publicData(db).busy.length,0)
 assert.throws(()=>editVisit(db,{version:2,secret,intent:'cancel'},null,now))
})
test('Pause online booking prevents moving a visit but still allows timely cancellation',()=>{
 const {db,b,secret}=fixture()
 db.config.open=false
 const options=visitOptions(db,{secret},null,now)
 assert.deepEqual(options.openings,{})
 assert(options.canEdit)
 assert.throws(()=>editVisit(db,{secret,version:1,intent:'reschedule',date:'2026-12-31',start:690},null,now))
 editVisit(db,{secret,version:1,intent:'cancel'},null,now)
 assert.equal(b.status,'Canceled')
})
test('Timed-out codes and too many wrong codes leave sending off',()=>{
 const db=initial()
 startMailbox(db)
 Object.assign(db.mailSetup,{proof:'invalid',attempts:0,until:Date.now()+60000})
 for(let i=0;i<5;i++)assert.equal(confirmMailbox(db,'123456'),null)
 assert.equal(db.mailSetup,undefined)
 startMailbox(db)
 Object.assign(db.mailSetup,{proof:'invalid',until:0})
 assert.throws(()=>confirmMailbox(db,'123456'))
 assert(!db.mail)
})

test('Resuming a deployment and resending a code retain the same key and expire the old proof',async()=>{
 const db=initial(),update=op=>op(db),authorize=()=>{}
 const {script}=startMailbox(db)
 const key=db.mailSetup.key
 db.mailSetup.until=Date.now()-500
 assert.equal(startMailbox(db).script,script)
 let first
 const post=async(setup,message)=>{
   assert.equal(setup.key,key)
   assert.equal(setup.url,url)
   first=message.code
   return 'owner@example.org'
 }
 await requestCode(update,authorize,{url:url+'/'},post)
 assert.equal(mailboxStatus(db).url,url)
 assert.equal(mailboxStatus(db).verify,'owner@example.org')
 await assert.rejects(requestCode(update,authorize,{url},post),{status:429})
 db.mailSetup.until=0
 assert(!mailboxStatus(db).verify)
 assert.throws(()=>confirmMailbox(db,first),/expired/)
 db.mailSetup.sent=0
 await assert.rejects(requestCode(update,authorize,{url},async()=>{throw Error('private')}),/couldn’t reach Google/)
 assert.equal(db.mailSetup.key,key)
 assert.throws(()=>confirmMailbox(db,first),/expired/)
 assert(!db.mail)
 assert.notEqual(startMailbox(db,true).script,script)
 assert(!mailboxStatus(db).url)
 assert(!JSON.stringify(mailboxStatus(db)).includes(db.mailSetup.key))
})
test('Setup diagnoses access, wrong versions, quota and old scripts without forwarding secrets or leaking Google responses',async()=>{
 for(const [response,expected] of [
   [Response.redirect('https://accounts.google.com/login'),/sign-in/],
   [Response.redirect('https://example.org/steal'),/didn’t return/],
   [new Response('secret',{status:403}),/Who has access/],
   [new Response('secret',{status:404}),/active Web app URL/],
   [new Response('secret',{status:502}),/taking too long/],
   [new Response('<html>secret</html>'),/New version/],
   [new Response('<p>Script function not found: doPost</p>'),/myFunction/],
   [new Response('Authorization is required'),/email permission/],
   [Response.json({reason:'key'}),/different key/],
   [Response.json({reason:'permission'}),/email permission/],
   [Response.json({reason:'owner'}),/identify the sender/],
   [Response.json({quota:true}),/email limit/],
   [Response.json({}),/did not accept/],
 ]){
   const db=initial()
   startMailbox(db)
   let calls=0
   const send=async(address,opts)=>{
     assert.equal(address,url)
     assert.equal(opts.method,'POST')
     const message=JSON.parse(JSON.parse(opts.body).body)
     if(++calls===2){
       assert.deepEqual(message.messages,[])
       assert(!message.code)
       return Response.json({})
     }
     return response
   }
   await assert.rejects(requestCode(op=>op(db),()=>{},{url},(s,m)=>relay(s,m,send)),e=>{
     assert.equal(e.status,422)
     assert(!e.message.includes('secret')&&!e.message.includes(url)&&!e.message.includes(db.mailSetup.key))
     return expected.test(e.message)
   })
   assert.equal(calls,expected.source==='did not accept'?2:1)
   assert(!db.mail&&!db.mailSetup.proof)
 }
})
test('An older sender accepting an empty batch can identify mail permission errors without sending twice',async()=>{
 const db=initial()
 startMailbox(db)
 let codes=0
 const send=async(address,opts)=>{
   const message=JSON.parse(JSON.parse(opts.body).body)
   if(message.code){codes++;return Response.json({})}
   assert.deepEqual(message.messages,[])
   return Response.json({id:message.id,ok:true,owner:'studio@example.org'})
 }
 await assert.rejects(requestCode(op=>op(db),()=>{},{url},(s,m)=>relay(s,m,send)),/email permission/)
 assert.equal(codes,1)
 assert(!db.mail&&!db.mailSetup.proof)
})
test('An empty Google check preserves the setup and never sends mail or reveals the owner',async()=>{
 const db=initial()
 let called=0
 const post=async(setup,payload)=>{
   called++
   assert.equal(setup.url,url)
   assert.equal(setup.key,db.mailSetup.key)
   assert.deepEqual(payload.messages,[])
   assert.deepEqual(Object.keys(payload).sort(),['id','messages'])
   return 'example@example.org'
 }
 await assert.rejects(checkMailbox(db,{url},post),{status:409})
 startMailbox(db)
 const snapshot=structuredClone(db)
 await assert.rejects(checkMailbox(db,{url:'https://example.org/exec'},post),{status:400})
 assert.deepEqual(await checkMailbox(db,{url,code:'bad',messages:[{to:'other@example.org'}]},post),{connected:true})
 assert.deepEqual(db,snapshot)
 assert.equal(called,1)
 await assert.rejects(checkMailbox(db,{url},async()=>{throw Error('private')}),/reach Google/)
 assert.deepEqual(db,snapshot)
})
