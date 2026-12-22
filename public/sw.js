self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',e=>{
 const d=e.data?.json()||{}
 e.waitUntil(self.registration.showNotification('Nailed !',{body:d.body||'Your schedule has changed.',icon:d.client?'/icon-192.png':'/admin-icon-192.png',tag:d.tag,data:{client:!!d.client,booking:!!d.booking,visitId:d.visitId}}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil((async()=>{
  if(e.notification.data?.client){
   if(e.notification.data.booking)return self.clients.openWindow('/book')
   const visitId=e.notification.data.visitId
   for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
    if(!new URL(client.url).pathname.startsWith('/admin')){
      await client.focus()
      client.postMessage(visitId?{type:'visit-change',visitId}:'my-nailed')
      return
    }
   }
   return self.clients.openWindow('/#appointments'+(visitId?'/'+encodeURIComponent(visitId):''))
  }
  const visitId=e.notification.data?.visitId
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   if(new URL(client.url).pathname==='/admin'){await client.focus();client.postMessage({type:'schedule',visitId});return}
  }
  await self.clients.openWindow('/admin'+(visitId?'#visit='+encodeURIComponent(visitId):''))
 })())
})
