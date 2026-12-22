import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {initial} from '../lib/storage.js'
import {issueReset,cancelReset,authenticate,memberFor,profile,rosterMember,provisionClient,revokeInvitation,linkVisit,rewardUpdates,stamp} from '../lib/members.js'
import {archiveVisit,scheduleClient,amend} from '../lib/rules.js'
import {adminPushState,bookingAlert,pushSummary,deliver,reserveCampaign,reserveReminders} from '../lib/push.js'
import reminders from '../api/reminders.js'

const phone='2025550148',name='Guest Example',now=Date.parse('2026-12-27T15:00:00Z')
const visit=(changes={})=>({phone,name,id:'visit',version:1,date:'2026-12-28',status:'Confirmed',start:600,mins:60,price:50,notes:'Private',...changes})

test('A studio password expires, can be replaced and must change before any personal data is available',async()=>{
 const db=initial()
 db.bookings.push(visit(),visit({id:'other'}))
 const invite=await provisionClient(db,{phone,name,visits:[{id:'visit',version:1}]},now)
 const [m]=db.members
 const request={phone,action:'clientLogin',password:invite.password}
 const login=(f,at=now)=>authenticate(db,f,'test',at)
 assert.equal(invite.until,now+86400000)
 assert.equal(JSON.stringify(db).includes(invite.password),false)
 assert.equal(db.bookings[1].memberId,undefined)
 assert.equal(db.bookings[0].memberId,m.id)
 const roster=rosterMember(db,m)
 assert.equal(roster.studioCreated,true)
 for(const key of ['secret','password','salt','recovery','sessions','devices'])assert.equal(key in roster,false)
 await assert.rejects(login(request,invite.until),/expired/)
 const invitationId=m.invitation.id
 const replacement=await provisionClient(db,{phone,invitationId},now)
 assert.throws(()=>revokeInvitation(db,{phone,invitationId}))
 assert.equal(await login(request),null)
 request.password=replacement.password
 assert.deepEqual(await login(request),{requiresPassword:true})
 assert.equal(m.sessions.length,0)
 await assert.rejects(login({...request,newPassword:request.password}),/different/)
 await assert.rejects(login({...request,newPassword:'1234567'}),/8 characters/)
 const {session,recovery}=await login({...request,newPassword:'new-1234'})
 assert.ok(recovery)
 assert.equal(memberFor(db,session,now),m)
 assert.equal(m.activated,now)
 assert.equal(m.invitation,undefined)
 assert.equal(await login(request),null)
 await assert.rejects(provisionClient(db,{phone,name}),/already/)
 await assert.rejects(provisionClient(db,{phone,invitationId}),/changed/)
 const {member}=profile(db,m,session)
 assert.deepEqual(member.appointments.map(x=>x.id),['visit'])
 assert.equal('notes' in member.appointments[0],false)
})

test('Only selected visits with a matching phone and version can be linked. Revocation preserves the guest record',async()=>{
 const db=initial()
 const b=visit()
 db.bookings.push(b)
 await assert.rejects(provisionClient(db,{name,phone:'2025550149',visits:[b]}))
 await provisionClient(db,{name,phone},now)
 const [m]=db.members,f={phone,code:m.code,id:b.id,version:1}
 assert.throws(()=>linkVisit(db,{...f,version:0}))
 assert.throws(()=>linkVisit(db,{...f,code:'other'}))
 assert.throws(()=>linkVisit(db,{...f,phone:'2025550190'}))
 linkVisit(db,f)
 assert.equal(b.memberId,m.id)
 assert.throws(()=>linkVisit(db,{...f,version:b.version}))
 assert.throws(()=>amend(db,{...b,change:{...b,phone:'2025550199'}}),/linked/)
 revokeInvitation(db,{phone,invitationId:m.invitation.id})
 assert.deepEqual(db.members,[])
 assert.equal(b.memberId,undefined)
 assert.equal(b.status,'Confirmed')
 assert.equal(b.notes,'Private')
})

test('Hiding a client leaves time booked. Removing the visit releases the coupon and records the deposit',()=>{
 const db=initial(),b=visit({memberId:'m',couponId:'coupon'}),coupon={id:'coupon',used:b.id}
 db.bookings.push(b)
 db.members=[{id:'m',phone,coupons:[coupon]}]
 scheduleClient(db,{phone,hidden:true})
 assert.equal(db.hiddenClients[phone],true)
 assert.equal(b.status,'Confirmed')
 scheduleClient(db,{phone,hidden:false})
 assert.ok(!db.hiddenClients[phone])
 archiveVisit(db,{id:b.id,version:1,archived:true})
 rewardUpdates(db,b,'Confirmed')
 assert.ok(b.depositReceived&&b.archived)
 assert.equal(b.status,'Canceled')
 assert.equal(coupon.used,undefined)
 assert.throws(()=>archiveVisit(db,{id:b.id,version:1,archived:false}))
 archiveVisit(db,{id:b.id,version:b.version,archived:false})
 assert.equal(b.status,'Canceled')
 assert.equal(b.archived,false)
})

function clients(){
 const db=initial()
 const member=id=>({id,phone:id===1?phone:'202555014'+id,sessions:[{key:'k',until:now+86400000}],coupons:[],devices:[{key:'k',subscription:{endpoint:'mock'+id}}]})
 db.members=[member(1),member(2),member(3),member(4)]
 db.members[0].preferences={weekly:true,offers:false}
 db.members[1].preferences={weekly:false,offers:true}
 db.members[2].sessions[0].until=now
 db.members[3].invitation={id:'pending'}
 return db
}
test('Sunday reminders are limited to subscribed members. Only confirmed linked appointments get reminders',async()=>{
 const db=clients()
 db.bookings=[visit({memberId:2}),visit({memberId:2,start:900}),visit(),visit({memberId:1,status:'Pending'}),visit({memberId:1,status:'Canceled'}),visit({memberId:1,archived:true}),visit({memberId:1,date:'2026-12-29'})]
 const {weekly,offers,subscribers}=pushSummary(db,now)
 assert.deepEqual([weekly,offers,subscribers],[1,1,2])
 const jobs=reserveReminders(db,new Date(now))
 assert.deepEqual(jobs.map(j=>[j.device.endpoint,j.payload.tag]),[['mock1','fill-2026-12-27'],['mock2','appointment-2026-12-28']])
 assert.ok(jobs.every(j=>j.payload.title==='Nailed !'))
 assert.match(jobs[1].payload.body,/tomorrow at 10:00 AM and 3:00 PM/)
 assert.doesNotMatch(jobs[1].payload.body,/Private|2025550148/)
 assert.deepEqual(reserveReminders(db,new Date(now)),[])
 const sent=[]
 assert.equal(await deliver(jobs,async(d,p)=>sent.push(JSON.parse(p).tag),{privateKey:'mock'}),2)
 assert.deepEqual(sent,['fill-2026-12-27','appointment-2026-12-28'])
 assert.equal(reserveReminders(clients(),new Date(now-86400000)).length,0)
 for(let count=0;count<6;count++)assert.equal(stamp(db,{phone,count,delta:1}),undefined)
 assert.equal(db.members[0].coupons.length,1)
})
test('Custom notifications respect promotion settings, require confirmation and reject audience changes and duplicate sends',()=>{
 const db=clients(),key=pushSummary(db,now).key
 const f={title:'Opening',body:'Friday at 10',requestId:randomUUID(),key,confirmed:true}
 assert.throws(()=>reserveCampaign(db,{...f,confirmed:false},now))
 assert.throws(()=>reserveCampaign(db,{...f,body:' '},now))
 db.members[0].preferences={offers:true}
 assert.throws(()=>reserveCampaign(db,f,now),/audience/)
 db.members[0].preferences.offers=false
 const jobs=reserveCampaign(db,f,now)
 assert.deepEqual(jobs.map(j=>j.device.endpoint),['mock2'])
 assert.equal(jobs[0].payload.booking,true)
 assert.equal(jobs[0].payload.title,'Nailed !')
 assert.equal(db.campaigns[0].title,'Nailed !')
 assert.throws(()=>reserveCampaign(db,f,now+61000),/already/)
 assert.throws(()=>reserveCampaign(db,{...f,requestId:randomUUID()},now),/already/)
 assert.equal(db.campaigns.length,1)
})
test('A public request cannot trigger reminders',async()=>{
 const res={setHeader(){},end(){}}
 await reminders({method:'GET',headers:{}},res)
 assert.equal(res.statusCode,401)
})

test('A reset shows one temporary password, keeps account data, and revokes old access on completion',async()=>{
 const db=initial()
 const original=await authenticate(db,{phone,name,password:'original password',action:'join'},'test',now)
 const m=db.members[0],target={phone,code:m.code,resetId:null}
 const login=(password,newPassword,at=now)=>authenticate(db,{action:'clientLogin',phone,password,newPassword},'test',at)
 db.bookings=[visit({memberId:m.id})]
 for(let count=0;count<6;count++)stamp(db,{phone,count,delta:1})
 const {password,until}=await issueReset(db,target,now)
 assert.equal(until,now+900000)
 assert.equal(JSON.stringify(db).includes(password),false)
 const roster=rosterMember(db,m)
 assert.deepEqual(Object.keys(roster.passwordReset).sort(),['id','until'])
 assert.ok(!JSON.stringify(roster).includes(password))
 assert.ok(!JSON.stringify(profile(db,m,original.session)).includes('passwordReset'))
 await assert.rejects(issueReset(db,target,now),{status:409})
 assert.deepEqual(await login(password),{requiresPassword:true})
 assert.equal(memberFor(db,original.session,now),m)
 assert.equal(m.sessions.length,1)
 await assert.rejects(login(password,password),/different/)
 await assert.rejects(login(password,'short'),/8 characters/)
 const result=await login(password,'mynewkey')
 assert.notEqual(result.recovery,original.recovery)
 assert.equal(m.passwordReset,undefined)
 assert.equal(memberFor(db,original.session,now),undefined)
 assert.equal(memberFor(db,result.session,now),m)
 assert.equal(profile(db,m,result.session).member.appointments.length,1)
 assert.equal(m.coupons.length,1)
 assert.equal(await login(password,'newagain'),null)
 assert.equal(await login('original password'),null)
 assert.ok((await login('mynewkey')).session)
})

test('Temporary reset passwords expire, can be replaced or canceled, and never lock out the original client',async()=>{
 const db=initial()
 const original=await authenticate(db,{phone,name,password:'original password',action:'join'},'test',now)
 const m=db.members[0],target=()=>({phone,code:m.code,resetId:m.passwordReset?.id??null})
 const login=(password,at=now)=>authenticate(db,{action:'clientLogin',phone,password},'test',at)
 const first=await issueReset(db,target(),now)
 await assert.rejects(login(first.password,first.until),/expired/)
 const oldTarget=target()
 const second=await issueReset(db,oldTarget,now)
 assert.throws(()=>cancelReset(db,oldTarget),{status:409})
 assert.equal(await login(first.password),null)
 cancelReset(db,target())
 assert.equal(await login(second.password),null)
 const third=await issueReset(db,target(),now)
 assert.ok((await login('original password')).session)
 assert.equal(await login(third.password),null)
 const fourth=await issueReset(db,target(),now)
 const recovered=await authenticate(db,{phone,key:original.recovery,password:'other password',action:'recoverClient'},'test',now)
 assert.ok(recovered.recovery)
 assert.equal(await login(fourth.password),null)
})

test('Only the admin booking alert includes the submitted name with date, service and Eastern time',()=>{
 const visitInfo=visit({service:'Gel manicure',name:'Jamie   Example'})
 const alert=bookingAlert(visitInfo)
 assert.equal(alert.title,'Nailed !')
 assert.match(alert.body,/Jamie Example/)
 assert.match(alert.body,/Dec 28, 2026 at 10:00 AM ET · Gel manicure/)
 assert.doesNotMatch(JSON.stringify(alert),/2025550148|Private/)
 const db=clients()
 db.bookings=[{...visitInfo,memberId:2}]
 const reminders=reserveReminders(db,new Date(now))
 assert.doesNotMatch(JSON.stringify(reminders),/Jamie|Private/)
})

test('Green checks and promotion counts use the same live devices with no subscriptions or keys in the badge',()=>{
 const db=clients()
 db.members[0].devices.push({key:'k',subscription:{endpoint:'mock5'}},{key:'gone',subscription:{endpoint:'expired'}})
 db.members[1].devices.push({key:'k',subscription:{endpoint:'mock5'}})
 const {registered,messaging}=adminPushState(db,now)
 assert.deepEqual([...registered.entries()],[
  [1,{devices:2,weekly:true,offers:false}],
  [2,{devices:1,weekly:false,offers:true}]
 ])
 assert.equal(registered.size,messaging.subscribers)
 assert.equal([...registered.values()].filter(x=>x.offers).length,messaging.offers)
 assert.equal(registered.has(3),false)
 assert.equal(registered.has(4),false)
 db.members[0].devices=[]
 db.members[1].sessions=[]
 assert.equal(adminPushState(db,now).registered.size,0)
})
test('The push sender enforces the studio title for every device, including booking tests and custom messages',async()=>{
 const payloads=[{body:'Test',tag:'test'},{title:'Old title',body:'New promo',client:true},bookingAlert(visit({service:'Fill'}))]
 const received=[]
 await deliver(payloads.map(payload=>({device:{endpoint:'test'},payload})),async(d,p)=>received.push(JSON.parse(p)),{privateKey:'mock'})
 assert.deepEqual(received.map(p=>p.title),payloads.map(()=>'Nailed !'))
 assert.deepEqual(received.map(p=>p.body),payloads.map(p=>p.body))
})
