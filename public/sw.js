self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',e=>{
 const d=e.data?.json()||{}
 e.waitUntil(self.registration.showNotification(d.title||'Nailed',{body:d.body||'Your schedule has changed.',icon:'/admin-icon-192.png',tag:d.tag}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil((async()=>{
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   if(new URL(client.url).pathname==='/admin'){await client.focus();client.postMessage('schedule');return}
  }
  await self.clients.openWindow('/admin')
 })())
})
