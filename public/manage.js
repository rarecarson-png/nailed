import {api,esc,modal,show,sms,icon,calendar,monthOf,moveMonth,summary,toast} from './ui.js'
import {formatted,time,dateLabel,money} from './model.js'
import {visitTime} from './visit-message.js'

// Keep the capability in memory. Only POST it to the first-party API.
// Choosing a link (including in an email scanner) never commits a change.
export async function manage(access,intent,c,saved){
 const title='<div class="eyebrow">Nailed · Private appointment</div>'
 const contact=`<a class="secondary" href="${sms(c.phone,'Hi Aniyah! I need help with my appointment.')}">Text Aniyah · ${formatted(c.phone)}</a>`
 show(title+'<h2>Checking your booking…</h2><div id="visitLoading"></div>')
 const current=modal.querySelector('#visitLoading')
 let result
 try{result=await api({action:'visitOptions',...access})}
 catch(e){
   if(current.isConnected&&modal.open)show(title+'<h2>Booking unavailable</h2><p>'+esc(e.message)+'</p>'+contact)
   return
 }
 if(!modal.open||!current.isConnected)return
 const {receipt:b,openings,version,now,canEdit}=result
 const active=b.status==='Confirmed'||b.status==='Pending'
 const address=b.place==='Winthrop University'?'Text Aniyah about your building':'Text Aniyah for the address'
 const link=`<a class="secondary" href="${sms(c.phone,'Hi Aniyah! Could you confirm where we should meet for my appointment on '+visitTime(b)+'?')}">${icon('message-circle')} ${address}</a>`
 const policy='<p class="copy">'+esc(c.policies[0])+'</p>'
 const status=b.status==='Pending'?'Pending deposit':b.status
 const back='<button class="back" type="button" data-return>'+icon('chevron-left')+' My appointment</button>'
 const wire=(selector,click)=>{const button=modal.querySelector(selector);if(button)button.onclick=click}
 function overview(){
   show(title+`<h2>${active?'My appointment':'Appointment '+esc(status.toLowerCase())}</h2>
     <strong>${esc(status)} · Eastern time</strong>${summary(b)}
     ${b.status==='Pending'?`<div class="deposit"><strong>${money(b.deposit)} deposit due</strong><p>Use Zelle or Apple Pay at ${formatted(c.phone)}. Aniyah will confirm your time after payment.</p></div>`:''}
     ${canEdit?policy+'<button class="primary" data-reschedule>Reschedule</button><button class="secondary" data-cancel-visit>Cancel appointment</button>':
       active?policy+'<p>Online changes are unavailable for this visit. Text Aniyah for help.</p>':'<a class="primary" href="/book">Book a new appointment</a>'}
     ${active?link:contact}`)
   wire('[data-reschedule]',choose)
   wire('[data-cancel-visit]',()=>review())
 }
 let day=Object.keys(openings)[0],month=day&&monthOf(day)
 function choose(){
   if(!month){
     show(back+title+'<h2>No other times available</h2><p>Your original time is still booked.</p>'+contact)
     wire('[data-return]',overview)
     return
   }
   show(back+title+`<h2>Choose a new time</h2><p>${esc(b.service)} · ${esc(status)}<br>Current · ${visitTime(b)}</p>
   <div id="moveVisit">${calendar(month,day,d=>openings[d],now)}
     ${day?`<p>${dateLabel(day)} · Eastern time</p><div class="slots">${openings[day].map(start=>`<button class="slot" data-new-time="${start}">${time(start)}</button>`).join('')}</div>`:'<p>No other openings this month.</p>'}
   </div><p class="summary">Your current time stays booked until you confirm the new one.</p>`)
   wire('[data-return]',overview)
   modal.querySelector('#moveVisit').onclick=e=>{
     const button=e.target.closest('button')
     if(!button)return
     e.stopPropagation()
     const d=button.dataset
     if(d.month){
       month=moveMonth(month,+d.month)
       day=Object.keys(openings).find(date=>monthOf(date)===month)
       choose()
     }else if(d.day){
       day=d.day
       choose()
       modal.querySelector('.slots').scrollIntoView({block:'nearest'})
     }else if(d.newTime)review({date:day,start:+d.newTime})
   }
 }
 function review(next){
   show(title+`<h2>${next?'Confirm new time':'Cancel appointment?'}</h2>
   <p>${esc(b.service)} · ${esc(status)}</p>
   <div class="summary">${next?'Current · ':''}${visitTime(b)}
   ${next?'<br><strong>New · '+visitTime(next)+'</strong>':''}</div>
   <p>${next?'Your original time will be released. Your deposit status and price will stay the same.':'This will release your appointment time. Deposits are non-refundable.'}</p>
   <button class="primary" data-commit>${next?'Confirm new time':'Yes, cancel appointment'}</button>
   <button class="secondary" data-keep>Keep current appointment</button>
   <p role="alert" class="error"></p>`)
   wire('[data-keep]',overview)
   wire('[data-commit]',async()=>{
     const btn=modal.querySelector('[data-commit]')
     for(const button of modal.querySelectorAll('button'))button.disabled=true
     btn.textContent='Saving…'
     modal.oncancel=e=>e.preventDefault()
     let updated
     try{
       updated=await api({action:'editVisit',...access,version,intent:next?'reschedule':'cancel',...next})
     }catch(e){
       const message=e.status?e.message:'Check your latest appointment time before trying again.'
       show(title+'<h2>Check your booking</h2><p>'+esc(message)+'</p><button class="primary" data-reload-visit>Refresh appointment</button>'+contact)
       wire('[data-reload-visit]',()=>manage(access,'',c,saved))
       return
     }finally{modal.oncancel=null}
     show(title+'<h2>'+(next?'Appointment rescheduled':'Appointment canceled')+'</h2>'+summary(updated.receipt)+
       (updated.emailed===false?'<p>Your change is saved. Email delivery is delayed.</p>':'')+
       (next?link:'<a class="secondary" href="/book">Book another visit</a>')+'<button class="primary" data-close>Done</button>')
     saved().catch(()=>toast('Refresh to see the updated schedule.'))
   })
 }
 if(canEdit&&intent==='reschedule')choose()
 else if(canEdit&&intent==='cancel')review()
 else overview()
}
