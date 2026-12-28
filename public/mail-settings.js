import {api,esc,icon,modal,show,toast} from './ui.js'

const googleLink=(label,url)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${label} ${icon('arrow-up-right')}</a>`
const gmailLinks=`${googleLink('Gmail inbox','https://mail.google.com/mail/#inbox')}
 ${googleLink('Spam folder','https://mail.google.com/mail/#spam')}`

export function emailSettings(state,element){
 function render(){
   const {owner,waiting,pending,verify}=state.mailbox||{}
   element.innerHTML=`<h3>Appointment emails</h3>${owner?`
    <p>On · <b style="overflow-wrap:anywhere">${esc(owner)}</b></p><p>Clients get a private appointment link. You receive a separate copy with a link to your schedule. Your address stays private.</p>
    ${waiting?`<p role="status">${waiting} booking update${waiting===1?'':'s'} waiting to send.</p><button type="button" class="secondary small" data-retry>Retry emails</button>`:''}
    <button type="button" class="line-link" style="margin-top:12px" data-off>Disconnect sender</button>`:`
    <p>Off · Use one Gmail inbox to send clients a private link to reschedule or cancel and receive a separate email for each booking. Clients must text you for the address.</p>
    <button type="button" class="secondary small" data-connect>${verify?'Enter verification code':pending?'Continue Gmail setup':'Connect Gmail'} ${icon('arrow-right')}</button>`}`
   element.querySelector('[data-connect]')?.addEventListener('click',()=>verify?verifyCode():pending?setup():intro())
   const off=element.querySelector('[data-off]')
   if(off)off.onclick=()=>run(off,async()=>{
     if(!confirm('Turn off appointment emails and clear unsent messages? Existing private links will still work.'))return
     state.mailbox=await api({action:'stopMailbox'})
     render()
   })
   const retry=element.querySelector('[data-retry]')
   if(retry)retry.onclick=()=>run(retry,async()=>{
     state.mailbox=await api({action:'retryMail'})
     render()
     toast(state.mailbox.waiting?'Some emails are still waiting. Check your Gmail setup and quota.':'No emails waiting')
   })
 }
 async function run(btn,fn){
   btn.disabled=true
   try{await fn()}catch(err){
     const hint=modal.querySelector('[data-mail-error]')
     if(modal.open&&hint){
       hint.textContent=err.message
       hint.scrollIntoView({block:'nearest'})
     }
     else toast(err.message)
   }finally{btn.disabled=false}
 }
 const button=(selector,fn)=>{
   const el=modal.querySelector(selector)
   el.onclick=()=>run(el,fn)
 }
 const hint='<p class="error" data-mail-error role="alert"></p>'
 function intro(){
   show(`<div class="eyebrow">Nailed · Email setup</div><h2>Connect Gmail</h2>
   <p>Use a computer and sign in to Google with your business Gmail. You’ll copy a private script into that account, then verify your inbox. Nailed never needs your Gmail password.</p>
   <p class="summary">After verification, new bookings require a client email. Each request, confirmation, reschedule or cancellation goes to the client and to you. Two recipients count toward your daily limit for each update.</p>
   <button class="primary" data-start>Start setup ${icon('arrow-right')}</button>${hint}`)
   button('[data-start]',begin)
 }
 async function begin(){
   const {script}=await api({action:'startMailbox'})
   state.mailbox={pending:true}
   render()
   setup(script)
 }
 function setup(script){
   const saved=state.mailbox.url||''
   const instructions=`<button type="button" class="secondary" data-copy-script>${icon('copy')} ${script?'Copy private script':'Copy current script'}</button>
   <textarea hidden readonly aria-label="Private Google script" rows="4"></textarea>
   <p style="margin-top:8px">Keep the script private. It contains your sender key.</p>
   <div class="mail-links">
     ${googleLink('Google Apps Script','https://script.google.com/home')}
     ${gmailLinks}
   </div>
   <details class="mail-instructions" ${script?'open':''}><summary>Set up or update the Google web app</summary>
   <ol>
     <li>Copy the script above. Open <b>Google Apps Script</b> with your business Gmail and select your Nailed project. For first setup, choose <b>New project</b>.</li>
     <li>In <b>Code.gs</b>, select everything, including <b>myFunction</b>. Paste the copied script and save. Look for <b>function doPost(e)</b> near the top.</li>
     <li><b>Existing web app</b> · Choose Deploy → Manage deployments. Select the active web app, click the pencil and choose Version → New version.
       <p><b>First deployment</b> · Choose Deploy → New deployment → Select type → Web app.</p></li>
     <li>Set <b>Execute as</b> to <b>Me</b> and <b>Who has access</b> to <b>Anyone</b>. Nailed signs each request. Click <b>Deploy</b> and review any Google permissions.</li>
     <li>Copy the <b>Web app URL</b> ending in <b>/exec</b>. Paste it here, tap <b>Check connection</b>, then <b>Email my code</b> once connected.</li>
   </ol>
   </details>`
   show(`<div class="eyebrow">Gmail · 1 of 2</div><h2>Link your sender</h2>
   <p>${script?'Copy the private script into your business Google account.':'If you already deployed your script, use its web app URL here. You can copy the same script again below.'}</p>
   ${script?instructions:''}
   <label>Web app URL<input type="url" id="mailUrl" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(saved)}" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
   <button type="button" class="secondary" data-check-mail>Check connection</button>
   <p role="status" data-check-result style="color:#215a41"></p>${hint}
   <button class="primary" data-code>Email my code</button>
   ${script?'':instructions}
   <details style="margin-top:16px"><summary>Replace the sender key</summary>
   <p>Only replace the key if someone else saw your private script. You’ll need to update your Google deployment.</p>
   <button type="button" class="line-link" data-restart>Replace key and script</button></details>`)
   button('[data-copy-script]',async()=>{
     if(!script)script=(await api({action:'startMailbox'})).script
     try{await navigator.clipboard.writeText(script);modal.querySelector('[data-copy-script]').textContent='Copied · Paste in Google Apps Script'}
     catch{const area=modal.querySelector('textarea');area.hidden=false;area.value=script;area.select();toast('Copy the selected script')}
   })
   const field=modal.querySelector('#mailUrl'),status=modal.querySelector('[data-check-result]')
   const checkBtn=modal.querySelector('[data-check-mail]'),codeBtn=modal.querySelector('[data-code]')
   field.oninput=()=>{
     status.textContent=''
     modal.querySelector('[data-mail-error]').textContent=''
   }
   button('[data-check-mail]',async()=>{
     const url=field.value.trim()
     status.textContent=''
     modal.querySelector('[data-mail-error]').textContent=''
     codeBtn.disabled=field.disabled=true
     checkBtn.textContent='Checking…'
     try{
       const result=await api({action:'checkMailbox',url})
       if(result.connected)status.textContent='Script connected. Tap Email my code to verify the inbox.'
     }finally{
       checkBtn.textContent='Check connection'
       codeBtn.disabled=field.disabled=false
     }
   })
   button('[data-code]',async()=>{
     status.textContent=''
     checkBtn.disabled=field.disabled=true
     const url=field.value.trim()
     state.mailbox.url=url
     const btn=modal.querySelector('[data-code]')
     btn.textContent='Checking Google…'
     modal.querySelector('[data-mail-error]').textContent=''
     try{
       state.mailbox=await api({action:'mailboxCode',url})
       render()
       verifyCode()
     }finally{btn.textContent='Email my code';checkBtn.disabled=field.disabled=false}
   })
   button('[data-restart]',async()=>{
     if(!confirm('Replace the key? Your current Google script will stop working.'))return
     const {script}=await api({action:'startMailbox',replace:true})
     state.mailbox={pending:true}
     render()
     setup(script)
   })
 }
 function verifyCode(){
   show(`<div class="eyebrow">Gmail · 2 of 2</div><h2>Verify your inbox</h2>
    <p>We sent a six-digit code to <b style="overflow-wrap:anywhere">${esc(state.mailbox.verify)}</b>. Only continue if this is the inbox you want for client emails and studio copies.</p>
    <div class="mail-links">${gmailLinks}</div>
    <p>Look for <b>Verify Nailed appointment emails</b>. Enter the code within 10 minutes.</p>
    <label>Verification code<input id="mailCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 digits"></label>
    <button class="primary" data-verify>Verify & turn on emails</button>${hint}
    <button class="line-link" style="margin-top:16px" data-restart>Get a new code or change URL</button>`)
   button('[data-restart]',()=>setup())
   button('[data-verify]',async()=>{
     state.mailbox=await api({action:'confirmMailbox',code:modal.querySelector('#mailCode').value.trim()})
     render()
     modal.close()
     toast('Appointment emails are on')
   })
 }
 render()
}
