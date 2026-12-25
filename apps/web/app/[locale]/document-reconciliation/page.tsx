import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {documentLedgerReconciliation} from '@/lib/document-ledger-reconciliation';
export const dynamic='force-dynamic';
export default async function DocumentReconciliation({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;try{actor=await requireActor()
 await requireSubscriptionModule(actor.tenantId,'document-reconciliation');}catch (error) { redirectForAuthError(error); }
 if(!canUseLedger(actor.role))return <section className="panel" role="alert">Access denied</section>;
 const r=await documentLedgerReconciliation(actor.tenantId);
 return <main className="space-y-6"><header><Link href={`/${params.locale}/finance-reconciliation`}>← Financial Reconciliation</Link><h1 className="text-3xl font-bold">Document-to-Ledger Reconciliation</h1><p>Read-only test controls</p></header>
 <section className="panel"><h2 className="text-xl font-bold">Summary</h2><p>Posting identities: {r.postings}</p><p>Journals checked: {r.checked}</p><p>Total debits: PHP {r.totalDebits.toFixed(2)}</p><p>Total credits: PHP {r.totalCredits.toFixed(2)}</p><p>Difference: PHP {r.difference.toFixed(2)}</p><p>Exceptions: {r.issues.length}</p><a className="underline" href="/api/finance/document-reconciliation">Export exceptions CSV</a></section>
 <section className="panel"><h2 className="text-xl font-bold">Exceptions</h2>{r.issues.length===0?<p>No exceptions detected by implemented checks.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>Category</th><th>Reference</th><th>Detail</th></tr></thead><tbody>{r.issues.map((x,i)=><tr className="border-t" key={i}><td>{x.category}</td><td>{x.reference}</td><td>{x.detail}</td></tr>)}</tbody></table></div>}</section>
 <p className="text-sm">Development validation only. No journal changes. Does not prove all source documents were posted or validate VAT, withholding, or economic duplicates with different source IDs.</p></main>;
}
