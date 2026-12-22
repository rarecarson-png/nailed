import {announcement,$,api,modal,show,esc,icon,logo,toast,sms,summary,monthOf,moveMonth,calendar} from './ui.js'
import {hoursOn,collides,categories,options,quote,useLength,useArt,useRemoval,dateLabel,dayNames,duration,formatted,money,time,slots} from './model.js'
$('#logo').innerHTML=logo.replace('href="/"','href="/admin"').replace('/icon.svg','/admin-icon.svg')
$('#alerts').innerHTML=icon('bell')+' <span class="full">Booking alerts</span>'
$('#alerts').ariaLabel='Booking alerts'
$('#logout').innerHTML=icon('log-out')
const tabs=['Schedule','Clients','Prices','Hours','Settings','Pop-ups'],icons=['calendar-days','users','gem','clock','settings','message-circle']
const panel=$('#panel')
let state,c,tab=0,date,month,mode='Upcoming',draft,registration,sub,dirty=false
const reg='serviceWorker' in navigator?navigator.serviceWorker.register('/sw.js').then(async()=>{registration=await navigator.serviceWorker.ready;sub=await registration.pushManager?.getSubscription()}).catch(()=>{}):Promise.resolve()
function signin(setup){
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
 if(silent&&(tab>0||modal.open||dirty))return
 state=next;c=state.config
 state.bookings.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 date??=state.now.today;month??=monthOf(date)
 $('#alerts').classList.remove('hide')
 $('#logout').classList.remove('hide')
 render()
}
function render(){
 $('#tabs').innerHTML=tabs.map((t,i)=>`<button data-tab="${i}" aria-pressed="${i===tab}">${icon(icons[i])}${t}</button>`).join('')
 if(tab===0)return schedule()
 if(tab===1)return clients()
 settings()
}
const future=b=>b.date>state.now.today||b.date===state.now.today&&b.start+b.mins>state.now.minutes
const active=b=>b.status==='Confirmed'||b.status==='Pending'
const item=b=>`<button class="list-item" data-visit="${b.id}"><span><b>${esc(b.name)}</b><small>${dateLabel(b.date,{month:'short',day:'numeric'})} · ${time(b.start)} – ${time(b.start+b.mins)}</small><small>${esc(b.service)} · ${b.place}</small></span><span class="status ${b.status}">${b.status}</span>${icon('chevron-right')}</button>`
function schedule(){
 const all=state.bookings,up=all.filter(x=>active(x)&&future(x)),pending=all.filter(x=>x.status==='Pending')
 const lists={Upcoming:up,Day:all.filter(x=>x.date===date),Pending:pending,All:all}
 const entries=lists[mode]
 panel.innerHTML=`<div class="row"><h2>Your schedule</h2><button class="primary small" data-add-visit>${icon("plus")} Add visit</button></div><div class="schedule"><div><div class="box">${calendar(month,date,d=>all.some(b=>b.date===d&&active(b)),state.now,true)}<p>Dots mark booked days. All times are Eastern.</p><button class="secondary wide small" data-today>Today</button></div><div class="box"><h3>${c.open?'Bookings open':'Bookings paused'}</h3><p>${pending.length} awaiting deposit · ${up.length} upcoming</p><button class="line-link" data-tab="3">Manage availability ${icon('arrow-right')}</button></div></div><div class="box agenda"><div class="row"><strong>${mode==='Day'?dateLabel(date):mode+' appointments'}</strong><button class="line-link" data-reload>Refresh</button></div><div class="subnav">${Object.keys(lists).map(m=>`<button data-mode="${m}" aria-pressed="${m===mode}">${m}${m==='Pending'?' ('+pending.length+')':''}</button>`).join('')}</div>${mode==='Day'?`<div class="day-summary row"><span>${rangeLabel(hoursOn(c,date))}</span>${date>=state.now.today?'<button class="line-link" data-tab="3">Edit hours</button>':''}</div>`:''}${entries.map(item).join('')||'<p class="hint">No appointments here yet.</p>'}${mode==='Day'?c.blocks.filter(b=>b.date===date).map(b=>`<p class="hint">Blocked · ${time(b.start)} – ${time(b.start+b.mins)}</p>`).join(''):''}</div></div>`
}
function clients(){
 panel.innerHTML=`<div class="row"><h2>Your clients</h2><button class="secondary small" data-reload>Refresh</button></div><div class="box"><label>Search by name or phone<input id="search" type="search" placeholder="Find a client"></label><div id="contacts"></div></div>`
 const groups=new Map()
 for(const b of state.bookings){
   if(!groups.has(b.phone))groups.set(b.phone,[])
   groups.get(b.phone).push(b)
 }
 $('#search').oninput=()=>{
  const query=$('#search').value.toLowerCase().trim()
  $('#contacts').innerHTML=[...groups].filter(([p,rows])=>p.includes(query)||rows.some(b=>b.name.toLowerCase().includes(query))).map(([p,rows])=>`<button class="list-item" data-client="${p}"><span><b>${esc(rows.at(-1).name)}</b><small>${formatted(p)} · ${rows.length} visit${rows.length===1?'':'s'}</small></span>${icon('chevron-right')}</button>`).join('')||'<p>No matching clients yet.</p>'
 }
 $('#search').oninput()
}
function contactInputs(b={}){
 return `<label>Client name<input name="name" required minlength="2" maxlength="70" value="${esc(b.name)}"></label><label>Mobile number<input name="phone" required type="tel" maxlength="20" value="${esc(b.phone)}"></label><label>Notes<textarea name="notes" maxlength="500" rows="2">${esc(b.notes)}</textarea></label>`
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
 show(`<button class="back" data-visit="${b.id}">${icon('arrow-left')} Back</button><h2>${restore?'Reopen':'Edit'} appointment</h2><form id="visitForm">${contactInputs(b)}<div class="pair"><label>Price ($)<input type="number" min="0" max="9999" name="price" value="${b.price}" required></label><label>Minutes<input type="number" id="minutes" min="15" max="1440" name="mins" value="${b.mins}" required></label></div>${b.price!==b.max?`<label class="check"><input type="checkbox" name="final">Set final price instead of the ${money(b.price,b.max)} range</label>`:''}${scheduleInputs(restore&&b.date<state.now.today?state.now.today:b.date)}<button class="primary" type="submit">${restore?'Reopen as pending':'Save appointment'}</button></form>`)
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
   $('#options').innerHTML=(useLength(s)?pick('Length','length',c.lengths):'')+(useArt(s)?pick('Nail art','design',c.designs):'')+(c.removal.active&&useRemoval(s)?'<label class="check"><input id="remove" type="checkbox">Add soak-off</label>':'')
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
 show(`<div class="eyebrow">${b.status} · ${id.slice(0,8)}</div><h2>${esc(b.name)}</h2><p>${formatted(b.phone)}</p>${summary(b)}<p>${esc(b.notes)}</p><a href="${sms(b.phone,'Hi '+esc(b.name)+', it’s Aniyah from Nailed. About your '+dateLabel(b.date)+' appointment…')}" class="line-link">Text client ${icon('message-circle')}</a>
 ${b.status==='Pending'?`<button class="primary" data-status="Confirmed">Confirm ${money(b.deposit)} deposit & booking</button>`:''}
 ${b.status==='Confirmed'?'<button class="primary" data-status="Completed">Mark completed</button><button class="secondary" data-status="Pending">Return to pending</button>':''}
 ${active(b)?`<button class="secondary" id="move">Reschedule</button><div id="moving" hidden><label>New date<input type="date" id="newdate" min="${state.now.today}" max="${state.now.through}" value="${b.date}"></label><label>New start time (Eastern)<select id="newtime"></select></label><button class="primary" id="reschedule">Save new time</button></div><button class="secondary bad" data-status="Canceled">Cancel appointment</button>`:''}
 <button class="secondary" id="editVisit">Edit details</button>${!active(b)?'<button class="secondary" id="restore">Reopen appointment</button>':''}<p class="hint">Changes appear on the client’s private link. Text them directly about any change.</p><p class="error"></p>`)
 async function apply(status,newdate=b.date,start=b.start,change){
   if(status==='Canceled'&&!confirm('Cancel this visit and release the time?'))return
   modal.querySelectorAll('button').forEach(x=>x.disabled=true)
   try{
    await api({action:'amend',id,version:b.version,status,date:newdate,start,change})
    modal.close();await load();toast('Appointment updated')
   }catch(e){modal.querySelectorAll('button').forEach(x=>x.disabled=false);toast(e.message)}
 }
 $('#editVisit').onclick=()=>editVisit(b,apply)
 if($('#restore'))$('#restore').onclick=()=>editVisit(b,apply,true)
 modal.querySelectorAll('[data-status]').forEach(x=>x.onclick=()=>apply(x.dataset.status))
 if(active(b)){
  $('#move').onclick=()=>{$('#moving').hidden=!$('#moving').hidden;$('#newdate').onchange()}
  $('#newdate').onchange=()=>{
    const times=slots(c,state.bookings.filter(x=>x.id!==id),$('#newdate').value,b.mins,state.now)
    $('#newtime').innerHTML=times.map(t=>`<option value="${t}">${time(t)}</option>`).join('')||'<option>No openings</option>'
    $('#reschedule').disabled=!times.length
  }
  $('#reschedule').onclick=()=>apply(b.status,$('#newdate').value,+$('#newtime').value)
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
const hm=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
const mins=s=>Number(s.slice(0,2))*60+Number(s.slice(-2))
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
   body=priceEditor()
   body+=`<details><summary>Length upgrades</summary><p>The extension price and time already cover short sets. Add these amounts to the base.</p>${draft.lengths.slice(1).map((l,i)=>'<h3>'+l.name+'</h3>'+pair('lengths.'+(i+1))).join('')}</details>`
   body+='<details><summary>Nail art tiers</summary>'+draft.designs.slice(1).map((d,i)=>{
    const k='designs.'+(i+1)
    return input('Tier '+(i+1),k+'.name','text','maxlength="40"')+'<div class="rate">'+input('Min ($)',k+'.price')+input('Max ($)',k+'.max')+input('Minutes',k+'.mins')+'</div>'
   }).join('')+'</details>'
   body+='<details><summary>Campus & soak-off</summary>'+enabled('travel','Offer Winthrop visits')+pair('travel')+enabled('removal','Offer soak-offs')+pair('removal')+'</details>'
 }else if(tab===3){
   body=`<h2>Availability</h2><div class="box single-day">
     <h3>Change one day</h3><p>Pick a date to open a weekend or block time. All times are Eastern.</p>
     <label>Date<input type="date" id="offdate" min="${state.now.today}" required value="${date<state.now.today?state.now.today:date}"></label>
     <div id="hoursForDate"></div>
   </div>
   <div id="upcomingHours"></div>
   <div class="box">${input('Accept online booking requests','open','checkbox')}<h3>Weekly hours</h3><p>These hours repeat every week. Changes for a specific date take priority.</p>${dayNames.map((name,i)=>{
     const h=draft.hours[i]
     return `<div class="hour"><label class="check"><input type="checkbox" data-hour="${i}" ${h?'checked':''}>${name}</label>${[0,1].map(j=>`<input type="time" aria-label="${name} ${j?'closing':'opening'}" data-hour="${i}" data-index="${j}" value="${hm((h||[600,1080])[j])}" ${h?'required':'disabled'}>`).join('')}</div>`
   }).join('')}</div>`
 }else if(tab===5){
   body=`<h2>Pop-ups & messages</h2><div class="box"><h3>Client experience</h3><p>Keep booking policies visible even when all pop-ups are off.</p>${input('Show a welcome pop-up','announcements.enabled','checkbox')}${input('Show it once per visit','announcements.once','checkbox')}${input('Open booking and photos in a pop-up','announcements.bookingDialog','checkbox')}<button type="button" class="secondary small" data-no-pop>Turn off all pop-ups</button></div>
   <div class="box"><h3>Welcome pop-up</h3><p>The button takes clients to your service menu.</p>${input('Heading','announcements.title','text','maxlength="65"')}${input('Message','announcements.message','area')}${input('Button text','announcements.button','text','maxlength="35"')}<button class="secondary small" type="button" data-preview>Preview pop-up</button></div>
   <div class="box"><h3>Booking messages</h3><p>These optional notes appear alongside the deposit and address instructions.</p>${input('Before clients choose a service','announcements.bookingNote','area')}${input('After a request is submitted','announcements.afterNote','area')}</div>`
 }else{
   body=`<h2>Studio settings</h2><div class="box"><h3>Booking details</h3>${input('Contact number (10 digits)','phone','tel','pattern="[0-9]{10}"')}${input('Non-refundable deposit ($)','deposit')}</div><div class="box"><h3>Policies</h3>${['Cancellations','Late arrivals','Nail prep','Fills & guests','Campus preparation'].map((label,i)=>input(label,'policies.'+i,'area')).join('')}</div><div class="box"><h3>Home Screen & alerts</h3><p>On iPhone, open this admin page in Safari. Tap Share, Add to Home Screen, then Add. Launch Nailed Admin from its pink N icon, sign in and turn on alerts.</p><button type="button" class="secondary" data-alerts>${icon('bell')} Booking alerts</button></div>`
 }
 panel.innerHTML='<form class="settings">'+body+'<div class="save"><p class="error"></p><button type="submit" class="primary wide">'+icon('save')+' Save changes</button></div></form>'
 if(tab===3){
  $('#offdate').onchange=()=>{
   const d=$('#offdate').value
   if(!d||d<state.now.today){$('#offdate').value=date<state.now.today?state.now.today:date;return}
   selectDate(d)
  }
  selectDate($('#offdate').value)
 }
 const form=$('.settings')
 form.addEventListener('invalid',e=>{const details=e.target.closest('details');if(details)details.open=true},true)
 for(const x of form.querySelectorAll('[data-key^="announcements."]'))x.required=false
 form.oninput=e=>{
  const t=e.target,k=t.dataset.key
  if(k){
   const [o,key]=path(k)
   o[key]=t.type==='checkbox'?t.checked:t.tagName==='SELECT'?+t.value:t.type==='number'?(t.value===''?'':t.valueAsNumber):t.value
   if(k==='open')drawHours()
   dirty=true
  }
  if('customHour' in t.dataset){
   if(!draft.dateHours[date])return
   draft.dateHours[date][+t.dataset.customHour]=t.value?mins(t.value):null
   dirty=true
   updateDayLabel()
  }
  if('hour' in t.dataset){
   const row=t.closest('.hour'),on=row.querySelector('input').checked,times=[...row.querySelectorAll('[type=time]')]
   times.forEach(x=>{x.disabled=!on;x.required=on})
   draft.hours[t.dataset.hour]=on?times.map(x=>x.value?mins(x.value):null):null
   drawHours()
   dirty=true
  }
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  const btn=form.querySelector('[type=submit]')
  btn.disabled=true
  try{await api({action:'save',config:draft});dirty=false;await load();toast('Saved to the client page')}
  catch(e){btn.disabled=false;$('.error').textContent=e.message;if(e.status===401)await load()}
 }
}
function rangeLabel(h){
 if(!h)return 'Closed'
 if(!h.every(Number.isInteger)||h[0]>=h[1])return 'Check times'
 return time(h[0])+' – '+time(h[1])
}
function dateBlocks(d){
 return draft.blocks.filter(b=>b.date===d).sort((a,b)=>a.start-b.start)
}
function selectDate(d){
 date=d;month=monthOf(d);mode='Day'
 $('#offdate').value=d
 drawHours()
}
function updateDayLabel(){
 const h=hoursOn(draft,date)
 $('#dayTitle').textContent=dateLabel(date,{weekday:'long',month:'short',day:'numeric'})+' · '+rangeLabel(h)
 const list=[...new Set([...Object.keys(draft.dateHours),...draft.blocks.map(b=>b.date)])].filter(d=>d>=state.now.today).sort()
 $('#upcomingHours').innerHTML=list.length?`<details><summary>Upcoming changes (${list.length})</summary>${list.map(d=>{
  const n=dateBlocks(d).length
  return `<button type="button" class="list-item" data-select-date="${d}"><span>${dateLabel(d)}<small>${rangeLabel(hoursOn(draft,d))}${n?' · '+n+' block'+(n===1?'':'s'):''}</small></span>${icon('chevron-right')}</button>`
 }).join('')}</details>`:''
}
function drawHours(){
 const h=hoursOn(draft,date),mode=Object.hasOwn(draft.dateHours,date)?(h?'open':'closed'):'usual'
 const list=dateBlocks(date)
 const visits=state.bookings.filter(b=>b.date===date&&active(b))
 const breaks=list.map(b=>`<div class="row blocked"><span>${time(b.start)} – ${time(b.start+b.mins)}</span><button type="button" class="line-link bad" data-unblock="${draft.blocks.indexOf(b)}">Remove ${icon('x')}</button></div>`).join('')
 $('#hoursForDate').innerHTML=`<b id="dayTitle" aria-live="polite"></b>
  <div class="day-options">${[['usual','Usual hours'],['open','Open'],['closed','Close day']].map(([value,name])=>`<button type="button" data-date-mode="${value}" aria-pressed="${mode===value}">${name}</button>`).join('')}</div>
  ${mode==='open'?`<div class="pair">${['Opens','Closes'].map((label,i)=>`<label>${label}<input type="time" min="04:00" required data-custom-hour="${i}" value="${Number.isInteger(h[i])?hm(h[i]):''}"></label>`).join('')}</div>`:''}
  ${!draft.open?'<p class="bad">Online bookings are paused below.</p>':''}
  ${date>state.now.through?'<p>Clients can see this date when it’s within 90 days.</p>':''}
  ${visits.length?`<p>Existing visits stay booked. ${visits.map(b=>time(b.start)+' – '+time(b.start+b.mins)).join(', ')}.</p>`:''}
  ${list.length?`<h3>Blocked time</h3>${breaks}`:''}
  ${h?`<div class="breaks"><h3>Block time</h3>
  <div class="pair"><label>From<input type="time" id="offstart" value="${hm(Math.max(h[0]||0,Math.min(720,(h[1]||780)-60)))}"></label><label>Until<input type="time" id="offend" value="${hm(Math.min(h[1]||780,Math.max(780,(h[0]||0)+60)))}"></label></div>
  <button type="button" class="secondary small wide" data-block>${icon('plus')} Add block</button></div>`:'<p>Tap Open to offer appointments on this date only.</p>'}`
 updateDayLabel()
}
function chooseMode(mode){
 if(mode==='usual')delete draft.dateHours[date]
 else if(mode==='closed')draft.dateHours[date]=null
 else draft.dateHours[date]=[...(hoursOn(draft,date)||draft.hours[new Date(date+'T12:00Z').getUTCDay()]||[600,1080])]
 dirty=true;drawHours()
}
function block(){
 const from=$('#offstart').value,until=$('#offend').value
 const start=mins(from),end=mins(until)
 if(!from||!until||start>=end)return toast('Choose a start time before the end time.')
 const b={date,start,mins:end-start}
 if(state.bookings.some(x=>x.status!=='Canceled'&&collides(x,b)))return toast('A visit is already booked in this block. Move it first.')
 if(draft.blocks.some(x=>collides(x,b)))return toast('This overlaps a block. Remove the old block to change it.')
 draft.blocks.push(b)
 dirty=true;drawHours()
}
async function alerts(){
 await reg
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)
 const installed=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone
 const can=registration&&state.vapid&&'Notification'in window&&'PushManager'in window&&(!ios||installed)
 show(`<div class="eyebrow">Nailed · Studio</div><h2>Booking alerts</h2><p>Get a notification when someone requests a time. Client names and phone numbers stay off the lock screen.</p>
 <div class="summary"><strong>On your iPhone</strong><br>Open this admin page in Safari on iOS 16.4 or later. Tap Share → Add to Home Screen → Add. Open Nailed Admin from your Home Screen, sign in and tap the bell.</div>
 ${can?`<button class="primary" id="enable">${icon('bell')} ${sub?'Send test alert':'Enable notifications'}</button>${sub?'<button class="secondary" id="disable">Turn off on this device</button>':''}`:'<p>Open the installed app or use a supported browser to turn on push notifications.</p>'}<p class="error"></p>`)
 if(!can)return
 $('#enable').onclick=async()=>{
   $('#enable').disabled=true
   try{
    if(await Notification.requestPermission()!=='granted')throw Error('Allow notifications for Nailed in your device settings.')
    const raw=state.vapid.replace(/-/g,'+').replace(/_/g,'/')
    sub=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(raw),ch=>ch.charCodeAt(0))})
    await api({action:'subscribe',subscription:sub.toJSON()})
    await api({action:'test',endpoint:sub.endpoint})
    modal.close();toast('Test alert sent')
   }catch(e){$('#modal .error').textContent=e.message;$('#enable').disabled=false}
 }
 if($('#disable'))$('#disable').onclick=async()=>{
  try{await api({action:'unsubscribe',endpoint:sub.endpoint});await sub.unsubscribe();sub=null;modal.close();toast('Alerts turned off')}catch(e){toast(e.message)}
 }
}
function canLeave(){return !dirty||confirm('Discard unsaved changes?')}
$('#alerts').onclick=alerts
$('#logout').onclick=async()=>{
 if(!canLeave())return
 try{await api({action:'logout',endpoint:sub?.endpoint});await sub?.unsubscribe().catch(()=>{});location.replace('/admin')}catch(e){toast(e.message)}
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('button')
 if(!el||!state)return
 const d=el.dataset
 if('alerts' in d)return alerts()
 if('addVisit' in d)return addVisit()
 if('dismiss' in d)return modal.close()
 if('preview' in d)return show(announcement(draft.announcements))
 if('noPop' in d){
  draft.announcements.enabled=draft.announcements.bookingDialog=false
  dirty=true;settings(true);toast('Save changes to turn off all pop-ups.');return
 }
 if('addService' in d||'removeService' in d||'undoService' in d)return editMenu(d)
 if('tab' in d){
   if(!canLeave())return
   dirty=false;tab=Number(d.tab);render();window.scrollTo({top:0,behavior:'instant'})
   return
 }
 if('reload' in d)return load().then(()=>toast('Up to date')).catch(e=>toast(e.message))
 if(d.selectDate){selectDate(d.selectDate);$('.single-day').scrollIntoView();return}
 if(d.dateMode)return chooseMode(d.dateMode)
 if('block'in d)return block()
 if('unblock'in d){draft.blocks.splice(+d.unblock,1);dirty=true;return drawHours()}
 if(d.month){month=moveMonth(month,+d.month);return schedule()}
 if(d.day||'today'in d){date=d.day||state.now.today;month=monthOf(date);mode='Day';schedule();if(innerWidth<761)$('.agenda').scrollIntoView();return}
 if(d.mode){mode=d.mode;return schedule()}
 if(d.visit)return visit(d.visit)
 if(d.client){
  const rows=state.bookings.filter(x=>x.phone===d.client)
  show(`<div class="eyebrow">Client history</div><h2>${esc(rows.at(-1).name)}</h2><a class="line-link" href="sms:+1${d.client}">${formatted(d.client)} ${icon('message-circle')}</a><div style="margin-top:20px">${rows.map(item).join('')}</div>`)
 }
})
function sync(){if(!document.hidden&&state&&tab===0&&!modal.open)load(true).catch(()=>{})}
navigator.serviceWorker?.addEventListener('message',()=>{if(!dirty&&!modal.open){tab=0;mode='Upcoming';sync()}})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',sync)
setInterval(sync,45000)
load().catch(e=>{panel.innerHTML='<div class="box"><h3>Studio unavailable</h3><p>'+esc(e.message)+'</p><a href="/admin" class="line-link">Try again</a></div>'})

