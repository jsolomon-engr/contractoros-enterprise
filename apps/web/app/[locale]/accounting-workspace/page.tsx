import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import {prisma} from '@/lib/db';
import {requireActor} from '@/lib/guard';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import Review from './review';
export const dynamic='force-dynamic';
export default async function AccountingWorkspace({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;try{actor=await requireActor()
 await requireSubscriptionModule(actor.tenantId,'accounting-workspace');}catch (error) { redirectForAuthError(error); }
 if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return <p>Access denied</p>;
 const tenantId=actor.tenantId;
 const [accounts,bills,journals]=await Promise.all([
  prisma.ledgerAccount.findMany({where:{tenantId},select:{id:true,code:true,name:true,type:true},orderBy:{code:'asc'}}),
  prisma.vendorBill.findMany({where:{tenantId,status:'APPROVED',currency:'PHP'},include:{payments:true},take:100}),
  prisma.journal.findMany({where:{tenantId,postedAt:{not:null}},select:{reference:true},take:500})
 ]);
 const canPost=process.env.V49_TEST_POSTING==='enabled' && new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').pathname==='/contractoros_v45_test';
 const rows=bills.map(b=>({id:b.id,reference:b.reference,amount:b.amount.toString(),paid:b.paid.toString(),payments:b.payments.map(p=>({id:p.id,reference:p.reference,amount:p.amount.toString()}))}));
 return <main className="mx-auto max-w-6xl p-6 space-y-5"><Link href={`/${params.locale}/ledger`} className="text-blue-600">← General Ledger</Link><h1 className="text-3xl font-bold">Accounting workspace · Review</h1><p className="text-amber-700">Development accounting preview. Posting remains disabled pending browser authorization, payment-source validation, and reversal controls.</p><Review accounts={accounts} bills={rows} references={journals.map(j=>j.reference)} canPost={canPost}/></main>
}
