import {$,esc,icon,modal,show,sms,toast} from './ui.js'
import {formatted} from './model.js'
import {visitMessage,visitTime} from './visit-message.js'

export function showChangeDraft(change){
 const {name,phone,lastChange,linked,devices,accepted}=change
 const canceled=lastChange.kind==='canceled'
 const status=!linked?'No linked account. Send a text to reach this client.':
   !devices?'Push notifications are off. Send a text to reach this client.':
   !accepted?'Push could not be sent. Send a text to reach this client.':
   accepted<devices?'Push sent to '+accepted+' of '+devices+' devices.':'Push notification sent.'
 show(`<div class="change-draft">
   <div class="eyebrow">Appointment ${canceled?'canceled':'rescheduled'}</div>
   <h2>Text ${esc(name)}</h2>
   <div class="change-result">
    <p><b>${canceled?'Canceled':'New time'}</b> ${visitTime(change).replace(' ET','&nbsp;ET')}</p>
    ${canceled?'':'<p>Previously '+visitTime(lastChange)+'</p>'}
   </div>
   <p class="change-push">${icon(accepted?'check':'bell')} <span>${status}</span></p>
   <label>Text to ${formatted(phone)}<textarea id="draftText" rows="7" maxlength="800">${esc(visitMessage(change))}</textarea></label>
   <a class="primary" id="draftLink">${icon('message-circle')} Open Messages</a>
   <p class="hint">Review the text and tap Send in Messages.</p>
   <div class="row"><button type="button" class="line-link" id="copyDraft">${icon('copy')} Copy text</button>
   <button type="button" class="line-link" data-close>Done</button></div>
 </div>`)
 const input=$('#draftText'),link=$('#draftLink'),copy=$('#copyDraft')
 input.oninput=()=>{
   const value=input.value.trim()
   copy.disabled=!value
   link.setAttribute('aria-disabled',String(!value))
   if(value)link.href=sms(phone,value)
   else link.removeAttribute('href')
 }
 input.oninput()
 copy.onclick=async()=>{
   try{
     await navigator.clipboard.writeText(input.value.trim())
     if(modal.open)toast('Text copied')
   }catch{
     input.focus()
     input.select()
     toast('Select Copy to copy the message.')
   }
 }
}
