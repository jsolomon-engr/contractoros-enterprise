import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/db';
export class PostingError extends Error{}
function fail(s:string):never{throw new PostingError(s)}
type Source='BILL'|'BILL_PAYMENT';
export type PostingInput={source:Source;sourceId:string;debitAccountId:string;creditAccountId:string;tenantId:string;actorId:string};
export async function postAccountingEvent(v:PostingInput){
 const sourceType=v.source==='BILL'?'VENDOR_BILL':'VENDOR_BILL_PAYMENT';
 const postingEvent=v.source==='BILL'?'RECOGNITION':'PAYMENT';
 const identity={tenantId:v.tenantId,sourceType,sourceId:v.sourceId,postingEvent};
 return prisma.$transaction(async tx=>{
  const prior=await tx.accountingPosting.findUnique({where:{tenantId_sourceType_sourceId_postingEvent:identity}});
  if(prior)return {journalId:prior.journalId,alreadyPosted:true};
  const tenant=await tx.tenant.findUnique({where:{id:v.tenantId},select:{currency:true}});
  if(!tenant||tenant.currency!=='PHP')fail('PHP tenant required');
  if(v.debitAccountId===v.creditAccountId)fail('Accounts must differ');
  const accounts=await tx.ledgerAccount.findMany({where:{tenantId:v.tenantId,id:{in:[v.debitAccountId,v.creditAccountId]}},select:{id:true,type:true,code:true}});
  if(accounts.length!==2)fail('Invalid tenant account');
  const debit=accounts.find(a=>a.id===v.debitAccountId)!;
  const credit=accounts.find(a=>a.id===v.creditAccountId)!;
  if(v.source==='BILL'){
   if(!['EXPENSE','ASSET'].includes(debit.type)||credit.type!=='LIABILITY')fail('Bill account types invalid');
   if(debit.type==='ASSET' && ['1000','1010','1020'].includes(debit.code))fail('Cash cannot be a bill recognition debit');
  }else {
   if(debit.type!=='LIABILITY'||credit.type!=='ASSET')fail('Payment must debit liability and credit asset');
   const mapped=await tx.bankAccount.findFirst({where:{tenantId:v.tenantId,ledgerAccountId:credit.id,currency:'PHP'},select:{id:true}});
   if(!mapped)fail('Payment source must be mapped to a PHP bank/cash account belonging to this tenant');
  }
  let amount:Prisma.Decimal,description:string,billId:string;
  if(v.source==='BILL'){
   const bill=await tx.vendorBill.findFirst({where:{id:v.sourceId,tenantId:v.tenantId,status:'APPROVED',currency:'PHP'}});
   if(!bill)fail('Approved PHP bill required');
   amount=bill.amount;description=`Vendor bill ${bill.reference}`;billId=bill.id;
  }else{
   const payment=await tx.vendorBillPayment.findFirst({where:{id:v.sourceId,bill:{tenantId:v.tenantId}},include:{bill:true}});
   if(!payment||payment.bill.status!=='APPROVED'||payment.bill.currency!=='PHP')fail('Approved PHP payment required');
   amount=payment.amount;description=`Vendor payment ${payment.reference}`;billId=payment.billId;
   const recognition=await tx.accountingPosting.findUnique({where:{tenantId_sourceType_sourceId_postingEvent:{tenantId:v.tenantId,sourceType:'VENDOR_BILL',sourceId:billId,postingEvent:'RECOGNITION'}}});
   if(!recognition)fail('Recognize bill using unified service first');
   const recognitionLines=await tx.journalLine.findMany({where:{journalId:recognition.journalId},select:{accountId:true,credit:true}});
   if(!recognitionLines.some(x=>x.accountId===debit.id&&x.credit.gt(0)))fail('Payment payable account differs from recognized bill');
  }
  if(amount.lte(0))fail('Amount must be positive');
  // Legacy journals may have posted without AccountingPosting. Stop rather than silently repost.
  const legacy=v.source==='BILL'?[`V42-BILL-${billId}`,`FLEX-BILL-${billId}`]:[`V42-PAY-${v.sourceId}`,`FLEX-BILL_PAYMENT-${v.sourceId}`];
  const old=await tx.journal.findFirst({where:{tenantId:v.tenantId,reference:{in:legacy}}});
  if(old)fail('Legacy journal detected: reconcile and link manually before posting');
  const now=new Date();
  const periods=await tx.accountingPeriod.findMany({where:{tenantId:v.tenantId,startsAt:{lte:now},endsAt:{gte:now}}});
  if(periods.length!==1||periods[0].closedAt)fail('Exactly one open accounting period covering today required');
  const reference=`U45-${v.source}-${v.sourceId}`;
  const journal=await tx.journal.create({data:{tenantId:v.tenantId,reference,description,postedAt:now}});
  await tx.journalLine.createMany({data:[
   {journalId:journal.id,accountId:debit.id,debit:amount,credit:new Prisma.Decimal(0)},
   {journalId:journal.id,accountId:credit.id,debit:new Prisma.Decimal(0),credit:amount}
  ]});
  await tx.accountingPosting.create({data:{...identity,journalId:journal.id}});
  await tx.auditLog.create({data:{tenantId:v.tenantId,actorId:v.actorId,action:'POST',entity:'Journal',entityId:journal.id,metadata:{sourceType,sourceId:v.sourceId,postingEvent,debitAccountId:debit.id,creditAccountId:credit.id}}});
  return {journalId:journal.id,alreadyPosted:false,reference};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:5000,timeout:10000});
}
