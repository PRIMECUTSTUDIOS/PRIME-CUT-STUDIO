import 'server-only';
import Stripe from 'stripe';
import {sandboxConfiguration} from './photo-sandbox-config';
import {bookingRpc,type Booking,type Attempt} from './photo-booking-store';
export function stripeSandbox(){
 const cfg=sandboxConfiguration();if(!cfg)throw new Error('SANDBOX_UNAVAILABLE');
 return {stripe:new Stripe(cfg.key),cfg};
}
export async function openInstallment(booking:Booking,installment:'deposit'|'balance'){
 const {stripe,cfg}=stripeSandbox();
 const account=await stripe.accounts.retrieveCurrent();
 if(account.id!==cfg.accountId)throw new Error('SANDBOX_ACCOUNT_MISMATCH');
 const attempt=await bookingRpc<Attempt>('pc_photo_begin_installment',{p_booking_id:booking.id,p_installment:installment});
 if(attempt.status==='processing'||attempt.status==='paid')throw new Error('PAYMENT_ALREADY_SUBMITTED');
 if(attempt.stripe_session_id){
  const prev=await stripe.checkout.sessions.retrieve(attempt.stripe_session_id);
  if(prev.livemode||prev.status!=='open'||!prev.url)throw new Error('CHECKOUT_NOT_OPEN');
  return prev.url;
 }
 const expiry=Math.floor(Date.parse(attempt.created_at)/1000)+3600;
 if(!Number.isSafeInteger(expiry)||expiry<Math.ceil(Date.now()/1000)+1800)throw new Error('ATTEMPT_REQUIRES_RECONCILIATION');
 const session=await stripe.checkout.sessions.create({
  expires_at:expiry,
  mode:'payment',customer_email:booking.customer_email,client_reference_id:booking.id,
  integration_identifier:'primecut-photography-sandbox-khratbne',
  metadata:{booking_id:booking.id,attempt_id:attempt.id,installment},
  line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:attempt.amount_cents,product_data:{name:booking.package_title+' — '+(installment==='deposit'?'50% booking deposit':'remaining balance')+' (TEST)'}}}],
  success_url:cfg.origin+'/reserve?payment=submitted',cancel_url:cfg.origin+'/reserve?payment=cancelled',
 },{idempotencyKey:'photo-booking-'+attempt.id});
 if(session.livemode||!session.id.startsWith('cs_test_')||!session.url)throw new Error('INVALID_TEST_CHECKOUT');
 await bookingRpc<Attempt>('pc_photo_record_checkout',{p_attempt:attempt.id,p_session:session.id,p_url:session.url});
 return session.url;
}
