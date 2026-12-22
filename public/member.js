import {$,api,esc,icon,show,modal,toast,summary,sms} from './ui.js'
import {clientPasswordMin,formatted,splitVisits,dateLabel,time} from './model.js'
import {stars,filled,couponTitle} from './rewards.js'

import {notifications,standalone} from './notifications.js'

const invite=new URLSearchParams(location.search).get('ref')?.trim().toUpperCase().slice(0,8)||''
let member,vapid,config,recovery,requested=false
let resume,wantsAlerts=false
document.addEventListener('join-booking',event=>{resume=event.detail.resume;signup(event.detail.kind)})
modal.addEventListener('close',()=>{
 resume=null;wantsAlerts=false
 if(!modal.open&&modal.querySelector('#joinForm'))modal.replaceChildren()
})
function describe(){
 return 'Friends who sign up with your code get 15% off their first appointment. You earn 25% off for every five friends who join.'
}
export function loyaltyCard(m){
 return `<div class="stamp-card"><div class="row"><strong>${m?'My loyalty card':'Loyalty rewards'}</strong>${stars(m?.stamps||0)}</div><p>${m?filled(m.stamps)+' of 6 stars · Earn 15% off at six.':'Join to track your stars. Earn 15% off at six.'}</p>${m?'':accountButtons}</div>`
}
const accountButtons='<div class="account-pair"><button type="button" class="small primary" data-account>Join now</button><button type="button" class="small secondary" data-account="clientLogin">Sign in</button></div>'
const alerts=notifications({
 signedIn:()=>!!member,key:()=>vapid,memberEnabled:()=>member?.alerts,guestButtons:accountButtons,preferences:()=>member?.preferences,setPreferences:p=>{if(member)member.preferences=p},
 changed:enabled=>{if(member)member.alerts=enabled;$('#joinCard').hidden=true}
})
function homeCard(){
 alerts.refresh()
 $('#accountLabel').textContent=member?'My Nailed':'Join now'
 $('#signInLink').hidden=!!member
 document.dispatchEvent(new Event('nailed-member'))
 const card=$('#memberHome')
 card.hidden=!member
 card.innerHTML=member?`<button class="wrap" data-account><span>My Nailed</span>${stars(member.stamps)}<span>${filled(member.stamps)}/6 <span class="more-text">stars · 15% off at six</span></span><strong>${member.coupons.length} coupon${member.coupons.length===1?'':'s'} ${icon('chevron-right')}</strong></button>`:''
}
function done(){
 try{return Number(localStorage.getItem('nailed.prompt'))>Date.now()}catch{return false}
}
function dismiss(){
 $('#joinCard').hidden=true
 try{localStorage.setItem('nailed.prompt',String(Date.now()+7*86400000))}catch{}
}
export function promptClient(){
 const card=$('#joinCard')
 if(!config||config.announcements.joinPrompt===false||(config.announcements.bookingDialog===false&&config.announcements.joinPrompt!==true)||done()||requested||modal.open||location.hash||location.pathname==='/book')return
 if(alerts.on())return
 card.innerHTML=`<button type="button" class="round" data-hide-invite aria-label="Dismiss">${icon('x')}</button>
  <h3>${member?'Stay updated':'Join Nailed'}</h3>
  <p>${member?'Get promotions and messages from Aniyah, appointment changes and reminders, and weekly fill-in reminders.':'Earn 15% off with six stars, invite friends for 25% off, and get booking alerts.'}</p>
  ${member?'':accountButtons}
  ${standalone()?alerts.button('primary small'):'<button class="line-link" data-install>'+icon('smartphone')+' Add to Home Screen</button>'}`
 card.hidden=false
}
export async function memberLoad(c){
 config=c
 const r=await fetch('/api/studio?member=1',{cache:'no-store'})
 if(!r.ok)throw Error('Your account could not load. Please try again.')
 const data=await r.json()
 member=data.member;vapid=data.vapid;homeCard()
 if(member||config.announcements.joinPrompt===false)$('#joinCard').hidden=true
 return member
}
export function memberInit(c){
 config=c
 if(location.hash==='#signin'){openAccount('clientLogin');return true}
 if(location.hash==='#account'||invite){openAccount();return true}
 memberLoad(c).then(()=>setTimeout(promptClient,2500)).catch(()=>{})
 return false
}
export const bookingMember=()=>member
export function couponOptions(coupon){
 if(!member?.coupons.length)return ''
 if(member.coupons.some(x=>x.type==='welcome'))return '<p class="summary">Your friend code automatically takes 15% off your first appointment. The deposit and any travel fee stay the same.</p>'
 return `<label class="coupon-select">My coupons<select id="myCoupon"><option value="">Save for later</option>${member.coupons.map(x=>`<option value="${x.id}" ${x.id===coupon?'selected':''}>${couponTitle[x.type]}</option>`).join('')}</select></label><p>One coupon per visit. Travel fees and your deposit stay the same.</p>`
}
function shareURL(){return location.origin+'/?ref='+member.code}
async function copy(value){
 try{await navigator.clipboard.writeText(value);toast('Copied')}catch{prompt('Copy this text',value)}
}
function signup(kind='join',temporary=null){
 const joining=kind==='join',reset=kind==='recoverClient'
 const phone=temporary?.phone??$('#joinForm [name=phone]')?.value??''
 const title=temporary?'Choose your password':joining?'Join Nailed':reset?'Reset password':'Welcome back'
 const intro=temporary?'Your temporary password worked. Set a private password to finish signing in.':
  joining?'Sign up with a friend’s code for 15% off your first appointment. Earn 25% off for every five friends who join with your code.':
  reset?'Enter the recovery key you saved when you set up your account or last reset your password.':'Sign in to see your appointments and rewards.'
 show(`<div class="eyebrow">My Nailed</div><h2>${title}</h2>
 <p>${intro}</p>
 <form id="joinForm">
 ${joining?'<label>Full name<input name="name" required autocomplete="name" minlength="2" maxlength="70"></label>':''}
 <label>Mobile number<input name="phone" type="tel" required maxlength="20" autocomplete="username" placeholder="(555) 555-0123" value="${esc(phone)}" ${temporary?'readonly':''}></label>
 ${reset?'<label>Recovery key<input name="key" required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="Paste your recovery key"></label>':''}
 <label>${reset||temporary?'New password':'Password'}<input name="password" type="password" required minlength="${clientPasswordMin}" maxlength="180" autocomplete="${kind==='clientLogin'&&!temporary?'current-password':'new-password'}" placeholder="At least ${clientPasswordMin} characters"></label>
 ${temporary?'<label>Repeat new password<input name="repeat" type="password" required maxlength="180" autocomplete="new-password"></label>':''}
 ${joining?`<label>Referral code (optional)<input name="ref" autocomplete="off" maxlength="8" value="${esc(invite)}" placeholder="Friend’s code"></label>`:''}
 <p class="error" role="alert"></p><button type="submit" class="primary">${temporary?'Save password and sign in':joining?'Create account':reset?'Reset password':'Sign in'} ${icon('arrow-right')}</button>
 </form><div class="member-links"><button class="line-link" data-auth="${joining||reset||temporary?'clientLogin':'join'}">${joining?'Already a member? Sign in':reset||temporary?'Back to sign in':'Create account'}</button>
 ${kind==='clientLogin'&&!temporary?'<button data-auth="recoverClient" class="line-link">Forgot password?</button>':''}</div>
 ${reset?`<div class="login-help">
 <p>Can’t find your recovery key or still having trouble?</p>
 <a class="secondary" href="${sms(config.phone,'Hi Aniyah! I need help resetting my Nailed password. Can you help me get back into my account?')}">${icon('message-circle')} Need extra help? Text Aniyah</a>
 <span>${formatted(config.phone)}</span></div>`:''}`)
 $('#joinForm').onsubmit=async e=>{
  e.preventDefault()
  const form=e.target,button=form.querySelector('button')
  button.disabled=true;button.textContent='One moment…'
  try{
   const values=Object.fromEntries(new FormData(form))
   if(temporary&&values.repeat!==values.password)throw Error('The passwords don’t match.')
   const result=await api(temporary?{...temporary,action:'clientLogin',newPassword:values.password}:{...values,action:kind})
   if(result.requiresPassword){
     form.reset()
     if(form.isConnected&&modal.open)signup('clientLogin',values)
     return
   }
   recovery=result.recovery;form.reset()
   if(invite)history.replaceState(null,'','/')
   await memberLoad(config)
   if(form.isConnected){
    if(resume&&!recovery){const finish=resume;resume=null;return finish(member)}
    if(wantsAlerts&&!recovery){wantsAlerts=false;return alerts.open()}
    if(!recovery&&location.hash==='#appointments')return modal.close()
    account()
    if(reset)toast('Password reset. You’re signed in.')
   }
  }catch(err){
   const message=form.querySelector('.error')
   message.textContent=reset&&err.status===401?'Check your mobile number and recovery key, or tap Need extra help below.':err.message
   button.disabled=false;button.textContent='Try again'
   if(reset&&form.isConnected)message.scrollIntoView({block:'nearest'})
  }
 }
}
const progress=(n,label)=>`<div class="reward-progress"><div class="row"><span>${label}</span><strong>${n%5} / 5</strong></div><div>${Array.from({length:5},(_,i)=>`<i class="${i<n%5?'earned':''}"></i>`).join('')}</div></div>`
function account(kind='join'){
 if(!member)return signup(kind)
 const {name,code,coupons,appointments,referrals}=member
 const {upcoming:[next]}=splitVisits(appointments)

 const entry=b=>`<div class="member-visit"><div class="eyebrow">${esc(b.status)} · ${b.id.slice(0,8)}</div>${summary(b)}
 ${b.status==='Pending'?`<a class="line-link" href="${sms(config.phone,'Hi Aniyah! Please send the deposit and address details for my booking '+b.id.slice(0,8)+'.')}">Text Aniyah for the deposit and address ${icon('arrow-up-right')}</a>`:''}</div>`
 show(`<div class="eyebrow">My Nailed · ${formatted(member.phone)}</div><h2>Hi, ${esc(name.split(' ')[0])}</h2>
 ${recovery?`<div class="recovery"><b>Save your recovery key</b><p>You’ll need this if you forget your password. Store it privately.</p><code>${recovery}</code><div class="row"><button data-copy-key class="line-link">Copy key</button><button data-hide-key class="line-link">I saved it</button></div></div>`:''}
 <button type="button" class="open-visits" data-visits>${icon('calendar-days')}<span><strong>My appointments</strong>${next?'<small>Next · '+dateLabel(next.date,{weekday:'short',month:'short',day:'numeric'})+' at '+time(next.start)+' ET</small>':''}</span>${icon('chevron-right')}</button>
 ${alerts.button('secondary account-notify')}
 <div class="reward-pass"><div class="row"><b>My referral code</b><button data-copy-ref>${code} ${icon('copy')}</button></div>
 ${progress(referrals,'Next 25% coupon')}
 <p>${referrals} referral signup${referrals===1?'':'s'} so far</p>
 <button class="secondary" data-share>Share my link ${icon('arrow-up-right')}</button></div>
 <p>${describe()}</p>${loyaltyCard(member)}
 <h3 class="member-heading">Coupons (${coupons.length})</h3>
 ${coupons.length?coupons.map(x=>`<div class="my-coupon">${icon('gem')} ${couponTitle[x.type]}</div>`).join('')+(coupons.some(x=>x.type==='welcome')?'<p>Your first appointment discount applies automatically.</p>':'<p>Choose a coupon when you customize your service.</p>'):'<p>Your earned coupons will appear here.</p>'}
 ${resume?'<button class="primary" data-resume>Continue my booking</button>':`<button class="primary" data-book>Book appointment ${icon('arrow-up-right')}</button>`}
 ${next?'<h3 class="member-heading">Next appointment</h3>'+entry(next):''}
 <div class="member-links"><button data-signout class="line-link">Sign out</button><button class="line-link" data-account>Refresh</button></div>`)
}
export async function openAccount(kind='join'){
 requested=true;$('#joinCard').hidden=true
 show('<h2>My Nailed</h2><p>Checking your account…</p>')
 const title=modal.querySelector('h2')
 try{await memberLoad(config);if(modal.open&&title.isConnected)account(kind)}
 catch(e){if(modal.open&&title.isConnected)show('<h2>My Nailed</h2><p>'+esc(e.message)+'</p><button class="primary" data-account="'+kind+'">Try again</button>')}
}
document.addEventListener('click',async e=>{
 const target=e.target.closest('button')
 if(!target)return
 const d=target.dataset
 // The installation guide must be available on the first tap, even while
 // the public schedule and account are still loading.
 if(!config){
   if('notify' in d||'install' in d){requested=true;return alerts.open(true)}
   return
 }
 try{
  if('resume' in d&&resume){const finish=resume;resume=null;return finish(member)}
  if('hideInvite' in d)return dismiss()
  if('account' in d){
   wantsAlerts=!member&&!!target.closest('#pushSetup')
   return openAccount(d.account==='clientLogin'?'clientLogin':'join')
  }
  if('install' in d||'notify' in d){
   requested=true
   if(!target.closest('#joinCard')||!member)$('#joinCard').hidden=true
   if('install' in d)return alerts.open(true)
   return alerts.allow(target)
  }
  if('auth' in d)return signup(d.auth)
  if('hideKey' in d){recovery=null;return $('.recovery')?.remove()}
  if('copyKey' in d)return copy(recovery)
  if('copyRef' in d)return copy(member.code)
  if('share' in d){
   const url=shareURL()
   if(navigator.share)await navigator.share({title:'Nailed by Niyah',text:'Use my code '+member.code+' to join Nailed by Niyah and get 15% off your first appointment.',url})
   else await copy(url)
  }
  if('signout' in d){
   await api({action:'clientLogout'});member=null;recovery=null;homeCard()
   try{localStorage.removeItem('nailed.latest')}catch{}
   $('#saved').innerHTML=''
   modal.close();toast('Signed out')
  }
 }catch(error){
  target.disabled=false
  if(error.name==='AbortError')return
  if(target.isConnected&&$('#modal .error'))$('#modal .error').textContent=error.message
  else toast(error.message)
 }
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&config&&member&&!modal.open)memberLoad(config).catch(()=>{})})
setInterval(()=>{if(!document.hidden&&config&&member&&!modal.open)memberLoad(config).catch(()=>{})},45000)
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='my-nailed'&&!modal.open)document.dispatchEvent(new Event('nailed-visits'))})

export function updatePrompt(c){
 config=c
 if(c.announcements.joinPrompt===false||c.announcements.bookingDialog===false&&c.announcements.joinPrompt!==true)$('#joinCard').hidden=true
}
