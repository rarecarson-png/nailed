import {$,api,modal,show,esc,icon,toast,sms} from './ui.js'
import {formatted,dateLabel,time,money} from './model.js'
import {stars,filled} from './rewards.js'

const stampDate=n=>new Date(n).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
function status(m){
 if(!m)return 'Guest'
 if(m.invitation)return m.invitation.until>Date.now()?'Setup pending':'Password expired'
 return m.studioCreated?'Active · Studio account':'Member'
}
export const contact=(phone,visit)=>`<div class="direct-contact">
 <a href="tel:+1${phone}" aria-label="Call ${formatted(phone)}">${icon('phone')} ${formatted(phone)}</a>
 <a href="${visit?sms(phone,'Hi! It’s Aniyah from Nailed. I’m reaching out about your appointment on '+dateLabel(visit.date)+' at '+time(visit.start)+'. '):'sms:+1'+phone}">${icon('message-circle')} Text</a>
</div>`
export const notes=b=>b.notes?`<p class="visit-note"><b>Notes</b> ${esc(b.notes)}</p>`:''
export const pushCheck=active=>active?`<span class="push-check" role="img" aria-label="Push notifications on" title="Push notifications on">${icon('check')}</span>`:''
export const listItem=b=>`<button class="list-item" data-visit="${b.id}"><span><b>${esc(b.name)}${pushCheck(b.pushActive)}</b><small>${dateLabel(b.date,{month:'short',day:'numeric'})} · ${time(b.start)} – ${time(b.start+b.mins)}</small><small>${esc(b.service)} · ${b.place}</small></span><span class="status ${b.status}">${b.archived?'Removed':b.status}</span>${icon('chevron-right')}</button>`

function roster(state){
 const people=new Map()
 for(const b of state.bookings){
   if(!people.has(b.phone))people.set(b.phone,{phone:b.phone,visits:[]})
   const person=people.get(b.phone)
   person.name=b.name
   person.visits.push(b)
 }
 for(const m of state.members||[]){
   if(!people.has(m.phone))people.set(m.phone,{phone:m.phone,visits:[]})
   Object.assign(people.get(m.phone),{member:m,name:m.name})
 }
 return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name))
}
// Only passwords just issued in this tab can be repeated. Never persist them.
const recent=new Map()
export function clearRecent(){
 recent.clear()
 if($('#tempPassword')){modal.close();modal.replaceChildren()}
}
window.addEventListener('pagehide',clearRecent)
function remember(result,reset=false){
 const {phone,id,until}=result
 const expires=Math.min(until,Date.now()+900000)
 recent.set(phone,{result,reset,expires})
 setTimeout(()=>{if(recent.get(phone)?.result.id===id)recent.delete(phone)},Math.max(0,expires-Date.now()))
}
function repeatable(m){
 if(!m)return false
 const entry=recent.get(m.phone)
 if(!entry)return false
 const info=entry.reset?m.passwordReset:m.invitation
 return info?.id===entry.result.id&&info.until>Date.now()&&entry.expires>Date.now()
}
let searchText='',filter='All'
export function clientFilter(value){
 searchText=''
 filter=value
}
export function clients(panel,state,home,load){
 const people=roster(state),hidden=p=>!!state.hiddenClients?.[p.phone]
 const find=phone=>people.find(x=>x.phone===phone)
 const filters={All:()=>true,Guests:p=>!p.member,Accounts:p=>!!p.member,'Studio-created':p=>p.member?.studioCreated,'Notifications on':p=>!!p.member?.notifications,Promotions:p=>p.member?.notifications?.offers}
 if(people.some(hidden))filters.Hidden=hidden
 if(!filters[filter])filter='All'
 if(!home)panel.innerHTML=`<div class="row client-heading"><h2>Clients</h2><button class="primary small" data-create>${icon('plus')} Create account</button></div><div id="loyalty"></div>`
 const container=$('#loyalty')
 container.innerHTML=`<div class="box people"><div class="row"><h3>${home?'Client stars':'All clients'} (${home?people.filter(p=>!hidden(p)).length:people.length})</h3>${home?'<button type="button" class="line-link" data-tab="1">All clients '+icon('arrow-right')+'</button>':'<button class="line-link" data-reload>Refresh</button>'}</div>
 <p>${home?'Give a star after each visit. Six stars unlock 15% off.':pushCheck(true)+' Push notifications on. Select a name to see alert preferences and appointments.'}</p>
 ${home?'':`<div class="subnav client-filters">${Object.entries(filters).map(([k,fn])=>`<button data-filter="${k}" aria-pressed="${filter===k}">${k} (${people.filter(fn).length})</button>`).join('')}</div>`}
 <input id="search" type="search" aria-label="Find a client" placeholder="Search by name or mobile number" value="${esc(searchText)}"><div id="contacts"></div></div>`
 function results(){
  searchText=$('#search').value
  const query=searchText.toLowerCase().trim(),digits=query.replace(/\D/g,'')
  $('#contacts').innerHTML=people.filter(p=>(home?!hidden(p):filters[filter](p))&&(!query||p.name.toLowerCase().includes(query)||digits&&p.phone.includes(digits))).map(p=>{
    const {phone,name,visits,member}=p,count=state.cards?.[phone]||0
    return `<div class="person"><div class="person-info"><button class="person-name" data-client="${phone}"><b>${esc(name)}${pushCheck(member?.notifications)} ${icon('chevron-right')}</b>
     <small>${status(member)} · ${visits.length} visit${visits.length===1?'':'s'}</small>${member?`<small>${member.referrals} referrals · ${member.coupons.length} coupons</small>`:''}</button>
     ${contact(phone)}
     <div class="person-options">${!member?`<button data-create="${phone}">Create account</button>`:''}
     ${home||hidden(p)?`<button data-directory="${phone}">${hidden(p)?'Show on schedule':'Remove from list'}</button>`:''}</div></div>
     <div class="give-star"><span>${stars(count)} <small>${filled(count)}/6</small></span>
     <button class="round" data-stamp="${phone}" data-delta="-1" aria-label="Undo star for ${esc(name)}" ${count?'':'disabled'}>${icon('minus')}</button>
     <button class="primary small" data-stamp="${phone}" data-delta="1" aria-label="Add star for ${esc(name)}">${icon('plus')} Star</button></div></div>`
  }).join('')||'<p>No clients here yet.</p>'
 }
 $('#search').oninput=results
 results()
 const handle=async e=>{
  const target=e.target.closest('button')
  if(!target)return
  const d=target.dataset
  if(d.filter){
    filter=d.filter
    for(const btn of container.querySelectorAll('[data-filter]'))btn.setAttribute('aria-pressed',String(btn===target))
    results()
  }
  if('create'in d)return setup(find(d.create))
  if(d.client)return details(find(d.client))
  if(d.directory){
    const p=find(d.directory),hide=!hidden(p)
    if(hide&&!confirm('Remove '+p.name+' from the Schedule client list? Their appointments and account stay intact. You can restore them under Clients.'))return
    await save(target,{action:'scheduleClient',phone:p.phone,hidden:hide},hide?'Removed from client list':'Restored to schedule')
  }
 }
 container.onclick=handle
 if(!home)$('.client-heading').onclick=handle
 async function save(btn,payload,message){
   btn.disabled=true
   try{
    await api(payload)
    if(modal.open&&modal.contains(btn))modal.close()
    await load()
    toast(message)
   }catch(e){toast(e.message);btn.disabled=false}
 }
 function details(p){
  const {member:m,phone}=p,alerts=m?.notifications
  show(`<div class="eyebrow">${status(m)}</div><h2>${esc(p.name)}${pushCheck(alerts)}</h2>${contact(phone)}
   <div class="client-alerts">${alerts?`<b>Push notifications on</b> · ${alerts.devices} device${alerts.devices===1?'':'s'}<br>Appointment reminders on · Fill-ins ${alerts.weekly?'on':'off'}<br>Promotions and messages ${alerts.offers?'on':'off'}`:'No active push subscription'}</div>
   <div class="summary">${filled(state.cards?.[phone]||0)} / 6 stars${m?` · ${m.coupons.length} coupons · ${m.referrals} referrals<br>${m.invitation?'Temporary password expires':'Referral code'} · ${m.invitation?stampDate(m.invitation.until)+' ET':esc(m.code)}<br>${m.studioCreated?'Created by studio':'Joined'} · ${stampDate(m.joined)} ET${m.activated?'<br>Activated · '+stampDate(m.activated)+' ET':''}`:''}</div>
   ${repeatable(m)?'<button class="primary" id="viewTemporary">View temporary password</button>':''}
   ${!m||m.invitation?`<button class="primary" id="setupClient">${m?'Replace temporary password':'Create account'}</button>`:''}
   ${m?.invitation?'<button class="secondary" id="revokeInvite">Cancel invitation</button>':''}
   ${m&&!m.invitation?passwordControls(m):''}
   <h3>Appointments</h3>${p.visits.map(b=>listItem(b)+notes(b)).join('')||'<p>No appointments yet.</p>'}`)
  if($('#viewTemporary'))$('#viewTemporary').onclick=async e=>{
   const button=e.currentTarget
   button.disabled=true
   try{
    const fresh=await api(null,true)
    const client=fresh.auth&&fresh.members.find(x=>x.phone===phone)
    if(!modal.open||!button.isConnected)return
    if(!repeatable(client)){
     recent.delete(phone)
     modal.close()
     toast('That temporary password is no longer available.')
     await load()
     return
    }
    const entry=recent.get(phone)
    showPassword(entry.result,entry.reset)
   }catch{button.disabled=false;toast('Couldn’t verify this password. Please try again.')}
  }
  if($('#setupClient'))$('#setupClient').onclick=()=>setup(p)
  if($('#issueReset'))$('#issueReset').onclick=()=>resetPassword(p)
  if($('#cancelReset'))$('#cancelReset').onclick=e=>{
   if(confirm('Cancel this temporary password? The client’s own password will still work.'))save(e.currentTarget,{action:'cancelReset',phone,code:m.code,resetId:m.passwordReset.id},'Temporary password canceled')
  }
  if($('#revokeInvite'))$('#revokeInvite').onclick=e=>{
   if(confirm('Revoke the temporary password and return this client to guest status? Bookings and loyalty stars are kept.'))save(e.currentTarget,{action:'revokeInvitation',phone,invitationId:m.invitation.id},'Invitation canceled')
  }
 }
 function passwordControls(m){
  const reset=m.passwordReset,active=reset?.until>Date.now()
  return `<section class="client-password"><h3>Password</h3>
   <p>${active?'Temporary password issued. It expires at '+stampDate(reset.until)+' ET.':reset?'The last temporary password expired.':'Only the client knows their password.'}</p>
   <button class="secondary" id="issueReset">${icon('lock')} ${active?'Replace':'Create'} temporary password</button>
   ${active?'<button class="line-link" id="cancelReset">Cancel temporary password</button>':''}
  </section>`
 }
 function resetPassword(p){
  const m=p.member,reset=m.passwordReset
  show(`<button class="back" id="backToClient">${icon('arrow-left')} Back to client</button>
   <h2>Temporary password</h2>
   <div class="summary"><strong>${esc(m.name)}</strong><br>${formatted(m.phone)}</div>
   <p>Verify the client’s identity first. Share the password only with the number above. It expires in 15 minutes.</p>
   ${reset?.until>Date.now()?'<p>This replaces their previous temporary password.</p>':''}
   <form id="resetClient">
   <label>Google Authenticator code<input name="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6 digits" required></label>
   <p class="error" role="alert"></p>
   <button class="primary">Generate temporary password</button></form>`)
  $('#backToClient').onclick=()=>details(p)
  $('#resetClient').onsubmit=async e=>{
   e.preventDefault()
   const form=e.target,btn=form.querySelector('button')
   btn.disabled=true
   try{
    const result=await api({action:'issueReset',phone:m.phone,code:m.code,resetId:reset?.id??null,otp:form.elements.otp.value})
    form.reset()
    remember(result,true)
    if(modal.open&&form.isConnected)showPassword(result,true)
    await load().catch(()=>toast('Refresh Clients to update password status.'))
   }catch(err){
    form.reset()
    form.querySelector('.error').textContent=err.message
    btn.disabled=false
   }
  }
 }
 function setup(p){
  const invitation=p?.member?.invitation
  const visits=invitation?[]:p?.visits.filter(b=>!b.memberId&&['Pending','Confirmed'].includes(b.status))||[]
  show(`<div class="eyebrow">Nailed · Clients</div><h2>${invitation?'Replace temporary password':'Create client account'}</h2>
  <p>${invitation?'The previous password will stop working. ':''}The temporary password lasts 24 hours. Your client will choose a private password at first sign-in.</p>
  <form id="provision">
   <label>Full name<input required minlength="2" maxlength="70" name="name" value="${esc(p?.name)}" ${invitation?'readonly':''}></label>
   <label>Mobile number<input required name="phone" type="tel" maxlength="20" value="${p?formatted(p.phone):''}" ${p?'readonly':''}></label>
   ${visits.length?`<fieldset class="link-bookings"><legend>Link appointments (optional)</legend><p>Select only visits that belong to this client.</p>${visits.map((b,i)=>`<label class="check"><input type="checkbox" name="link" value="${i}">${esc(b.name)} · ${dateLabel(b.date)} at ${time(b.start)} · ${esc(b.service)}</label>`).join('')}</fieldset>`:''}
   <p class="error" role="alert"></p><button type="submit" class="primary">Generate temporary password</button></form>`)
  $('#provision').onsubmit=async e=>{
    e.preventDefault()
    const form=e.target,data=new FormData(form),btn=form.querySelector('button')
    btn.disabled=true
    try{
      const selected=data.getAll('link').map(i=>({id:visits[i].id,version:visits[i].version}))
      const account=await api({action:'provisionClient',name:data.get('name'),phone:data.get('phone'),invitationId:invitation?.id,visits:selected})
      remember(account)
      if(modal.open&&form.isConnected)showPassword(account)
      searchText='';filter='Studio-created'
      await load().catch(()=>toast('Account created. Refresh Clients to see it.'))
    }catch(err){form.querySelector('.error').textContent=err.message;btn.disabled=false}
  }
 }
}

function showPassword(result,reset=false){
 const {password,phone,name,until}=result
 const intro=reset?'Here’s the temporary password you requested for Nailed.':'Your Nailed account is ready.'
 const instructions=intro+' Sign in at https://nailedbyniyahh.vercel.app/#signin with '+formatted(phone)+' and the temporary password '+password+'. Choose your own password before '+stampDate(until)+' ET.'
 show(`<div class="eyebrow">Private · This tab only</div><h2>Temporary password</h2>
   <p>${esc(name)} · ${formatted(phone)}</p><code id="tempPassword">${esc(password)}</code>
   <p>Expires ${stampDate(until)} ET. Verify the number, then share privately. Nothing has been sent.</p>
   <p>You can view it again from this client’s profile for up to 15 minutes. Keep this tab open without reloading.</p>
   ${reset?'<p>The client must choose a new password before accessing their account. Signing in with their usual password cancels this reset.</p>':''}
   <button class="primary" id="copyLogin">${icon('copy')} Copy sign-in details</button>
   <a class="secondary" href="sms:+1${phone}">${icon('message-circle')} Open Messages</a>
   <button type="button" class="secondary" data-close>Done</button>`)
 const secret=$('#tempPassword')
 const timer=setTimeout(()=>{
  if(modal.open&&secret.isConnected){modal.close();toast('Temporary password hidden')}
 },Math.max(0,recent.get(phone).expires-Date.now()))
 modal.addEventListener('close',()=>{
  clearTimeout(timer)
  if(!modal.open&&secret.isConnected)modal.replaceChildren()
 },{once:true})
 $('#copyLogin').onclick=async()=>{
  try{await navigator.clipboard.writeText(instructions);toast('Copied. Paste into a private message.')}
  catch{toast('Press and hold the password to copy it.')}
 }
}
