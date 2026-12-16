/** This branch never accepts real payments. It cannot be enabled on production. */
export function sandboxConfiguration(env: NodeJS.ProcessEnv = process.env) {
 const key=env.PHOTO_STRIPE_TEST_KEY||'', webhook=env.PHOTO_STRIPE_TEST_WEBHOOK_SECRET||'',accountId=env.PHOTO_STRIPE_TEST_ACCOUNT_ID||'';
 const url=env.PHOTO_BOOKING_TEST_DB_URL||'', dbKey=env.PHOTO_BOOKING_TEST_DB_KEY||'';
 const origin=env.PHOTO_BOOKING_PREVIEW_ORIGIN||'';
 try {
  const parsed=new URL(origin), db=new URL(url), production=new URL(env.SUPABASE_URL||'');
  if(env.VERCEL_ENV!=='preview'||env.PHOTO_BOOKING_SANDBOX!=='true'||! /^(sk|rk)_test_[A-Za-z0-9_]+$/.test(key)
  ||! /^acct_[A-Za-z0-9]+$/.test(accountId)||accountId==='acct_1UnJouPZLkFutpnK'||!webhook.startsWith('whsec_')||!dbKey||! /^[a-z0-9-]+\.supabase\.co$/.test(db.hostname)||db.protocol!=='https:'||db.pathname!=='/'||db.origin===production.origin||db.hostname==='ecjrmmfdatcxrnesuxpv.supabase.co'||db.hostname==='mvrszgunjwvdqogtpyqm.supabase.co'
  ||parsed.protocol!=='https:'||! /^prime-cut-studios(?:-[a-z0-9-]+)\.vercel\.app$/.test(parsed.hostname)||parsed.origin!==origin) return null;
  return {key,webhook,accountId,dbUrl:db.origin,dbKey,origin};
 }catch{return null;}
}
