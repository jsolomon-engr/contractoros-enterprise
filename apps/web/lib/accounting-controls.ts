import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/db';
const D=(x:Prisma.Decimal|number|string|null|undefined)=>new Prisma.Decimal(x??0);
export type ControlIssue={category:string;reference:string;detail:string};
export async function accountingControls(tenantId:string){
 const [tenant,bills,payments,postings]=await Promise.all([
  prisma.tenant.findUniqueOrThrow({where:{id:tenantId},select:{currency:true}}),
  prisma.vendorBill.findMany({where:{tenantId},select:{id:true,reference:true,amount:true,paid:true,status:true,currency:true}}),
  prisma.vendorBillPayment.findMany({where:{bill:{tenantId}},select:{id:true,billId:true,reference:true,amount:true}}),
  prisma.accountingPosting.findMany({where:{tenantId},select:{sourceType:true,sourceId:true,postingEvent:true}})
 ]);
 const issues:ControlIssue[]=[];
 const postingKeys=new Set(postings.map(p=>JSON.stringify([p.sourceType,p.sourceId,p.postingEvent])));
 const has=(type:string,id:string,event:string)=>postingKeys.has(JSON.stringify([type,id,event]));
 const paymentsByBill=new Map<string,Prisma.Decimal>();
 for(const pay of payments){
  paymentsByBill.set(pay.billId,(paymentsByBill.get(pay.billId)??D(0)).plus(pay.amount));
  if(!has('VENDOR_BILL_PAYMENT',pay.id,'PAYMENT'))issues.push({category:'PAYMENT_NOT_POSTED',reference:pay.reference,detail:'Payment has no PAYMENT posting identity'});
 }
 for(const bill of bills){
  // DRAFT bills are intentionally not required to have recognition journals.
  if(bill.status==='APPROVED'&&!has('VENDOR_BILL',bill.id,'RECOGNITION'))issues.push({category:'APPROVED_BILL_NOT_POSTED',reference:bill.reference,detail:'Approved bill has no RECOGNITION posting identity'});
  const sum=paymentsByBill.get(bill.id)??D(0);
  if(!sum.eq(bill.paid))issues.push({category:'PAYMENT_TOTAL_MISMATCH',reference:bill.reference,detail:`Bill paid ${bill.paid.toFixed(2)} vs payment records ${sum.toFixed(2)}`});
  if(sum.gt(bill.amount))issues.push({category:'OVERPAYMENT',reference:bill.reference,detail:`Payments ${sum.toFixed(2)} exceed bill ${bill.amount.toFixed(2)}`});
  if(bill.currency!==tenant.currency)issues.push({category:'CURRENCY_MISMATCH',reference:bill.reference,detail:`Bill ${bill.currency} vs tenant ${tenant.currency}; no FX conversion checked`});
 }
 return {billCount:bills.length,paymentCount:payments.length,postingCount:postings.length,issues};
}
