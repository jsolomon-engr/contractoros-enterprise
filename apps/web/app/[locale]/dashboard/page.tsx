import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {Prisma} from '@prisma/client';
import {definitions} from '@/lib/records';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {prisma} from '@/lib/db';
import {moduleAllowedForPlan} from '@/lib/subscription-module-access';
export const dynamic='force-dynamic';
const php=(n:Prisma.Decimal)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n.toNumber());
export default async function Dashboard({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;
 try {actor=await requireActor()}catch (error) { redirectForAuthError(error); }
 const tenantId=actor.tenantId;
 const [tenant,employees,projects,clients,openInvoices,posted] = await Promise.all([
   prisma.tenant.findUniqueOrThrow({where:{id:tenantId},select:{name:true,currency:true,subscriptionPlan:true}}),
   prisma.employee.count({where:{tenantId,status:'ACTIVE'}}),
   prisma.project.count({where:{tenantId,status:'ACTIVE'}}),
   prisma.client.count({where:{tenantId}}),
   prisma.invoice.findMany({where:{tenantId,status:{not:'CLOSED'}},select:{amount:true,paid:true,currency:true}}),
   prisma.journal.count({where:{tenantId,postedAt:{not:null}}}),
 ]);
 const totals=new Map<string,Prisma.Decimal>();
 for(const invoice of openInvoices){const unpaid=invoice.amount.minus(invoice.paid);
   totals.set(invoice.currency,(totals.get(invoice.currency)??new Prisma.Decimal(0)).plus(unpaid));}
 const cards=[['Employees',String(employees)],['Active Projects',String(projects)],['Clients',String(clients)],['Posted Journals',String(posted)]];
 const allowed=(module:string)=>tenant.subscriptionPlan==='TRIAL'||moduleAllowedForPlan(tenant.subscriptionPlan,module==='purchaseOrders'?'purchase-orders':module);
 const ledgerVisible=canUseLedger(actor.role)&&allowed('ledger');
 const visible=Object.entries(definitions).filter(([key,d])=>(d.roles as readonly string[]).includes(actor.role)&&allowed(key));
 return <div className="space-y-8"><header><p className="text-xs font-bold uppercase tracking-widest text-brand-600">Executive workspace</p><h1 className="text-3xl font-bold mt-2">{tenant.name}</h1><p className="text-slate-500 mt-2">Company: {tenantId} · Role: {actor.role} · Base currency: {tenant.currency}</p></header>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([title,value])=><div className="panel" key={title}><p className="text-slate-500 text-sm">{title}</p><p className="text-3xl font-bold mt-4">{value}</p></div>)}</div>
 {canUseLedger(actor.role)&&<section className="panel"><h2 className="text-lg font-bold">Outstanding invoice amounts</h2><p className="text-xs text-slate-500">Grouped by original invoice currency. Not a cash-flow or recognized-revenue figure.</p><div className="flex flex-wrap gap-4 mt-3">{[...totals].map(([currency,value])=><p key={currency} className="text-xl font-bold">{currency==='PHP'?php(value):`${currency} ${value.toFixed(2)}`}</p>)}{!totals.size&&<p>No outstanding invoices</p>}</div><div className="mt-3 flex gap-4">{ledgerVisible&&<Link className="text-brand-600" href={`/${params.locale}/ledger`}>General Ledger</Link>}{canUseLedger(actor.role)&&allowed('finance-reports')&&<Link className="text-brand-600" href={`/${params.locale}/finance-reports`}>Financial Reports</Link>}</div></section>}
 <section><h2 className="text-xl font-bold mb-4">Your modules</h2><div className="grid gap-4 md:grid-cols-3">{visible.map(([key,d])=><Link key={key} className="panel hover:shadow-lg transition" href={`/${params.locale}/${key}`}><p className="font-bold">{d.title}</p><p className="text-sm text-brand-600 mt-3">Open module →</p></Link>)}{ledgerVisible&&<Link className="panel hover:shadow-lg transition" href={`/${params.locale}/ledger`}><p className="font-bold">Finance</p><p className="text-sm text-brand-600 mt-3">Open General Ledger →</p></Link>}</div></section></div>;
}
