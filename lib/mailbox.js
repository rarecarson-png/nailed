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
 if(!pending?.key)return {}
 const verify=pending.proof&&pending.until>Date.now()?pending.owner:undefined
 return {pending:true,verify,url:pending.url}
}

// Never pass Google response bodies, deployment URLs, keys or codes to logs or errors.
const failures={
 access:'Google requires a sign-in. In Apps Script, open Deploy → Manage deployments → Edit. Set Execute as to Me and Who has access to Anyone, then deploy and retry.',
 link:'Google couldn’t find this web app. In Deploy → Manage deployments, copy the active Web app URL ending in /exec.',
 missing:'Google can’t find doPost. In Apps Script, select all of Code.gs, including myFunction, and replace it with the current script. Save and deploy a new version.',
 version:'Google didn’t return the Nailed response. Save the current script and update the web app under Deploy → Manage deployments → Edit → New version → Deploy.',
 key:'The deployed script uses a different key. Copy the current script, replace the code in your existing Google project and deploy a new version.',
 owner:'Google couldn’t identify the sender. Set Execute as to Me and authorize your business account.',
 permission:'The script could not send mail. Review the email permission in your Google project and authorize the deployment again.',
 quota:'The sender has reached its email limit. Try again after the quota resets.',
 busy:'Google is busy or taking too long. Wait 30 seconds and try again with the same URL.',
 legacy:'The script did not accept this setup. Copy the current script, save it in your Google project and deploy a new version. Check that it runs as Me.',
 network:'Nailed couldn’t reach Google. Wait 30 seconds and try again with the same URL.'
}
class MailError extends Error{
 constructor(reason){
   super(failures[reason])
   this.reason=reason
 }
}
function fail(reason){throw new MailError(reason)}
function responseStatus(response){
 if([401,403].includes(response.status))fail('access')
 if([404,410].includes(response.status))fail('link')
 if(response.status===429||response.status>=500)fail('busy')
}
export async function relay({url,key,owner},message,send=fetch){
 check(endpoint.test(url),'Paste the Google web app URL ending in /exec.')
 const body=JSON.stringify({...message,owner,at:Date.now()})
 const signature=createHmac('sha256',key).update(body).digest('base64')
 const signal=AbortSignal.timeout(14000)
 let response=await send(url,{method:'POST',body:JSON.stringify({body,signature}),redirect:'manual',signal,headers:{'Content-Type':'application/json'}})
 // Never forward a signed POST to a redirect. Google serves the result via GET.
 if([302,303].includes(response.status)){
   const target=response.headers.get('location')
   if(!target||!URL.canParse(target))fail('version')
   const location=new URL(target)
   if(location.origin==='https://accounts.google.com')fail('access')
   if(location.origin!=='https://script.googleusercontent.com'||location.username||location.password)fail('version')
   response=await send(location.href,{method:'GET',redirect:'manual',signal})
 }
 responseStatus(response)
 if(!response.ok)fail('version')
 const raw=await response.text()
 let data
 try{data=JSON.parse(raw)}catch{
   if(/Script function not found:\s*doPost|doPost is not defined/i.test(raw))fail('missing')
   if(/Authorization is required|do not have permission to call|insufficient authentication scopes/i.test(raw))fail('permission')
   if(/accounts\.google\.com\/(?:ServiceLogin|v3\/signin)/i.test(raw))fail('access')
   fail('version')
 }
 if(data?.quota)fail('quota')
 if(['key','permission','owner','busy','version'].includes(data?.reason))fail(data.reason)
 if(data&&Object.keys(data).length===0)fail('legacy')
 if(data?.ok!==true||data.id!==message.id)fail('version')
 if(!data.owner||(owner&&owner!==data.owner))fail('owner')
 return data.owner
}
export function startMailbox(db,replace=false){
 check(!db.mail,'Disconnect the current sender first.',409)
 // Keep the pending deployment paired when the admin switches devices or
 // requests a fresh code. Only a deliberate reset replaces the script key.
 if(replace||!db.mailSetup?.key)db.mailSetup={key:token()}
 return {script:senderScript(db.mailSetup.key)}
}
function deploymentUrl(value){
 const url=String(value||'').trim().replace(/\/$/,'')
 check(endpoint.test(url),'Paste the full Web app URL from Google ending in /exec.')
 return url
}
function failureReason(error){
 return error instanceof MailError?error.reason:error?.name==='TimeoutError'?'busy':'network'
}
function reportFailure(reason){
 console.warn('Nailed sender check failed',reason)
 check(false,failures[reason],422)
}
// A signed empty batch tests the deployed script without sending a message,
// issuing a code, replacing the key or changing a pending verification.
export async function checkMailbox(db,f,post=relay){
 const setup=db.mailSetup
 check(setup?.key&&!db.mail,'Reopen Appointment emails to check the current sender.',409)
 const url=deploymentUrl(f.url)
 try{
   const owner=await post({key:setup.key,url},{id:randomUUID(),messages:[]})
   try{recipient(owner)}catch{fail('owner')}
   return {connected:true}
 }catch(error){reportFailure(failureReason(error))}
}
export async function requestCode(update,authorize,f,post=relay){
 const code=String(randomInt(100000,1000000)),id=randomUUID()
 const setup=await update(db=>{
   authorize(db)
   const s=db.mailSetup
   check(s?.key&&!db.mail,'Reopen Appointment emails and start setup again.',409)
   const url=deploymentUrl(f.url)
   check(!s.sent||Date.now()-s.sent>=30000,'Wait 30 seconds to request a new code.',429)
   db.mailSetup={key:s.key,sent:Date.now(),id,url}
   return {key:s.key,url}
 })
 let owner
 try{owner=recipient(await post(setup,{code,id}))}
 catch(error){
   let reason=failureReason(error)
   if(reason==='legacy'){
     // Older scripts returned {} for both an unpaired key and a mail error.
     // An empty batch tests the pairing without sending another email.
     try{
       await post(setup,{id:randomUUID(),messages:[]})
       reason='permission'
     }catch{}
   }
   reportFailure(reason)
 }
 return update(db=>{
   authorize(db)
   const s=db.mailSetup
   check(s?.id===id&&!db.mail,'Setup changed. Reopen Appointment emails.',409)
   Object.assign(s,{owner,proof:hash(s.key+code),until:Date.now()+600000,attempts:0})
   return mailboxStatus(db)
 })
}
export function confirmMailbox(db,code){
 const s=db.mailSetup
 check(s?.proof&&s.until>Date.now()&&!db.mail,'Code expired. Request a new email code.',409)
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
