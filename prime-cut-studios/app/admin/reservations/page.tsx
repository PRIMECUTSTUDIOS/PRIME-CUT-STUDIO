import Link from 'next/link';
import {redirect} from 'next/navigation';
import {adminAuthenticated} from '@/lib/auth';
import {sandboxConfiguration} from '@/lib/photo-sandbox-config';
import {bookingDb,type Booking,type Slot,type Attempt} from '@/lib/photo-booking-store';
import {pricingCategories} from '@/lib/pricing';
export const dynamic='force-dynamic';
const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const local=(x:string)=>new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Chicago'}).format(new Date(x));
export default async function AdminReservations(){
 if(!await adminAuthenticated())redirect('/admin/login');
 const cfg=sandboxConfiguration();let ready=!!cfg;let slots:Slot[]=[],bookings:Booking[]=[],attempts:Attempt[]=[];
 if(cfg)try{[slots,bookings,attempts]=await Promise.all([bookingDb<Slot[]>('pc_photo_booking_slots?order=starts_at.asc&limit=150'),bookingDb<Booking[]>('pc_photo_bookings?order=created_at.desc&limit=150'),bookingDb<Attempt[]>('pc_photo_payment_attempts?order=created_at.desc&limit=300')]);}catch{ready=false;}
 const packages=pricingCategories.find(c=>c.slug==='photography')?.packages||[];
 return <main className="shell" style={{maxWidth:1100,padding:'40px 20px'}}><Link href="/admin">← Operations</Link><div className="eyebrow">Sandbox · photography</div><h1>Reservations</h1><p>Test only. No production database, bookings or real charges.</p><Link href="/reserve" className="btn secondary">Open test reservation form</Link>
 {!ready?<p className="panel">Test credentials and isolated database migrations are required.</p>:<>
 <section className="panel" style={{margin:'20px 0'}}><h2>Open a test time slot</h2><form method="POST" action="/api/reservations/admin" className="form"><input type="hidden" name="action" value="slot"/>
 <label>Package<select name="package" required>{packages.map(p=><option key={p.id} value={p.id}>{p.title.en} · base {money(Math.round(p.price*100))}</option>)}</select></label>
 <label>Approved final total, including applicable tax (USD)<input name="total" type="number" step=".01" min="1" required/></label>
 <label>Start (ISO with Central Time offset)<input required name="start" placeholder="2027-01-15T10:00-06:00"/></label><label>End (include any setup buffer)<input required name="end" placeholder="2027-01-15T11:00-06:00"/></label>
 <button className="btn" type="submit">Publish test slot</button></form></section>
 <section><h2>Availability</h2>{slots.map(s=><article className="panel" key={s.id}><strong>{s.package_title}</strong> · {local(s.starts_at)} – {local(s.ends_at)} · {money(s.total_cents)} · {s.open_for_booking?'OPEN':'CLOSED'}{s.open_for_booking&&<form method="POST" action="/api/reservations/admin"><input type="hidden" name="action" value="close"/><input type="hidden" name="slot" value={s.id}/><button className="btn secondary">Close slot</button></form>}</article>)}</section>
 <section><h2>Test reservations</h2>{bookings.map(b=>{const balance=attempts.find(a=>a.booking_id===b.id&&a.installment==='balance'&&a.status==='open');const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago'}).format(new Date())===new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago'}).format(new Date(b.starts_at));return <article className="panel" key={b.id}><h3>{b.package_title}</h3><p>{b.customer_name} · {b.customer_email} · {local(b.starts_at)}</p><p>Status: <strong>{b.status}</strong> · Total {money(b.total_cents)} · Deposit {money(b.deposit_cents)} · Balance {money(b.balance_cents)}</p>{balance?.checkout_url&&<p><a href={balance.checkout_url} target="_blank" rel="noreferrer">Open remaining balance checkout</a><input readOnly value={balance.checkout_url} aria-label="Copy test balance link"/></p>}{b.status==='deposit_paid'&&today&&<form method="POST" action="/api/reservations/admin"><input type="hidden" name="action" value="balance"/><input type="hidden" name="booking" value={b.id}/><button className="btn">Generate balance checkout</button></form>}</article>})}</section>
 </>}</main>;
}
