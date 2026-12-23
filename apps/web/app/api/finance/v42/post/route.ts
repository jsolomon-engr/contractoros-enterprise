import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';
export const dynamic='force-dynamic';
const input=z.discriminatedUnion('operation',[
 z.object({operation:z.literal('post-bill'),billId:z.string().min(1),expenseCode:z.string().regex(/^[0-9]{4}$/)}),
 z.object({operation:z.literal('post-bill-payment'),paymentId:z.string().min(1)})
]);
class PostingError extends Error{}
function fail(s:string):never{throw new PostingError(s)}
const accounts={bank:'1010',payable:'2000'} as const;
// Expense account must be selected explicitly and validated for this bill.
export async function POST(request:Request){
 try{
  const actor=await requireActor();
  if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
  const parsed=input.safeParse(await request.json());
  if(!parsed.success)return Response.json({error:parsed.error.flatten()},{status:422});
  const v=parsed.data,t=actor.tenantId;
  const response=await prisma.$transaction(async tx=>{
   const tenant=await tx.tenant.findUniqueOrThrow({where:{id:t},select:{currency:true}});
   if(tenant.currency!=='PHP')fail('Only PHP-base tenants supported');
   let reference:string,amount:Prisma.Decimal,debitCode:string,creditCode:string,description:string;
   if(v.operation==='post-bill'){
    const bill=await tx.vendorBill.findFirst({where:{id:v.billId,tenantId:t}});
    if(!bill||bill.status!=='APPROVED'||bill.currency!=='PHP')fail('Approved PHP vendor bill required');
    reference=`V42-BILL-${bill.id}`;amount=bill.amount;
    debitCode=v.expenseCode;creditCode=accounts.payable;description=`Vendor bill ${bill.reference}`;
   }else{
    const payment=await tx.vendorBillPayment.findFirst({where:{id:v.paymentId,bill:{tenantId:t}},include:{bill:true}});
    if(!payment||payment.bill.status!=='APPROVED'||payment.bill.currency!=='PHP')fail('Approved PHP vendor bill payment required');
    // Bill must have a posted recognition journal first.
    const billRef=`V42-BILL-${payment.billId}`;
    if(!await tx.journal.findFirst({where:{tenantId:t,reference:billRef,postedAt:{not:null}}}))fail('Post bill recognition first');
    reference=`V42-PAY-${payment.id}`;amount=payment.amount;
    debitCode=accounts.payable;creditCode=accounts.bank;description=`Vendor bill payment ${payment.reference}`;
   }
   if(amount.lte(0))fail('Amount must be positive');
   const existing=await tx.journal.findFirst({where:{tenantId:t,reference},select:{id:true}});
   if(existing)return {id:existing.id,alreadyPosted:true,reference};
   const now=new Date();
   const closed=await tx.accountingPeriod.findFirst({where:{tenantId:t,closedAt:{not:null},startsAt:{lte:now},endsAt:{gte:now}}});
   if(closed)fail('Current accounting period is closed');
   const codes=[debitCode,creditCode];
   const rows=await tx.ledgerAccount.findMany({where:{tenantId:t,code:{in:codes}},select:{id:true,code:true}});
   if(rows.length!==2)fail('Required accounts missing');
   if(v.operation==='post-bill'){const exp=await tx.ledgerAccount.findFirst({where:{tenantId:t,code:debitCode,type:'EXPENSE'}});if(!exp)fail('Selected debit account must be an expense account');}
   const byCode=new Map(rows.map(x=>[x.code,x.id]));
   const journal=await tx.journal.create({data:{tenantId:t,reference,description,postedAt:now}});
   await tx.journalLine.createMany({data:[
    {journalId:journal.id,accountId:byCode.get(debitCode)!,debit:amount,credit:new Prisma.Decimal(0)},
    {journalId:journal.id,accountId:byCode.get(creditCode)!,debit:new Prisma.Decimal(0),credit:amount}
   ]});
   await tx.auditLog.create({data:{tenantId:t,actorId:actor.id,action:'POST',entity:'Journal',entityId:journal.id,metadata:{source:v.operation,reference}}});
   return {id:journal.id,alreadyPosted:false,reference};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:5000,timeout:10000});
  return Response.json(response);
 }catch(e){
  if(e instanceof PostingError)return Response.json({error:e.message},{status:422});
  if(e instanceof Prisma.PrismaClientKnownRequestError && (e.code==='P2002'||e.code==='P2034'))return Response.json({error:'Concurrent or duplicate posting; verify existing journal before retrying'},{status:409});
  return errorResponse(e);
 }
}
