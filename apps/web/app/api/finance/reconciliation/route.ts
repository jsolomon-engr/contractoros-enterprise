import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';
export const dynamic='force-dynamic';
export async function GET(){try{
 const actor=await requireActor();
 await requireSubscriptionModule(actor.tenantId,'finance-reconciliation');
 if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
 const tenantId=actor.tenantId;
 const [bills,postings,journals]=await Promise.all([
  prisma.vendorBill.findMany({where:{tenantId},select:{id:true,reference:true,status:true,currency:true,amount:true,paid:true,payments:{select:{id:true,reference:true,amount:true}}},take:100}),
  prisma.accountingPosting.findMany({where:{tenantId},select:{sourceType:true,sourceId:true,postingEvent:true,journalId:true},take:1000}),
  prisma.journal.findMany({where:{tenantId,reference:{startsWith:'V42-'}},select:{id:true,reference:true,postedAt:true},take:1000})
 ]);
 const flexible=await prisma.journal.findMany({where:{tenantId,reference:{startsWith:'FLEX-'}},select:{id:true,reference:true,postedAt:true},take:1000});
 const byIdentity=new Map(postings.map(p=>[`${p.sourceType}:${p.sourceId}:${p.postingEvent}`,p]));
 const legacy=[...journals,...flexible];
 const result=bills.map(b=>{
  const recognition=byIdentity.get(`VENDOR_BILL:${b.id}:RECOGNITION`);
  const legacyBill=legacy.filter(j=>[`V42-BILL-${b.id}`,`FLEX-BILL-${b.id}`].includes(j.reference));
  return {billId:b.id,reference:b.reference,status:b.status,currency:b.currency,amount:b.amount.toString(),paid:b.paid.toString(),recognitionJournalId:recognition?.journalId??null,legacyRecognition:legacyBill,
   payments:b.payments.map(p=>({paymentId:p.id,reference:p.reference,amount:p.amount.toString(),journalId:byIdentity.get(`VENDOR_BILL_PAYMENT:${p.id}:PAYMENT`)?.journalId??null,
    legacy:legacy.filter(j=>[`V42-PAY-${p.id}`,`FLEX-BILL_PAYMENT-${p.id}`].includes(j.reference))}))};
 });
 return Response.json({mode:'READ_ONLY',tenantId,bills:result,unmatchedLegacy:legacy.filter(j=>!result.some(b=>b.legacyRecognition.some(x=>x.id===j.id)||b.payments.some(p=>p.legacy.some(x=>x.id===j.id)))),warning:'Reference matching is not proof of correct accounting. Verify journal lines and source amounts before linking legacy records.'});
}catch(e){return errorResponse(e)}}
