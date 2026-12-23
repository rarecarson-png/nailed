import {portraitUrl} from './ui.js'

export const portraitSettings=`<section class="box portrait-editor" id="portraitEditor">
 <h3>About Aniyah photo</h3>
 <p>This portrait appears between Booking policies and Selected work on your client page. Choose a photo, check the crop and tap Save changes.</p>
 <div class="portrait-row">
  <img id="portraitPreview" alt="Portrait preview">
  <div>
   <input id="portraitFile" type="file" accept="image/*" hidden>
   <button type="button" id="pickPortrait" class="secondary small">Upload photo</button>
   <button type="button" id="undoPortrait" class="line-link" hidden>Undo photo change</button>
   <button type="button" id="originalPortrait" class="line-link" hidden>Use original photo</button>
  </div>
 </div>
 <div id="portraitCrop" hidden>
  <label><span id="cropAxis"></span><input type="range" min="0" max="100" value="50" id="cropOffset"></label>
 </div>
 <p id="portraitInfo" role="status"></p>
</section>`

export function portraitEditor(form,about,changed){
 const get=id=>form.querySelector('#'+id)
 const file=get('portraitFile'),pick=get('pickPortrait'),preview=get('portraitPreview')
 const info=get('portraitInfo'),crop=get('portraitCrop'),offset=get('cropOffset')
 const undo=get('undoPortrait'),original=get('originalPortrait'),save=form.querySelector('[type=submit]')
 const published=portraitUrl(about),fallback=portraitUrl()
 let value,source,busy=false
 function render(data){
   value=data
   const src=data==='original'?fallback:data||published
   preview.src=src
   undo.hidden=value===undefined
   original.hidden=src===fallback||!about.portrait
   info.textContent=value===undefined?'':'Preview only. Save changes to publish this photo.'
   changed()
 }
 function reset(value){
   source=null
   crop.hidden=true
   render(value)
 }
 function frame(){
   const w=source.naturalWidth,h=source.naturalHeight,size=Math.min(w,h)
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=Math.min(900,size)
   const ctx=canvas.getContext('2d'),fraction=offset.valueAsNumber/100
   ctx.fillStyle='#fff'
   ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.imageSmoothingQuality='high'
   ctx.drawImage(source,(w-size)*fraction,(h-size)*fraction,size,size,0,0,canvas.width,canvas.height)
   render(canvas.toDataURL('image/jpeg',.93))
 }
 preview.src=published
 original.hidden=!about.portrait
 pick.onclick=()=>file.click()
 undo.onclick=()=>reset()
 original.onclick=()=>reset('original')
 offset.oninput=frame
 file.onchange=async()=>{
   const selected=file.files[0]
   file.value=''
   if(!selected)return
   if(selected.size>25*1024*1024||!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(selected.type)){
     info.textContent='Choose a photo under 25 MB. JPG, PNG and WebP work best.'
     return
   }
   busy=pick.disabled=save.disabled=true
   info.textContent='Preparing photo…'
   const image=new Image()
   try{
     image.src=await new Promise((resolve,reject)=>{
       const reader=new FileReader()
       reader.onload=()=>resolve(reader.result)
       reader.onerror=()=>reject(reader.error)
       reader.readAsDataURL(selected)
     })
     await image.decode()
     if(Math.min(image.naturalHeight,image.naturalWidth)<80)throw Error('Too small')
     source=image
     offset.value=50
     get('cropAxis').textContent=image.naturalHeight>image.naturalWidth?'Adjust vertical crop':'Adjust horizontal crop'
     crop.hidden=image.naturalHeight===image.naturalWidth
     frame()
   }catch{
     info.textContent='This photo could not be opened. Choose a larger JPG, PNG or WebP.'
   }finally{
     busy=pick.disabled=save.disabled=false
   }
 }
 return {get value(){return value},get src(){return preview.getAttribute('src')},get busy(){return busy}}
}
