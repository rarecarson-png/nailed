export const zone = 'America/New_York'
export const categories = ['Extensions','Natural nails','Campus appointments','Hand model']
export const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
export const startConfig = {
  revision:1, open:true, deposit:15, phone:'9082660209',
  services: [
    {id:'acrylic',name:'Acrylic full set',group:0,active:true,price:50,mins:120,description:'Sculpted extensions with your choice of shape and color.'},
    {id:'poly',name:'Polygel full set',group:0,active:true,price:55,mins:120,description:'Lightweight extensions with a smooth gel finish.'},
    {id:'fill',name:'Acrylic fill-in',group:0,active:true,price:40,mins:90,description:'For my work only, 2–3 weeks after your last appointment.'},
    {id:'gel',name:'Gel manicure',group:1,active:true,price:30,mins:60,description:'Nail shaping, cuticle care and gel polish on your natural nails.'},
    {id:'builder',name:'Builder gel overlay',group:1,active:true,price:45,mins:90,description:'A structured layer of builder gel over your natural length.'},
    {id:'model',name:'Freestyle model set',group:3,active:true,price:85,mins:210,description:'I choose the design and photograph your finished set. Please be comfortable being on camera.'}
  ],
  lengths:[{name:'Short',price:0,mins:0},{name:'Medium',price:10,mins:30},{name:'Long',price:20,mins:60}],
  designs:[{name:'Solid color',price:0,max:0,mins:0},{name:'Classy Baddie',price:10,max:15,mins:20},{name:'Pretty Luxe',price:20,max:25,mins:40},{name:'Maximalist',price:35,max:50,mins:60}],
  travel:{price:10,mins:30,active:true}, removal:{price:15,mins:30,active:true},
  policies:[
    'Give at least 48 hours’ notice to cancel or reschedule.',
    'A $10 late fee applies after 15 minutes. At 20 minutes, your appointment is canceled.',
    'Come with bare nails unless you’ve added a soak-off. I only remove my own work and don’t work over damaged nails or another artist’s set.',
    'Book fills 2–3 weeks after your last appointment. Please come alone.',
    'At Winthrop, have a desk or table and two chairs ready. Text your building name and nail inspiration ahead of time.'
  ],
  hours:[null,[600,1080],[600,1080],[600,1080],[600,1080],[600,1080],null],blocks:[]
}
export const duration=n=>[Math.floor(n/60)?Math.floor(n/60)+' hr':'',n%60?n%60+' min':''].filter(Boolean).join(' ')||'0 min'
export const time=n=>(Math.floor(n/60)%12||12)+':'+String(n%60).padStart(2,'0')+(n<720?' AM':' PM')
export const digits=s=>String(s??'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
export const formatted=n=>n.slice(0,3)+'-'+n.slice(3,6)+'-'+n.slice(6)
export const money=(n,max=n)=>'$'+n+(max>n?'–$'+max:'')
export const dateLabel=(d,opts={weekday:'short',month:'short',day:'numeric',year:'numeric'})=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{...opts,timeZone:'UTC'})
export const plusDay=(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*86400000).toISOString().slice(0,10)
export function clock(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'2-digit',year:'numeric',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now)
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]))
 const today=p.year+'-'+p.month+'-'+p.day
 return {today,minutes:Number(p.hour)*60+Number(p.minute),through:plusDay(today,90)}
}
export function options(c,cat){
 return c.services.filter(s=>s.active && (cat===2?c.travel.active&&s.group!==3:s.group===cat))
}
export function quote(c,f){
 const s=options(c,f.cat).find(x=>x.id===f.service)
 if(!s) return null
 const length=c.lengths[f.length], design=c.designs[f.design]
 if(!Number.isInteger(f.length)||!Number.isInteger(f.design)||!length||!design||typeof f.remove!=='boolean')return null
 if((s.group!==0&&f.length)||(s.group===3&&f.design)||(f.remove&&(!c.removal.active||s.id==='fill')))return null
 const add=[length,design]
 if(f.cat===2)add.push(c.travel)
 if(f.remove)add.push(c.removal)
 const price=add.reduce((n,x)=>n+x.price,s.price)
 const mins=add.reduce((n,x)=>n+x.mins,s.mins)
 return {service:s.name,detail:[s.group===0&&length.name,s.group!==3&&design.name,f.remove&&'Soak-off'].filter(Boolean).join(' · '),place:f.cat===2?'Winthrop University':'Fort Mill, SC',price,max:price+design.max-design.price,mins,deposit:c.deposit}
}
export const collides=(a,b)=>a.date===b.date&&a.start<b.start+b.mins&&b.start<a.start+a.mins
export function slots(config,busy,date,mins,now){
 if(!date||date<now.today||date>now.through||!mins)return []
 const range=config.hours[new Date(date+'T12:00:00Z').getUTCDay()]
 if(!range)return []
 const blocked=[...busy,...config.blocks].filter(x=>x.date===date&&x.status!=='Canceled')
 let times=[]
 for(let start=range[0];start+mins<=range[1];start+=30){
   if(date===now.today&&start<=now.minutes)continue
   if(!blocked.some(b=>collides({date,start,mins},b)))times.push(start)
 }
 return times
}
export function publicData(db){
 const now=clock()
 return {now,config:db.config,busy:db.bookings.filter(b=>b.status!=='Canceled'&&b.date>=now.today).map(({date,start,mins})=>({date,start,mins}))}
}
