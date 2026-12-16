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
  const snapshot=event.data.object as Stripe.Checkout.Session;
  if(snapshot.livemode||!snapshot.id.startsWith('cs_test_'))return new Response('Invalid test session',{status:400});
  const account=await stripe.accounts.retrieveCurrent();if(account.id!==cfg.accountId)return new Response('Account mismatch',{status:400});
  // Retrieve current Checkout state: stale event payloads cannot roll back a confirmed payment.
  const s=await stripe.checkout.sessions.retrieve(snapshot.id);
  const m=s.metadata;
  if(s.livemode||!s.id.startsWith('cs_test_')||!m?.booking_id||!m?.attempt_id||!m.installment||s.currency!=='usd'||!Number.isSafeInteger(s.amount_total))return new Response('Invalid session',{status:400});
  const state=s.payment_status==='paid'?'paid':s.status==='expired'?'expired':s.status==='complete'&&event.type==='checkout.session.async_payment_failed'?'failed':s.status==='complete'?'processing':null;
  if(!state)return new Response('No terminal or processing state yet',{status:200});
  await bookingRpc<boolean>('pc_photo_apply_stripe_event',{p_event:event.id,p_attempt:m.attempt_id,p_booking:m.booking_id,p_installment:m.installment,p_session:s.id,p_amount:s.amount_total,p_currency:s.currency,p_state:state});
  return new Response('OK');
 }catch{return new Response('Sandbox webhook unavailable',{status:503});}
}
