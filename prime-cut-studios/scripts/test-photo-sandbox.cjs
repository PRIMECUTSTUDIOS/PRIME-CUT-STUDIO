const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const Stripe=require('stripe');
const base=path.join(__dirname,'../db');
test('isolated test config rejects production, live keys, or production database',async()=>{
 const {sandboxConfiguration}=await import('../lib/photo-sandbox-config.ts');
 const env={VERCEL_ENV:'preview',PHOTO_BOOKING_SANDBOX:'true',PHOTO_STRIPE_TEST_KEY:'rk_test_fixture',PHOTO_STRIPE_TEST_ACCOUNT_ID:'acct_fixture',PHOTO_STRIPE_TEST_WEBHOOK_SECRET:'whsec_fixture',PHOTO_BOOKING_TEST_DB_URL:'https://preview-demo.supabase.co',PHOTO_BOOKING_TEST_DB_KEY:'fixture',PHOTO_BOOKING_PREVIEW_ORIGIN:'https://prime-cut-studios-preview-fixture.vercel.app',SUPABASE_URL:'https://production-demo.supabase.co'};
 assert.ok(sandboxConfiguration(env));
 for(const override of [{VERCEL_ENV:'production'},{PHOTO_STRIPE_TEST_KEY:'sk_live_fixture'},{PHOTO_STRIPE_TEST_ACCOUNT_ID:'acct_1UnJouPZLkFutpnK'},{PHOTO_BOOKING_TEST_DB_URL:env.SUPABASE_URL},{PHOTO_BOOKING_TEST_DB_URL:'https://ecjrmmfdatcxrnesuxpv.supabase.co'},{SUPABASE_URL:''},{PHOTO_STRIPE_TEST_WEBHOOK_SECRET:''},{PHOTO_BOOKING_PREVIEW_ORIGIN:'https://primecutstudiostx.com'}])assert.equal(sandboxConfiguration({...env,...override}),null);
});
test('both migrations: exact deposits, duplicate booking protection, verified states, expiry, balance only on session day',async()=>{
 const db=new PGlite();try{
 await db.exec('create role anon;create role authenticated;create role service_role;');
 await db.exec(fs.readFileSync(path.join(base,'photography-reservations-preview.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(base,'photography-payments-preview.sql'),'utf8'));
 const row=async(sql,params=[]) => (await db.query(sql,params)).rows[0];
 const slot=await row("insert into pc_photo_booking_slots(package_id,package_title,starts_at,ends_at,total_cents,open_for_booking) values ('mini-studio','Studio Mini',now()+interval '5 minutes',now()+interval '15 minutes',20000,true) returning *");
 await assert.rejects(()=>db.query("insert into pc_photo_booking_slots(package_id,package_title,starts_at,ends_at,total_cents,open_for_booking) values ('mini-studio','Studio Mini',now()+interval '6 minutes',now()+interval '10 minutes',20000,true)"));
 const request='2d313a1b-c7d9-425e-b933-a20a03d7bf52', hold="select (pc_photo_booking_hold($1,$2,'Test','fixture@example.com','5550100','test-v1')).*";
 const b=await row(hold,[slot.id,request]);
 assert.equal(b.deposit_cents,10000);assert.equal(b.balance_cents,10000);
 assert.equal((await row(hold,[slot.id,request])).id,b.id);
 await assert.rejects(()=>row(hold,[slot.id,'9ffe9d93-3cc1-4f09-b300-0bcc561e2488']));
 const begin=async(i)=>row("select (pc_photo_begin_installment($1,$2)).*",[b.id,i]);
 await assert.rejects(()=>begin('balance'));
 const a=await begin('deposit');assert.equal(a.amount_cents,10000);assert.equal((await begin('deposit')).id,a.id);
 const ev=async(at,installment,session,amount,state)=>db.query("select pc_photo_apply_payment_event($1,$2,$3,$4,$5,'usd',$6)",[at,b.id,installment,session,amount,state]);
 await assert.rejects(()=>ev(a.id,'deposit','cs_live_fixture',10000,'paid'));
 await assert.rejects(()=>ev(a.id,'deposit','cs_test_fixture1',9999,'paid'));
 await ev(a.id,'deposit','cs_test_fixture1',10000,'processing');
 assert.equal((await row('select status from pc_photo_bookings where id=$1',[b.id])).status,'processing');
 await db.query("select pc_photo_apply_stripe_event('evt_fixture1',$1,$2,'deposit','cs_test_fixture1',10000,'usd','paid')",[a.id,b.id]);await db.query("select pc_photo_apply_stripe_event('evt_fixture1',$1,$2,'deposit','cs_test_fixture1',10000,'usd','paid')",[a.id,b.id]);
 assert.equal((await row("select count(*)::int as n from pc_photo_stripe_test_events where event_id='evt_fixture1'")).n,1);
 await ev(a.id,'deposit','cs_test_fixture1',10000,'processing');
 assert.equal((await row('select status from pc_photo_bookings where id=$1',[b.id])).status,'deposit_paid');
 // A test session can cross midnight around execution; set the booking to today's Central date.
 await db.query("update pc_photo_bookings set starts_at=now() where id=$1",[b.id]);
 const bal=await begin('balance');assert.equal(bal.amount_cents,10000);
 await ev(bal.id,'balance','cs_test_fixture2',10000,'expired');
 const retry=await begin('balance');assert.notEqual(retry.id,bal.id);
 await ev(retry.id,'balance','cs_test_fixture3',10000,'paid');await ev(retry.id,'balance','cs_test_fixture3',10000,'paid');
 assert.equal((await row('select status from pc_photo_bookings where id=$1',[b.id])).status,'paid');
 await assert.rejects(()=>begin('balance'));
 }finally{await db.close();}
});
test('Stripe SDK signature verification, tamper rejection, no network or Stripe charge',()=>{
 const stripe=new Stripe('sk_test_fixture');const secret='whsec_fixture';
 const payload=JSON.stringify({id:'evt_test_fixture',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_fixture',livemode:false,payment_status:'paid',amount_total:10000,currency:'usd'}}});
 const header=stripe.webhooks.generateTestHeaderString({payload,secret});
 assert.equal(stripe.webhooks.constructEvent(payload,header,secret).livemode,false);
 assert.throws(()=>stripe.webhooks.constructEvent(payload.replace('10000','20000'),header,secret));
});
