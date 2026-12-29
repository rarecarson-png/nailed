import {manage} from './manage.js'
import {loyaltyCard,memberInit,memberLoad,bookingMember,couponOptions,updatePrompt} from './member.js'
import {discount} from './rewards.js'
import {blocks,visitTabs} from './appointments.js'
import {useLength,useArt,useRemoval,categories,options,quote,slots,duration,time,dateLabel,money,formatted,plusDay,startConfig} from './model.js'
import {aboutContent,announcement,$,show,modal,esc,api,icon,toast,logo,sms,policies,calendar,summary,monthOf,moveMonth,instagram} from './ui.js'
$('#logo').innerHTML=logo
$('.ig').innerHTML=instagram
const photos=[
 ['floral-zebra','Pink flowers on black tips with zebra print and white flames'],
 ['garnet-gold','Close-up of gold-edged garnet and tortoiseshell tips'],
 ['tropical-fruit','Hand-painted citrus and papayas with pink blossoms'],
 ['beach-day','Pink floral nails and a white knit sweater at the beach'],
 ['gold-turquoise','Gold-tipped almond nails with turquoise gems'],
 ['wine-leopard','Burgundy almond nails with leopard tips and crystal accents'],
 ['blush-french','Blush pink French tips with gold and crystal bands'],
 ['pink-pinstripe','Pale pink square nails with pinstripes, dots and tiny blossoms'],
 ['pearl-shell','Pearls and rose gold shells on blush almond nails'],
 ['white-lace','White lace almond nails with gold stripes and pearls'],
 ['tiger-blooms','Hand-painted tiger with hibiscus flowers and gold butterflies'],
 ['pastel-kittens','Pastel square tips with cherries, kittens and hearts'],
 ['pink-hibiscus','Pink floral French tips with pearls and glitter'],
 ['mixed-print','Zebra, spotted and black French tips with crystals and lace']
]
let index=0,previewIndex=0
const img=(n,attrs='')=>`<img ${attrs} src="/${photos[n][0]}.webp" alt="${photos[n][1]}">`
const loop=n=>(n+photos.length)%photos.length
const slideCount=Math.ceil(photos.length/2)
function cycle(n){
 index=2*((n+slideCount)%slideCount)
 for(const [offset,el] of [...document.querySelectorAll('.print')].entries()){
  const [file,alt]=photos[loop(index+offset)]
  const image=el.querySelector('img')
  image.src='/'+file+'.webp'
  image.alt=alt
  el.setAttribute('aria-label','View '+alt)
 }
 const page=index/2+1
 $('#pager').innerHTML=`<strong>${String(page).padStart(2,'0')}</strong><span style="--page:${page*100/slideCount}%"></span>${String(slideCount).padStart(2,'0')}`
}
$('#photoGrid').innerHTML=photos.map((photo,i)=>`<button data-photo="${i}" aria-label="View ${photo[1]}">${img(i,'loading="lazy" decoding="async"')}<span>${icon('arrow-up-right')}</span></button>`).join('')
cycle(0)
function preview(n){
 previewIndex=loop(n)
 show(`<div class="eyebrow">Nailed by Niyah</div><h2>Selected work</h2>${img(previewIndex,'id="gallerypic"')}<div class="row"><button class="round" data-slide="-1" aria-label="Previous photo">${icon('arrow-left')}</button><p>${previewIndex+1} / ${photos.length}</p><button class="round" data-slide="1" aria-label="Next photo">${icon('arrow-right')}</button></div><button class="primary" data-book>Book a set ${icon('arrow-up-right')}</button>`)
}
document.addEventListener('keydown',event=>{
 if(!modal.open||!$('#gallerypic'))return
 if(event.key==='ArrowLeft'||event.key==='ArrowRight')preview(previewIndex+(event.key==='ArrowLeft'?-1:1))
 if(event.key==='Escape'&&modal.classList.contains('inline-flow'))modal.close()
})
let swipe
modal.addEventListener('touchstart',event=>{swipe=event.target.id==='gallerypic'?event.touches[0]:null},{passive:true})
modal.addEventListener('touchend',event=>{
 if(!swipe||!$('#gallerypic'))return
 const point=event.changedTouches[0],dx=point.clientX-swipe.clientX
 if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(point.clientY-swipe.clientY))preview(previewIndex-Math.sign(dx))
 swipe=null
},{passive:true})
$('.gallery').addEventListener('keydown',e=>{
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
  e.preventDefault()
  cycle(index/2+(e.key==='ArrowRight'?1:-1))
 }
})
let touch
$('.prints').ontouchstart=e=>{touch=e.touches[0]}
$('.prints').ontouchend=e=>{
 if(!touch)return
 const point=e.changedTouches[0],dx=point.clientX-touch.clientX
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(point.clientY-touch.clientY))cycle(index/2-Math.sign(dx))
 touch=null
}
function toggle(open){
 $('#nav').classList.toggle('open',open)
 $('.toggle').setAttribute('aria-expanded',String(open))
 $('.toggle').innerHTML=icon(open?'x':'menu')
}
window.addEventListener('scroll',()=>{
 const links=[...document.querySelectorAll('nav a')]
 const active=links.filter(a=>$(a.hash).getBoundingClientRect().top<=130).at(-1)
 links.forEach(a=>a.classList.toggle('current',a===active))
},{passive:true})
let c=startConfig,live,f={},step=0,month='',sending=false,pre=null,revision,ready=false
const low=i=>Math.min(...options(c,i).filter(s=>s.id!=='fill'||!options(c,i).some(t=>t.id!=='fill')).map(x=>x.price))+(i===2?c.travel.price:0)
const cats=()=>categories.map((_,i)=>i).filter(i=>options(c,i).length)
let menuCat=0,chosen=null,preferred=null,openingNote=''
const hub=visitTabs({read:()=>live,refresh,start})
function menu(){
 if(!cats().includes(menuCat))menuCat=cats()[0]
 document.querySelectorAll('[data-menu]').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.menu===menuCat)))
 if(menuCat==null){$('#menu').innerHTML='';return}
 const travel=menuCat===2?c.travel:{price:0,mins:0}
 const items=options(c,menuCat)
 $('#menu').innerHTML=`<div class="menu-title"><h3>${categories[menuCat]}</h3>${menuCat===2?`<p>Winthrop University dorm visits include the ${money(travel.price)} travel fee and ${duration(travel.mins)} of travel time. Have a desk or table and two chairs ready. Send Aniyah your building name and design inspiration.</p>`:''}</div>`+items.map(s=>{
   const prices=(useLength(s)?c.lengths:[{price:0,mins:0}]).map(l=>`<div><b>${l.name?l.name+' · ':''}${money(s.price+l.price+travel.price)}</b><span>${duration(s.mins+l.mins+travel.mins)}</span></div>`).join('')
   return `<article class="menu-item"><div><h3>${esc(s.name)}</h3><p class="copy">${esc(s.description)}</p></div><div class="length-prices">${prices}</div><button class="small primary" data-book="${menuCat}" data-pick="${s.id}" aria-label="Book ${esc(s.name)}">Book ${icon('arrow-up-right')}</button></article>`
 }).join('')+`<details class="extras"><summary>Nail art & add-ons ${icon('chevron-down')}</summary><p>Choose an art tier when booking. Text Aniyah a photo for your final price.</p>${c.designs.slice(1).map((d,i)=>`<div class="row"><b>Tier ${i+1} · ${esc(d.name)}</b><span>+${money(d.price,d.max)} · ${duration(d.mins)}</span></div>`).join('')}${c.removal.active?`<div class="row"><b>Soak-off of my work</b><span>+${money(c.removal.price)} · ${duration(c.removal.mins)}</span></div>`:''}</details>`
}
function configureDialogs(){
 const a=c.announcements
 if(!modal.open)modal.classList.toggle('inline-flow',!a.bookingDialog)
}
function welcome(){
 const a=c.announcements
 if(!a.enabled||modal.open||location.hash)return
 const key='nailed.welcome.'+c.revision
 try{
  if(a.once&&sessionStorage.getItem(key))return
  sessionStorage.setItem(key,'1')
 }catch{}
 modal.classList.remove('inline-flow')
 show(announcement(a))
}
modal.addEventListener('close',()=>{configureDialogs();step=0;hub.render()})
function home(){
 $('#cards').innerHTML=cats().map(i=>`<button class="card" data-menu="${i}">${icon('arrow-up-right')}<b>${categories[i]}</b><span>${i===0&&options(c,i).some(s=>s.id!=='fill')?'Full sets from':'From'} ${money(low(i))}${i===2?' · Winthrop':''}</span></button>`).join('')
 menu();configureDialogs()
 $('#rules').innerHTML=policies(c)
 $('#about').innerHTML=aboutContent(c.about??startConfig.about)
 const portrait=$('#about img')
 portrait.onerror=()=>{portrait.onerror=null;portrait.src='/aniyah.webp'}
 document.querySelectorAll('.contact').forEach(a=>a.href=sms(c.phone))
 $('#notice').textContent=c.open?'':'Online booking is paused. Text Aniyah to ask about an opening.'
 try{if(localStorage.getItem('nailed.latest'))$('#saved').innerHTML='<button class="line-link" data-saved>Check my last appointment '+icon('calendar-days')+'</button>'}catch{}
}
async function refresh(){
 const fresh=await api()
 const changed=!ready||fresh.config.revision!==c.revision
 live=fresh
 c=live.config
 ready=true
 if(changed){home();updatePrompt(c)}
 if(!modal.open&&hub.route()==='availability')hub.render()
}
const msgLink=()=>`<a class="secondary" href="${sms(c.phone)}">${icon('message-circle')} Text Aniyah · ${formatted(c.phone)}</a>`
async function start(cat,pick,opening=null){
 if(sending)return
 pre=cat;chosen=pick||null;preferred=opening;openingNote=''
 f={cat,design:0,length:0,remove:false}
 step=1
 if(!ready)$('#notice').textContent='Loading current availability…'
 try{
   await refresh()
   const m=await memberLoad(c).catch(()=>null)
   if(m)Object.assign(f,{name:m.name,phone:m.phone,member:true,coupon:m.coupons[0]?.id||''})
   if(!c.open||!cats().length)return show('<h2>Bookings paused</h2><p>Contact Aniyah to check availability.</p>'+msgLink())
   revision=c.revision
   if(!cats().includes(pre))pre=f.cat=null
   if(chosen&&options(c,pre).some(s=>s.id===chosen))f.service=chosen
   else chosen=null
   draw(1)
 }catch{show('<h2>Let’s get you booked</h2><p>Availability couldn’t load. Please try again or text Aniyah.</p>'+msgLink()+'<button class="primary" data-book>Try again</button>')}
}
const next=(name='Continue')=>`<button class="primary" data-next>${name} ${icon('arrow-right')}</button>`
const back=()=>`<button class="back" data-back>${icon('arrow-left')} Back</button>`
const q=()=>discount(quote(c,f),f.member&&bookingMember()?.coupons.find(x=>x.id===f.coupon),f.cat===2?c.travel.price:0)
const available=d=>slots(c,live.busy,d,q().mins,live.now)
function selectFirst(){
 openingNote=''
 if(preferred){
   const {date,start}=preferred
   const options=available(date)
   if(options.includes(start)){
     f.date=date;f.start=start;month=monthOf(date)
     return
   }
   openingNote='Your selected time doesn’t fit this set or is no longer open. Choose a different start time.'
   if(options.length){f.date=date;month=monthOf(date);f.start=null;return}
 }
 let d=live.now.today
 while(d<=live.now.through&&!available(d).length)d=plusDay(d,1)
 f.date=d<=live.now.through?d:null
 month=monthOf(f.date||live.now.today)
 f.start=null
}
function draw(n=step){
 step=n
 let html=n===1?'':back()
 if(n===1){
 html+=`<div class="eyebrow">Before you book</div><h2>Booking policies</h2>${preferred?`<div class="summary"><strong>${dateLabel(preferred.date)} · ${time(preferred.start)} ET</strong><br>We’ll check that your full service fits before you book.</div>`:''}${c.announcements.bookingNote?`<p class="copy banner">${esc(c.announcements.bookingNote)}</p>`:''}${policies(c)}<div class="forward"><label class="check"><input type="checkbox" id="accept" ${f.accepted?'checked':''}>I’ve read and agree to the booking policies.</label>${next(chosen?'Customize my set':'Choose my service')}</div>`
 }else if(n===2){
 html+='<h2>Choose a service</h2>'+cats().map(i=>`<button class="choice" data-cat="${i}"><span><b>${categories[i]}</b><small>${i===0&&options(c,i).some(s=>s.id!=='fill')?'Full sets from':'From'} ${money(low(i))}</small></span>${icon('chevron-right')}</button>`).join('')
 }else if(n===3){
 html+=`<h2>${categories[f.cat]}</h2>${f.cat===2?`<div class="summary">Winthrop dorm visits include ${money(c.travel.price)} for travel and ${duration(c.travel.mins)} of extra time.</div>`:''}`
 html+=options(c,f.cat).map(s=>`<button class="choice" data-service="${s.id}"><span><b>${esc(s.name)}</b><small>${esc(s.description)}</small></span><span>${money(s.price+(f.cat===2?c.travel.price:0))}+<small>${duration(s.mins+(f.cat===2?c.travel.mins:0))}</small></span>${icon('chevron-right')}</button>`).join('')
 }else if(n===4){
 const s=c.services.find(x=>x.id===f.service)
 html+=`<h2>${esc(s.name)}</h2>`
 if(useLength(s))html+='<div class="label">Length</div><div class="slots">'+c.lengths.map((l,i)=>`<button class="slot" data-length="${i}" aria-pressed="${f.length===i}">${l.name}<small>${money(s.price+l.price+(f.cat===2?c.travel.price:0))}</small><small>${duration(s.mins+l.mins+(f.cat===2?c.travel.mins:0))}</small></button>`).join('')+'</div>'
 if(useArt(s))html+=`<div class="row"><div class="label">Nail art (optional)</div><span id="clearArt" ${f.design?'':'hidden'}><button class="line-link" data-clear-art>Clear nail art</button></span></div>`+
   c.designs.slice(1).map((t,i)=>`<button class="choice" data-design="${i+1}" aria-pressed="${f.design===i+1}"><b>Tier ${i+1} · ${esc(t.name)}</b><span style="margin-left:auto">+${money(t.price,t.max)}<small>+${duration(t.mins)}</small></span></button>`).join('')
 if(useRemoval(s)&&c.removal.active)html+=`<label class="check"><input id="remove" type="checkbox" ${f.remove?'checked':''}>Add soak-off of Aniyah’s work (+${money(c.removal.price)} · ${duration(c.removal.mins)})</label>`
 if(f.member)html+=couponOptions(f.coupon)
 html+=`<div id="estimate">${summary(q())}</div><p>Send your inspiration to Aniyah for an exact quote.</p><div class="forward">${next(preferred?'Review date & time':'Choose date & time')}</div>`
 }else if(n===5){
 html+=`<h2>Date & time</h2><p>${duration(q().mins)} · Eastern time · ${money(q().price,q().max)}</p>${openingNote?`<p class="summary" role="status">${openingNote}</p>`:''}${calendar(month,f.date,d=>available(d).length,live.now)}`
 if(f.date){
 html+=`<b class="label">${dateLabel(f.date)} · Start time</b>${blocks(live,f.date,q().mins,f.start)}<div class="forward">${next(f.start==null?'Your details':time(f.start)+' · Your details')}</div>`
 }else html+='<p>No date selected. Choose an open day or try a different month.</p>'+msgLink()
 }else if(n===6){
 html+=`<h2>Your details</h2>${summary({...q(),date:f.date,start:f.start})}<form id="clientForm">${f.member?'':'<p class="booking-join">Guest booking is welcome. Sign up for stars and referral discounts. <span class="booking-actions"><button type="button" class="line-link" data-join-booking="join">Join now</button><button type="button" class="line-link" data-join-booking="clientLogin">Sign in</button></span></p>'}<label>Full name<input required name="name" autocomplete="name" minlength="2" maxlength="70" value="${esc(f.name)}"></label><label>Mobile number<input required type="tel" name="phone" ${f.member?'readonly':''} autocomplete="tel" placeholder="(555) 555-0123" maxlength="20" value="${esc(f.phone)}"></label>${live?.emailEnabled?`<label>Appointment email<input required type="email" name="email" autocomplete="email" maxlength="254" value="${esc(f.email)}" aria-describedby="mailHint"></label><p id="mailHint">We’ll email your private link to reschedule or cancel. No account needed.</p>`:''}<label>Design notes (optional)<textarea name="notes" rows="2" maxlength="500" placeholder="Shape, colors or inspiration">${esc(f.notes)}</textarea></label><input class="hide" name="company" tabindex="-1" autocomplete="off"><div class="deposit"><strong>Deposit due · ${money(c.deposit)}</strong><p>Use Zelle or Apple Pay at ${formatted(c.phone)}. Text Aniyah for the deposit and address. This is a request until she confirms it.</p></div><p class="error" role="alert"></p><button type="submit" class="primary">Request appointment ${icon('arrow-right')}</button></form>`
 }
 show(html)
 if(n===1)$('[data-next]').disabled=!f.accepted
 if(n===5&&f.date)$('[data-next]').disabled=f.start==null
 if(n===6){
  $('#clientForm').onsubmit=submit
  for(const button of modal.querySelectorAll('[data-join-booking]'))button.onclick=()=>joinFromBooking(button.dataset.joinBooking)
 }
}
function joinFromBooking(kind){
 const detail={kind,resume:m=>{
   if(m)Object.assign(f,{member:true,name:m.name,phone:m.phone,coupon:m.coupons[0]?.id||''})
   draw(6)
 }}
 document.dispatchEvent(new CustomEvent('join-booking',{detail}))
}
function recall(secret){try{localStorage.setItem('nailed.latest',secret)}catch{}}
function openBooking(access,intent){
 return manage(access,intent,c,async()=>{await Promise.all([refresh(),memberLoad(c)]);hub.render(true)})
}
function receipt(b,secret,emailed){
 const pending=b.status==='Pending'
 const msg=`Hi Aniyah! My ${b.service} request is for ${dateLabel(b.date)} at ${time(b.start)} (ref ${b.id.slice(0,8)}). ${pending?'Can you send me the '+money(b.deposit)+' deposit instructions and confirm the address?':'Please send me the address for my appointment.'}`
 const url=location.origin+'/#visit='+secret
 show(`<div class="eyebrow">${pending?'Pending deposit':b.status} · ${b.id.slice(0,8)}</div><h2>${pending?'Request received':b.status==='Confirmed'?'You’re booked':'Appointment '+b.status.toLowerCase()}</h2>${summary(b)}${emailed===true?'<p>Your private appointment link was emailed to you.</p>':emailed===false?'<p>Your request is saved. Email is delayed. Copy your private link below.</p>':''}${c.announcements.afterNote&&pending?`<p class="copy banner">${esc(c.announcements.afterNote)}</p>`:''}${pending?`<div class="deposit"><strong>Next, text Aniyah directly.</strong><p>Send your ${money(b.deposit)} non-refundable deposit by Zelle or Apple Pay to ${formatted(c.phone)}. Text Aniyah for the address. Aniyah will confirm your time after payment. Send your design inspo${b.place.includes('Winthrop')?' and building name':''} too.</p></div>`:''}<a class="primary" href="${sms(c.phone,msg)}">${icon('message-circle')} Text Aniyah</a>${['Pending','Confirmed'].includes(b.status)?'<button class="secondary" id="manageBooking">Reschedule or cancel</button>':''}${bookingMember()?'<button class="secondary" data-visits>My appointments '+icon('arrow-right')+'</button>':''}${loyaltyCard(bookingMember())}<button id="copy" class="secondary">${icon('copy')} Copy private appointment link</button><p style="margin-top:12px">Keep this link private. Anyone with it can view your visit and may be able to change it.</p><details style="margin-top:14px"><summary>Booking policies</summary>${policies(c)}</details>`)
 if($('#manageBooking'))$('#manageBooking').onclick=()=>openBooking({secret})
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);toast('Private link copied')}catch{prompt('Copy your private link',url)}}
}
async function lookup(secret){
 try{const r=await api({action:'lookup',secret});receipt(r.receipt,secret)}catch(e){toast(e.message)}
}
async function submit(e){
 e.preventDefault()
 if(sending)return
 const btn=e.target.querySelector('[type=submit]')
 sending=btn.disabled=true
 btn.textContent='Sending request…'
 modal.oncancel=e=>e.preventDefault()
 $('.close').disabled=true
 $('[data-back]').disabled=true
 try{
 Object.assign(f,Object.fromEntries(new FormData(e.target)))
 const r=await api({...f,revision,action:'book'})
 recall(r.secret);receipt(r.receipt,r.secret,r.emailed);home();memberLoad(c).catch(()=>{});refresh().catch(()=>{})
 }catch(e){
 if(e.status===409){
  await refresh().catch(()=>{})
  if(c.revision!==revision)await startOver()
  else{selectFirst();draw(5)}
  toast(e.message)
 }else{
  $('.error').textContent=e.status?e.message:'Connection interrupted. Text Aniyah to check if your request arrived before retrying.'
  btn.disabled=false;btn.textContent='Request appointment'
  $('[data-back]').disabled=false;$('.close').disabled=false
 }
 }finally{sending=false;modal.oncancel=null}
}
function startOver(){revision=c.revision;pre=chosen=null;f={cat:null,length:0,design:0,remove:false,member:f.member,phone:f.phone,name:f.name,email:f.email,coupon:f.coupon};draw(1)}
modal.addEventListener('input',e=>{
 const x=e.target
 if(x.name&&x.closest('#clientForm'))f[x.name]=x.value
 if(x.id==='myCoupon'){f.coupon=x.value;$('#estimate').innerHTML=summary(q())}
 if(x.id==='accept'){f.accepted=x.checked;$('[data-next]').disabled=!f.accepted}
 if(x.id==='remove'){f.remove=x.checked;$('#estimate').innerHTML=summary(q())}
})
document.addEventListener('click',async e=>{
 const el=e.target.closest('button,a')
 if(!el||sending)return
 if(modal.open&&modal.classList.contains('inline-flow')&&!modal.contains(el)&&el.closest('header')&&!el.matches('.toggle,[data-account]'))modal.close()
 if(el.matches('.toggle'))return toggle(!$('#nav').classList.contains('open'))
 toggle(false)
 const d=el.dataset
 if(d.manageVisit)return openBooking({id:d.manageVisit},d.intent)
 if(e.composedPath().includes($('#visitHub'))||'visits' in d)return
 if('dismiss' in d){modal.close();$('#services').scrollIntoView();return}
 if('menu' in d){menuCat=+d.menu;menu();$('#menu').scrollIntoView();return}
 if('book' in d)return start(d.book===''?null:+d.book,d.pick)
 if('saved' in d)return lookup(localStorage.getItem('nailed.latest'))
 if('turn' in d)return cycle(index/2+Number(d.turn))
 if('photo' in d)return preview(Number(d.photo))
 if('slide' in d)return preview(previewIndex+Number(d.slide))
 if(el.matches('.left'))return preview(index)
 if(el.matches('.right'))return preview(index+1)
 if('back' in d)return draw((step===3&&pre!=null)||(step===4&&chosen)?1:step-1)
 if('next' in d){
  if(step===4){
   el.disabled=true
   try{await refresh()}catch{el.disabled=false;return toast('Can’t load availability. Please try again.')}
   if(!modal.open||step!==4)return
   if(revision!==c.revision){startOver();return toast('Menu updated. Review the latest details.')}
   selectFirst()
  }
  return draw(step===1&&pre!=null?(chosen?4:3):step+1)
 }
 if('cat' in d){f.cat=+d.cat;return draw(3)}
 if(d.service){Object.assign(f,{service:d.service,length:0,design:0,remove:false});return draw(4)}
 if('design' in d||'clearArt' in d){
   f.design='clearArt' in d||f.design===+d.design?0:+d.design
   modal.querySelectorAll('[data-design]').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.design===f.design)))
   $('#clearArt').hidden=!f.design
   $('#estimate').innerHTML=summary(q())
   return
 }
 for(const key of ['length','time'])if(key in d){
   f[key==='time'?'start':key]=+d[key]
   document.querySelectorAll('[data-'+key+']').forEach(x=>x.setAttribute('aria-pressed',String(x===el)))
   if(key==='time'){
    preferred={date:f.date,start:f.start};openingNote=''
    $('[data-next]').disabled=false
    $('[data-next]').innerHTML=time(f.start)+' · Your details '+icon('arrow-right')
   }
   else $('#estimate').innerHTML=summary(q())
   return
 }
 if(d.month){month=moveMonth(month,+d.month);f.date=null;f.start=null;openingNote='';return draw()}
 if(d.day){f.date=d.day;f.start=null;openingNote='';return draw()}
})
function emailLink(){
 if(!location.hash.startsWith('#visit='))return false
 const params=new URLSearchParams(location.hash.slice(1))
 history.replaceState(null,'',location.pathname+location.search)
 $('#joinCard').hidden=true
 memberLoad(c).catch(()=>{})
 openBooking({secret:params.get('visit')},params.get('do'))
 return true
}
window.addEventListener('hashchange',()=>{if(ready)emailLink()})
home()
refresh().then(()=>{
 if(step)return
 if(hub.route()){
  if(hub.route()==='availability')memberInit(c)
  hub.open()
 }
 else if(emailLink())return
 else if(location.pathname==='/book')start(null)
 else if(!memberInit(c))welcome()
}).catch(()=>{$('#notice').textContent='Live availability is temporarily unavailable. Text Aniyah for help.'})
function sync(){if(!document.hidden&&!modal.open)refresh().catch(()=>{})}
document.addEventListener('visibilitychange',sync)
setInterval(sync,60000)

