import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {prisma} from '@/lib/db';
import {requireActor} from '@/lib/guard';
export const dynamic='force-dynamic';
export default async function FlexiblePosting({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;try{actor=await requireActor()
 await requireSubscriptionModule(actor.tenantId,'flexible-posting');}catch (error) { redirectForAuthError(error); }
 if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return <section className="panel">Access denied</section>;
 const t=actor.tenantId;
 const [accounts,bills]=await Promise.all([
  prisma.ledgerAccount.findMany({where:{tenantId:t},select:{id:true,code:true,name:true,type:true},orderBy:{code:'asc'}}),
  prisma.vendorBill.findMany({where:{tenantId:t,status:'APPROVED',currency:'PHP'},include:{payments:true},take:50})
 ]);
 return <div className="space-y-6"><Link href={`/${params.locale}/finance-posting-preview`} className="text-brand-600">← Posting preview</Link><h1 className="text-3xl font-bold">Flexible accounting mapping</h1><p className="text-slate-500">Read-only mapping reference. Posting API requires explicit confirmation and account IDs.</p>
 <section className="panel"><h2 className="font-bold">Company accounts</h2><div className="grid md:grid-cols-2 gap-2 mt-3">{accounts.map(a=><p className="border rounded p-2 text-sm" key={a.id}>{a.code} · {a.name} ({a.type})<br/><span className="text-slate-500">ID: {a.id}</span></p>)}</div></section>
 <section className="panel"><h2 className="font-bold">Approved PHP bills</h2>{bills.map(b=><p className="py-2 border-b" key={b.id}>{b.reference}: {b.amount.toFixed(2)} · ID {b.id} · Payments: {b.payments.map(p=>p.reference+' ('+p.id+')').join(', ')||'none'}</p>)}</section>
 <p className="text-amber-700">Do not post until expense classification, tax treatment, bank ownership and source reconciliation are reviewed. The API is not production certified.</p></div>
}
