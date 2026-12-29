import {copyFileSync,cpSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
import {createHash} from 'node:crypto'
mkdirSync('dist',{recursive:true})
cpSync('public','dist',{recursive:true})
// Refresh booking and settings code in previously installed copies of Nailed.
const asset=path=>readFileSync('dist/'+path,'utf8')
const version=path=>path+'?v='+createHash('sha256').update(asset(path)).digest('hex').slice(0,12)
for(const page of ['admin.js','client.js']){
 writeFileSync('dist/'+page,asset(page).replace('model.js',version('model.js')).replace('mail-settings.js',version('mail-settings.js')))
}
writeFileSync('dist/index.html',asset('index.html').replace('/client.js','/'+version('client.js')))
writeFileSync('dist/admin.html',asset('admin.html').replace('/admin.js','/'+version('admin.js')).replace('/studio.css','/'+version('studio.css')))
let licenses=''
for(const f of ['dm-sans','bodoni-moda']){
 const folder='node_modules/@fontsource-variable/'+f+'/'
 copyFileSync(folder+'files/'+f+'-latin-wght-normal.woff2','dist/'+f+'.woff2')
 if(f==='bodoni-moda')copyFileSync(folder+'files/'+f+'-latin-wght-italic.woff2','dist/'+f+'-italic.woff2')
 licenses+='\n'+f+'\n'+readFileSync(folder+'LICENSE','utf8')
}
const icons='arrow-left arrow-right arrow-up-right bell brush calendar-clock calendar-days calendar-plus calendar-x calendar camera check chevron-down chevron-left chevron-right circle-check clock-3 clock copy credit-card download flower gem graduation-cap hand heart lock log-out map-pin menu message-circle minus phone plus save settings share square-plus smartphone trash-2 triangle-alert user users x search'.split(' ')
const symbols=icons.map(id=>'<symbol id="'+id+'" viewBox="0 0 24 24">'+readFileSync('node_modules/lucide-static/icons/'+id+'.svg','utf8').replace(/^[^]*?<svg[^>]*>/,'').split('</svg>')[0]+'</symbol>')
writeFileSync('dist/icons.svg','<svg xmlns="http://www.w3.org/2000/svg">'+symbols.join('')+'</svg>')
writeFileSync('dist/licenses.txt',licenses+'\nLucide\n'+readFileSync('node_modules/lucide-static/LICENSE','utf8'))
for(const size of [180,192,512])await sharp('public/icon.svg',{density:640}).resize(size,size).png().toFile('dist/icon-'+size+'.png')
// Reuse the customer monogram. Draw the ADMIN lettering as paths for consistent rendering on iOS.
const monogram=readFileSync('public/icon.svg','utf8').match(/<path[^>]+\/>/)[0]
const adminIcon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
<rect width="100" height="100" fill="#ffffff"/>
<g transform="translate(10 -3) scale(.80)">${monogram}</g>
<g fill="#131313" fill-rule="evenodd" transform="translate(14 69)">
<path d="M0 15 5 0H10L15 15H10.6L9.8 12H5.2L4.4 15ZM6 9H9L7.5 3.6Z"/>
<path d="M17 0H23Q31 0 31 7.5T23 15H17ZM21.2 3.5V11.5H23Q26.7 11.5 26.7 7.5T23 3.5Z"/>
<path d="M33 15V0H38L41.5 8.5 45 0H50V15H46V6.7L43 14H40L37 6.7V15Z"/>
<path d="M52 0H56V15H52Z"/>
<path d="M58 15V0H62L68 8.3V0H72V15H68L62 6.7V15Z"/>
</g></svg>`
writeFileSync('dist/admin-icon.svg',adminIcon)
for(const size of [180,192,512])await sharp(Buffer.from(adminIcon),{density:640}).resize(size,size).png().toFile('dist/admin-icon-'+size+'.png')
