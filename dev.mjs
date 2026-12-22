import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import webpush from 'web-push'
import './build.mjs'
process.env.NAILED_DEV='1'
process.env.NAILED_MFA_KEY=createHash('sha256').update('dev only:'+(process.env.SETUP||'local-setup')).digest('base64url')
process.env.NAILED_SETUP_HASH=createHash('sha256').update(process.env.SETUP||'local-setup').digest('hex')
process.env.NAILED_VAPID=JSON.stringify(webpush.generateVAPIDKeys())
const studio=(await import('./api/studio.js')).default
http.createServer(async(req,res)=>{
 try{
  let url=new URL(req.url,'http://localhost').pathname
  if(url==='/api/studio'){
   let s=''
   for await(const part of req)s+=part
   if(s)req.body=JSON.parse(s)
   return studio(req,res)
  }
  if(url==='/admin')url+='.html'
  if(url==='/'||url==='/book')url='/index.html'
  const path=resolve('dist/.'+url)
  if(!path.startsWith(resolve('dist')+'/'))throw Error('invalid')
  const file=await readFile(path)
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'})[extname(path)]||'text/plain')
  res.end(file)
 }catch{res.statusCode=404;res.end('Not found')}
}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('Nailed is ready locally.'))
