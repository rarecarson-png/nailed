import {api,icon,modal,show,toast} from './ui.js'

export const standalone=()=>matchMedia('(display-mode: standalone)').matches||!!navigator.standalone
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
const android=/Android/.test(navigator.userAgent)
const needsHome=()=>apple&&!standalone()
const capable=()=>!needsHome()&&'serviceWorker'in navigator&&typeof window.Notification?.requestPermission==='function'&&'PushManager'in window
const permission=()=>window.Notification?.permission
const reg='serviceWorker'in navigator?navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null):Promise.resolve(null)
window.addEventListener('beforeinstallprompt',event=>event.preventDefault())

const allowLabel=admin=>admin?'Allow notifications':'Allow notifications for promotions and updates'
function steps(admin){
 const name=admin?'Nailed Admin':'Nailed'
 const install=android?
  `<li>${icon('square-plus')}<span>Open the browser menu and choose <b>Add to Home screen</b>. Tap <b>Add</b>.</span></li>`:
  `<li>${icon('share')}<span>In Safari, tap <b>Share</b>, then <b>View More</b>.</span></li>
   <li>${icon('square-plus')}<span>Choose <b>Add to Home Screen</b>. Keep <b>Open as Web App</b> on if shown, then tap <b>Add</b> in the top right.</span></li>`
 return `<ol class="phone-steps">
  ${install}
  <li><img src="/${admin?'admin-':''}icon-180.png" alt=""><span>Open <b>${name}</b> from your Home Screen and sign in.</span></li>
  <li>${icon('bell')}<span>${admin?'Go to <b>Settings</b>. ':'On the home page, '}${admin?'Tap':'tap'} <b>${allowLabel(admin)}</b>, then choose <b>Allow</b> when asked.</span></li>
 </ol>`
}

export function notifications({admin=false,signedIn,key,memberEnabled,preferences,setPreferences,changed,guestButtons=''}){
 const name=admin?'Nailed Admin':'Nailed'
 const description=admin?'Get new booking requests and two reminders for each visit, one the day before and one an hour before.':'Get promotions and messages from Aniyah, appointment changes, cancellations, appointment reminders and weekly fill-in reminders.'
 let subscription,busy=false
 const on=()=>!!subscription&&permission()==='granted'&&(admin||!!memberEnabled())
 const label=()=>!on()?allowLabel(admin):admin?'Manage notifications':'Manage notifications · Promotions '+(preferences()?.offers===false?'off':'on')
 function refresh(){
  for(const el of document.querySelectorAll('[data-notify] span'))el.textContent=label()
 }
 reg.then(async r=>{
   subscription=await r?.pushManager?.getSubscription().catch(()=>null)
   refresh()
 }).catch(()=>{})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
 const button=(style='primary')=>`<button type="button" class="${style}" data-notify>${icon('bell')}<span>${label()}</span></button>`
 function open(home=false){
  const guide=!standalone()&&(home||apple||!on())
  const blocked=permission()==='denied'
  const account=signedIn()
  let content=''
  if(guide)content=steps(admin)
  if(needsHome()){
    content+='<button type="button" class="primary" data-close>Got it</button>'
  }else if(!capable()){
    content+='<p class="summary">Push notifications aren’t available in this browser. On iPhone, use iOS 16.4 or later and open the Home Screen icon.</p>'
  }else if(blocked){
    content+=`<p class="summary">Notifications are blocked. ${apple?'Open <b>Settings → Notifications → '+name+'</b> and turn on <b>Allow Notifications</b>.':'Allow notifications for this site in your browser settings.'} Then return here to finish setup.</p>
    <button type="button" class="primary" data-recheck>Check again</button>`
  }else if(!account){
    content+=`<p>Sign in or join for promotions, messages from Aniyah and appointment reminders.</p>${guestButtons}`
  }else if(on()){
    if(admin)content+=`<p>Booking alerts are on for this device. You’ll get new requests and reminders the day before and one hour before each visit.</p><button type="button" class="primary" data-push>${icon('bell')} Send test notification</button>`
    else{
     const prefs=preferences()||{}
     content+=`<p>You’ll get changes and cancellations for linked appointments, plus a reminder the day before each confirmed visit. You can change your other alerts here.</p>
      <form id="alertPreferences"><label class="check"><input type="checkbox" name="weekly" ${prefs.weekly===false?'':'checked'}> Weekly fill-in reminders</label>
      <label class="check"><input type="checkbox" name="offers" ${prefs.offers===false?'':'checked'}> Promotions and messages from Aniyah</label>
      <button class="primary" type="submit">Save preferences</button></form>`
    }
  }else{
    content+=`<p>${description} ${permission()==='granted'?'':'Choose <b>Allow</b> when prompted.'}</p><button type="button" class="primary" data-push>${icon('bell')} ${allowLabel(admin)}</button>`
  }
  if(!needsHome()&&account&&subscription&&(admin||memberEnabled()))content+='<button type="button" class="secondary" data-no-push>Turn off on this device</button>'
  show(`<div id="pushSetup"><div class="eyebrow">${name}${guide?(android?' on Android':' on iPhone'):''}</div><h2>${guide?'Home Screen & alerts':'Notifications'}</h2>
   ${content}<p class="error" role="alert"></p>
   ${!admin&&account?'<button class="line-link push-back" data-account>My Nailed</button>':''}</div>`)
  const panel=modal.querySelector('#pushSetup')
  for(const el of panel.querySelectorAll('[data-push],[data-no-push]'))el.onclick=()=>update(el,!el.hasAttribute('data-no-push'))
  const form=panel.querySelector('#alertPreferences')
  if(form)form.onsubmit=async e=>{
    e.preventDefault()
    form.querySelector('button').disabled=true
    try{
      const prefs=await api({action:'alertPreferences',weekly:form.elements.weekly.checked,offers:form.elements.offers.checked})
      setPreferences(prefs)
      refresh()
      if(form.isConnected)modal.close()
      toast('Notification preferences saved')
    }catch(err){form.querySelector('button').disabled=false;panel.querySelector('.error').textContent=err.message}
  }
  const retry=panel.querySelector('[data-recheck]')
  if(retry)retry.onclick=()=>{if(permission()==='denied')panel.querySelector('.error').textContent='Notifications are still blocked on this device.';else open()}
 }
 async function update(el,enable){
  if(busy)return
  const setup=el.closest('#pushSetup')
  const visible=()=>el.isConnected&&(!setup||modal.open)
  busy=true
  el.disabled=true
  try{
    if(enable){
      if(!key())throw Error('Notifications are unavailable. Reopen '+name+' and try again.')
      // Ask during the tap. Waiting for the service worker first can lose user activation.
      if(permission()!=='granted'){
       const result=await Notification.requestPermission()
       if(result!=='granted'){
         if(result==='denied'&&visible())open()
         else toast('Notifications are off. You can allow them later.')
         return
       }
      }
    }
    const registration=await reg
    if(!registration?.pushManager)throw Error('Reopen '+name+' to finish setup.')
    let sub=await registration.pushManager.getSubscription()
    if(enable){
      const raw=key().replace(/-/g,'+').replace(/_/g,'/')
      sub??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(raw),c=>c.charCodeAt(0))})
      const result=await api(admin?{action:'subscribe',subscription:sub.toJSON()}:
       {action:'clientSubscribe',subscription:sub.toJSON(),allowAll:true})
      if(!admin)setPreferences(result.preferences)
      subscription=sub
      changed?.(true)
      if(admin)await api({action:'test',endpoint:sub.endpoint})
    }else{
      await api(admin?{action:'unsubscribe',endpoint:(sub||subscription)?.endpoint}:{action:'clientUnsubscribe'})
      changed?.(false)
      subscription=null
      await sub?.unsubscribe()
    }
    if(visible()&&setup){
      if(!admin&&enable)modal.close()
      else open()
    }
    if(!enable)toast('Notifications off on this device')
    else if(admin)toast('Test notification sent')
    else toast(preferences()?.offers===false?'Notifications are on':'Promotions and updates are on')
  }catch(err){
    if(visible()&&setup)setup.querySelector('.error').textContent=err.message
    else toast(err.message)
  }finally{
    refresh()
    busy=false
    el.disabled=false
  }
 }
 function allow(el){
  if(!standalone()||!signedIn()||!capable()||permission()==='denied'||on())return open()
  return update(el,true)
 }
 return {on,refresh,button,open,allow,getSubscription:()=>subscription}
}
