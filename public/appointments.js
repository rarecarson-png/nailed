import {$,icon,esc,calendar,monthOf,moveMonth,modal,summary,sms,toast} from './ui.js'
import {dateLabel,time,plusDay,categories,options,slots,duration,startBlocks,splitVisits,money} from './model.js'
import {memberLoad,bookingMember,openAccount} from './member.js'
import {visitTime} from './visit-message.js'

const panel=$('#visitPane'),tabs=$('.visit-tabs')
const route=()=>location.hash==='#appointments'?'appointments':location.hash==='#availability'?'availability':''
const shortDate=d=>dateLabel(d,{weekday:'long',month:'long',day:'numeric'})
export function blocks(data,date,minutes,start,action='time'){
 const items=startBlocks(data,date,minutes)
 if(!items.length)return '<p>No hours on this date.</p>'
 return `<div class="slots block-times">${items.map(b=>b.open?
  `<button type="button" class="slot" data-${action}="${b.start}" aria-pressed="${b.start===start}">${time(b.start)}</button>`:
  `<button type="button" class="slot" disabled aria-label="${time(b.start)} unavailable">${time(b.start)}</button>`).join('')}</div>`
}

function myVisits(member,c,now){
 if(!member)return `<div class="wrap visits-body"><h2>My appointments</h2><p>Log in to see your upcoming appointments, check your deposit and request changes.</p><button class="primary" data-account="clientLogin">Log in ${icon('arrow-right')}</button></div>`
 const {upcoming,previous}=splitVisits(member.appointments,now)
 const card=b=>{
  const pending=b.status==='Pending'
  const ref=`my ${b.service} on ${dateLabel(b.date)} at ${time(b.start)} ET (${b.id.slice(0,8)})`
  const text=what=>sms(c.phone,`Hi Aniyah! ${what}`)
  const moved=b.lastChange?.kind==='moved'&&!b.lastChange.byClient
  return `<article class="visit-card" data-appointment="${esc(b.id)}">
    ${moved?`<p class="was-moved"><b>New appointment time</b><br>Previously ${visitTime(b.lastChange)}</p>`:''}
    <div class="row"><b>${pending?'Pending deposit':'Confirmed'}</b><span>${money(b.deposit)} deposit ${b.depositReceived?'received':'due'}</span></div>
    <h3>${shortDate(b.date)}, ${b.date.slice(0,4)}</h3>
    <p class="visit-hours">${time(b.start)} – ${time(b.start+b.mins)} ET</p>
    <div class="visit-line"><b>${esc(b.service)}</b><b>${money(b.price,b.max)}</b></div>
    <p>${esc(b.detail)}${b.detail?' · ':''}${duration(b.mins)}</p><p>${esc(b.place)}</p>
    ${pending?`<p class="visit-payment">Send your ${money(b.deposit)} deposit by Zelle or Apple Pay. Text Aniyah for payment details and the address.</p>`:''}
    ${moved?`<a class="primary" data-confirm-time href="${text('The new time on '+visitTime(b)+' works for me. Thank you!')}">${icon('message-circle')} Text to confirm new time</a>`:''}
    ${!moved||pending?`<a class="${moved?'line-link deposit-contact':'primary'}" href="${text(pending?'Can you send the deposit details and address for '+ref+'?':'I have a question about '+ref+'.')}">${icon('message-circle')} ${pending?'Text Aniyah about my deposit':'Text Aniyah'}</a>`:''}
    <div class="visit-requests">
    <button class="line-link" data-manage-visit="${esc(b.id)}" data-intent="reschedule">Reschedule</button>
    <button class="line-link" data-manage-visit="${esc(b.id)}" data-intent="cancel">Cancel appointment</button></div>
  </article>`
 }
 return `<div class="wrap visits-body">
   <div class="visit-head"><h2>My appointments</h2><button data-refresh-visits class="line-link">Refresh</button></div>
   <div class="personal-grid"><div>
    ${upcoming.length?`<div class="eyebrow">Next appointment</div>${card(upcoming[0])}`:'<p>No upcoming appointments on your account.</p><a class="primary" href="#availability">Find an opening '+icon('arrow-right')+'</a>'}
    ${upcoming.length>1?`<h3 class="more-visits">Later appointments</h3>${upcoming.slice(1).map(card).join('')}`:''}
   </div><aside class="visit-sidebar">
    ${upcoming.length?`<h3>Changing your appointment</h3><p>${esc(c.policies[0])} Your current time stays booked until you confirm a change. Text Aniyah for help with short notice.</p><a class="line-link" href="#availability">Check availability ${icon('arrow-right')}</a>`:''}
    <h3>Booked as a guest?</h3><p>Use your private booking link or <a href="${sms(c.phone,'Hi Aniyah! Can you link my guest appointment to my Nailed account?')}">text Aniyah to link your visit</a>.</p>
    ${previous.length?`<details class="member-past"><summary>Past & canceled (${previous.length})</summary>${previous.map(b=>`<div class="past-visit" data-appointment="${esc(b.id)}"><b>${b.status==='Canceled'?'Canceled':b.status==='Completed'?'Completed':'Past'}</b>${summary(b)}${b.status==='Canceled'?'<a class="line-link" href="#availability">Find a new time '+icon('arrow-right')+'</a>':''}</div>`).join('')}</details>`:''}
    <button class="line-link" data-account>My account & rewards ${icon('chevron-right')}</button>
   </aside></div>
  </div>`
}

function serviceChoices(c){
 return categories.flatMap((label,cat)=>options(c,cat).map(s=>({
  id:s.id,cat,key:cat+'-'+s.id,label:(cat===2?'Campus · ':'')+s.name,minutes:s.mins+(cat===2?c.travel.mins:0)
 })))
}

export function visitTabs({read,refresh,start}){
 let day,month,service='',selected=null,loadId=0,last=''
 let focusVisit=location.hash.match(/^#appointments\/([a-f0-9-]{36})$/i)?.[1]
 if(focusVisit)history.replaceState(null,'',location.pathname+location.search+'#appointments')
 const show=html=>{if(panel.innerHTML!==html)panel.innerHTML=html}
 function calendarView(){
  const data=read(),{config:c,now,busy}=data
  const choices=serviceChoices(c)
  if(!c.open||!choices.length)return `<div class="wrap visits-body"><h2>Bookings paused</h2><a class="line-link" href="${sms(c.phone)}">Text Aniyah about openings</a></div>`
  selected=choices.find(s=>s.key===service)
  service=selected?.key||''
  const mins=selected?.minutes??Math.min(...choices.map(s=>s.minutes))
  const available=d=>slots(c,busy,d,mins,now)
  const first=(from,to)=>{
   for(let d=from;d<=to;d=plusDay(d,1))if(available(d).length)return d
   return null
  }
  if(!month||month<monthOf(now.today)||month>now.through){
   day=first(now.today,now.through)
   month=monthOf(day||now.today)
  }
  if(!day||!available(day).length)day=first(month,plusDay(moveMonth(month,1),-1))
  const times=day?available(day):[]
  return `<div class="wrap visits-body">
   <div class="visit-head"><h2>Availability</h2><button class="line-link" data-earliest>First opening ${icon('arrow-right')}</button></div>
   <div class="open-grid"><div class="open-month">
    ${calendar(month,day,d=>available(d).length,now)}
    <div class="month-key"><span>Open</span><span>Selected</span><span>Unavailable</span></div>
   </div>
   <div class="open-day">
    <label><span>Service</span><select id="openService"><option value="">All services</option>${choices.map(s=>`<option ${service===s.key?'selected':''} value="${esc(s.key)}">${esc(s.label)} · ${duration(s.minutes)}</option>`).join('')}</select></label>
    ${day?`<h3>${shortDate(day)}</h3><p class="time-hint">${times.length} start time${times.length===1?'':'s'} · Eastern time</p>
    ${blocks(data,day,mins,null,'opening')}
    <p class="time-note">Select a time to start booking. ${selected?'Longer sets and add-ons may need a different time.':'Available times depend on your service, length and nail art.'} You can book as a guest.</p>`:
    `<h3>No openings this month</h3><p>Try another month or service, or <a class="line-link" href="${sms(c.phone)}">text Aniyah</a>.</p>`}
   </div></div></div>`
 }
 function render(force=false){
  const name=route(),m=bookingMember()
  const link=$('#appointmentsLink')
  const label=m?icon('user')+'My appointments':icon('lock')+'Log in to manage appointments'
  if(link.dataset.signed!==String(!!m)){
   link.classList.toggle('locked',!m)
   link.dataset.signed=String(!!m)
   link.innerHTML=label
  }
  for(const a of tabs.querySelectorAll('a')){
   const current=name&&a.hash===location.hash
   if(current)a.setAttribute('aria-current','page')
   else a.removeAttribute('aria-current')
   a.setAttribute('aria-expanded',String(!!current))
  }
  panel.hidden=!name
  if(!name){panel.replaceChildren();last='';return}
  $('#joinCard').hidden=true
  const data=read()
  if(!data){show('<div class="wrap visits-body">Loading…</div>');return}
  const key=JSON.stringify([name,data.config.revision,name==='appointments'?[m?.code,m?.appointments,data.now.today,data.now.minutes]:[data.now,data.busy,service,day,month]])
  if(!force&&last===key)return
  last=key
  show(name==='appointments'?myVisits(m,data.config,data.now):calendarView())
  if(name==='appointments'&&focusVisit&&m){
    const el=[...panel.querySelectorAll('[data-appointment]')].find(node=>node.dataset.appointment===focusVisit)
    focusVisit=null
    if(el){
      const past=el.closest('details')
      if(past)past.open=true
      el.tabIndex=-1
      el.focus({preventScroll:true})
      requestAnimationFrame(()=>el.scrollIntoView({block:'center'}))
    }
  }
 }
 async function open(){
  const name=route(),run=++loadId
  if(!name){render();return}
  $('#joinCard').hidden=true
  window.scrollTo({top:0,behavior:'instant'})
  if(name==='appointments'){
   last=''
   panel.hidden=false
   show('<div class="wrap visits-body">Checking your appointments…</div>')
   try{
    const member=await memberLoad(read().config)
    if(run!==loadId||name!==route())return
    render()
    if(!member&&!modal.open)openAccount('clientLogin')
   }catch{
    if(run===loadId)show('<div class="wrap visits-body"><p>Couldn’t load your appointments.</p><button class="line-link" data-refresh-visits>Try again</button></div>')
   }
  }else{
   render()
   try{await refresh();if(run===loadId)render()}catch{toast('Couldn’t refresh openings. Try again.')}
  }
 }
 function manage(){
  if(modal.open)modal.close()
  if(route()==='appointments')open()
  else location.hash='appointments'
 }
 navigator.serviceWorker?.addEventListener('message',({data})=>{
   if(data?.type!=='visit-change')return
   focusVisit=data.visitId
   if(modal.open)modal.addEventListener('close',manage,{once:true})
   else manage()
 })
 document.addEventListener('nailed-visits',manage)
 document.addEventListener('nailed-member',()=>render())
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-visits]'))manage()
 })
 window.addEventListener('hashchange',e=>{
  const old=new URL(e.oldURL).hash
  if((route()||old==='#appointments'||old==='#availability')&&modal.open&&$('#joinForm'))modal.close()
  if(read())open()
  if(!route()&&['#home','#services','#policies','#gallery','#about'].includes(location.hash)){
   const section=document.getElementById(location.hash.slice(1))
   if(section)requestAnimationFrame(()=>section.scrollIntoView())
  }
 })
 tabs.onclick=e=>{
  const link=e.target.closest('a')
  if(!link||link.hash!==location.hash)return
  e.preventDefault()
  if(link.id==='appointmentsLink'&&!bookingMember())return open()
  location.hash='home'
 }
 panel.onchange=e=>{
  if(e.target.id!=='openService')return
  service=e.target.value
  render(true)
  $('#openService')?.focus({preventScroll:true})
 }
 panel.onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn||btn.disabled)return
  const d=btn.dataset
  if('refreshVisits' in d)return open()
  if('earliest' in d){month=day=null;render(true);return}
  if(d.month){month=moveMonth(month,+d.month);day=null;render(true);panel.querySelector('[data-month="'+d.month+'"]')?.focus({preventScroll:true});return}
  if(d.day){
   day=d.day;render(true)
   panel.querySelector('[data-day="'+day+'"]')?.focus({preventScroll:true})
   if(innerWidth<=760&&panel.querySelector('.block-times')?.getBoundingClientRect().bottom>innerHeight)panel.querySelector('.open-day').scrollIntoView({block:'nearest'})
   return
  }
  if('opening' in d){
   const chosen={date:day,start:+d.opening}
   return start(selected?.cat??null,selected?.id,chosen)
  }
 }
 return {open,render,route}
}
