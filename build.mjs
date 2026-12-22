import {copyFileSync,cpSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
mkdirSync('dist',{recursive:true})
cpSync('public','dist',{recursive:true})
let licenses=''
for(const f of ['dm-sans','bodoni-moda','oswald','pinyon-script']){
 const v=['dm-sans','bodoni-moda','oswald'].includes(f)
 const folder='node_modules/@fontsource'+(v?'-variable':'')+'/'+f+'/'
 copyFileSync(folder+'files/'+f+'-latin-'+(v?'wght':'400')+'-normal.woff2','dist/'+f+'.woff2')
 licenses+='\n'+f+'\n'+readFileSync(folder+'LICENSE','utf8')
}
const icons='arrow-left arrow-right arrow-up-right bell brush calendar-clock calendar-days calendar-plus calendar-x calendar camera check chevron-down chevron-left chevron-right circle-check clock-3 clock copy credit-card download flower gem graduation-cap hand heart lock log-out map-pin menu message-circle minus phone plus save settings smartphone trash-2 triangle-alert user users x search'.split(' ')
const symbols=icons.map(id=>'<symbol id="'+id+'" viewBox="0 0 24 24">'+readFileSync('node_modules/lucide-static/icons/'+id+'.svg','utf8').replace(/^[^]*?<svg[^>]*>/,'').split('</svg>')[0]+'</symbol>')
writeFileSync('dist/icons.svg','<svg xmlns="http://www.w3.org/2000/svg">'+symbols.join('')+'</svg>')
writeFileSync('dist/licenses.txt',licenses+'\nLucide\n'+readFileSync('node_modules/lucide-static/LICENSE','utf8'))
for(const size of [180,192,512])await sharp('public/icon.svg',{density:640}).resize(size,size).png().toFile('dist/icon-'+size+'.png')
