import {emailSettings} from './mail-settings.js'
import {notifications,standalone} from './notifications.js'
import {clients,contact,notes,listItem,clearRecent,clientFilter,pushCheck} from './clients.js'
import {notificationsPage} from './send.js'
import {showChangeDraft} from './change-draft.js'
import {availability} from './availability.js'
import {portraitEditor,portraitSettings} from './portrait-editor.js'
import {rangeLabel} from './hours.js'
import {aboutContent,announcement,$,api,modal,show,esc,icon,logo,toast,sms,summary,monthOf,moveMonth,calendar} from './ui.js'
import {hoursOn,categories,options,quote,bookableDesigns,useLength,useArt,useRemoval,dateLabel,duration,formatted,money,time,slots} from './model.js'
$('#logo').innerHTML=logo.replace('href="/"','href="/admin"').replace('/icon.svg','/admin-icon.svg')
$('#alerts').innerHTML=icon('bell')+' <span class="full">Booking alerts</span>'
$('#alerts').ariaLabel='Booking alerts'
$('#logout').innerHTML=icon('log-out')
const tabs=['Schedule','Clients','Prices','Hours','Settings','Pop-ups','Notifications'],icons=['calendar-days','users','gem','clock','settings','message-circle','bell']
const panel=$('#panel')
let state,c,tab=0,date,month,mode='Upcoming',draft,dirty=false
const checkSender=new URLSearchParams(location.search).get('setup')==='gmail-check'
let openMail=checkSender||location.hash==='#email'
let openTier=location.hash==='#tier-4'
let requestedVisit=location.hash.match(/^#visit=([a-f0-9-]{36})$/i)?.[1]
if(requestedVisit)history.replaceState(null,'',location.pathname+location.search)
const alerts=notifications({admin:true,signedIn:()=>!!state,key:()=>state?.vapid})
function signin(setup){
 clearRecent()
 $('#tabs').innerHTML=''
 $('#alerts').classList.add('hide')
 $('#logout').classList.add('hide')
 if(modal.open)modal.close()
 panel.innerHTML=`<form id="login" class="auth"><div class="eyebrow">Nailed Admin · Step 1 of 2</div><h2>${setup?'Set up your studio':'Studio sign in'}</h2><p>${setup?'Aniyah, enter the one-time setup code and choose a password for your private calendar.':'Welcome back, Aniyah. Enter your studio password.'}</p><input type="hidden" autocomplete="username" value="Aniyah">${setup?'<label>One-time setup code<input required autocomplete="off" type="password" name="code"></label>':''}<label>${setup?'New password':'Password'}<input type="password" name="password" required minlength="12" maxlength="180" autocomplete="${setup?'new-password':'current-password'}"></label>${setup?'<small>Use at least 12 characters. Save it in your password manager.</small><label>Confirm password<input type="password" name="repeat" required autocomplete="new-password"></label>':''}<p class="error" role="alert"></p><button class="primary wide">${setup?'Create password':'Sign in'} ${icon('arrow-right')}</button></form>`
 $('#login').onsubmit=async e=>{
   e.preventDefault()
   const f=Object.fromEntries(new FormData(e.target))
   if(setup&&f.password!==f.repeat)return $('.error').textContent='The passwords don’t match.'
   const btn=e.target.querySelector('button')
   btn.disabled=true
   try{const result=await api({action:'login',code:f.code,password:f.password});e.target.reset();verify(result)}
   catch(err){$('.error').textContent=err.message;btn.disabled=false}
 }
}
function verify(data,recover=false){
 const setup=data.enroll
 const heading=setup?'Set up Google Authenticator':recover?'Recover access':'Two-step sign-in'
 const intro=setup?`<p>In Google Authenticator, tap <b>+</b> and scan this QR code. Using one phone? Choose <b>Enter a setup key</b> instead.</p>
   <img class="qr" alt="Private Nailed Authenticator QR code" src="${data.qr}">
   <details class="manual-key"><summary>Use a setup key on this phone</summary><p>Use Nailed Admin as the account name and choose time based. Keep this key private.</p>
   <code>${esc(data.secret)}</code><button type="button" class="line-link" id="copyKey">${icon('copy')} Copy setup key</button></details>`:
   recover?'<p>Enter an unused backup code to pair a new phone. The code can be used once. You’ll need Google Authenticator on the replacement phone.</p>':
   '<p>Open Google Authenticator and enter the current six-digit code for Nailed.</p>'
 panel.innerHTML=`<form id="verify" class="auth verify"><div class="eyebrow">Nailed Admin · Step 2 of 2</div><h2>${heading}</h2>${intro}
 <label>${recover?'Backup code':'Authenticator code'}
 <input id="otp" name="otp" type="text" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" required ${recover?'maxlength="28" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"':'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000"'}></label>
 <p class="error" role="alert"></p><button class="primary wide" type="submit">${recover?'Set up new phone':setup?'Verify and finish setup':'Verify and sign in'} ${icon('arrow-right')}</button>
 <div class="auth-links">${setup?'':'<button type="button" data-recover class="line-link">'+(recover?'Use Authenticator':'Use a backup code')+'</button>'}
 <button type="button" data-restart class="line-link">Start over</button></div></form>`
 window.scrollTo({top:0,behavior:'instant'})
 if(setup)$('#copyKey').onclick=async()=>{
  try{await navigator.clipboard.writeText(data.secret);$('#copyKey').textContent='Key copied'}
  catch{$('#copyKey').textContent='Press and hold the key above to copy'}
 }
 if(!setup)$('[data-recover]').onclick=()=>verify(data,!recover)
 $('[data-restart]').onclick=()=>location.reload()
 $('#verify').onsubmit=async e=>{
  e.preventDefault()
  const btn=$('#verify [type=submit]')
  btn.disabled=true
  try{
   const r=await api({action:'verify',value:$('#otp').value.trim(),recovery:recover})
   if(r.next==='verify')return verify(r)
   if(r.codes)return backup(r.codes)
   await load()
  }catch(err){
   $('.error').textContent=err.message
   $('#otp').value=''
   btn.disabled=false
  }
 }
}
function backup(codes){
 panel.innerHTML=`<section class="auth verify"><div class="eyebrow">Google Authenticator connected</div>
 <h2>Save your backup codes</h2><p>Keep these in a password manager or another private place. Each code can pair a new phone once. You won’t see this list again.</p>
 <div class="backup-codes">${codes.map(code=>'<code>'+esc(code)+'</code>').join('')}</div>
 <button id="copyCodes" type="button" class="secondary wide">${icon('copy')} Copy all codes</button>
 <label class="check"><input type="checkbox" id="savedCodes">I saved my codes somewhere private.</label>
 <button id="continueAdmin" type="button" disabled class="primary wide">Open my schedule ${icon('arrow-right')}</button></section>`
 window.scrollTo({top:0,behavior:'instant'})
 $('#copyCodes').onclick=async()=>{
   try{await navigator.clipboard.writeText('Nailed Admin backup codes\n'+codes.join('\n'));$('#copyCodes').textContent='Codes copied'}
   catch{toast('Press and hold to select your codes.')}
 }
 $('#savedCodes').onchange=()=>{$('#continueAdmin').disabled=!$('#savedCodes').checked}
 $('#continueAdmin').onclick=()=>load().catch(e=>toast(e.message))
}
async function load(silent=false){
 const next=await api(null,true)
 if(!next.auth){state=null;c=null;return signin(next.setup)}
 if(silent&&(tab>0||modal.open||dirty||changingClient||document.activeElement?.id==='search'))return
 state=next;c=state.config
 if(openMail)tab=4
 else if(openTier)tab=2
 state.bookings.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 date??=state.now.today;month??=monthOf(date)
 $('#alerts').classList.remove('hide')
 $('#logout').classList.remove('hide')
 render()
 if(openTier&&tab===2){
   openTier=false
   history.replaceState(null,'',location.pathname+location.search)
   const name=$('[data-key="designs.4.name"]')
   name.closest('details').open=true
   name.scrollIntoView({block:'center',behavior:'instant'})
   return
 }
 if(openMail){
   openMail=false
   const url=new URL(location.href)
   if(checkSender)url.searchParams.delete('setup')
   history.replaceState(null,'',url.pathname+url.search)
   $('#mailSettings').scrollIntoView({block:'center'})
   if(checkSender)$('#mailSettings [data-connect]')?.click()
   return
 }
 if(requestedVisit){
   const id=requestedVisit
   requestedVisit=null
   if(state.bookings.some(b=>b.id===id&&!b.archived))return visit(id)
   toast('This visit is no longer on your schedule.')
 }
 if(!silent&&standalone()&&window.Notification?.permission==='default'&&state.vapid&&!modal.open){
  try{
   if(!localStorage.getItem('nailed.admin.alertPrompt')){
     localStorage.setItem('nailed.admin.alertPrompt','seen')
     alerts.open()
   }
  }catch{}
 }
}
let updateCalendar,savingHours=false
function render(){
 updateCalendar=null
 $('#tabs').innerHTML=tabs.map((t,i)=>`<button data-tab="${i}" aria-pressed="${i===tab}">${icon(icons[i])}${t}</button>`).join('')
 if(tab===0)return schedule()
 if(tab===1)return clients(panel,state,false,load)
 if(tab===6)return notificationsPage(panel,state,load)
 if(tab===3){
   updateCalendar=availability(panel,state,date,{
     changed(changed,d){dirty=changed;date=d;month=monthOf(date);mode='Day'},
     async save(config){
       savingHours=true
       try{
         await api({action:'save',config})
         dirty=false
         state.config=c={...config,revision:config.revision+1}
         render()
         toast('Availability saved')
         sync()
       }catch(error){
         if(error.status===401)await load()
         else throw error
       }finally{savingHours=false}
     }
   })
   return
 }
 settings()
}
const future=b=>b.date>state.now.today||b.date===state.now.today&&b.start+b.mins>state.now.minutes
const active=b=>b.status==='Confirmed'||b.status==='Pending'
function schedule(){
 const all=state.bookings.filter(b=>!b.archived),up=all.filter(x=>active(x)&&future(x)),pending=all.filter(x=>x.status==='Pending')
 const lists={Upcoming:up,Day:all.filter(x=>x.date===date),Pending:pending,All:all}
 const entries=lists[mode]
 panel.innerHTML=`<div class="row"><h2>Your schedule</h2><button class="primary small" data-add-visit>${icon("plus")} Add visit</button></div><div class="schedule"><div><div class="box">${calendar(month,date,d=>all.some(b=>b.date===d&&active(b)),state.now,true)}<p>Dots mark booked days. All times are Eastern.</p><button class="secondary wide small" data-today>Today</button></div><div class="box"><h3>${c.open?'Bookings open':'Bookings paused'}</h3><p>${pending.length} awaiting deposit · ${up.length} upcoming</p><button class="line-link" data-tab="3">Manage availability ${icon('arrow-right')}</button><button class="line-link stamp-link" data-go-clients>Client stars ${icon('arrow-right')}</button></div></div><div class="box agenda"><div class="row"><strong>${mode==='Day'?dateLabel(date):mode+' appointments'}</strong><button class="line-link" data-reload>Refresh</button></div><div class="subnav">${Object.keys(lists).map(m=>`<button data-mode="${m}" aria-pressed="${m===mode}">${m}${m==='Pending'?' ('+pending.length+')':''}</button>`).join('')}</div>${mode==='Day'?`<div class="day-summary row"><span>${rangeLabel(hoursOn(c,date))}</span>${date>=state.now.today?'<button class="line-link" data-tab="3">Edit hours</button>':''}</div>`:''}${entries.map(agendaItem).join('')||'<p class="hint">No appointments here yet.</p>'}${mode==='Day'?c.blocks.filter(b=>b.date===date).map(b=>`<p class="hint">Blocked · ${time(b.start)} – ${time(b.start+b.mins)}</p>`).join(''):''}</div></div>`
 panel.insertAdjacentHTML('beforeend','<section id="loyalty"></section>')
 clients(panel,state,true,load)
}
const received=b=>b.depositReceived??['Confirmed','Completed'].includes(b.status)
function agendaItem(b){
 return `<div class="with-deposit">${listItem(b)}<div class="visit-info">${contact(b.phone,b)}${notes(b)}
 <div class="visit-controls">${active(b)?`<label class="check deposit-check"><input type="checkbox" data-paid="${b.id}" ${received(b)?'checked':''}>${money(b.deposit)} deposit received</label>`:`<small>Deposit ${received(b)?'received':'unpaid'}</small>`}
 <button type="button" class="remove-visit" data-archive="${b.id}" aria-label="Remove ${esc(b.name)}’s appointment from schedule">${icon('trash-2')} Remove</button></div></div></div>`
}
function archive(id){
 const b=state.bookings.find(b=>b.id===id)
 if(!b)return
 const action=b.archived?'Return this record to the schedule? The appointment status will stay the same.':
  'Remove '+b.name+'’s visit on '+dateLabel(b.date)+' at '+time(b.start)+'? '+(active(b)?'This cancels the appointment and frees the time. '+(future(b)?changeHint(b)+' ':''):'')+'The record stays in Clients.'
 if(!confirm(action))return
 if(modal.open)modal.close()
 return changeClient({action:'archiveVisit',id,version:b.version,archived:!b.archived},b.archived?'Record restored':'Removed from schedule')
}
function changeHint(b){
 return b.pushActive?'Nailed will send a push notification and prepare a text for you.':'Push is off for this visit. You’ll have a text ready to send.'
}
async function showSaved(result,msg){
 if(result.emailed===false)toast('Saved. Check pending emails in Settings.')
 if(result.contact)showChangeDraft(result.contact)
 else if(result.emailed!==false)toast(msg)
 await load().catch(()=>toast('Saved. Refresh to see the latest schedule.'))
}
let changingClient=false
async function changeClient(payload,msg){
 if(changingClient)return
 changingClient=true
 panel.inert=true
 try{
  const result=await api(payload)
  await showSaved(result,msg)
 }catch(e){toast(e.message);await load().catch(()=>{})}
 finally{panel.inert=false;changingClient=false}
}
panel.addEventListener('change',e=>{
 const b=state?.bookings.find(x=>x.id===e.target.dataset.paid)
 if(!b)return
 const checked=e.target.checked
 changeClient({action:'amend',id:b.id,version:b.version,date:b.date,start:b.start,status:checked?'Confirmed':'Pending'},checked?'Deposit recorded · Booking confirmed':'Deposit unchecked · Booking pending')
})
function contactInputs(b={}){
 return `<label>Client name<input name="name" required minlength="2" maxlength="70" value="${esc(b.name)}"></label><label>Mobile number<input name="phone" required type="tel" maxlength="20" value="${esc(b.phone)}" ${b.memberId?'readonly aria-label="Account mobile number"':''}></label><label>Notes<textarea name="notes" maxlength="500" rows="2">${esc(b.notes)}</textarea></label>`
}
function startPicker(b,minutes){
 const select=$('#startTime')
 const dateInput=$('#visitDate')
 function recalc(){
  const times=slots(c,state.bookings.filter(x=>x.id!==b.id),dateInput.value,minutes(),state.now)
  if(b.id&&b.status!=='Canceled'&&dateInput.value===b.date&&minutes()===b.mins&&!times.includes(b.start))times.push(b.start)
  const fixed=(select.value===''?b.start:+select.value)
  select.innerHTML=times.map(t=>`<option value="${t}" ${fixed===t?'selected':''}>${time(t)}</option>`).join('')||'<option value="">No openings</option>'
  $('#visitForm [type=submit]').disabled=!times.length
 }
 dateInput.oninput=recalc
 recalc()
 return recalc
}
function scheduleInputs(d){
 return `<label>Date<input type="date" id="visitDate" required value="${d}" min="${d<state.now.today?d:state.now.today}" max="${state.now.through}"></label><label>Start time (Eastern)<select id="startTime" required></select></label>`
}
function editVisit(b,apply,restore=false){
 show(`<button class="back" data-visit="${b.id}">${icon('arrow-left')} Back</button><h2>${restore?'Reopen':'Edit'} appointment</h2><form id="visitForm">${contactInputs(b)}<div class="pair"><label>Price ($)<input type="number" min="0" max="9999" name="price" step="0.01" value="${b.price}" required></label><label>Minutes<input type="number" id="minutes" min="15" max="1440" name="mins" value="${b.mins}" required></label></div>${b.price!==b.max?`<label class="check"><input type="checkbox" name="final">Set final price instead of the ${money(b.price,b.max)} range</label>`:''}${scheduleInputs(restore&&b.date<state.now.today?state.now.today:b.date)}<p class="hint">If you change the date or time, ${b.pushActive?'the client will get a push and you’ll have a text ready.':'a text will be ready to send.'}</p><button class="primary" type="submit">${restore?'Reopen as pending':'Save appointment'}</button></form>`)
 const recalc=startPicker(b,()=>+$('#minutes').value)
 $('#minutes').oninput=recalc
 $('#visitForm').onsubmit=e=>{
   e.preventDefault()
   const f=Object.fromEntries(new FormData(e.target))
   apply(restore?'Pending':b.status,$('#visitDate').value,+$('#startTime').value,{...f,price:+f.price,mins:+f.mins,final:!!f.final})
 }
}
function addVisit(){
 const cats=[0,1,2,3].filter(i=>options(c,i).length)
 if(!cats.length)return toast('Enable a service under Prices first.')
 show(`<h2>Add appointment</h2><form id="visitForm">
 <label>Category<select id="category">${cats.map(i=>`<option value="${i}">${categories[i]}</option>`).join('')}</select></label>
 <label>Service<select id="service"></select></label>
 <div id="options"></div><div id="estimate"></div>
 ${scheduleInputs(date>=state.now.today?date:state.now.today)}
 ${contactInputs()}<label class="check"><input name="confirmed" type="checkbox">Deposit received · confirm appointment</label>
 <p class="error"></p><button class="primary" type="submit">Add to schedule</button></form>`)
 let f
 const calc=()=>{
   f={cat:+$('#category').value,service:$('#service').value,length:+($('#length')?.value||0),design:+($('#design')?.value||0),remove:!!$('#remove')?.checked}
   const estimate=quote(c,f)
   $('#estimate').innerHTML=summary(estimate)
   startPicker({},()=>estimate.mins)
 }
 const pick=(name,key,choices)=>`<label>${name}<select id="${key}">${choices.map((x,i)=>`<option value="${i}">${esc(x.name)}</option>`).join('')}</select></label>`
 $('#service').onchange=()=>{
   const s=c.services.find(x=>x.id===$('#service').value)
   $('#options').innerHTML=(useLength(s)?pick('Length','length',c.lengths):'')+(useArt(s)?pick('Nail art','design',bookableDesigns(c)):'')+(c.removal.active&&useRemoval(s)?'<label class="check"><input id="remove" type="checkbox">Add soak-off</label>':'')
   calc()
 }
 $('#options').onchange=calc
 $('#category').onchange=()=>{
   $('#service').innerHTML=options(c,+$('#category').value).map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')
   $('#service').onchange()
 }
 $('#category').onchange()
 $('#visitForm').onsubmit=async e=>{
   e.preventDefault()
   const btn=e.target.querySelector('[type=submit]')
   btn.disabled=true
   try{
     await api({action:'manual',...f,...Object.fromEntries(new FormData(e.target)),date:$('#visitDate').value,start:+$('#startTime').value,revision:c.revision})
     date=$('#visitDate').value;month=monthOf(date);mode='Day'
     modal.close();await load();toast('Visit added')
   }catch(err){$('#modal .error').textContent=err.message;btn.disabled=false}
 }
}
function visit(id){
 const b=state.bookings.find(b=>b.id===id)
 const match=active(b)&&!b.memberId&&state.members?.find(m=>m.phone===b.phone)
 show(`<div class="eyebrow">${b.status} · ${id.slice(0,8)}</div><h2>${esc(b.name)}${pushCheck(b.pushActive)}</h2>${contact(b.phone,b)}${b.email?'<p class="hint">'+esc(b.email)+'</p>':''}${summary(b)}${notes(b)}
 ${b.archived?`<button class="secondary" data-archive="${b.id}">Return record to schedule</button>`:`
 ${b.status==='Pending'?`<button class="primary" data-status="Confirmed">Confirm ${money(b.deposit)} deposit & booking</button>`:''}
 ${b.status==='Confirmed'?'<button class="primary" data-status="Completed">Mark completed</button><button class="secondary" data-status="Pending">Return to pending</button>':''}
 ${active(b)?`<button class="secondary" id="move">Reschedule</button><div id="moving" hidden><label>New date<input type="date" id="newdate" min="${state.now.today}" max="${state.now.through}" value="${b.date}"></label><label>New start time (Eastern)<select id="newtime"></select></label><p class="hint">${changeHint(b)}</p><button class="primary" id="reschedule">${b.pushActive?'Save & notify client':'Save & prepare text'}</button></div><button class="secondary bad" data-status="Canceled">Cancel appointment</button>`:''}
 <button class="secondary" id="editVisit">Edit details</button>${match?`<button id="linkVisit" class="secondary">Link to ${esc(match.name)}’s account</button>`:''}${!active(b)?'<button class="secondary" id="restore">Reopen appointment</button>':''}<p class="hint" id="visitHint">${active(b)?'When you reschedule or cancel, the change is saved right away. '+changeHint(b):'Changes appear on the client’s private booking link.'}</p><p class="error"></p>`}`)
 if(b.archived)return
 if(match)$('#linkVisit').onclick=()=>{
   if(!confirm('Share this appointment with '+match.name+' at '+match.phone+'? Check that this is the right client. They will see the visit in My Nailed and can receive reminders.'))return
   modal.close()
   changeClient({action:'linkVisit',id,version:b.version,phone:b.phone,code:match.code},'Appointment linked')
 }
 async function apply(status,newdate=b.date,start=b.start,change){
   if(status==='Canceled'&&!confirm('Cancel this visit and release the time? '+changeHint(b)))return
   modal.querySelectorAll('button').forEach(x=>x.disabled=true)
   try{
    const result=await api({action:'amend',id,version:b.version,status,date:newdate,start,change})
    if(result.contact?.lastChange.kind==='moved'&&mode==='Day'){
      date=result.contact.date;month=monthOf(date)
    }
    modal.close()
    await showSaved(result,'Appointment updated')
   }catch(e){modal.querySelectorAll('button').forEach(x=>x.disabled=false);toast(e.message)}
 }
 $('#editVisit').onclick=()=>editVisit(b,apply)
 if($('#restore'))$('#restore').onclick=()=>editVisit(b,apply,true)
 modal.querySelectorAll('[data-status]').forEach(x=>x.onclick=()=>apply(x.dataset.status))
 if(active(b)){
  $('#move').onclick=()=>{$('#moving').hidden=!$('#moving').hidden;$('#visitHint').hidden=!$('#moving').hidden;$('#newdate').onchange()}
  $('#newdate').onchange=()=>{
    const times=slots(c,state.bookings.filter(x=>x.id!==id),$('#newdate').value,b.mins,state.now)
    $('#newtime').innerHTML=times.map(t=>`<option value="${t}">${time(t)}</option>`).join('')||'<option>No openings</option>'
    $('#reschedule').disabled=!times.length
  }
  $('#reschedule').onclick=()=>{
    if($('#newdate').value===b.date&&+$('#newtime').value===b.start)return toast('Choose a different time or date.')
    apply(b.status,$('#newdate').value,+$('#newtime').value)
  }
 }
}
function path(k){const p=k.split('.'),key=p.pop();return [p.reduce((o,n)=>o[n],draft),key]}
function input(label,k,type='number',attrs=''){
 const [o,key]=path(k),v=o[key]
 if(type==='checkbox')return `<label class="check"><input type="checkbox" data-key="${k}" ${v?'checked':''}>${label}</label>`
 if(type==='area')return `<label>${label}<textarea data-key="${k}" ${k.startsWith('announcements')?'':'required'} rows="3" maxlength="${k.startsWith('services')||k.endsWith('.message')?650:450}">${esc(v)}</textarea></label>`
 return `<label>${label}<input type="${type}" data-key="${k}" value="${esc(v)}" required ${type==='number'?'min="0" max="999"':''} ${attrs}></label>`
}
const enabled=(k,t='Offer to clients')=>input(t,k+'.active','checkbox')
const pair=k=>`<div class="pair">${input('Price ($)',k+'.price')}${input('Minutes',k+'.mins')}</div>`
let removed=[]
function priceEditor(){
 return `<div class="row"><h2>Services & prices</h2><button class="primary small" type="button" data-add-service>${icon('plus')} Add service</button></div><p class="hint">Manage your menu here. Changes apply to new requests after you save. Existing appointments keep their price and time.</p>
 ${removed.length?'<button type="button" class="line-link" data-undo-service>Undo removal · '+esc(removed.at(-1).service.name||'New service')+'</button>':''}`+
 draft.services.map((s,i)=>{
  const k='services.'+i
  s.campus??=s.group!==3;s.art=useArt(s);s.lengths=useLength(s);s.removal=useRemoval(s)
  return `<details data-editor="${i}"><summary>${esc(s.name)||'New service'}<small>${categories[s.group]} · ${s.active?money(s.price)+' · '+duration(s.mins):'Hidden'}</small></summary>
   ${enabled(k,'Show on client page')}${input('Service name',k+'.name','text','maxlength="65"')}
   <label>Category<select data-key="${k}.group">${[0,1,3].map(n=>`<option value="${n}" ${s.group===n?'selected':''}>${categories[n]}</option>`).join('')}</select></label>
   ${input('Full client description',k+'.description','area')}${pair(k)}
   <p>Use the base price and duration for a short set when length options are enabled.</p>
   ${input('Offer short, medium and long lengths',k+'.lengths','checkbox')}
   ${input('Offer nail art tiers',k+'.art','checkbox')}
   ${input('Allow soak-off add-on',k+'.removal','checkbox')}
   ${input('Also offer on campus (except hand models)',k+'.campus','checkbox')}
   <button class="line-link bad" type="button" data-remove-service="${i}">${icon('trash-2')} Remove service</button>
   </details>`
 }).join('')
}
function editMenu(d){
 let target
 if('addService' in d){
  if(draft.services.length>=40)return toast('The menu is full. Remove a service before adding another.')
  const s={id:crypto.randomUUID(),group:0,name:'',description:'',price:50,mins:120,active:true,lengths:true,art:true,removal:true,campus:true}
  draft.services.push(s);target=draft.services.length-1
 }else if('removeService' in d){
  const i=+d.removeService
  if(!confirm('Remove this service from the menu? Existing bookings will be kept. You can undo this before saving.'))return
  removed.push({i,service:draft.services.splice(i,1)[0]})
 }else{
  const last=removed.pop()
  draft.services.splice(last.i,0,last.service);target=last.i
 }
 dirty=true;settings(true)
 if(target!==undefined){
   const editor=$('[data-editor="'+target+'"]')
   editor.open=true;editor.querySelector('[type=text]').focus({preventScroll:true});editor.scrollIntoView({block:'start'})
 }
}
function settings(keep=false){
 if(!keep){draft=structuredClone(c);removed=[]}
 let body=''
 if(tab===2){
   draft.designs[4]??={name:'Couture',price:'',max:'',mins:''}
   body=priceEditor()
   body+=`<details><summary>Length upgrades</summary><p>The extension price and time already cover short sets. Add these amounts to the base.</p>${draft.lengths.slice(1).map((l,i)=>'<h3>'+l.name+'</h3>'+pair('lengths.'+(i+1))).join('')}</details>`
   body+='<details><summary>Nail art tiers</summary>'+draft.designs.slice(1).map((d,i)=>{
    const k='designs.'+(i+1)
    const row=input('Tier '+(i+1),k+'.name','text','maxlength="40"')+'<div class="rate">'+input('Min ($)',k+'.price')+input('Max ($)',k+'.max')+input('Minutes',k+'.mins')+'</div>'
    return i===3?row+'<p id="tierHint" role="status"></p>':row
   }).join('')+'</details>'
   body+='<details><summary>Campus & soak-off</summary>'+enabled('travel','Offer Winthrop visits')+pair('travel')+enabled('removal','Offer soak-offs')+pair('removal')+'</details>'
 }else if(tab===5){
   draft.announcements.joinPrompt??=draft.announcements.bookingDialog
   body=`<h2>Pop-ups & messages</h2><div class="box"><h3>Client experience</h3><p>Keep booking policies visible even when all pop-ups are off.</p>${input('Show the signup and notification prompt','announcements.joinPrompt','checkbox')}${input('Show a welcome pop-up','announcements.enabled','checkbox')}${input('Show it once per visit','announcements.once','checkbox')}${input('Open booking and photos in a pop-up','announcements.bookingDialog','checkbox')}<button type="button" class="secondary small" data-no-pop>Turn off all pop-ups</button></div>
   <div class="box"><h3>Welcome pop-up</h3><p>The button takes clients to your service menu.</p>${input('Heading','announcements.title','text','maxlength="65"')}${input('Message','announcements.message','area')}${input('Button text','announcements.button','text','maxlength="35"')}<button class="secondary small" type="button" data-preview>Preview pop-up</button></div>
   <div class="box"><h3>Booking messages</h3><p>These optional notes appear alongside the deposit and address instructions.</p>${input('Before clients choose a service','announcements.bookingNote','area')}${input('After a request is submitted','announcements.afterNote','area')}</div>`
 }else{
   body=`<h2>Studio settings</h2>
   <div class="box alert-settings"><h3>Booking notifications</h3><p>Get new booking requests and two reminders for each pending or confirmed visit. The first comes at the appointment time the day before. The second comes one hour before the visit. All times are Eastern. Client names may appear on your lock screen.</p>
   ${alerts.button()}${standalone()?'':'<button type="button" class="line-link" data-alerts>'+icon('smartphone')+' Add to Home Screen</button>'}</div>
   <div id="mailSettings" class="box"></div>
   <div class="box about-editor"><h3>About Aniyah</h3>
   <p>Edit the Meet Aniyah section on your client page. Leave a blank line between paragraphs.</p>
   ${input('Heading','about.heading','text','maxlength="60"')}
   <label>Your bio<textarea rows="7" data-key="about.bio" maxlength="1200" required>${esc(draft.about.bio)}</textarea></label>
   ${input('Text button label','about.contact','text','maxlength="40"')}
   <div class="row"><button type="button" class="secondary small" id="previewAbout">Preview bio</button>
   <button type="button" class="line-link" id="editPortrait">Change photo</button>
   <button type="button" class="line-link" id="resetAbout">Reset bio</button></div></div>
   <div class="box"><h3>Booking details</h3>${input('Contact number (10 digits)','phone','tel','pattern="[0-9]{10}"')}${input('Non-refundable deposit ($)','deposit')}</div><div class="box"><h3>Policies</h3>${['Cancellations','Late arrivals','Nail prep','Fills & guests','Campus preparation'].map((label,i)=>input(label,'policies.'+i,'area')).join('')}</div>`
 }
 if(tab===4)body+=portraitSettings
 panel.innerHTML='<form class="settings"><div class="edit-fields">'+body+'</div><div class="save"><p class="error" role="alert"></p><button type="submit" class="primary wide">'+icon('save')+' Save changes</button></div></form>'
 const form=$('.settings')
 form.addEventListener('invalid',e=>{const details=e.target.closest('details');if(details)details.open=true},true)
 if(tab===2){
   const rates=[...form.querySelectorAll('[data-key^="designs.4."][type=number]')]
   const [min,max,minutes]=rates
   min.min=minutes.min=1
   minutes.max=300
   const updateTier=()=>{
     const filled=rates.filter(x=>x.value!=='').length
     for(const x of rates)x.required=filled>0
     max.min=min.value||1
     $('#tierHint').textContent=!filled?'Hidden from clients. Enter both prices and extra minutes, then save to offer Tier 4.':
       rates.every(x=>x.validity.valid)?'Clients can book Tier 4 after you save. Clear all three numbers to hide it.':
       'Enter both prices and 1–300 extra minutes. The maximum must equal or exceed the minimum.'
   }
   rates.forEach(x=>x.addEventListener('input',updateTier))
   updateTier()
 }
 for(const x of form.querySelectorAll('[data-key^="announcements."]'))x.required=false
 form.oninput=e=>{
  const t=e.target,k=t.dataset.key
  if(k){
   const [o,key]=path(k)
   o[key]=t.type==='checkbox'?t.checked:t.tagName==='SELECT'?+t.value:t.type==='number'?(t.value===''?'':t.valueAsNumber):t.value
   dirty=true
  }
 }
 let photo
 if(tab===4){
   emailSettings(state,$('#mailSettings'))
   const checkDirty=()=>{if(form.isConnected)dirty=photo.value!==undefined||JSON.stringify(draft)!==JSON.stringify(c)}
   photo=portraitEditor(form,c.about,checkDirty)
   $('#editPortrait').onclick=()=>{
     $('#portraitEditor').scrollIntoView({block:'center'})
     $('#pickPortrait').focus({preventScroll:true})
   }
  const fields=[...form.querySelectorAll('[data-key^="about."]')]
  const checkAbout=()=>fields.forEach(field=>field.setCustomValidity(field.value.trim()?'':'Enter some text for this field.'))
  for(const field of fields)field.addEventListener('input',checkAbout)
  $('#previewAbout').onclick=()=>{
    checkAbout()
    if(fields.every(field=>field.reportValidity()))show(`<div class="eyebrow">Client preview</div><div class="bio about-preview">${aboutContent(draft.about,true,photo.src)}</div><button class="primary" data-close>Back to editing</button>`)
  }
  $('#resetAbout').onclick=()=>{
    draft.about=structuredClone(c.about)
    for(const field of fields)field.value=draft.about[field.dataset.key.split('.')[1]]
    checkAbout()
    checkDirty()
    toast('Bio restored to the last saved version')
  }
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  const btn=form.querySelector('[type=submit]')
  if(photo?.busy||btn.disabled)return
  btn.disabled=true
  try{await api({action:'save',config:draft,portrait:photo?.value});dirty=false;await load();toast('Saved to the client page')}
  catch(e){btn.disabled=false;$('.error').textContent=e.message;if(e.status===401)await load()}
 }
}
function canLeave(){return !savingHours&&(!dirty||confirm('Discard unsaved changes?'))}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
$('#alerts').onclick=()=>alerts.open()
$('#logout').onclick=async()=>{
 if(!canLeave())return
 dirty=false
 clearRecent()
 const sub=alerts.getSubscription()
 try{await api({action:'logout',endpoint:sub?.endpoint});await sub?.unsubscribe().catch(()=>{});location.replace('/admin')}catch(e){toast(e.message)}
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('button')
 if(!el||!state)return
 const d=el.dataset
 if('alerts' in d)return alerts.open(true)
 if('notify' in d)return alerts.allow(el)
 if('addVisit' in d)return addVisit()
 if('dismiss' in d)return modal.close()
 if('preview' in d)return show(announcement(draft.announcements))
 if('noPop' in d){
  draft.announcements.joinPrompt=draft.announcements.enabled=draft.announcements.bookingDialog=false
  dirty=true;settings(true);toast('Save changes to turn off all pop-ups.');return
 }
 if('addService' in d||'removeService' in d||'undoService' in d)return editMenu(d)
 if('tab' in d){
   if(Number(d.tab)===tab||!canLeave())return
   if(d.tab==='1')clientFilter(d.clientFilter||'All')
   dirty=false;tab=Number(d.tab);render();window.scrollTo({top:0,behavior:'instant'})
   if(tab===3)sync()
   return
 }
 if('reload' in d)return load().then(()=>toast('Up to date')).catch(e=>toast(e.message))
 if(d.month){month=moveMonth(month,+d.month);return schedule()}
 if(d.day||'today'in d){date=d.day||state.now.today;month=monthOf(date);mode='Day';schedule();if(innerWidth<761)$('.agenda').scrollIntoView();return}
 if(d.mode){mode=d.mode;return schedule()}
 if(d.visit)return visit(d.visit)
 if('goClients' in d)return $('#loyalty').scrollIntoView({block:'start'})
 if(d.stamp){
   const count=state.cards?.[d.stamp]||0,delta=Number(d.delta)
   if(delta<0&&count%6===0&&!confirm('Undo the sixth star and remove its unused coupon?'))return
   return changeClient({action:'stamp',phone:d.stamp,count,delta},delta<0?'Star removed':(count+1)%6===0?'15% unlocked · New card started':'Star added')
 }
 if(d.archive)return archive(d.archive)
})
function sync(){
 if(document.hidden||!state||modal.open)return
 if(tab===0&&document.activeElement?.id!=='search'&&!changingClient)return load(true).catch(()=>{})
 if(tab!==3||!updateCalendar)return
 const update=updateCalendar
 api(null,true).then(next=>{
   if(update!==updateCalendar||savingHours||tab!==3||!state)return
   if(!next.auth){state=null;c=null;dirty=false;return signin(next.setup)}
   state.bookings=next.bookings.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
   state.now=next.now
   if(next.config.revision!==c.revision&&!dirty){
     state.config=c=next.config
     return render()
   }
   update()
 }).catch(()=>{})
}
navigator.serviceWorker?.addEventListener('message',({data})=>{
 if(data!=='schedule'&&data?.type!=='schedule')return
 if(dirty||modal.open){toast('Finish your edits to return to the schedule.');return}
 requestedVisit=data?.visitId
 if(!state)return
 tab=0;mode='Upcoming'
 load().catch(()=>toast('Couldn’t refresh your schedule. Try again.'))
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',sync)
setInterval(sync,45000)
load().catch(e=>{panel.innerHTML='<div class="box"><h3>Studio unavailable</h3><p>'+esc(e.message)+'</p><a href="/admin" class="line-link">Try again</a></div>'})
