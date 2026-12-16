import {boundedForm} from '@/lib/form-request';
import {requestIsSameOrigin} from '@/lib/auth';
import {sandboxConfiguration} from '@/lib/photo-sandbox-config';
import {bookingRpc,type Booking} from '@/lib/photo-booking-store';
import {openInstallment} from '@/lib/photo-stripe-sandbox';
export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(request:Request){
 const cfg=sandboxConfiguration();if(!cfg)return new Response('Sandbox unavailable',{status:503});
 if(!requestIsSameOrigin(request))return new Response('Invalid origin',{status:403});
 try{
  const len=Number(request.headers.get('content-length')||'0');if(len>10000)return new Response('Too large',{status:413});
  const body=await boundedForm(request,10000);if(body instanceof Response)return body;const value=(k:string)=>String(body.get(k)||'').trim();
  const id=value('slot'), requestId=value('request_id'), name=value('name'),email=value('email'),phone=value('phone');
  if(!uuid.test(id)||!uuid.test(requestId)||!name||name.length>120||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||!phone||phone.length>40||value('terms')!=='yes')return new Response('Invalid form',{status:400});
  // Test only: never send these records to production/client communications.
  const booking=await bookingRpc<Booking>('pc_photo_booking_hold',{p_slot_id:id,p_request_id:requestId,p_customer_name:name,p_customer_email:email,p_customer_phone:phone,p_terms_version:'sandbox-no-real-appointment-v1'});
  const url=await openInstallment(booking,'deposit');
  return Response.redirect(url,303);
 }catch{return new Response('Reservation unavailable or payment pending. Contact the studio test administrator before trying again.',{status:409});}
}
