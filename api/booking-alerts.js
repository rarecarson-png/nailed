import {queue,handleAlert} from '../lib/admin-reminders.js'

export default queue.handleNodeCallback(handleAlert,{
 retry:(_error,{deliveryCount})=>deliveryCount>=6?{acknowledge:true}:{afterSeconds:60}
})
