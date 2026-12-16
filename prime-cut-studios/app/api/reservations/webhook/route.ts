import {stripeSandbox} from '@/lib/photo-stripe-sandbox';
import {bookingRpc} from '@/lib/photo-booking-store';
import type Stripe from 'stripe';
export const runtime='nodejs';
export async function POST(request:Request){
 try{
  const {stripe,cfg}=stripeSandbox();
  const raw=await request.text(),sig=request.headers.get('stripe-signature');
  if(!sig||raw.length>1000000)return new Response('Invalid event',{status:400});
  let event:Stripe.Event;
  try{event=stripe.webhooks.constructEvent(raw,sig,cfg.webhook);}catch{return new Response('Invalid signature',{status:400});}
  if(event.livemode)return new Response('Live events rejected',{status:400});
  const types=['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'];
  if(!types.includes(event.type))return new Response('Ignored',{status:200});
  const s=event.data.object as Stripe.Checkout.Session;
  const m=s.metadata;
  if(s.livemode||!s.id.startsWith('cs_test_')||!m?.booking_id||!m?.attempt_id||!m.installment||s.currency!=='usd'||!Number.isSafeInteger(s.amount_total))return new Response('Invalid session',{status:400});
  const state=s.payment_status==='paid'?'paid':event.type==='checkout.session.expired'?'expired':event.type==='checkout.session.async_payment_failed'?'failed':'processing';
  await bookingRpc<boolean>('pc_photo_apply_payment_event',{p_attempt:m.attempt_id,p_booking:m.booking_id,p_installment:m.installment,p_session:s.id,p_amount:s.amount_total,p_currency:s.currency,p_state:state});
  return new Response('OK');
 }catch{return new Response('Sandbox webhook unavailable',{status:503});}
}
