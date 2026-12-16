import 'server-only';
import {sandboxConfiguration} from './photo-sandbox-config';
export type Slot={id:string;package_id:string;package_title:string;starts_at:string;ends_at:string;total_cents:number;open_for_booking:boolean};
export type Booking={id:string;slot_id:string;package_id:string;package_title:string;starts_at:string;ends_at:string;total_cents:number;deposit_cents:number;balance_cents:number;customer_name:string;customer_email:string;customer_phone:string;status:string};
export type Attempt={id:string;booking_id:string;installment:'deposit'|'balance';amount_cents:number;status:string;stripe_session_id:string|null;checkout_url:string|null;created_at:string};
export async function bookingDb<T>(path:string,init:RequestInit={}):Promise<T>{
 const cfg=sandboxConfiguration();if(!cfg)throw new Error('SANDBOX_UNAVAILABLE');
 const r=await fetch(cfg.dbUrl+'/rest/v1/'+path,{...init,cache:'no-store',headers:{apikey:cfg.dbKey,...(cfg.dbKey.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+cfg.dbKey}),'Content-Type':'application/json',...(init.headers as Record<string,string>||{})}});
 if(!r.ok)throw new Error('BOOKING_DATABASE_'+r.status);
 return (await r.json()) as T;
}
export const bookingRpc=<T>(name:string,params:object)=>bookingDb<T>('rpc/'+name,{method:'POST',body:JSON.stringify(params)});
export async function listAvailableSlots(){
 const [slots, bookings]=await Promise.all([bookingDb<Slot[]>('pc_photo_booking_slots?open_for_booking=eq.true&starts_at=gt.'+encodeURIComponent(new Date().toISOString())+'&order=starts_at.asc&limit=100'),bookingDb<Pick<Booking,'slot_id'>[]>('pc_photo_bookings?select=slot_id&status=in.(held,processing,deposit_paid,paid,needs_review)')]);
 const taken=new Set(bookings.map(b=>b.slot_id));return slots.filter(s=>!taken.has(s.id));
}
