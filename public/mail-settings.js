import {api,esc,icon,modal,show,toast} from './ui.js'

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
     if(modal.open&&hint)hint.textContent=err.message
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
   show(`<div class="eyebrow">Gmail · 1 of 2</div><h2>Link your sender</h2>
   ${script?`<p>1. Copy the private script. It contains a unique key. Keep it in your Google account and don’t share it.</p>
   <button class="secondary" data-copy-script>${icon('copy')} Copy private script</button>
   <textarea hidden readonly aria-label="Private Google script" rows="4"></textarea>`:'<p>Continue with the script you copied earlier.</p>'}
   <p class="summary">2. Open <a class="line-link" href="https://script.google.com/home" target="_blank" rel="noopener noreferrer">Google Apps Script ${icon('arrow-up-right')}</a> in your business Gmail. Select <b>New project</b>. Replace the sample code with the script and save.<br><br>
   3. Choose <strong>Deploy → New deployment → Select type → Web app</strong>. Execute as <b>Me</b>, allow access to <b>Anyone</b> and deploy. Only signed Nailed requests can send email. Review Google’s permissions before approving.<br><br>
   4. Copy the <b>Web app URL</b> into the field below. We’ll email a code to the owner of the script.</p>
   <label>Web app URL<input type="url" id="mailUrl" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
   <button class="primary" data-code>Email my code</button>${hint}
   <button type="button" class="line-link" style="margin-top:16px" data-restart>Start over with a new script</button>`)
   if(script)button('[data-copy-script]',async()=>{
     try{await navigator.clipboard.writeText(script);modal.querySelector('[data-copy-script]').textContent='Copied · Paste in Google Apps Script'}
     catch{const area=modal.querySelector('textarea');area.hidden=false;area.value=script;area.select();toast('Copy the selected script')}
   })
   button('[data-code]',async()=>{
     state.mailbox=await api({action:'mailboxCode',url:modal.querySelector('#mailUrl').value})
     render()
     verifyCode()
   })
   button('[data-restart]',begin)
 }
 function verifyCode(){
   show(`<div class="eyebrow">Gmail · 2 of 2</div><h2>Verify your inbox</h2>
    <p>We sent a six-digit code to <b style="overflow-wrap:anywhere">${esc(state.mailbox.verify)}</b>. Only continue if this is the inbox you want for client emails and studio copies.</p>
    <label>Verification code<input id="mailCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 digits"></label>
    <button class="primary" data-verify>Verify & turn on emails</button>${hint}
    <button class="line-link" style="margin-top:16px" data-restart>Change sender or start over</button>`)
   button('[data-restart]',begin)
   button('[data-verify]',async()=>{
     state.mailbox=await api({action:'confirmMailbox',code:modal.querySelector('#mailCode').value.trim()})
     render()
     modal.close()
     toast('Appointment emails are on')
   })
 }
 render()
}
