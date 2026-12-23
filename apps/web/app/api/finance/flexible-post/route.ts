import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';
export const dynamic='force-dynamic';
const body=z.object({source:z.enum(['BILL','BILL_PAYMENT']),sourceId:z.string().min(1).max(128),debitAccountId:z.string().min(1),creditAccountId:z.string().min(1),confirm:z.literal(true)}).strict();
class Invalid extends Error{}
function fail(message:string):never{throw new Invalid(message)}
export async function POST(request:Request){
 try{
  const actor=await requireActor();if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
  const parsed=body.safeParse(await request.json());if(!parsed.success)return Response.json({error:parsed.error.flatten()},{status:422});
  const v=parsed.data,t=actor.tenantId;
  const result=await prisma.$transaction(async tx=>{
   const tenant=await tx.tenant.findUniqueOrThrow({where:{id:t},select:{currency:true}});
   if(tenant.currency!=='PHP')fail('Only PHP-base tenants supported by this endpoint');
   if(v.debitAccountId===v.creditAccountId)fail('Debit and credit accounts must differ');
   const accounts=await tx.ledgerAccount.findMany({where:{tenantId:t,id:{in:[v.debitAccountId,v.creditAccountId]}},select:{id:true,type:true,code:true}});
   if(accounts.length!==2)fail('Account not found in this company');
   const debit=accounts.find(a=>a.id===v.debitAccountId)!,credit=accounts.find(a=>a.id===v.creditAccountId)!;
   if(v.source==='BILL' && !(debit.type==='EXPENSE'||debit.type==='ASSET'))fail('Bill debit must be expense or asset');
   if(v.source==='BILL' && credit.type!=='LIABILITY')fail('Bill credit must be liability');
   if(v.source==='BILL_PAYMENT' && debit.type!=='LIABILITY')fail('Payment debit must be liability');
   if(v.source==='BILL_PAYMENT' && credit.type!=='ASSET')fail('Payment credit must be cash/bank asset');
   let amount:Prisma.Decimal,description:string;
   if(v.source==='BILL'){
    const bill=await tx.vendorBill.findFirst({where:{id:v.sourceId,tenantId:t,status:'APPROVED',currency:'PHP'}});
    if(!bill)fail('Approved PHP bill not found');amount=bill.amount;description=`Vendor bill ${bill.reference}`;
   }else{
    const payment=await tx.vendorBillPayment.findFirst({where:{id:v.sourceId,bill:{tenantId:t}},include:{bill:true}});
    if(!payment||payment.bill.status!=='APPROVED'||payment.bill.currency!=='PHP')fail('Approved PHP bill payment not found');
    amount=payment.amount;description=`Payment ${payment.reference}`;
    const recognition=await tx.journal.findFirst({where:{tenantId:t,reference:`FLEX-BILL-${payment.billId}`,postedAt:{not:null}}});
    if(!recognition)fail('Recognize bill with this engine before posting payment');
   }
   if(amount.lte(0))fail('Amount must be positive');
   const reference=`FLEX-${v.source}-${v.sourceId}`;
   const existing=await tx.journal.findFirst({where:{tenantId:t,reference},select:{id:true}});
   if(existing)return {journalId:existing.id,alreadyPosted:true,reference};
   const now=new Date();
   const period=await tx.accountingPeriod.findFirst({where:{tenantId:t,startsAt:{lte:now},endsAt:{gt:now}}});
   if(period?.closedAt)fail('Accounting period closed');
   // Deterministic primary key prevents duplicate journals even when reference is not unique in existing schema.
   const journalId=`flex-${v.source.toLowerCase()}-${v.sourceId}`;
   const journal=await tx.journal.create({data:{id:journalId,tenantId:t,reference,description,postedAt:now}});
   await tx.journalLine.createMany({data:[
    {journalId:journal.id,accountId:debit.id,debit:amount,credit:new Prisma.Decimal(0)},
    {journalId:journal.id,accountId:credit.id,debit:new Prisma.Decimal(0),credit:amount}
   ]});
   await tx.auditLog.create({data:{tenantId:t,actorId:actor.id,action:'POST',entity:'Journal',entityId:journal.id,metadata:{source:v.source,sourceId:v.sourceId,debit:debit.code,credit:credit.code}}});
   return {journalId:journal.id,alreadyPosted:false,reference};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:5000,timeout:10000});
  return Response.json(result);
 }catch(e){
  if(e instanceof Invalid)return Response.json({error:e.message},{status:422});
  if(e instanceof Prisma.PrismaClientKnownRequestError && (e.code==='P2002'||e.code==='P2034'))return Response.json({error:'Concurrent or duplicate posting: check ledger before retry'},{status:409});
  return errorResponse(e);
 }
}
