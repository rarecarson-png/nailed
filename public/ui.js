import {couponTitle} from './rewards.js'
import {time,dateLabel,plusDay,slots,formatted,duration,money} from './model.js'
export const $=q=>document.querySelector(q)
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const icon=name=>`<svg class="icon" aria-hidden="true"><use href="/icons.svg#${name}"></use></svg>`
export const logo=`<a class="brand" href="/" aria-label="Nailed home"><img src="/icon.svg" alt=""><b>Nailed</b></a>`
export const instagram=`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.4"/><circle cx="17.7" cy="6.45" r=".6" fill="currentColor"/></svg>`
export const ig='https://www.instagram.com/nailedby_niyahh/'
export function sms(phone,msg='Hi Aniyah! I have a question about booking.'){
 return 'sms:+1'+phone+(/iPhone|iPad|iPod/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(msg)
}
export async function api(data,privatePage=false){
 const res=await fetch('/api/studio'+(privatePage?'?admin=1':''),data?{method:'POST',headers:{'Content-Type':'application/json','X-Nailed':'1'},body:JSON.stringify(data)}:{cache:'no-store'})
 const result=await res.json().catch(()=>({error:'Please try again shortly.'}))
 if(!res.ok||result.error)throw Object.assign(new Error(result.error||'Unable to save.'),{status:res.status})
 return result
}
export function toast(msg){
 const el=$('#toast')
 clearTimeout(toast.t)
 el.innerText=msg
 if(!el.showPopover){el.style.display='block';toast.t=setTimeout(()=>el.style.display='none',4200);return}
 if(!el.matches(':popover-open'))el.showPopover()
 toast.t=setTimeout(()=>el.hidePopover(),4200)
}
export const modal=$('#modal')
export function show(html){
 modal.innerHTML=`<button type="button" class="round close" data-close aria-label="Close">${icon('x')}</button>${html}`
 if(!modal.open){
  if(modal.classList.contains('inline-flow'))modal.show()
  else modal.showModal()
 }
 if(modal.classList.contains('inline-flow'))window.scrollTo({top:0,behavior:'instant'})
 modal.scrollTop=0
 modal.querySelector('h2')?.setAttribute('tabindex','-1')
 modal.querySelector('h2')?.focus({preventScroll:true})
}
modal.onclick=e=>{if(e.target.closest('[data-close]'))modal.close()}
export const monthOf=d=>d.slice(0,7)+'-01'
export function moveMonth(d,n){
 const m=new Date(monthOf(d)+'T12:00Z')
 m.setUTCMonth(m.getUTCMonth()+n)
 return m.toISOString().slice(0,10)
}
export function calendar(month,selected,available,now,admin=false){
 const offset=new Date(month+'T12:00Z').getUTCDay(),end=moveMonth(month,1)
 let days='<span></span>'.repeat(offset)
 for(let date=month;date<end;date=plusDay(date,1)){
  const ok=available(date)
  days+=`<button type="button" class="day ${ok?'has':''} ${date===now.today?'today':''}" data-day="${date}" aria-label="${dateLabel(date)}" aria-pressed="${selected===date}" ${!admin&&!ok?'disabled':''}>${+date.slice(-2)}</button>`
 }
 return `<div class="calendar"><div class="row"><button type="button" class="round" aria-label="Previous month" data-month="-1" ${!admin&&month<=monthOf(now.today)?'disabled':''}>${icon('chevron-left')}</button><strong>${dateLabel(month,{month:'long',year:'numeric'})}</strong><button type="button" class="round" aria-label="Next month" data-month="1" ${!admin&&end>now.through?'disabled':''}>${icon('chevron-right')}</button></div><div class="dates">${'SMTWTFS'.split('').map(d=>'<small>'+d+'</small>').join('')}${days}</div></div>`
}
export const summary=b=>`<section class="summary"><div class="row"><strong>${esc(b.service)}</strong><b>${money(b.price,b.max)}</b></div>${b.discount?`<div class="reward-used">${esc(b.discount==='welcome'&&!b.discountPercent?'Friend code':couponTitle[b.discount])} · Was ${money(b.original,b.originalMax)}</div>`:''}<div>${esc(b.detail)}</div><div>${b.place} · ${duration(b.mins)}</div>${b.date?`<strong>${dateLabel(b.date)} · ${time(b.start)} – ${time(b.start+b.mins)}</strong>`:''}</section>`
export const portraitUrl=about=>/^[a-f0-9]{32}$/.test(about?.portrait)?'/api/studio?portrait='+about.portrait:'/aniyah.webp'
export function aboutContent(about,preview=false,photo=portraitUrl(about)){
 const paragraphs=about.bio.trim().split(/\n\s*\n/).map(p=>'<p>'+esc(p.trim())+'</p>').join('')
 const link=preview?'<span class="line-link contact">'+esc(about.contact.trim())+'</span>':'<a class="line-link contact">'+esc(about.contact.trim())+'</a>'
 return `<img loading="lazy" src="${esc(photo)}" alt="Aniyah, your nail artist"><div><h2>${esc(about.heading.trim())}</h2>${paragraphs}${link}</div>`
}
export const announcement=a=>`<div class="eyebrow">Nailed by Niyah</div><h2>${esc(a.title)}</h2><p class="copy">${esc(a.message)}</p><button class="primary" data-dismiss>${esc(a.button)} ${icon('arrow-right')}</button>`
export function policies(c){
 const labels=['Cancellations','Late arrivals','Nail prep','Fills & guests','Campus visits']
 const icons=['calendar-x','clock','heart','user','graduation-cap']
 return `<div class="deposit"><strong>${money(c.deposit)} non-refundable deposit</strong><p>Aniyah accepts Zelle and Apple Pay at <a href="${sms(c.phone)}">${formatted(c.phone)}</a>. Text her directly for the deposit and address. Your deposit goes toward your total. Your appointment is confirmed once Aniyah verifies payment.</p></div><div class="rules">${c.policies.map((p,i)=>`<div>${icon(icons[i])}<span><strong>${labels[i]}</strong>${esc(p)}${i===4?' A '+money(c.travel.price)+' travel fee applies.':''}</span></div>`).join('')}</div>`
}
