import {timingSafeEqual} from 'node:crypto'
import {update} from '../lib/storage.js'
import {deliver,reserveReminders,pushKeys} from '../lib/push.js'

export default async function reminders(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const secret=process.env.CRON_SECRET
 const supplied=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+secret)
 if(req.method!=='GET'||!secret||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){
   res.statusCode=401
   return res.end('Unauthorized')
 }
 if(!pushKeys().privateKey){res.statusCode=503;return res.end('Notifications unavailable')}
 const jobs=await update(db=>reserveReminders(db))
 const accepted=await deliver(jobs)
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({attempted:jobs.length,accepted}))
}
