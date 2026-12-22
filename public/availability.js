import {hoursOn,dayNames,plusDay,time,dateLabel,collides} from './model.js'
import {weekday,validHours,rangeLabel,same,changes,breaksOn,flipDay,undoChange} from './hours.js'
import {esc,icon,monthOf,moveMonth,toast} from './ui.js'

const hm=n=>Number.isInteger(n)?String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'):''
const minutes=t=>t.value?Number(t.value.slice(0,2))*60+Number(t.value.slice(-2)):null
const short=n=>time(n).replace(':00','').replace(' AM','a').replace(' PM','p')
const compact=h=>!h?'Closed':validHours(h)?short(h[0])+'–'+short(h[1]):'Check'
const dayName=d=>dateLabel(d,{weekday:'short',month:'short',day:'numeric'})
const appointments=(list,d)=>list.filter(b=>b.date===d&&b.status!=='Canceled')
const shiftInput=(which,n,attr)=>`<input type="time" min="${which?'05:00':'04:00'}" max="${which?'23:59':'23:00'}" value="${hm(n)}" ${attr}>`

export function availability(panel,state,initial,callbacks){
 const saved=state.config
 let draft=structuredClone(saved),date=initial,month=monthOf(date),saving=false,review=false
 const previous=new Map()
 panel.innerHTML=`<form class="hours-view" novalidate>
  <div class="edit-fields">
  <div class="row hours-title"><h2>Availability</h2><button type="button" class="line-link" data-week>Weekly hours ${icon('clock')}</button></div>
  <div id="paused"></div>
  <div class="hours-layout">
   <section class="hours-month" aria-label="Monthly availability">
    <div class="row month-head"><h3 id="monthName" aria-live="polite"></h3><div class="actions">
     <button class="today-link" type="button" data-now>Today</button>
     <button class="round" type="button" data-shift="-1" aria-label="Previous month">${icon('chevron-left')}</button>
     <button class="round" type="button" data-shift="1" aria-label="Next month">${icon('chevron-right')}</button>
    </div></div>
    <div class="week-names">${dayNames.map(n=>'<span>'+n.slice(0,3)+'</span>').join('')}</div>
    <div id="monthGrid"></div>
    <div class="calendar-key"><span><b>×</b> Close</span><span><b>+</b> Open</span><span><i></i> Booked</span><span><i></i> Edited</span></div>
   </section>
   <section class="hours-editor" aria-label="Selected day"></section>
  </div>
  <details class="week-settings"><summary>Weekly hours & online booking</summary><div id="weekRows"></div></details>
  </div>
  <div class="hours-save save">
    <div class="error" role="alert"></div>
    <div id="reviewRows"></div>
    <div class="save-controls"><button type="button" id="reviewToggle" aria-controls="reviewRows"></button>
    <button class="secondary small" type="button" data-reset>Reset</button>
    <button class="primary small" type="submit">Save</button></div>
  </div></form>`
 const form=panel.querySelector('.hours-view'),get=s=>form.querySelector(s)
 function weekly(){
  get('#weekRows').innerHTML=`<label class="check"><input type="checkbox" data-online ${draft.open?'checked':''}>Accept online bookings</label>
   <p>These hours repeat each week. Edits for a single date take priority. All times are Eastern.</p>
   ${dayNames.map((name,i)=>{
    const h=draft.hours[i]
    return `<div class="hour"><label class="check"><input type="checkbox" data-weekday="${i}" ${h?'checked':''}>${name}</label>${[0,1].map(j=>shiftInput(j,(h||[600,1080])[j],`aria-label="${name} ${j?'closing':'opening'}" data-weekday="${i}" ${h?'':'disabled'}`)).join('')}</div>`
   }).join('')}`
 }
 // A pointer or keyboard may still be on the toggle while hours change.
 // Keep every day button mounted for the lifetime of this month.
 const monthGrid=get('#monthGrid')
 function buildMonth(today){
  const end=moveMonth(month,1),offset=weekday(month)
  get('#monthName').textContent=dateLabel(month,{month:'long',year:'numeric'})
  get('[data-shift="-1"]').disabled=month<='2000-01-01'
  get('[data-shift="1"]').disabled=month>='2099-12-01'
  let html='<div class="outside"></div>'.repeat(offset),cells=offset
  for(let d=month;d<end;d=plusDay(d,1)){
   html+=`<div class="month-cell">
    <button type="button" class="cell-main" data-calendar-day="${d}" ${d===today?'aria-current="date"':''}>
     <b>${Number(d.slice(-2))}</b><span class="cell-hours"></span>
     <span class="cell-activity"></span>
    </button>
    ${d<today?'':`<button type="button" data-toggle-day="${d}">${icon('plus')}</button>`}
   </div>`
   cells++
  }
  monthGrid.innerHTML=html+'<div class="outside"></div>'.repeat((7-cells%7)%7)
  monthGrid.dataset.month=month
  monthGrid.dataset.today=today
 }
 function grid(){
  const today=state.now.today
  if(monthGrid.dataset.month!==month||monthGrid.dataset.today!==today)buildMonth(today)
  for(const main of monthGrid.querySelectorAll('[data-calendar-day]')){
   const d=main.dataset.calendarDay,cell=main.parentElement,toggle=cell.querySelector('[data-toggle-day]')
   const h=hoursOn(draft,d),past=d<today,count=appointments(state.bookings,d).length
   const blocks=breaksOn(draft,d),changed=!past&&(!same(h,hoursOn(saved,d))||!same(breaksOn(saved,d),blocks)||!same(saved.dateHours[d],draft.dateHours[d]))
   const label=dateLabel(d)+', '+rangeLabel(h)+', '+count+' appointments'+(blocks.length?', '+blocks.length+' breaks':'')+(changed?', edited':'')
   const selected=String(d===date)
   if(main.getAttribute('aria-label')===label&&main.getAttribute('aria-pressed')===selected)continue
   cell.className=['month-cell',past?'past':'',!h?'closed':'',changed?'edited':'',d===date?'selected':'',d===today?'is-today':''].filter(Boolean).join(' ')
   main.setAttribute('aria-label',label)
   main.setAttribute('aria-pressed',selected)
   main.querySelector('.cell-hours').textContent=compact(h)
   const activity=main.querySelector('.cell-activity'),key=count+'-'+blocks.length
   if(activity.dataset.key!==key){
    const booking=count?`<span class="day-count"><i></i>${count}<span> ${count===1?'visit':'visits'}</span></span>`:''
    activity.innerHTML=booking+(blocks.length?`<span class="has-block" title="Blocked time">${icon('clock')}</span>`:'')
    activity.dataset.key=key
   }
   if(toggle){
    const action=h?'Close ':'Open '
    toggle.title=action+dayName(d)
    toggle.setAttribute('aria-label',action+dateLabel(d))
   }
  }
 }
 function visits(){
  const list=appointments(state.bookings,date)
  get('#dayVisits').innerHTML=`<h4>Appointments (${list.length})</h4>${list.length?list.map(b=>`<div class="hour-visit"><strong>${esc(b.name)}</strong>
   <span>${time(b.start)} – ${time(b.start+b.mins)}</span>
   <small>${esc(b.service)} · ${esc(b.status)}</small></div>`).join(''):'<p>No appointments.</p>'}
   ${list.some(b=>['Pending','Confirmed'].includes(b.status))?'<p>Changes only affect new bookings. Existing appointments stay in place.</p>':''}`
 }
 function editor(){
  const h=hoursOn(draft,date),past=date<state.now.today,blocks=breaksOn(draft,date)
  const from=h?Math.max(h[0],Math.min(720,h[1]-60)):0
  get('.hours-editor').innerHTML=`<div class="row"><h3>${dayName(date)}</h3><button type="button" class="line-link" data-back-month>Calendar</button></div>
    <p id="savedTime"></p>
    ${past?'<p>Past date · View only</p>':`
    ${date>state.now.through?'<p>Clients can book this date within 90 days.</p>':''}
    <div class="row hour-status"><label class="check"><input type="checkbox" data-available ${h?'checked':''}>${h?'Open':'Closed'}</label>
    <button type="button" class="line-link" data-usual>Use weekly hours</button></div>
    ${h?`<div class="pair">${['Opens','Closes'].map((name,i)=>`<label>${name}${shiftInput(i,h[i],`data-custom-hour="${i}"`)}</label>`).join('')}</div>`:''}
    ${blocks.length?`<h4>Blocked time</h4>${blocks.map(b=>`<div class="blocked row"><span>${time(b.start)} – ${time(b.start+b.mins)}</span><button type="button" class="line-link bad" data-unblock="${draft.blocks.indexOf(b)}">Remove</button></div>`).join('')}`:''}
    ${h?`<details class="add-break"><summary>${icon('plus')} Block time</summary><div class="pair">
      <label>From<input type="time" id="offstart" value="${hm(from)}"></label>
      <label>Until<input type="time" id="offend" value="${hm(Math.min(h[1],from+60))}"></label></div>
      <button class="secondary small wide" type="button" data-block>Add block</button></details>`:''}`}
    <div id="dayVisits"></div>`
  visits()
  label()
 }
 function label(){
  const custom=Object.hasOwn(draft.dateHours,date)
  if(get('[data-usual]'))get('[data-usual]').hidden=!custom
  get('#savedTime').textContent='Saved hours · '+rangeLabel(hoursOn(saved,date))+' ET'
 }
 function reviewChanges(){
  const list=changes(saved,draft),dirty=!!list.length
  if(!dirty)review=false
  callbacks.changed(dirty,date)
  get('#paused').innerHTML=draft.open?'':'<p>Online bookings paused. You can turn them on under Weekly hours.</p>'
  get('[data-reset]').disabled=!dirty
  get('[type=submit]').disabled=!dirty
  const button=get('#reviewToggle')
  button.disabled=!dirty
  button.setAttribute('aria-expanded',String(dirty&&review))
  button.innerHTML=dirty?`${list.length} unsaved ${list.length===1?'change':'changes'} ${icon('chevron-down')}`:'No unsaved changes'
  get('#reviewRows').hidden=!review||!dirty
  get('#reviewRows').innerHTML=list.map(({id,label,before,after})=>`<div class="change-row">
    <button type="button" data-jump="${id}"><b>${label}</b> <span>${before} → <strong>${after}</strong></span></button>
    <button type="button" class="line-link" data-undo="${id}" aria-label="Undo ${label}">Undo</button></div>`).join('')
  const chosen=get('[data-jump="'+date+'"]')?.closest('.change-row')
  if(chosen)get('#reviewRows').scrollTop=chosen.offsetTop
  const badDay=Object.keys(draft.dateHours).find(d=>!validHours(draft.dateHours[d])),badWeek=draft.hours.findIndex(h=>!validHours(h))
  const problem=badDay?dayName(badDay):badWeek>=0?dayNames[badWeek]:''
  get('.error').textContent=problem?'Check '+problem+'. Open at 4 AM or later and close after opening.':''
  if(problem)get('[type=submit]').disabled=true
 }
 function draw(){
  grid();editor();reviewChanges()
 }
 function select(d,scroll=false){
  date=d;month=monthOf(date);draw()
  if(scroll&&matchMedia('(max-width: 900px)').matches)get('.hours-editor').scrollIntoView({block:'start'})
 }
 function addBlock(){
  const start=minutes(get('#offstart')),end=minutes(get('#offend')),h=hoursOn(draft,date)
  if(start===null||end===null||start>=end)return toast('Choose a start time before the end time.')
  if(!validHours(h)||start<h[0]||end>h[1])return toast('Choose a block within opening hours.')
  const block={date,start,mins:end-start}
  if(appointments(state.bookings,date).some(x=>collides(x,block)))return toast('A visit is already booked during this time.')
  if(draft.blocks.some(x=>collides(x,block)))return toast('This overlaps another block.')
  draft.blocks.push(block)
  draw()
 }
 form.oninput=e=>{
  const t=e.target,d=t.dataset
  if('available' in d){flipDay(draft,date,previous);return draw()}
  if('online' in d){draft.open=t.checked;return reviewChanges()}
  if('customHour' in d){
   const h=[...hoursOn(draft,date)]
   h[+d.customHour]=minutes(t)
   if(same(h,draft.hours[weekday(date)])&&!Object.hasOwn(saved.dateHours,date))delete draft.dateHours[date]
   else draft.dateHours[date]=h
   grid();label();reviewChanges()
  }
  if('weekday' in d){
   const row=t.closest('.hour'),on=row.querySelector('input').checked,times=[...row.querySelectorAll('[type=time]')]
   times.forEach(x=>x.disabled=!on)
   draft.hours[+d.weekday]=on?times.map(minutes):null
   draw()
  }
 }
 function openWeekly(){
  const details=get('.week-settings')
  details.open=true
  details.scrollIntoView({block:'start'})
 }
 form.onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn||saving)return
  const d=btn.dataset
  if(d.shift){
   const first=moveMonth(month,+d.shift)
   return select(first===monthOf(state.now.today)?state.now.today:first)
  }
  if('now' in d)return select(state.now.today)
  if('backMonth' in d)return get('.hours-month').scrollIntoView({block:'start'})
  if('week' in d)return openWeekly()
  if(d.calendarDay)return select(d.calendarDay,true)
  if(d.toggleDay){
   flipDay(draft,d.toggleDay,previous)
   select(d.toggleDay)
   return
  }
  if('usual' in d){delete draft.dateHours[date];previous.delete(date);return draw()}
  if('block' in d)return addBlock()
  if('unblock' in d){draft.blocks.splice(+d.unblock,1);return draw()}
  if(d.undo){undoChange(saved,draft,d.undo);previous.delete(d.undo);weekly();return draw()}
  if(d.jump)return d.jump.includes('-')?select(d.jump,true):openWeekly()
  if(btn.id==='reviewToggle'){review=!review;return reviewChanges()}
  if('reset' in d){
   draft=structuredClone(saved);previous.clear();weekly();draw()
   toast('Unsaved changes reset')
  }
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(saving||get('[type=submit]').disabled)return
  saving=true;form.inert=true
  get('[type=submit]').textContent='Saving…'
  try{await callbacks.save(draft)}
  catch(err){get('.error').textContent=err.message}
  finally{saving=false;form.inert=false;get('[type=submit]').textContent='Save'}
 }
 weekly();draw()
 return ()=>{if(form.isConnected&&!saving){grid();visits()}}
}
