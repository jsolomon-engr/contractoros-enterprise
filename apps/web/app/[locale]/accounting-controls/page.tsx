import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {accountingControls} from '@/lib/accounting-controls';
export const dynamic='force-dynamic';
export default async function AccountingControls({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;try{actor=await requireActor()
 await requireSubscriptionModule(actor.tenantId,'accounting-controls');}catch (error) { redirectForAuthError(error); }
 if(!canUseLedger(actor.role))return <section className="panel" role="alert">Access denied</section>;
 const r=await accountingControls(actor.tenantId);
 return <main className="space-y-6"><header><Link href={`/${params.locale}/document-reconciliation`}>← Document Reconciliation</Link><h1 className="text-3xl font-bold">Accounting Exception Controls</h1><p>Read-only monitoring for bills and payments</p></header>
 <section className="panel"><h2 className="text-xl font-bold">Summary</h2><p>Vendor bills: {r.billCount}</p><p>Payments: {r.paymentCount}</p><p>Posting identities: {r.postingCount}</p><p>Exceptions: {r.issues.length}</p><a className="underline" href="/api/finance/accounting-controls">Export exceptions CSV</a></section>
 <section className="panel"><h2 className="text-xl font-bold">Exceptions</h2>{r.issues.length===0?<p>No exceptions detected by these controls.</p>:<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr><th>Category</th><th>Reference</th><th>Details</th></tr></thead><tbody>{r.issues.map((x,i)=><tr className="border-t" key={i}><td>{x.category}</td><td>{x.reference}</td><td>{x.detail}</td></tr>)}</tbody></table></div>}</section>
 <p className="text-sm">Development controls only. No posting, closing, or corrections. Draft bills are not required to be posted. This does not establish statutory compliance or prove economic uniqueness.</p></main>;
}
