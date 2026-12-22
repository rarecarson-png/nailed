import {randomBytes,createCipheriv,createDecipheriv,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {Secret,TOTP} from 'otpauth'
import QRCode from 'qrcode'
import {check,token,hash} from './rules.js'

const derive=promisify(scrypt)
export const lifetime=30*86400
export const challengeLifetime=600
const period=30
const makeTOTP=secret=>new TOTP({issuer:'Nailed',label:'Aniyah Admin',algorithm:'SHA1',digits:6,period,secret})
const enrollmentKey=()=>{
 const key=Buffer.from(process.env.NAILED_MFA_KEY||'','base64url')
 check(key.length===32,'Authenticator setup is temporarily unavailable.',503)
 return key
}
function protect(secret){
 const iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',enrollmentKey(),iv)
 const data=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()])
 return [iv,cipher.getAuthTag(),data].map(b=>b.toString('base64url'))
}
function reveal(parts){
 const [iv,tag,data]=parts.map(x=>Buffer.from(x,'base64url'))
 const cipher=createDecipheriv('aes-256-gcm',enrollmentKey(),iv)
 cipher.setAuthTag(tag)
 return Buffer.concat([cipher.update(data),cipher.final()]).toString('utf8')
}
export const isAdmin=(db,s)=>Boolean(s&&db.account?.mfa&&db.sessions.some(x=>x.mfa===true&&x.key===hash(s)&&x.until>Date.now()))
function pending(db,now,data={}){
 db.challenges=(db.challenges||[]).filter(x=>x.until>now).slice(-3)
 const challenge=token()
 const entry={key:hash(challenge),until:now+challengeLifetime*1000,...data}
 db.challenges.push(entry)
 return {entry,challenge}
}
async function enroll(db,now,data){
 const secret=new Secret({size:20}).base32
 const {challenge}=pending(db,now,{...data,seed:protect(secret)})
 const qr=await QRCode.toDataURL(makeTOTP(secret).toString(),{width:336,margin:4,errorCorrectionLevel:'M'})
 return {challenge,enroll:true,qr,secret}
}
function permit(db,now){
 const a=db.otpAttempts
 check(!a||a.exp<=now||a.count<6,'Too many codes tried. Wait 15 minutes before trying again.',429)
}
function failedCode(db,now){
 if(!db.otpAttempts||db.otpAttempts.exp<=now)db.otpAttempts={count:0,exp:now+900000}
 db.otpAttempts.count++
 return null
}
// A client reset requires a new authenticator code in addition to the owner session.
export function verifyResetCode(db,session,value,now=Date.now()){
 check(isAdmin(db,session),'Please sign in to the studio.',401)
 permit(db,now)
 const current=db.account.mfa
 const otp=makeTOTP(reveal(current.seed))
 const delta=typeof value==='string'&&/^\d{6}$/.test(value)?otp.validate({token:value,timestamp:now,window:1}):null
 if(delta===null)return failedCode(db,now)
 const counter=otp.counter({timestamp:now})+delta
 if(counter<=current.last)return failedCode(db,now)
 current.last=counter
 delete db.otpAttempts
 return true
}
export async function beginLogin(db,f,ip,now=Date.now()){
 enrollmentKey()
 db.attempts=Object.fromEntries(Object.entries(db.attempts).filter(([,v])=>v.exp>now))
 const a=db.attempts[ip]??={count:0,exp:now+900000}
 check(a.count<8,'Too many sign-in attempts. Try again in 15 minutes.',429)
 const pass=f.password
 check(typeof pass==='string'&&pass.length<=180&&pass.length>=12,'Use a password of at least 12 characters.')
 let owner
 if(db.account){
  const key=await derive(pass,db.account.salt,64)
  if(!timingSafeEqual(key,Buffer.from(db.account.key,'hex'))){a.count++;return null}
 }else{
  check(process.env.NAILED_SETUP_HASH,'Owner setup is unavailable.',503)
  if(typeof f.code!=='string'||hash(f.code.trim())!==process.env.NAILED_SETUP_HASH){a.count++;return null}
  const salt=token()
  owner={salt,key:(await derive(pass,salt,64)).toString('hex')}
 }
 delete db.attempts[ip]
 permit(db,now)
 if(!db.account?.mfa)return enroll(db,now,{owner})
 return {challenge:pending(db,now).challenge,enroll:false}
}
export async function completeLogin(db,challenge,f,now=Date.now()){
 const entry=challenge&&db.challenges?.find(x=>x.key===hash(challenge)&&x.until>now)
 check(entry,'This sign-in expired. Start again with your password.',401)
 permit(db,now)
 const fail=()=>failedCode(db,now)
 const value=String(f.value??'').trim()
 const current=db.account?.mfa
 if(f.recovery===true){
  check(current&&!entry.seed,'Start again with your password.',401)
  const code=value.replace(/[\s-]/g,'').toUpperCase()
  const i=current.recovery.indexOf(hash(code))
  if(!/^[A-F0-9]{20}$/.test(code)||i<0)return fail()
  current.recovery.splice(i,1)
  db.challenges=[]
  delete db.otpAttempts
  // Keep the existing pairing until a code from the replacement phone succeeds.
  return enroll(db,now,{repair:true})
 }
 if(!/^\d{6}$/.test(value))return fail()
 if(entry.seed){
  check(entry.repair?!!current:!current,'This setup was replaced. Sign in again.',401)
 }else check(current,'Please start setup again.',401)
 const otp=makeTOTP(reveal(entry.seed??current.seed))
 const delta=otp.validate({token:value,timestamp:now,window:1})
 const counter=otp.counter({timestamp:now})+delta
 if(delta===null||(!entry.seed&&counter<=current.last))return fail()
 let codes
 if(entry.seed){
  codes=Array.from({length:8},()=>randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g).join('-'))
  if(entry.owner)db.account=entry.owner
  db.account.mfa={seed:entry.seed,recovery:codes.map(x=>hash(x.replaceAll('-','')))}
  db.sessions=[]
  db.challenges=[]
  if(entry.repair)db.devices=[]
 }else db.challenges=db.challenges.filter(x=>x!==entry)
 db.account.mfa.last=counter
 delete db.otpAttempts
 const session=token()
 db.sessions=db.sessions.filter(x=>x.mfa===true&&x.until>now).slice(-7)
 db.sessions.push({key:hash(session),mfa:true,until:now+lifetime*1000})
 return {session,codes}
}

