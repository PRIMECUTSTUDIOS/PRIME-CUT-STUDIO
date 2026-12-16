import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {sandboxConfiguration} from '@/lib/photo-sandbox-config';
import {listAvailableSlots} from '@/lib/photo-booking-store';
import {splitPhotographyBooking} from '@/lib/photography-booking-policy';
export const dynamic='force-dynamic';
export const metadata={title:'Photo reservations | Prime Cut Studios',robots:{index:false,follow:false}};
const usd=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const date=(x:string)=>new Intl.DateTimeFormat('en-US',{dateStyle:'full',timeStyle:'short',timeZone:'America/Chicago'}).format(new Date(x));
export default async function Reserve({searchParams}:{searchParams:Promise<{payment?:string;lang?:string}>}){
 const p=await searchParams,es=p.lang==='es',t=(en:string,sp:string)=>es?sp:en;
 const cfg=sandboxConfiguration();
 let slots:Awaited<ReturnType<typeof listAvailableSlots>>=[];let ready=!!cfg;
 if(cfg)try{slots=await listAvailableSlots();}catch{ready=false;}
 return <main className="shell" style={{maxWidth:980,padding:'50px 20px'}}>
 <Link href="/">← Prime Cut Studios</Link><div className="eyebrow" style={{marginTop:30}}>STRIPE SANDBOX · {t('TEST ONLY','SOLO PRUEBAS')}</div>
 <h1>{t('Reserve a photo session','Reserva tu sesión de fotos')}</h1><p className="muted">{t('Pay 50% to secure your appointment. The remaining 50% is due on the session day. No real charges or real appointments in this test.','Paga el 50% para asegurar tu cita. El 50% restante vence el día de la sesión. Esta prueba no realiza cargos ni citas reales.')}</p>
 <Link href={'/reserve?lang='+(es?'en':'es')}>{es?'English':'Español'}</Link>
 {p.payment==='submitted'&&<div className="panel" role="status">{t('Payment submitted. Confirmation depends on verified Stripe webhook receipt.','Pago enviado. La confirmación depende de la verificación de Stripe.')}</div>}
 {p.payment==='cancelled'&&<div className="panel" role="status">{t('Checkout was cancelled. No appointment is confirmed.','Cancelaste el pago. No hay cita confirmada.')}</div>}
 {!ready?<div className="panel">{t('Secure sandbox is not configured yet. No payment can be submitted.','El sandbox seguro todavía no está configurado. No se pueden enviar pagos.')}</div>:!slots.length?<div className="panel">{t('No test appointments have been opened.','No hay citas de prueba disponibles.')}</div>:<form method="POST" action="/api/reservations/checkout" className="form panel" style={{marginTop:24}}>
 <input type="hidden" name="request_id" value={randomUUID()}/>
 <fieldset style={{border:0,padding:0}}><legend>{t('Choose your session','Escoge tu sesión')}</legend>
 {slots.map(s=>{const a=splitPhotographyBooking(s.total_cents);return <label key={s.id} className="panel" style={{display:'flex',gap:12,alignItems:'flex-start',margin:'10px 0'}}><input type="radio" name="slot" value={s.id} required/><span><strong>{s.package_title}</strong><br/>{date(s.starts_at)} – {date(s.ends_at)}<br/>{t('Total','Total')}: {usd(a.totalCents)} · {t('Deposit','Depósito')}: {usd(a.depositCents)} · {t('Balance','Balance')}: {usd(a.balanceCents)}</span></label>})}</fieldset>
 <label>{t('Test name','Nombre de prueba')}<input required name="name" maxLength={120}/></label><label>{t('Test email','Correo de prueba')}<input required type="email" name="email" maxLength={254}/></label><label>{t('Test phone','Teléfono de prueba')}<input required name="phone" maxLength={40}/></label>
 <label><input type="checkbox" required name="terms" value="yes"/> {t('I understand this is a test, not a real appointment, and the two installment amounts shown above.','Entiendo que esta es una prueba, no una cita real, y las dos cantidades indicadas arriba.')}</label>
 <button className="btn" type="submit">{t('Pay test deposit with Stripe','Pagar depósito de prueba con Stripe')}</button>
 </form>}
 </main>;
}
