// Generated only in an authenticated admin response. This code runs in a
// private Google Apps Script project owned by the sending mailbox.
export const senderScript=key=>`// Nailed by Niyah · Keep this project and the key below private.
function doPost(e) {
  const key = '${key}'
  const output = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)
  const lock = LockService.getScriptLock()
  let stage = 'version'
  try {
    if (!e || !e.postData || e.postData.contents.length > 80000) return output({})
    const {body, signature} = JSON.parse(e.postData.contents)
    const expected = Utilities.base64Encode(Utilities.computeHmacSha256Signature(body, key, Utilities.Charset.UTF_8))
    if (signature !== expected) return output({reason:'key'})
    const data = JSON.parse(body)
    if (!Number.isSafeInteger(data.at) || Math.abs(Date.now() - data.at) > 180000) return output({reason:'busy'})
    stage = 'owner'
    const owner = Session.getEffectiveUser().getEmail().toLowerCase()
    if (!owner || (data.owner && data.owner !== owner)) return output({reason:'owner'})
    stage = 'busy'
    const seen = PropertiesService.getScriptProperties()
    if (!lock.tryLock(8000)) return output({reason:'busy'})
    const expired = Date.now() - 2 * 86400000
    const keys = seen.getProperties()
    for (const k in keys) if (k.startsWith('sent-') && Number(keys[k]) < expired) seen.deleteProperty(k)
    const messages = data.code ? [{
      id: data.id, to: owner, subject: 'Verify Nailed appointment emails',
      body: 'Your Nailed Admin verification code is ' + data.code + '. Enter it in Settings within 10 minutes. If you did not start setup, ignore this email.'
    }] : data.messages
    for (const m of messages) {
      if (seen.getProperty('sent-' + m.id)) continue
      stage = 'permission'
      if (MailApp.getRemainingDailyQuota() < 1) return output({quota:true})
      const mail = {name:'Nailed by Niyah', to:m.to, subject:m.subject, body:m.body}
      if (m.html) mail.htmlBody = m.html
      if (m.ics) mail.attachments = [Utilities.newBlob(m.ics,'text/calendar','Nailed.ics')]
      if (data.code) MailApp.sendEmail(owner,m.subject,m.body)
      else MailApp.sendEmail(mail)
      stage = 'busy'
      seen.setProperty('sent-' + m.id, String(Date.now()))
    }
    return output({ok:true, id:data.id, owner})
  } catch (_) {
    return output({reason:stage})
  } finally {
    if (lock.hasLock()) lock.releaseLock()
  }
}`
