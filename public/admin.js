import {$,api,modal,show,esc,icon,logo,toast,sms,summary,monthOf,moveMonth,calendar} from './ui.js'
import {dateLabel,dayNames,duration,formatted,money,time,slots} from './model.js'
$('#logo').innerHTML=logo
$('#alerts').innerHTML=icon('bell')+' <span class="full">Booking alerts</span>'
$('#alerts').ariaLabel='Booking alerts'
$('#logout').innerHTML=icon('log-out')
const tabs=['Schedule','Clients','Prices','Hours','Settings'],icons=['calendar-days','users','gem','clock','settings']
const panel=$('#panel')
let state,c,tab=0,date,month,mode='Upcoming',draft,registration,sub,dirty=false
const reg='serviceWorker' in navigator?navigator.serviceWorker.register('/sw.js').then(async()=>{registration=await navigator.serviceWorker.ready;sub=await registration.pushManager?.getSubscription()}).catch(()=>{}):Promise.resolve()
function signin(setup){
 $('#tabs').innerHTML=''
 $('#alerts').classList.add('hide')
 $('#logout').classList.add('hide')
 if(modal.open)modal.close()
 panel.innerHTML=`<form id="login" class="auth"><img src="/icon.svg" alt="Nailed"><h2>${setup?'Set up your studio':'Studio sign in'}</h2><p>${setup?'Aniyah, enter the one-time setup code and choose a password for your private calendar.':'Welcome back, Aniyah. Enter your studio password.'}</p><input type="hidden" autocomplete="username" value="Aniyah">${setup?'<label>One-time setup code<input required autocomplete="off" type="password" name="code"></label>':''}<label>${setup?'New password':'Password'}<input type="password" name="password" required minlength="12" maxlength="180" autocomplete="${setup?'new-password':'current-password'}"></label>${setup?'<small>Use at least 12 characters. Save it in your password manager.</small><label>Confirm password<input type="password" name="repeat" required autocomplete="new-password"></label>':''}<p class="error" role="alert"></p><button class="primary wide">${setup?'Create password':'Sign in'} ${icon('arrow-right')}</button></form>`
 $('#login').onsubmit=async e=>{
   e.preventDefault()
   const f=Object.fromEntries(new FormData(e.target))
   if(setup&&f.password!==f.repeat)return $('.error').textContent='The passwords don’t match.'
   const btn=e.target.querySelector('button')
   btn.disabled=true
   try{await api({action:'login',code:f.code,password:f.password});await load()}
   catch(err){$('.error').textContent=err.message;btn.disabled=false}
 }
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
 panel.innerHTML=`<div class="row"><h2>Your schedule</h2><button class="secondary small" data-reload>Refresh</button></div><div class="schedule"><div><div class="box">${calendar(month,date,d=>all.some(b=>b.date===d&&active(b)),state.now,true)}<p>Pink dots mark booked days. All times are Eastern.</p><button class="secondary wide small" data-today>Today</button></div><div class="box"><h3>${c.open?'Bookings open':'Bookings paused'}</h3><p>${pending.length} awaiting deposit · ${up.length} upcoming</p><button class="line-link" data-tab="3">Manage availability ${icon('arrow-right')}</button></div></div><div class="box agenda"><div class="row"><strong>${mode==='Day'?dateLabel(date):mode+' appointments'}</strong><a class="round" aria-label="Add appointment via client page" href="/book">${icon('calendar-plus')}</a></div><div class="subnav">${Object.keys(lists).map(m=>`<button data-mode="${m}" aria-pressed="${m===mode}">${m}${m==='Pending'?' ('+pending.length+')':''}</button>`).join('')}</div>${entries.map(item).join('')||'<p class="hint">No appointments here yet.</p>'}${mode==='Day'?c.blocks.filter(b=>b.date===date).map(b=>`<p class="hint">Blocked · ${time(b.start)} – ${time(b.start+b.mins)}</p>`).join(''):''}</div></div>`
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
function visit(id){
 const b=state.bookings.find(b=>b.id===id)
 show(`<div class="eyebrow">${b.status} · ${id.slice(0,8)}</div><h2>${esc(b.name)}</h2><p>${formatted(b.phone)}</p>${summary(b)}<p>${esc(b.notes)}</p><a href="${sms(b.phone,'Hi '+esc(b.name)+', it’s Aniyah from Nailed. About your '+dateLabel(b.date)+' appointment…')}" class="line-link">Text client ${icon('message-circle')}</a>
 ${b.status==='Pending'?`<button class="primary" data-status="Confirmed">Confirm ${money(b.deposit)} deposit & booking</button>`:''}
 ${b.status==='Confirmed'?'<button class="primary" data-status="Completed">Mark completed</button><button class="secondary" data-status="Pending">Return to pending</button>':''}
 ${active(b)?`<button class="secondary" id="move">Reschedule</button><div id="moving" hidden><label>New date<input type="date" id="newdate" min="${state.now.today}" max="${state.now.through}" value="${b.date}"></label><label>New start time (Eastern)<select id="newtime"></select></label><button class="primary" id="reschedule">Save new time</button></div><button class="secondary bad" data-status="Canceled">Cancel appointment</button>`:''}
 <p class="hint">Changes appear on the client’s private link. Text them directly about any change.</p><p class="error"></p>`)
 async function apply(status,newdate=b.date,start=b.start){
   if(status==='Canceled'&&!confirm('Cancel this visit and release the time?'))return
   modal.querySelectorAll('button').forEach(x=>x.disabled=true)
   try{
    await api({action:'amend',id,version:b.version,status,date:newdate,start})
    modal.close();await load();toast('Appointment updated')
   }catch(e){modal.querySelectorAll('button').forEach(x=>x.disabled=false);toast(e.message)}
 }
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
 if(type==='area')return `<label>${label}<textarea data-key="${k}" required rows="3" maxlength="450">${esc(v)}</textarea></label>`
 return `<label>${label}<input type="${type}" data-key="${k}" value="${esc(v)}" required ${type==='number'?'min="0" max="999"':''} ${attrs}></label>`
}
const enabled=(k,t='Offer to clients')=>input(t,k+'.active','checkbox')
const pair=k=>`<div class="pair">${input('Price ($)',k+'.price')}${input('Minutes',k+'.mins')}</div>`
const hm=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
const mins=s=>Number(s.slice(0,2))*60+Number(s.slice(-2))
function settings(){
 draft=structuredClone(c)
 let body=''
 if(tab===2){
   body=`<h2>Services & prices</h2><p class="hint">Changes apply to new requests. Tap a service to edit.</p>`
   body+=draft.services.map((s,i)=>{
    const k='services.'+i
    return `<details><summary>${esc(s.name)}<small>${s.active?money(s.price)+' · '+duration(s.mins):'Hidden'}</small></summary>${enabled(k)}${input('Service name',k+'.name','text','maxlength="65"')}${input('Description',k+'.description','area')}${pair(k)}</details>`
   }).join('')
   body+=`<details><summary>Length upgrades</summary><p>The extension price and time already cover short sets. Add these amounts to the base.</p>${draft.lengths.slice(1).map((l,i)=>'<h3>'+l.name+'</h3>'+pair('lengths.'+(i+1))).join('')}</details>`
   body+='<details><summary>Nail art tiers</summary>'+draft.designs.slice(1).map((d,i)=>{
    const k='designs.'+(i+1)
    return input('Tier '+(i+1),k+'.name','text','maxlength="40"')+'<div class="rate">'+input('Min ($)',k+'.price')+input('Max ($)',k+'.max')+input('Minutes',k+'.mins')+'</div>'
   }).join('')+'</details>'
   body+='<details><summary>Campus & soak-off</summary>'+enabled('travel','Offer Winthrop visits')+pair('travel')+enabled('removal','Offer soak-offs')+pair('removal')+'</details>'
 }else if(tab===3){
   body=`<h2>Availability</h2><div class="box">${input('Accept online booking requests','open','checkbox')}<h3>Weekly hours</h3><p>Eastern time. Existing appointments stay in place.</p>${dayNames.map((name,i)=>{
     const h=draft.hours[i]
     return `<div class="hour"><label class="check"><input type="checkbox" data-hour="${i}" ${h?'checked':''}>${name}</label>${[0,1].map(j=>`<input type="time" aria-label="${name} ${j?'closing':'opening'}" data-hour="${i}" data-index="${j}" value="${hm((h||[600,1080])[j])}" ${h?'required':'disabled'}>`).join('')}</div>`
   }).join('')}</div><div class="box"><h3>Block time off</h3><p>Add a break or a day off, then save your changes.</p><label>Date<input type="date" id="offdate" min="${state.now.today}" value="${date<state.now.today?state.now.today:date}"></label><div class="pair"><label>From<input type="time" id="offstart" value="10:00"></label><label>Until<input type="time" id="offend" value="18:00"></label></div><div class="pair"><button type="button" class="secondary small" data-block="part">Add block</button><button type="button" class="secondary small" data-block="all">Full day</button></div><div id="blocks"></div></div>`
 }else{
   body=`<h2>Studio settings</h2><div class="box"><h3>Booking details</h3>${input('Contact number (10 digits)','phone','tel','pattern="[0-9]{10}"')}${input('Non-refundable deposit ($)','deposit')}</div><div class="box"><h3>Policies</h3>${['Cancellations','Late arrivals','Nail prep','Fills & guests','Campus preparation'].map((label,i)=>input(label,'policies.'+i,'area')).join('')}</div><div class="box"><h3>Home Screen & alerts</h3><p>On iPhone, open this admin page in Safari. Tap Share, Add to Home Screen, then Add. Launch Nailed from its pink N icon, sign in and turn on alerts.</p><button type="button" class="secondary" data-alerts>${icon('bell')} Booking alerts</button></div>`
 }
 panel.innerHTML='<form class="settings">'+body+'<div class="save"><p class="error"></p><button type="submit" class="primary wide">'+icon('save')+' Save changes</button></div></form>'
 if(tab===3)blocks()
 const form=$('.settings')
 form.oninput=e=>{
  const t=e.target,k=t.dataset.key
  if(k){
   const [o,key]=path(k)
   o[key]=t.type==='checkbox'?t.checked:t.type==='number'?t.valueAsNumber:t.value
   dirty=true
  }
  if('hour' in t.dataset){
   const row=t.closest('.hour'),on=row.querySelector('input').checked,times=[...row.querySelectorAll('[type=time]')]
   times.forEach(x=>{x.disabled=!on;x.required=on})
   draft.hours[t.dataset.hour]=on?times.map(x=>mins(x.value)):null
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
function blocks(){
 $('#blocks').innerHTML=draft.blocks.map((b,i)=>`<button class="list-item" type="button" data-unblock="${i}"><span>${dateLabel(b.date)}<small>${b.mins===1440?'All day':time(b.start)+' – '+time(b.start+b.mins)}</small></span>Remove ${icon('x')}</button>`).join('')
}
function block(all){
 const start=all?0:mins($('#offstart').value),end=all?1440:mins($('#offend').value)
 const d=$('#offdate').value
 if(!(end>start&&d>=state.now.today))return toast('Choose a date and valid time range.')
 draft.blocks.push({date:d,start,mins:end-start})
 dirty=true;blocks()
}
async function alerts(){
 await reg
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)
 const installed=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone
 const can=registration&&state.vapid&&'Notification'in window&&'PushManager'in window&&(!ios||installed)
 show(`<div class="eyebrow">Nailed · Studio</div><h2>Booking alerts</h2><p>Get a notification when someone requests a time. Client names and phone numbers stay off the lock screen.</p>
 <div class="summary"><strong>On your iPhone</strong><br>Open this admin page in Safari on iOS 16.4 or later. Tap Share → Add to Home Screen → Add. Open Nailed from your Home Screen, sign in and tap the bell.</div>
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
 if('tab' in d){
   if(!canLeave())return
   dirty=false;tab=Number(d.tab);render();window.scrollTo({top:0,behavior:'instant'})
   return
 }
 if('reload' in d)return load().then(()=>toast('Up to date')).catch(e=>toast(e.message))
 if('block'in d)return block(d.block==='all')
 if('unblock'in d){draft.blocks.splice(+d.unblock,1);dirty=true;return blocks()}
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

