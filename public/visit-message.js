import {dateLabel,time} from './model.js'

export const visitTime=b=>dateLabel(b.date)+' at '+time(b.start)+' ET'

export function visitMessage(b){
 const first=b.name.trim().split(/\s+/)[0]
 const hello="Hi "+first+", it's Aniyah from Nailed. "
 if(b.lastChange?.kind==='canceled')return hello+"I'm sorry, I had to cancel your appointment on "+visitTime(b)+". Would you like to reschedule? Let me know what day and time work best for you."
 if(b.lastChange?.kind==='moved')return hello+"I moved your appointment from "+visitTime(b.lastChange)+" to "+visitTime(b)+". Does the new time work? Please reply YES or suggest another time."
 return hello+"I'm reaching out about your appointment on "+visitTime(b)+". "
}
