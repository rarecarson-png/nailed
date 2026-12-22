import {$,api,esc,icon,show,modal,toast,summary,sms} from './ui.js'
import {formatted} from './model.js'
import {stars,filled,couponTitle} from './rewards.js'

const invite=new URLSearchParams(location.search).get('ref')?.trim().toUpperCase().slice(0,8)||''
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
let member,vapid,config,installPrompt,recovery,requested=false
let resume
document.addEventListener('join-booking',event=>{resume=event.detail.resume;signup()})
modal.addEventListener('close',()=>{resume=null})
const reg='serviceWorker' in navigator?navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null):Promise.resolve(null)
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e})
window.addEventListener('appinstalled',()=>{installPrompt=null;toast('Nailed added to your device')})
function describe(){
 return 'Friends who sign up with your code get 15% off their first appointment. You earn 25% off for every five friends who join.'
}
export function loyaltyCard(m){
 return `<div class="stamp-card"><div class="row"><strong>${m?'My loyalty card':'Loyalty rewards'}</strong>${stars(m?.stamps||0)}</div><p>${m?filled(m.stamps)+' of 6 stars · Earn 15% off at six.':'Join to track your stars. Earn 15% off at six.'}</p>${m?'':'<button class="line-link" data-account>Join Nailed</button>'}</div>`
}
function homeCard(){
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
 if(member&&member.alerts)return
 card.innerHTML=`<button type="button" class="round" data-hide-invite aria-label="Dismiss">${icon('x')}</button>
  <h3>${member?'Stay updated':'Join Nailed'}</h3>
  <p>${member?'Get appointment updates and coupon alerts.':'Earn 15% off with six stars, invite friends for 25% off, and get booking alerts.'}</p>
  <div>${member?'':`<button class="small primary" data-account>Create account</button>`}
  <button class="line-link" data-install>${icon('smartphone')}${standalone()?'Notifications':'Add to Home Screen'}</button></div>`
 card.hidden=false
}
function notificationAllowed(){return 'Notification'in window&&Notification.permission==='granted'}
export async function memberLoad(c){
 config=c
 const r=await fetch('/api/studio?member=1',{cache:'no-store'})
 if(!r.ok)throw Error('Your account could not load. Please try again.')
 const data=await r.json()
 member=data.member;vapid=data.vapid;homeCard()
 $('#accountLabel').textContent=member?'My Nailed':'Join'
 $('.member-link').setAttribute('aria-label',member?'My Nailed':'Join or sign in')
 if(member||config.announcements.joinPrompt===false)$('#joinCard').hidden=true
 return member
}
export function memberInit(c){
 config=c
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
function signup(kind='join'){
 const joining=kind==='join',reset=kind==='recoverClient'
 const title=joining?'Join Nailed':reset?'Reset password':'Welcome back'
 show(`<div class="eyebrow">My Nailed</div><h2>${title}</h2>
 <p>${joining?'Sign up with a friend’s code for 15% off your first appointment. Earn 25% off for every five friends who join with your code.':reset?'Enter your private recovery key and a new password.':'Sign in to see your appointments and rewards.'}</p>
 <form id="joinForm">
 ${joining?'<label>Full name<input name="name" required autocomplete="name" minlength="2" maxlength="70"></label>':''}
 <label>Mobile number<input name="phone" type="tel" required maxlength="20" autocomplete="username" placeholder="(555) 555-0123"></label>
 ${reset?'<label>Recovery key<input name="key" required autocomplete="off" maxlength="32"></label>':''}
 <label>${reset?'New password':'Password'}<input name="password" type="password" required minlength="12" maxlength="180" autocomplete="${kind==='clientLogin'?'current-password':'new-password'}" placeholder="At least 12 characters"></label>
 ${joining?`<label>Referral code (optional)<input name="ref" autocomplete="off" maxlength="8" value="${esc(invite)}" placeholder="Friend’s code"></label>`:''}
 <p class="error" role="alert"></p><button type="submit" class="primary">${joining?'Create account':reset?'Reset password':'Sign in'} ${icon('arrow-right')}</button>
 </form><div class="member-links"><button class="line-link" data-auth="${joining||reset?'clientLogin':'join'}">${joining?'Already a member? Sign in':reset?'Back to sign in':'Create account'}</button>
 ${kind==='clientLogin'?'<button data-auth="recoverClient" class="line-link">Forgot password?</button>':''}</div>`)
 $('#joinForm').onsubmit=async e=>{
  e.preventDefault()
  const form=e.target,button=form.querySelector('button')
  button.disabled=true;button.textContent='One moment…'
  try{
   const result=await api({...Object.fromEntries(new FormData(form)),action:kind})
   recovery=result.recovery;form.reset()
   if(invite)history.replaceState(null,'','/')
   await memberLoad(config)
   if(form.isConnected){
    if(resume&&!recovery){const finish=resume;resume=null;return finish(member)}
    account()
   }
  }catch(err){form.querySelector('.error').textContent=err.message;button.disabled=false;button.textContent='Try again'}
 }
}
const progress=(n,label)=>`<div class="reward-progress"><div class="row"><span>${label}</span><strong>${n%5} / 5</strong></div><div>${Array.from({length:5},(_,i)=>`<i class="${i<n%5?'earned':''}"></i>`).join('')}</div></div>`
function account(){
 if(!member)return signup()
 const {name,code,coupons,appointments,referrals}=member
 const next=appointments.filter(b=>['Pending','Confirmed'].includes(b.status)).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 const previous=appointments.filter(b=>!next.includes(b)).reverse()

 const entry=b=>`<div class="member-visit"><div class="eyebrow">${esc(b.status)} · ${b.id.slice(0,8)}</div>${summary(b)}
 ${b.status==='Pending'?`<a class="line-link" href="${sms(config.phone,'Hi Aniyah! Please send the deposit and address details for my booking '+b.id.slice(0,8)+'.')}">Text Aniyah for the deposit and address ${icon('arrow-up-right')}</a>`:''}</div>`
 show(`<div class="eyebrow">My Nailed · ${formatted(member.phone)}</div><h2>Hi, ${esc(name.split(' ')[0])}</h2>
 ${recovery?`<div class="recovery"><b>Save your recovery key</b><p>You’ll need this if you forget your password. Store it privately.</p><code>${recovery}</code><div class="row"><button data-copy-key class="line-link">Copy key</button><button data-hide-key class="line-link">I saved it</button></div></div>`:''}
 <div class="reward-pass"><div class="row"><b>My referral code</b><button data-copy-ref>${code} ${icon('copy')}</button></div>
 ${progress(referrals,'Next 25% coupon')}
 <p>${referrals} referral signup${referrals===1?'':'s'} so far</p>
 <button class="secondary" data-share>Share my link ${icon('arrow-up-right')}</button></div>
 <p>${describe()}</p>${loyaltyCard(member)}
 <h3 class="member-heading">Coupons (${coupons.length})</h3>
 ${coupons.length?coupons.map(x=>`<div class="my-coupon">${icon('gem')} ${couponTitle[x.type]}</div>`).join('')+(coupons.some(x=>x.type==='welcome')?'<p>Your first appointment discount applies automatically.</p>':'<p>Choose a coupon when you customize your service.</p>'):'<p>Your earned coupons will appear here.</p>'}
 ${resume?'<button class="primary" data-resume>Continue my booking</button>':`<button class="primary" data-book>Book appointment ${icon('arrow-up-right')}</button>`}
 <button class="secondary" data-install>${icon('bell')} ${standalone()?'Notifications':'Home Screen & notifications'}</button>
 <h3 class="member-heading">Appointments</h3>${next.map(entry).join('')||'<p>No upcoming appointments.</p>'}
 ${previous.length?`<details class="member-past"><summary>Past & canceled (${previous.length})</summary>${previous.map(entry).join('')}</details>`:''}
 <div class="member-links"><button data-signout class="line-link">Sign out</button><button class="line-link" data-account>Refresh</button></div>`)
}
async function openAccount(){
 requested=true;$('#joinCard').hidden=true
 show('<h2>My Nailed</h2><p>Checking your account…</p>')
 const title=modal.querySelector('h2')
 try{await memberLoad(config);if(modal.open&&title.isConnected)account()}
 catch(e){if(modal.open&&title.isConnected)show('<h2>My Nailed</h2><p>'+esc(e.message)+'</p><button class="primary" data-account>Try again</button>')}
}
function install(){
 requested=true;$('#joinCard').hidden=true
 const can='Notification'in window&&'PushManager'in window&&'serviceWorker'in navigator&&(!apple||standalone())
 show(`<div class="eyebrow">Nailed on your phone</div><h2>${standalone()?'Notifications':'Add to Home Screen'}</h2>
 ${standalone()?'':`<div class="summary">${apple?'Open Nailed in Safari. Tap Share → Add to Home Screen → Add. Open the pink N icon and sign in to My Nailed.':'Use Install app or Add to Home Screen in your browser menu. On iPhone, open in Safari and tap Share → Add to Home Screen → Add. Launch the pink N icon and sign in.'}</div>${installPrompt?'<button class="primary" data-pwa>Install Nailed</button>':''}`}
 <p>Turn on notifications to hear when Aniyah updates an appointment or you earn a coupon.</p>
 ${!member?'<button class="primary" data-account>Join or sign in</button>':can?`<button class="primary" data-push>${icon('bell')} ${member.alerts?'Send test notification':'Allow notifications'}</button>${member.alerts?'<button class="secondary" data-no-push>Turn off on this device</button>':''}`:'<p class="summary">Open the installed app on a supported phone to enable alerts.</p>'}
 <p class="error" role="alert"></p>${member?'<div class="member-links"><button data-account class="line-link">My Nailed</button></div>':''}`)
}
async function push(enable){
 if(enable&&!notificationAllowed()&&await Notification.requestPermission()!=='granted')throw Error('Enable notifications in your device settings to receive updates.')
 const registration=await reg
 if(!registration)throw Error('Reopen Nailed to finish setup.')
 const current=await registration.pushManager.getSubscription()
 if(enable){
  const sub=current||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(vapid.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))})
  const r=await api({action:'clientSubscribe',subscription:sub.toJSON()})
  member.alerts=true
  install()
  toast(r.delivered?'Test notification sent':'Registered. Test delivery failed. Try again.')
 }else{
  await api({action:'clientUnsubscribe'})
  await current?.unsubscribe()
  member.alerts=false;install();toast('Notifications off on this device')
 }
}
document.addEventListener('click',async e=>{
 const target=e.target.closest('button')
 if(!target||!config)return
 const d=target.dataset
 try{
  if('resume' in d&&resume){const finish=resume;resume=null;return finish(member)}
  if('hideInvite' in d)return dismiss()
  if('account' in d)return openAccount()
  if('install' in d)return install()
  if('auth' in d)return signup(d.auth)
  if('hideKey' in d){recovery=null;return $('.recovery')?.remove()}
  if('copyKey' in d)return copy(recovery)
  if('copyRef' in d)return copy(member.code)
  if('share' in d){
   const url=shareURL()
   if(navigator.share)await navigator.share({title:'Nailed by Niyah',text:'Use my code '+member.code+' to join Nailed by Niyah and get 15% off your first appointment.',url})
   else await copy(url)
  }
  if('pwa' in d&&installPrompt){await installPrompt.prompt();installPrompt=null}
  if('push' in d||'noPush' in d){target.disabled=true;await push('push' in d)}
  if('signout' in d){
   await api({action:'clientLogout'});member=null;recovery=null;homeCard();$('.member-link').setAttribute('aria-label','Join or sign in')
   try{localStorage.removeItem('nailed.latest')}catch{}
   $('#saved').innerHTML='';$('#accountLabel').textContent='Join'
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
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='my-nailed'&&!modal.open)openAccount()})

export function updatePrompt(c){
 config=c
 if(c.announcements.joinPrompt===false||c.announcements.bookingDialog===false&&c.announcements.joinPrompt!==true)$('#joinCard').hidden=true
}
