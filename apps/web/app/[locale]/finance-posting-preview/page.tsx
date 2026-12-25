import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {prisma} from '@/lib/db';
import {requireActor} from '@/lib/guard';
export const dynamic='force-dynamic';
const fmt=(x:{toFixed:(n:number)=>string})=>'PHP '+x.toFixed(2);
export default async function PostingPreview({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;try{actor=await requireActor()
 await requireSubscriptionModule(actor.tenantId,'finance-posting-preview');}catch (error) { redirectForAuthError(error); }
 if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return <section className="panel">Access denied</section>;
 const tenantId=actor.tenantId;
 const [bills,accounts,journals]=await Promise.all([
  prisma.vendorBill.findMany({where:{tenantId},include:{payments:true},orderBy:{id:'desc'},take:50}),
  prisma.ledgerAccount.findMany({where:{tenantId,code:{in:['1010','2000']}},select:{code:true,name:true}}),
  prisma.journal.findMany({where:{tenantId,reference:{startsWith:'V42-'}},select:{reference:true,postedAt:true}})
 ]);
 const posted=new Set(journals.filter(j=>j.postedAt).map(j=>j.reference));
 return <div className="space-y-6"><header><Link className="text-brand-600" href={`/${params.locale}/ledger`}>← General Ledger</Link><h1 className="text-3xl font-bold mt-3">Vendor Bill Posting Preview</h1><p className="text-slate-500">Read-only review. No journals will be created on this page.</p></header>
 <section className="panel"><h2 className="text-xl font-bold">Account mapping</h2><p>Payable: 2000 · Bank: 1010. Select an expense account for each bill based on its nature, and verify its tax treatment before posting.</p><p className="text-sm text-slate-500">Found: {accounts.map(a=>`${a.code} ${a.name}`).join(' · ')}</p></section>
 {bills.map(b=><section className="panel space-y-3" key={b.id}><h2 className="text-lg font-bold">{b.reference} · {b.status} · {b.currency}</h2><p>Bill: {fmt(b.amount)} · Paid: {fmt(b.paid)} · Remaining: {fmt(b.amount.minus(b.paid))}</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Event</th><th>Debit</th><th>Credit</th><th>Status</th></tr></thead><tbody><tr className="border-t"><td>Bill recognition</td><td>Selected expense · {fmt(b.amount)}</td><td>2000 AP · {fmt(b.amount)}</td><td>{posted.has(`V42-BILL-${b.id}`)?'Posted':'Not posted'}</td></tr>{b.payments.map(p=><tr key={p.id} className="border-t"><td>Payment {p.reference}</td><td>2000 AP · {fmt(p.amount)}</td><td>1010 Bank · {fmt(p.amount)}</td><td>{posted.has(`V42-PAY-${p.id}`)?'Posted':'Not posted'}</td></tr>)}</tbody></table></div>{b.currency!=='PHP'&&<p className="text-red-700">Foreign-currency posting is not supported.</p>}</section>)}
 {!bills.length&&<section className="panel">No vendor bills found.</section>}
 <p className="text-amber-700 text-sm">Preview is not a posting authorization. Validate invoice classification, tax, payment source, open period and existing ledger activity before using the posting API.</p></div>
}
