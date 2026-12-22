import {$,icon,api,modal,show,esc,toast} from './ui.js'
import {pushTitle} from './model.js'

const presets=[
 {name:'PRESENTS',detail:'50% off',body:'First person to message "PRESENTS" to 908-266-0209 receives 50% off!'},
 {name:'GLOW',detail:'$10 off a full set',body:'Want $10 off your next full set? Be the first to text "GLOW" to 908-266-0209!'},
 {name:'FILL',detail:'15% off a fill-in',body:'Due for a fill? The first 3 people to text "FILL" to 908-266-0209 get 15% off their next fill-in!'},
 {name:'Custom',detail:'Write your own',body:''}
]
const countLabel=n=>n+' client'+(n===1?'':'s')
const sentAt=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET'
export function notificationsPage(panel,state,load){
 const {offers,subscribers,weekly,history,key}=state.messaging
 panel.innerHTML=`<div class="broadcasts"><div class="row"><h2>Notifications</h2><button class="line-link" data-reload>Refresh</button></div>
 <div class="message-grid"><form class="box" id="broadcast">
 <h3>Send a client notification</h3>
 <p>Reach <button class="audience-link" type="button" data-tab="1" data-client-filter="Promotions">${countLabel(offers)}</button> subscribed to promotions and messages. Tapping a notification opens booking.</p>
 <div class="preset-grid" role="group" aria-label="Message presets">${presets.map((p,i)=>`<button type="button" data-preset="${i}" aria-pressed="false"><b>${p.name}</b><small>${p.detail}</small></button>`).join('')}</div>
 <div class="message-title"><span>Title</span><strong>${pushTitle}</strong>${icon('lock')}</div>
 <label>Message<textarea name="body" required maxlength="220" rows="4" placeholder="Write a message to your clients…" aria-describedby="remaining"></textarea></label>
 <div class="message-options"><button type="button" id="resetMessage" class="line-link" hidden>Reset message</button><small id="remaining">0 / 220</small></div>
 <button class="primary wide" type="submit">Preview notification ${icon('arrow-right')}</button>
 </form><div class="box automation"><h3>Automatic reminders</h3>
 <button type="button" class="line-link subscribers-link" data-tab="1" data-client-filter="Notifications on">View subscribers ${icon('arrow-right')}</button>
 <p><b>Appointments</b> · ${countLabel(subscribers)} subscribed</p>
 <span>Clients get changes and cancellations for linked visits and a reminder the morning before a confirmed appointment.</span>
 <p><b>Fill-ins</b> · ${countLabel(weekly)} subscribed</p>
 <span>Every Sunday morning, clients get a reminder to book a fill if it’s been 2–3 weeks.</span>
 <p><b>Your booking alerts</b></p>
 <span>New requests, plus reminders the day before and one hour before each visit. All times are Eastern.</span>
 <button class="line-link" data-tab="4">Booking alerts ${icon('arrow-right')}</button>
 </div></div>
 <div class="box message-history"><h3>Recent messages</h3>${history.map(h=>`<article><b>${esc(h.title)}</b><p>${esc(h.body)}</p><small>${sentAt(h.at)} · ${countLabel(h.clients)} · ${h.accepted==null?'Submitted':h.accepted+' of '+h.devices+' devices accepted'}</small></article>`).join('')||'<p>Your custom notifications will appear here.</p>'}</div></div>`
 const form=$('#broadcast'),input=form.elements.body,reset=$('#resetMessage')
 const choices=[...form.querySelectorAll('[data-preset]')]
 const drafts=presets.map(p=>p.body)
 let active=0
 function update(){
  drafts[active]=input.value
  $('#remaining').textContent=input.value.length+' / 220'
  reset.hidden=input.value===presets[active].body
  form.querySelector('[type=submit]').disabled=!input.value.trim()
 }
 function choose(i){
  active=i
  choices.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)))
  reset.textContent=presets[i].body?'Reset message':'Clear message'
  input.value=drafts[i]
  update()
 }
 choices.forEach((btn,i)=>btn.onclick=()=>choose(i))
 input.oninput=update
 reset.onclick=()=>{input.value=presets[active].body;update();input.focus()}
 choose(0)
 form.onsubmit=e=>{
  e.preventDefault()
  const title=pushTitle,body=input.value.trim()
  if(!body)return toast('Enter a message.')
  const requestId=crypto.randomUUID()
  show(`<div class="eyebrow">Client notification</div><h2>Review message</h2>
   <div class="summary preview-message"><strong>${esc(title)}</strong><div>${esc(body)}</div></div>
   <p>${offers?'This goes to '+countLabel(offers)+' immediately and cannot be recalled.':'No clients have opted in to promotions and messages yet.'}</p>
   <button type="button" id="confirmSend" class="primary" ${offers?'':'disabled'}>Send to ${countLabel(offers)}</button>
   <button type="button" data-close class="secondary">Keep editing</button><p class="error" role="alert"></p>`)
  $('#confirmSend').onclick=async e=>{
    const button=e.currentTarget
    button.disabled=true;button.textContent='Sending…'
    try{
      const r=await api({action:'sendCampaign',key,title,body,requestId,confirmed:true})
      if(button.isConnected)modal.close()
      if(form.isConnected)await load().catch(()=>{})
      toast(r.accepted+' of '+r.devices+' devices accepted the notification')
    }catch(err){
      if(button.isConnected){button.textContent='Retry send';button.disabled=false;$('#modal .error').textContent=err.message}
      else toast(err.message)
    }
  }
 }
}
