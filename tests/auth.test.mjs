import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {TOTP} from 'otpauth'
import {beginLogin,completeLogin,isAdmin,verifyResetCode} from '../lib/auth.js'
import {hash} from '../lib/rules.js'
import {initial} from '../lib/storage.js'
import {publicData} from '../public/model.js'
const f={code:'temporary-owner-code',password:'example password for local testing'}
const t=Date.now()
process.env.NAILED_MFA_KEY=randomBytes(32).toString('base64url')
process.env.NAILED_SETUP_HASH=hash(f.code)
const otp=(p,now)=>new TOTP({secret:p.secret}).generate({timestamp:now})
test('a password alone grants no access and enrollment requires a fresh OTP',async()=>{
 const db=initial()
 const start=await beginLogin(db,f,'local',t)
 assert.ok(start.qr.startsWith('data:image/png;base64,'))
 assert.ok(!JSON.stringify(db).includes(start.secret))
 assert.equal(db.account,null)
 assert.equal(isAdmin(db,start.challenge),false)
 assert.equal(await completeLogin(db,start.challenge,{value:'missing'},t),null)
 const value=otp(start,t)
 const auth=await completeLogin(db,start.challenge,{value},t)
 assert.ok(isAdmin(db,auth.session))
 assert.equal(auth.codes.length,8)
 assert.equal(db.challenges.length,0)
 for(const s of [start.secret,auth.codes[0],auth.session])assert.ok(!JSON.stringify(db).includes(s))
 assert.deepEqual(Object.keys(publicData(db)).sort(),['busy','config','now'])
 await assert.rejects(()=>completeLogin(db,start.challenge,{value},t))
 const next=await beginLogin(db,{password:f.password},'local',t)
 assert.equal(next.enroll,false)
 assert.equal(next.secret,undefined)
 assert.equal(await completeLogin(db,next.challenge,{value},t),null)
 const auth2=await completeLogin(db,next.challenge,{value:otp(start,t+60000)},t+60000)
 assert.ok(isAdmin(db,auth2.session))
 const expired=await beginLogin(db,f,'local',t)
 await assert.rejects(()=>completeLogin(db,expired.challenge,{value},t+610000))
})
test('backup recovery requires the password, replaces the pairing and revokes previous sessions',async()=>{
 const db=initial()
 const first=await beginLogin(db,f,'local',t)
 const a=await completeLogin(db,first.challenge,{value:otp(first,t)},t)
 const recovery={recovery:true,value:a.codes[0]}
 await assert.rejects(()=>completeLogin(db,'',recovery,t))
 const second=await beginLogin(db,f,'local',t)
 const rekey=await completeLogin(db,second.challenge,recovery,t)
 assert.ok(rekey.enroll)
 assert.equal(isAdmin(db,rekey.challenge),false)
 const newAuth=await completeLogin(db,rekey.challenge,{value:otp(rekey,t)},t)
 assert.ok(isAdmin(db,newAuth.session))
 assert.equal(isAdmin(db,a.session),false)
 const third=await beginLogin(db,f,'local',t)
 assert.equal(await completeLogin(db,third.challenge,recovery,t),null)
})
test('existing owner password is kept, old sessions fail closed, and OTP attempts are limited',async()=>{
 const db=initial()
 const setup=await beginLogin(db,f,'local',t)
 db.account=db.challenges[0].owner
 db.challenges=[]
 db.sessions=[{key:hash('old'),until:t+3600000}]
 assert.equal(isAdmin(db,'old'),false)
 const first=await beginLogin(db,{password:f.password},'local',t)
 assert.ok(first.enroll)
 for(let i=0;i<6;i++)assert.equal(await completeLogin(db,first.challenge,{value:''},t),null)
 await assert.rejects(()=>beginLogin(db,f,'local',t),{status:429})
 const next=await beginLogin(db,f,'local',t+960000)
 assert.ok(next.enroll)
})


test('Reset requires an owner session and a fresh authenticator code and enforces attempt limits',async()=>{
 const db=initial()
 const start=await beginLogin(db,f,'test',t)
 const used=otp(start,t)
 const {session}=await completeLogin(db,start.challenge,{value:used},t)
 const fresh=otp(start,t+60000)
 assert.throws(()=>verifyResetCode(db,'',fresh,t+60000),{status:401})
 assert.equal(verifyResetCode(db,session,used,t),null)
 assert.equal(verifyResetCode(db,session,fresh,t+60000),true)
 assert.equal(verifyResetCode(db,session,fresh,t+60000),null)
 for(let i=0;i<5;i++)assert.equal(verifyResetCode(db,session,'bad',t+60000),null)
 assert.throws(()=>verifyResetCode(db,session,otp(start,t+120000),t+120000),{status:429})
})
