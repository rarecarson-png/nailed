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
export const listItem=b=>`<button class="list-item" data-visit="${b.id}"><span><b>${esc(b.name)}</b><small>${dateLabel(b.date,{month:'short',day:'numeric'})} · ${time(b.start)} – ${time(b.start+b.mins)}</small><small>${esc(b.service)} · ${b.place}</small></span><span class="status ${b.status}">${b.archived?'Removed':b.status}</span>${icon('chevron-right')}</button>`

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
let searchText='',filter='All'
export function clients(panel,state,home,load){
 const people=roster(state),hidden=p=>!!state.hiddenClients?.[p.phone]
 const find=phone=>people.find(x=>x.phone===phone)
 const filters={All:()=>true,Guests:p=>!p.member,Accounts:p=>!!p.member,'Studio-created':p=>p.member?.studioCreated}
 if(people.some(hidden))filters.Hidden=hidden
 if(!filters[filter])filter='All'
 if(!home)panel.innerHTML=`<div class="row client-heading"><h2>Clients</h2><button class="primary small" data-create>${icon('plus')} Create account</button></div><div id="loyalty"></div>`
 const container=$('#loyalty')
 container.innerHTML=`<div class="box people"><div class="row"><h3>${home?'Client stars':'All clients'} (${home?people.filter(p=>!hidden(p)).length:people.length})</h3>${home?'<button type="button" class="line-link" data-tab="1">All clients '+icon('arrow-right')+'</button>':'<button class="line-link" data-reload>Refresh</button>'}</div>
 <p>${home?'Give a star after each visit. Six stars unlock 15% off.':'Select a name for account details, appointment history and notes.'}</p>
 ${home?'':`<div class="subnav client-filters">${Object.entries(filters).map(([k,fn])=>`<button data-filter="${k}" aria-pressed="${filter===k}">${k} (${people.filter(fn).length})</button>`).join('')}</div>`}
 <input id="search" type="search" aria-label="Find a client" placeholder="Search by name or mobile number" value="${esc(searchText)}"><div id="contacts"></div></div>`
 function results(){
  searchText=$('#search').value
  const query=searchText.toLowerCase().trim(),digits=query.replace(/\D/g,'')
  $('#contacts').innerHTML=people.filter(p=>(home?!hidden(p):filters[filter](p))&&(!query||p.name.toLowerCase().includes(query)||digits&&p.phone.includes(digits))).map(p=>{
    const {phone,name,visits,member}=p,count=state.cards?.[phone]||0
    return `<div class="person"><div class="person-info"><button class="person-name" data-client="${phone}"><b>${esc(name)} ${icon('chevron-right')}</b>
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
  const {member:m,phone}=p
  show(`<div class="eyebrow">${status(m)}</div><h2>${esc(p.name)}</h2>${contact(phone)}
   <div class="summary">${filled(state.cards?.[phone]||0)} / 6 stars${m?` · ${m.coupons.length} coupons · ${m.referrals} referrals<br>${m.invitation?'Temporary password expires':'Referral code'} · ${m.invitation?stampDate(m.invitation.until)+' ET':esc(m.code)}<br>${m.studioCreated?'Created by studio':'Joined'} · ${stampDate(m.joined)} ET${m.activated?'<br>Activated · '+stampDate(m.activated)+' ET':''}`:''}</div>
   ${!m||m.invitation?`<button class="primary" id="setupClient">${m?'Replace temporary password':'Create account'}</button>`:''}
   ${m?.invitation?'<button class="secondary" id="revokeInvite">Cancel invitation</button>':''}
   <h3>Appointments</h3>${p.visits.map(b=>listItem(b)+notes(b)).join('')||'<p>No appointments yet.</p>'}`)
  if($('#setupClient'))$('#setupClient').onclick=()=>setup(p)
  if($('#revokeInvite'))$('#revokeInvite').onclick=e=>{
   if(confirm('Revoke the temporary password and return this client to guest status? Bookings and loyalty stars are kept.'))save(e.currentTarget,{action:'revokeInvitation',phone,invitationId:m.invitation.id},'Invitation canceled')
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
      if(modal.open&&form.isConnected)showPassword(account)
      searchText='';filter='Studio-created'
      await load().catch(()=>toast('Account created. Refresh Clients to see it.'))
    }catch(err){form.querySelector('.error').textContent=err.message;btn.disabled=false}
  }
 }
}

function showPassword(result){
 const {password,phone,name,until}=result
 const instructions='Your Nailed account is ready. Sign in at https://nailedbyniyahh.vercel.app/#signin with '+formatted(phone)+' and the temporary password '+password+'. Choose your own password before '+stampDate(until)+' ET.'
 show(`<div class="eyebrow">Private · Shown once</div><h2>Temporary password</h2>
   <p>${esc(name)} · ${formatted(phone)}</p><code id="tempPassword">${esc(password)}</code>
   <p>Expires ${stampDate(until)} ET. Verify the number, then share privately. Nothing has been sent.</p>
   <button class="primary" id="copyLogin">${icon('copy')} Copy sign-in details</button>
   <a class="secondary" href="sms:+1${phone}">${icon('message-circle')} Open Messages</a>
   <button type="button" class="secondary" data-close>Done</button>`)
 const secret=$('#tempPassword')
 modal.addEventListener('close',()=>{if(!modal.open&&secret.isConnected)modal.replaceChildren()},{once:true})
 $('#copyLogin').onclick=async()=>{
  try{await navigator.clipboard.writeText(instructions);toast('Copied. Paste into a private message.')}
  catch{toast('Press and hold the password to copy it.')}
 }
}
