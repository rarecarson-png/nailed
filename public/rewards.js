export const couponTitle={welcome:'15% off · First appointment',referral:'25% off · Five referrals',loyalty:'15% off · Six stars'}
export const filled=n=>n%6
export const stars=n=>`<span class="six-stars" role="img" aria-label="${filled(n)} of 6 stars">${Array.from({length:6},(_,i)=>i<filled(n)?'<b>★</b>':'<span>☆</span>').join('')}</span>`
export function discount(q,coupon,travel=0){
 if(!coupon)return q
 const discountPercent={welcome:15,referral:25,loyalty:15}[coupon.type]
 const net=amount=>Math.round(travel*100+(amount-travel)*(100-discountPercent))/100
 return {...q,price:net(q.price),max:net(q.max),discount:coupon.type,discountPercent,original:q.price,originalMax:q.max}
}
