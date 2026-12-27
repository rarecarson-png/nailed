import {createHmac,randomInt,randomUUID} from 'node:crypto'
import {check,hash,token} from './rules.js'
import {senderScript} from './google-script.js'

const endpoint=/^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,300}\/exec$/
const email=/^[A-Za-z0-9_+.%'-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/
export function recipient(value){
 const address=typeof value==='string'?value.trim():''
 check(address.length<=254&&email.test(address)&&!address.includes('..')&&!address.startsWith('.')&&!address.includes('.@')&&address.indexOf('@')<=64,'Enter one valid email for this appointment.')
 return address
}
export function mailboxStatus(db){
 const pending=db.mailSetup
 if(db.mail)return {owner:db.mail.owner,waiting:Object.keys(db.mailJobs||{}).length}
 if(pending?.until>Date.now())return {pending:true,verify:pending.owner}
 return {}
}

export async function relay({url,key,owner},message,send=fetch){
 check(endpoint.test(url),'Paste the Google web app URL ending in /exec.')
 const body=JSON.stringify({...message,owner,at:Date.now()})
 const signature=createHmac('sha256',key).update(body).digest('base64')
 const signal=AbortSignal.timeout(14000)
 let response=await send(url,{method:'POST',body:JSON.stringify({body,signature}),redirect:'manual',signal,headers:{'Content-Type':'application/json'}})
 // Apps Script serves ContentService results from a one-time read URL.
 if([302,303].includes(response.status)){
   const location=new URL(response.headers.get('location'))
   check(location.origin==='https://script.googleusercontent.com'&&!location.username&&!location.password,'Allow access to the deployed Google web app.')
   response=await send(location.href,{method:'GET',redirect:'error',signal})
 }
 const data=await response.json()
 if(!response.ok||!data?.ok||data.id!==message.id||(owner&&owner!==data.owner))throw Error('Mailbox unavailable')
 return data.owner
}
export function startMailbox(db){
 check(!db.mail,'Disconnect the current sender first.',409)
 const key=token()
 db.mailSetup={key,until:Date.now()+3600000}
 return {script:senderScript(key)}
}
export async function requestCode(update,authorize,f,post=relay){
 const url=String(f.url||'').trim(),code=String(randomInt(100000,1000000)),id=randomUUID()
 const setup=await update(db=>{
   authorize(db)
   const s=db.mailSetup
   check(s&&s.until>Date.now()&&!db.mail,'Start the email setup again.',409)
   check(endpoint.test(url),'Use the web app URL ending in /exec.')
   check(!s.sent||Date.now()-s.sent>=30000,'Wait 30 seconds to request a new code.',429)
   s.sent=Date.now()
   s.id=id
   return {key:s.key,url}
 })
 let owner
 try{owner=recipient(await post(setup,{code,id}))}
 catch{check(false,'Couldn’t verify Google. Check the deployment URL, access setting and sender permissions. Then try again.',422)}
 return update(db=>{
   authorize(db)
   const s=db.mailSetup
   check(s?.id===id&&!db.mail,'Start setup again.',409)
   Object.assign(s,{owner,url,proof:hash(s.key+code),until:Date.now()+600000,attempts:0})
   return mailboxStatus(db)
 })
}
export function confirmMailbox(db,code){
 const s=db.mailSetup
 check(s?.proof&&s.until>Date.now()&&!db.mail,'Code expired. Start setup again.',409)
 if(typeof code!=='string'||hash(s.key+code)!==s.proof){
   if(++s.attempts>=5)delete db.mailSetup
   return null
 }
 db.mail={owner:s.owner,key:s.key,url:s.url}
 delete db.mailSetup
 return mailboxStatus(db)
}
export function stopMailbox(db){
 delete db.mail
 delete db.mailSetup
 delete db.mailJobs
 return {}
}
