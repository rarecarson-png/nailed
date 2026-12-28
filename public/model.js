export const zone = 'America/New_York'
export const clientPasswordMin = 8
export const pushTitle = 'Nailed !'
export const categories = ['Extensions','Natural nails','Campus appointments','Hand model']
export const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
export const startConfig = {
  about:{"heading":"Meet Aniyah","bio":"I’m a nail artist in Fort Mill, SC. I love clean shaping, crisp lines and custom sets, especially when I get to try a new design. I also bring appointments to Winthrop University dorms.\n\nHave a look in mind? Text me your inspiration so we can talk through the details and final price.","contact":"Text Aniyah"},
  announcements:{enabled:false,bookingDialog:true,once:true,title:'Welcome to Nailed',message:'Please review the booking policies before reserving your appointment.',button:'View services',bookingNote:'',afterNote:''},
  revision:1, open:true, deposit:15, phone:'9082660209',
  services: [
    {id:'acrylic',name:'Acrylic full set',group:0,active:true,price:50,mins:120,description:'A full set of acrylic extensions shaped to your preference, with cuticle prep and one gel color. Choose short, medium or long, then add a nail art tier for French tips, patterns or charms.'},
    {id:'poly',name:'Polygel full set',group:0,active:true,price:55,mins:120,description:'Lightweight polygel extensions with a sculpted shape and smooth gel finish. Includes prep and a solid color. Choose your length and add a design to personalize your set.'},
    {id:'fill',name:'Acrylic fill-in',group:0,active:true,price:40,mins:90,description:'Refresh grown-out acrylics with new product at the base, reshaping and fresh gel color. Available only on my work, 2–3 weeks after your last appointment. Choose your current length.'},
    {id:'gel',name:'Gel manicure',group:1,active:true,price:30,mins:60,description:'Shaping, cuticle care and glossy gel polish on your natural nails. Ideal for a clean, polished look without adding length. Select a design tier for nail art.'},
    {id:'builder',name:'Builder gel overlay',group:1,active:true,price:45,mins:90,description:'A structured builder gel overlay to support your natural nails while they grow. Includes shaping, cuticle care and gel color. This service keeps your natural length.'},
    {id:'model',name:'Freestyle model set',group:3,active:true,price:85,mins:210,description:'Give me creative freedom to try a new design. The price includes the length and art I choose. Please allow time for photos and be comfortable with your hands being featured on my page.'}
  ],
  lengths:[{name:'Short',price:0,mins:0},{name:'Medium',price:10,mins:30},{name:'Long',price:20,mins:60}],
  designs:[{name:'Solid color',price:0,max:0,mins:0},{name:'Classy Baddie',price:10,max:15,mins:20},{name:'Pretty Luxe',price:20,max:25,mins:40},{name:'Maximalist',price:35,max:50,mins:60}],
  travel:{price:10,mins:30,active:true}, removal:{price:15,mins:30,active:true},
  policies:[
    'Give at least 48 hours’ notice to cancel or reschedule.',
    'A $10 late fee applies after 15 minutes. At 20 minutes, your appointment is canceled.',
    'Come with bare nails unless you’ve added a soak-off. I only remove my own work and don’t work over damaged nails or another artist’s set.',
    'Book fills 2–3 weeks after your last appointment. Please come alone unless Aniyah has approved an extra guest in advance.',
    'At Winthrop, have a desk or table and two chairs ready. Text your building name and nail inspiration ahead of time.'
  ],
  hours:[null,[600,1080],[600,1080],[600,1080],[600,1080],[600,1080],null],blocks:[],dateHours:{}
}
export const duration=n=>[Math.floor(n/60)?Math.floor(n/60)+' hr':'',n%60?n%60+' min':''].filter(Boolean).join(' ')||'0 min'
export const time=n=>(Math.floor(n/60)%12||12)+':'+String(n%60).padStart(2,'0')+(n<720?' AM':' PM')
export const digits=s=>String(s??'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
export const formatted=n=>n.slice(0,3)+'-'+n.slice(3,6)+'-'+n.slice(6)
const dollars=n=>Number.isInteger(n)?n.toString():Number(n).toFixed(2)
export const money=(n,max=n)=>'$'+dollars(n)+(max>n?'–$'+dollars(max):'')
export const dateLabel=(d,opts={weekday:'short',month:'short',day:'numeric',year:'numeric'})=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{...opts,timeZone:'UTC'})
export const plusDay=(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*86400000).toISOString().slice(0,10)
export function clock(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'2-digit',year:'numeric',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now)
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]))
 const today=p.year+'-'+p.month+'-'+p.day
 return {today,minutes:Number(p.hour)*60+Number(p.minute),through:plusDay(today,90)}
}
export function options(c,cat){
 return c.services.filter(s=>s.active && (cat===2?c.travel.active&&s.group!==3&&s.campus!==false:s.group===cat))
}
export const useLength=s=>s.lengths??(s.group===0)
export const useArt=s=>s.art??(s.group!==3)
export const useRemoval=s=>s.removal??(s.id!=='fill')
// Only the last tier can be a draft. Keep the other booking indexes stable.
export function bookableDesigns(c){
 const tier=c.designs[4]
 return tier&&![tier.price,tier.max,tier.mins].every(Number.isInteger)?c.designs.slice(0,4):c.designs
}
export function quote(c,f){
 const s=options(c,f.cat).find(x=>x.id===f.service)
 if(!s) return null
 const length=c.lengths[f.length], design=bookableDesigns(c)[f.design]
 if(!Number.isInteger(f.length)||!Number.isInteger(f.design)||!length||!design||typeof f.remove!=='boolean')return null
 if((!useLength(s)&&f.length)||(!useArt(s)&&f.design)||(f.remove&&(!c.removal.active||!useRemoval(s))))return null
 const add=[length,design]
 if(f.cat===2)add.push(c.travel)
 if(f.remove)add.push(c.removal)
 const price=add.reduce((n,x)=>n+x.price,s.price)
 const mins=add.reduce((n,x)=>n+x.mins,s.mins)
 return {service:s.name,detail:[useLength(s)&&length.name,useArt(s)&&design.name,f.remove&&'Soak-off'].filter(Boolean).join(' · '),place:f.cat===2?'Winthrop University':'Fort Mill, SC',price,max:price+design.max-design.price,mins,deposit:c.deposit}
}
export const collides=(a,b)=>a.date===b.date&&a.start<b.start+b.mins&&b.start<a.start+a.mins
export function hoursOn(c,date){
 if(Object.hasOwn(c.dateHours??{},date))return c.dateHours[date]
 return c.hours[new Date(date+'T12:00:00Z').getUTCDay()]
}
export function slots(config,busy,date,mins,now){
 if(!date||date<now.today||date>now.through||!mins)return []
 const range=hoursOn(config,date)
 if(!range)return []
 const blocked=[...busy,...config.blocks].filter(x=>x.date===date&&x.status!=='Canceled')
 let times=[]
 for(let start=range[0];start+mins<=range[1];start+=30){
   if(date===now.today&&start<=now.minutes)continue
   if(!blocked.some(b=>collides({date,start,mins},b)))times.push(start)
 }
 return times
}
export function startBlocks({config,busy,now},date,mins){
 const hours=date&&hoursOn(config,date)
 if(!hours||date<now.today||date>now.through)return []
 const open=new Set(config.open?slots(config,busy,date,mins,now):[])
 const list=[]
 for(let t=hours[0];t<hours[1];t+=30)list.push({start:t,open:open.has(t)})
 return list
}
export function splitVisits(appointments,now=clock()){
 const upcoming=[],previous=[]
 for(const b of appointments){
  const active=['Pending','Confirmed'].includes(b.status)
  const future=b.date>now.today||b.date===now.today&&b.start+b.mins>now.minutes
  if(active&&future)upcoming.push(b)
  else previous.push(b)
 }
 const byStart=(a,b)=>a.date.localeCompare(b.date)||a.start-b.start
 return {upcoming:upcoming.sort(byStart),previous:previous.sort(byStart).reverse()}
}
export function publicData(db){
 const now=clock()
 const config={...db.config,designs:bookableDesigns(db.config)}
 return {now,config,busy:db.bookings.filter(b=>b.status!=='Canceled'&&b.date>=now.today).map(({date,start,mins})=>({date,start,mins}))}
}
