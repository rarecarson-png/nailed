import test from 'node:test'
import assert from 'node:assert/strict'
import {quote,slots,clock,publicData,startConfig} from '../public/model.js'
import {book,amend,receipt,validateConfig} from '../lib/rules.js'
import {initial} from '../lib/storage.js'
const now=clock(new Date('2026-12-22T12:00:00Z'))
const f={cat:0,service:'acrylic',length:2,design:0,remove:false,accepted:true,revision:1,date:'2026-12-23',start:600,name:'Sample Name',phone:'2025550137',notes:'blue',mins:1,price:1}
test('prices and time come from the server menu',()=>{
 const db=initial()
 assert.deepEqual([0,1,2].map(length=>{const {mins,price}=quote(db.config,{...f,length});return [price,mins]}),[[50,120],[60,150],[70,180]])
 const {b}=book(db,f,'test',now)
 assert.equal(b.price,70);assert.equal(b.mins,180)
})
test('Skipping nail art keeps the base quote and records only the selected options',()=>{
 const db=initial()
 const basic=book(db,f,'test',now).b
 assert.deepEqual([basic.detail,basic.price,basic.max,basic.mins],['Long',70,70,180])
 const gel={...f,service:'gel',cat:1,length:0}
 assert.equal(quote(db.config,gel).detail,'')
 assert.equal(quote(db.config,{...gel,remove:true}).detail,'Soak-off')
 const tier=quote(db.config,{...gel,design:1})
 assert.deepEqual([tier.detail,tier.price,tier.max,tier.mins],['Classy Baddie',40,45,80])
})
test('Old menus lose the solid color default without changing custom descriptions, tiers or saved appointments',async()=>{
 const {mkdtemp,rm,mkdir,writeFile}=await import('node:fs/promises')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const old=process.cwd(),dir=await mkdtemp(join(tmpdir(),'nailed-menu-'))
 const previous=process.env.NAILED_DEV
 try{
   process.chdir(dir)
   process.env.NAILED_DEV='1'
   const {read,update}=await import('../lib/storage.js?old-menu')
   const legacy=initial()
   legacy.config.revision=8
   legacy.config.designs[0].name='Solid color'
   legacy.config.designs[1].price=12
   legacy.config.designs.push({name:'Signature',price:55,max:70,mins:90})
   legacy.config.services[0].description='Custom acrylic description'
   legacy.config.services[1].description='Lightweight polygel extensions with a sculpted shape and smooth gel finish. Includes prep and a solid color. Choose your length and add a design to personalize your set.'
   legacy.bookings.push({detail:'Long · Solid color',price:70})
   await mkdir('.local')
   await writeFile('.local/records.json',JSON.stringify(legacy))
   await update(()=>{})
   const {db}=await read()
   assert.equal(db.config.revision,9)
   assert.equal(db.config.services[0].description,'Custom acrylic description')
   assert.doesNotMatch(JSON.stringify(db.config),/solid color|one gel color/i)
   assert.deepEqual(db.config.designs.slice(1),legacy.config.designs.slice(1))
   assert.deepEqual(db.bookings,legacy.bookings)
 }finally{
   process.chdir(old)
   if(previous===undefined)delete process.env.NAILED_DEV
   else process.env.NAILED_DEV=previous
   await rm(dir,{recursive:true,force:true})
 }
})
test('campus travel, design ranges and soak-off stack',()=>{
 const q=quote(startConfig,{...f,cat:2,remove:true,design:2})
 assert.deepEqual([q.price,q.max,q.mins],[115,120,280])
})
test('Tier 4 can be renamed privately, published and hidden without repricing a booked set',()=>{
 const db=initial()
 db.config.designs[2].max=35
 const original=structuredClone(db.config.designs)
 const save=tier=>{
   const next=structuredClone(db.config)
   next.designs[4]=tier
   db.config=validateConfig(next,db.config,db.bookings)
 }
 const blank={name:'Couture',price:'',max:'',mins:''}
 save(blank)
 assert.deepEqual(publicData(db).config.designs,original)
 const request=()=>({...f,design:4,revision:db.config.revision})
 assert.equal(quote(db.config,request()),null)
 assert.throws(()=>book(db,request(),'client',now))
 assert.throws(()=>book(db,request(),'admin',now,true))
 save({name:'Signature',price:55,max:75,mins:90})
 assert.equal(publicData(db).config.designs[4].name,'Signature')
 const visit=book(db,request(),'client',now).b
 assert.deepEqual([visit.detail,visit.price,visit.max,visit.mins],['Long · Signature',125,145,270])
 const legacy=structuredClone(db.config)
 legacy.designs.pop()
 db.config=validateConfig(legacy,db.config,db.bookings)
 assert.equal(db.config.designs[4].price,55)
 save(blank)
 assert.deepEqual(publicData(db).config.designs,original)
 assert.equal(quote(db.config,request()),null)
 assert.deepEqual([visit.detail,visit.price,visit.max,visit.mins],['Long · Signature',125,145,270])
})
test('Tier 4 rejects invalid names, partial prices, reversed ranges and invalid time',()=>{
 const db=initial()
 for(const bad of [{name:'   '},{price:''},{max:49},{mins:0},{mins:301},{mins:''},{price:-1},{price:0}]){
   const draft=structuredClone(db.config)
   draft.designs.push({name:'Couture',price:50,max:65,mins:80,...bad})
   assert.throws(()=>validateConfig(draft,db.config,[]),/Tier 4/)
 }
})
test('pending, confirmed, adjacent and canceled visits',()=>{
 const db=initial()
 const b=book(db,f,'test',now).b
 const choices=()=>slots(db.config,db.bookings,b.date,60,now)
 assert.ok(choices().includes(780));assert.ok(!choices().includes(750))
 assert.throws(()=>book(db,{...f,start:720},'another',now))
 amend(db,{...b,status:'Confirmed'},now)
 assert.ok(!choices().includes(750))
 amend(db,{...b,start:780},now)
 assert.ok(choices().includes(600));assert.ok(!choices().includes(780))
 amend(db,{...b,status:'Canceled'},now)
 assert.ok(choices().includes(780))
})
test('weekends, time off, closing time, past and invalid requests',()=>{
 const db=initial()
 db.config.blocks=[{date:f.date,start:690,mins:30}]
 for(const partial of [{},{start:960},{start:601},{date:'2026-12-26'},{date:'2026-12-21'},{accepted:false},{revision:0},{length:4},{design:11},{cat:1},{phone:'202'}]){
   assert.throws(()=>book(db,{...f,...partial},'a',now))
 }
 assert.ok(slots(db.config,[],f.date,180,now).includes(900))
})
test('client and lookup payloads exclude personal data',()=>{
 const db=initial(),{b,secret}=book(db,f,'sample-ip',now)
 for(const value of [f.name,f.phone,'sample-ip',secret,b.lookup]){
   assert.equal(JSON.stringify(publicData(db)).includes(value),false)
   assert.equal(JSON.stringify(receipt(b)).includes(value),false)
 }
})
test('admin edits protect existing quotes and stale calendars',()=>{
 const db=initial(),b=book(db,f,'test',now).b
 const edited=structuredClone(db.config)
 edited.services[0].price=60
 db.config=validateConfig(edited,db.config,db.bookings)
 assert.equal(quote(db.config,f).price,80)
 assert.equal(b.price,70)
 assert.throws(()=>book(db,{...f,start:810},'new',now))
 const invalid=structuredClone(db.config);invalid.blocks=[{date:b.date,start:610,mins:30}]
 assert.throws(()=>validateConfig(invalid,db.config,db.bookings))
})
test('Eastern date calculations account for daylight saving time',()=>{
 assert.equal(clock(new Date('2027-02-01T04:30Z')).today,'2027-01-31')
 assert.equal(clock(new Date('2027-07-01T04:30Z')).minutes,30)
})
test('simultaneous requests cannot both reserve the same time',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const old=process.cwd(),dir=await mkdtemp(join(tmpdir(),'nailed-test-'))
 try{
  process.chdir(dir)
  process.env.NAILED_DEV='1'
  const {update,read}=await import('../lib/storage.js?test')
  const two=await Promise.allSettled([600,630].map(start=>update(db=>book(db,{...f,start},'sample',now))))
  assert.equal(two.filter(t=>t.status==='fulfilled').length,1)
  assert.equal((await read()).db.bookings.length,1)
 } finally{process.chdir(old);await rm(dir,{recursive:true,force:true})}
})
test('new types can be added and retired without changing existing visits',()=>{
 const db=initial(),add=structuredClone(db.config)
 add.services.push({id:'studio-special',name:'Studio special',description:'A limited appointment',group:1,active:true,price:88,mins:150,campus:false})
 db.config=validateConfig(add,db.config,db.bookings)
 const request={...f,cat:1,service:'studio-special',length:0,revision:2}
 assert.equal(quote(db.config,{...request,cat:2}),null)
 const {b}=book(db,request,'sample',now)
 const remove=structuredClone(db.config)
 remove.services.pop()
 db.config=validateConfig(remove,db.config,db.bookings)
 assert.equal(quote(db.config,request),null)
 assert.equal(b.price,88);assert.equal(b.mins,150)
 assert.throws(()=>book(db,{...request,start:960},'test',now))
})
test('invalid edits cannot publish unsafe or incomplete menus',()=>{
 const db=initial()
 for(const change of [
  c=>c.services[0].mins=0,
  c=>c.services[0].price=-1,
  c=>c.services[0].description='',
  c=>c.services.push({...c.services[0],id:'duplicate'}),
  c=>c.services[0].id='"><script>',
  c=>c.services=[],
  c=>c.lengths[2].mins=10,
  c=>{c.announcements.enabled=true;c.announcements.message=''}
 ]){
   const c=structuredClone(db.config);change(c)
   assert.throws(()=>validateConfig(c,db.config,[]))
   assert.equal(db.config.revision,1)
 }
})
test('manual visits support updates and cannot be extended through another client',()=>{
 const db=initial()
 const {b}=book(db,{...f,accepted:false,confirmed:true},'owner',now,true)
 assert.equal(b.status,'Confirmed')
 book(db,{...f,start:780},'another',now)
 assert.throws(()=>amend(db,{...b,change:{...b,mins:240}},now))
 assert.equal(b.mins,180)
 amend(db,{...b,change:{...b,price:95,final:true}},now)
 assert.equal(b.max,95)
})
test('design notes may be omitted and a private lookup still works',()=>{
 const db=initial(),{b}=book(db,{...f,notes:undefined},'sample',now)
 assert.equal(b.notes,'')
 assert.equal(receipt(b).status,'Pending')
})
test('one Saturday and Sunday can open independently and allow several blocks',()=>{
 const db=initial(),c=structuredClone(db.config)
 const sat='2026-12-26',sun='2026-12-27'
 assert.deepEqual(slots(c,[],sat,60,now),[])
 c.dateHours[sat]=[600,1080]
 c.dateHours[sun]=[660,780]
 c.blocks=[{date:sat,start:720,mins:60},{date:sat,start:900,mins:60}]
 db.config=validateConfig(c,db.config,[])
 assert.deepEqual(slots(db.config,[],sat,120,now),[600,780,960])
 assert.deepEqual(slots(db.config,[],sat,180,now),[])
 assert.deepEqual(slots(db.config,[],sun,60,now),[660,690,720])
 assert.deepEqual(slots(db.config,[],'2027-01-02',60,now),[])
 const req={...f,date:sat,revision:2,length:0}
 assert.throws(()=>book(db,{...req,start:630},'local',now))
 const {b}=book(db,req,'local',now)
 const closing=structuredClone(db.config)
 closing.dateHours[sat]=null
 db.config=validateConfig(closing,db.config,db.bookings)
 assert.equal(b.status,'Pending')
 assert.deepEqual(slots(db.config,db.bookings,sat,60,now),[])
 const reopen=structuredClone(db.config)
 reopen.dateHours[sat]=[600,1080];reopen.blocks=[]
 db.config=validateConfig(reopen,db.config,db.bookings)
 assert.equal(slots(db.config,db.bookings,sat,180,now)[0],720)
 delete db.config.dateHours[sat]
 assert.deepEqual(slots(db.config,db.bookings,sat,60,now),[])
})
test('invalid custom hours are rejected and closing a Wednesday leaves next week open',()=>{
 const db=initial()
 for(const hours of [{'2026-12-26':[840,660]},{'2026-13-11':[600,900]},{'2026-12-26':[600,null]}]){
  assert.throws(()=>validateConfig({...structuredClone(db.config),dateHours:hours},db.config,[]))
 }
 db.config.dateHours[f.date]=null
 assert.deepEqual(slots(db.config,[],f.date,120,now),[])
 assert.ok(slots(db.config,[],'2026-12-30',120,now).length)
})

test('About Aniyah publishes plain text and survives older saves without a bio field',()=>{
 const db=initial()
 const changed=structuredClone(db.config)
 changed.about={heading:' Meet your artist ',bio:'A little about my work.\n\nDesigns & details.',contact:'Send a photo',other:'discard'}
 db.config=validateConfig(changed,db.config,[])
 assert.deepEqual(publicData(db).config.about,{heading:'Meet your artist',bio:'A little about my work.\n\nDesigns & details.',contact:'Send a photo'})
 const legacy=structuredClone(db.config)
 delete legacy.about
 assert.deepEqual(validateConfig(legacy,db.config,[]).about,db.config.about)
 assert.throws(()=>validateConfig(legacy,startConfig,[]),/changed elsewhere/)
})
test('Empty, oversized or malformed biographies cannot replace the published section',()=>{
 const db=initial()
 for(const bad of [null,{heading:'  '},{bio:' '},{bio:'x'.repeat(1201)},{contact:'x'.repeat(41)},{heading:'x'.repeat(61)},{bio:{}}]){
   const draft=structuredClone(db.config)
   draft.about=bad===null?bad:{...draft.about,...bad}
   assert.throws(()=>validateConfig(draft,db.config,[]),/About Aniyah/)
   assert.deepEqual(db.config.about,startConfig.about)
 }
})
