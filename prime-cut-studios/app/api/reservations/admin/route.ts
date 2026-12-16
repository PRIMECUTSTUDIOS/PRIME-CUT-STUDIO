import {boundedForm} from '@/lib/form-request';
import {adminAuthenticated,requestIsSameOrigin} from '@/lib/auth';
import {sandboxConfiguration} from '@/lib/photo-sandbox-config';
import {bookingDb,type Booking} from '@/lib/photo-booking-store';
import {openInstallment} from '@/lib/photo-stripe-sandbox';
import {pricingCategories} from '@/lib/pricing';
import {getPhotographyBookingPackage,splitPhotographyBooking} from '@/lib/photography-booking-policy';
export const runtime='nodejs';
export async function POST(request:Request){
 const cfg=sandboxConfiguration();if(!cfg)return new Response('Sandbox unavailable',{status:503});
 if(!requestIsSameOrigin(request)||!await adminAuthenticated())return new Response('Unauthorized',{status:403});
 try{
  if(Number(request.headers.get('content-length')||'0')>12000)return new Response('Too large',{status:413});
  const form=await boundedForm(request,12000);if(form instanceof Response)return form;const v=(key:string)=>String(form.get(key)||'').trim();
  if(v('action')==='slot'){
   const pack=getPhotographyBookingPackage(pricingCategories,v('package'));
   const start=v('start'),end=v('end'), isoOffset=/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?[+-]\d\d:\d\d$/;
   const a=Date.parse(start),b=Date.parse(end),total=Math.round(Number(v('total'))*100);
   if(!isoOffset.test(start)||!isoOffset.test(end)||!Number.isFinite(a)||!Number.isFinite(b)||a<=Date.now()||b<=a||b-a>86400000||!/^[0-9]+(\.[0-9]{1,2})?$/.test(v('total')))return new Response('Invalid slot',{status:400});
   if(total<100||total>99999999)return new Response('Invalid total',{status:400});
   splitPhotographyBooking(total);
   await bookingDb('pc_photo_booking_slots',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({package_id:pack.id,package_title:pack.title.en,starts_at:new Date(a).toISOString(),ends_at:new Date(b).toISOString(),total_cents:total,open_for_booking:true})});
  }else if(v('action')==='balance'){
   const id=v('booking');
   if(!/^[0-9a-f-]{36}$/i.test(id))return new Response('Invalid booking',{status:400});
   const [booking]=await bookingDb<Booking[]>('pc_photo_bookings?id=eq.'+id+'&limit=1');
   if(!booking) return new Response('Booking not found',{status:404});
   await openInstallment(booking,'balance');
  }else if(v('action')==='close'){
   const id=v('slot');if(!/^[0-9a-f-]{36}$/i.test(id))return new Response('Invalid slot',{status:400});
   await bookingDb('pc_photo_booking_slots?id=eq.'+id,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({open_for_booking:false})});
  }else return new Response('Invalid action',{status:400});
  return Response.redirect(cfg.origin+'/admin/reservations',303);
 }catch{return new Response('Action unavailable. Check the dates, quote, and payment status.',{status:409});}
}
