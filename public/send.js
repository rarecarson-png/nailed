import {$,icon,api,modal,show,esc,toast} from './ui.js'
const countLabel=n=>n+' client'+(n===1?'':'s')
const sentAt=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET'
export function notificationsPage(panel,state,load){
 const {offers,subscribers,weekly,history,key}=state.messaging
 panel.innerHTML=`<div class="broadcasts"><div class="row"><h2>Notifications</h2><button class="line-link" data-reload>Refresh</button></div>
 <div class="message-grid"><form class="box" id="broadcast">
 <h3>Send a client notification</h3><p>Reach ${countLabel(offers)} who opted in to promotions and messages. Tapping a notification opens booking.</p>
 <label>Title<input name="title" required maxlength="60" value="Nailed by Niyah"></label>
 <label>Message<textarea name="body" required maxlength="220" rows="4" placeholder="A few Friday appointments just opened. Tap to book your set!"></textarea></label>
 <small id="remaining">0 / 220</small>
 <button class="primary wide" type="submit">Preview notification ${icon('arrow-right')}</button>
 </form><div class="box automation"><h3>Automatic reminders</h3>
 <p><b>Appointments</b> · ${countLabel(subscribers)} subscribed</p>
 <span>Sent the morning before each confirmed appointment linked to a client account.</span>
 <p><b>Fill-ins</b> · ${countLabel(weekly)} subscribed</p>
 <span>Every Sunday morning, clients get a reminder to book a fill if it’s been 2–3 weeks.</span>
 <p class="hint">All times are Eastern. Your own booking alerts are in Settings.</p>
 <button class="line-link" data-tab="4">Booking alerts ${icon('arrow-right')}</button>
 </div></div>
 <div class="box message-history"><h3>Recent messages</h3>${history.map(h=>`<article><b>${esc(h.title)}</b><p>${esc(h.body)}</p><small>${sentAt(h.at)} · ${countLabel(h.clients)} · ${h.accepted==null?'Submitted':h.accepted+' of '+h.devices+' devices accepted'}</small></article>`).join('')||'<p>Your custom notifications will appear here.</p>'}</div></div>`
 const form=$('#broadcast')
 form.elements.body.oninput=()=>{$('#remaining').textContent=form.elements.body.value.length+' / 220'}
 form.onsubmit=e=>{
  e.preventDefault()
  const title=form.elements.title.value.trim(),body=form.elements.body.value.trim()
  if(!title||!body)return toast('Enter both a title and a message.')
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
