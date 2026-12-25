import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {NextRequest} from 'next/server';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';
export const dynamic='force-dynamic';
const money=z.coerce.number().positive().finite().max(1000000000000);
const quantity=z.coerce.number().positive().finite().max(100000000);
const ref=z.string().trim().min(1).max(64);
const id=z.string().trim().min(1).max(128);
const text=z.string().trim().min(1).max(240);
const input=z.discriminatedUnion('operation',[
 z.object({operation:z.literal('invoice-payment'),invoiceId:id,reference:ref,amount:money}),
 z.object({operation:z.literal('vendor-bill'),vendorId:id,reference:ref,amount:money,dueAt:z.string().datetime().optional()}),
 z.object({operation:z.literal('bill-payment'),billId:id,reference:ref,amount:money}),
 z.object({operation:z.literal('project-cost'),projectId:id,reference:ref,category:text,description:text,amount:money}),
 z.object({operation:z.literal('stock-movement'),itemId:id,reference:ref,movementType:z.enum(['RECEIVE','ISSUE']),quantity:quantity}),
 z.object({operation:z.literal('purchase-request'),reference:ref,description:text}),
 z.object({operation:z.literal('approval'),entityType:z.enum(['PURCHASE_REQUEST','VENDOR_BILL']),entityId:id}),
 z.object({operation:z.literal('approval-decision'),approvalId:id,decision:z.enum(['APPROVED','REJECTED'])}),
 z.object({operation:z.literal('accounting-period'),code:ref,startsAt:z.string().datetime(),endsAt:z.string().datetime()}),
]);
const allowed:Record<string,string[]>={
 'invoice-payment':['ADMIN','ACCOUNTANT'], 'vendor-bill':['ADMIN','ACCOUNTANT'],
 'bill-payment':['ADMIN','ACCOUNTANT'], 'project-cost':['ADMIN','ACCOUNTANT','PROJECT_MANAGER'],
 'stock-movement':['ADMIN','PROJECT_MANAGER'], 'purchase-request':['ADMIN','PROJECT_MANAGER'],
 'approval':['ADMIN','ACCOUNTANT','PROJECT_MANAGER'], 'approval-decision':['ADMIN'],
 'accounting-period':['ADMIN','ACCOUNTANT']
};
class ValidationError extends Error {}
function invalid(s:string):never{throw new ValidationError(s)}
const D=(v:number)=>new Prisma.Decimal(v.toFixed(2));
export async function POST(request:NextRequest){
 try {
  const actor=await requireActor();
  const raw=await request.json();const parsed=input.safeParse(raw);
  if(!parsed.success)return Response.json({error:parsed.error.flatten()},{status:422});
  const v=parsed.data;
  if(!allowed[v.operation].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
  const moduleForOperation:Record<string,string>={'invoice-payment':'invoices','vendor-bill':'accounting-workspace','bill-payment':'accounting-workspace','project-cost':'projects','stock-movement':'inventory','purchase-request':'purchase-orders','approval':'accounting-workspace','approval-decision':'accounting-workspace','accounting-period':'accounting-workspace'};
  await requireSubscriptionModule(actor.tenantId,moduleForOperation[v.operation]);
  const tenantId=actor.tenantId;
  const created=await prisma.$transaction(async tx=>{
   let result:{id:string};
   if(v.operation==='invoice-payment'){
    const invoice=await tx.invoice.findFirst({where:{id:v.invoiceId,tenantId}});
    if(!invoice)invalid('Invoice not found');
    if(invoice.status==='DRAFT'||invoice.status==='REJECTED')invalid('Invoice must be approved before receiving payments');
    const amount=D(v.amount);
    if(invoice.paid.plus(amount).gt(invoice.amount))invalid('Payment exceeds outstanding balance');
    // Unique reference prevents duplicate submission; atomic guarded update prevents overpayment races.
    const payment=await tx.invoicePayment.create({data:{tenantId,invoiceId:invoice.id,reference:v.reference,amount,currency:invoice.currency,receivedAt:new Date()}});
    const updated=await tx.invoice.updateMany({where:{id:invoice.id,tenantId,paid:{lte:invoice.amount.minus(amount)}},data:{paid:{increment:amount}}});
    if(updated.count!==1)invalid('Invoice balance changed; retry');result=payment;
   } else if(v.operation==='vendor-bill'){
    const vendor=await tx.vendor.findFirst({where:{id:v.vendorId,tenantId}});
    if(!vendor)invalid('Vendor not found');
    const tenant=await tx.tenant.findUniqueOrThrow({where:{id:tenantId},select:{currency:true}});
    result=await tx.vendorBill.create({data:{tenantId,vendorId:vendor.id,reference:v.reference,amount:D(v.amount),currency:tenant.currency,dueAt:v.dueAt?new Date(v.dueAt):null}});
   } else if(v.operation==='bill-payment'){
    const bill=await tx.vendorBill.findFirst({where:{id:v.billId,tenantId}});
    if(!bill)invalid('Bill not found');
    if(bill.status!=='APPROVED')invalid('Bill must be approved before payment');
    const amount=D(v.amount);if(bill.paid.plus(amount).gt(bill.amount))invalid('Payment exceeds bill balance');
    const payment=await tx.vendorBillPayment.create({data:{billId:bill.id,reference:v.reference,amount,paidAt:new Date()}});
    const updated=await tx.vendorBill.updateMany({where:{id:bill.id,tenantId,paid:{lte:bill.amount.minus(amount)}},data:{paid:{increment:amount}}});
    if(updated.count!==1)invalid('Bill balance changed; retry');result=payment;
   } else if(v.operation==='project-cost'){
    const project=await tx.project.findFirst({where:{id:v.projectId,tenantId}});
    if(!project)invalid('Project not found');
    result=await tx.projectCost.create({data:{tenantId,projectId:project.id,reference:v.reference,category:v.category,description:v.description,amount:D(v.amount),currency:project.currency,incurredAt:new Date()}});
   } else if(v.operation==='stock-movement'){
    const item=await tx.inventoryItem.findFirst({where:{id:v.itemId,tenantId}});
    if(!item)invalid('Inventory item not found');
    const q=new Prisma.Decimal(v.quantity.toFixed(3));const signed=v.movementType==='RECEIVE'?q:q.negated();
    const movement=await tx.inventoryMovement.create({data:{tenantId,itemId:item.id,reference:v.reference,movementType:v.movementType,quantity:signed}});
    const updated=await tx.inventoryItem.updateMany({where:{id:item.id,tenantId,quantity:{gte:signed.lt(0)?q:new Prisma.Decimal(0)}},data:{quantity:{increment:signed}}});
    if(updated.count!==1)invalid('Insufficient inventory');result=movement;
   } else if(v.operation==='purchase-request'){
    result=await tx.purchaseRequest.create({data:{tenantId,reference:v.reference,description:v.description}});
   } else if(v.operation==='approval'){
    if(v.entityType==='PURCHASE_REQUEST'){
     if(!await tx.purchaseRequest.findFirst({where:{id:v.entityId,tenantId}}))invalid('Purchase request not found');
    } else if(!await tx.vendorBill.findFirst({where:{id:v.entityId,tenantId}}))invalid('Vendor bill not found');
    result=await tx.approvalRequest.create({data:{tenantId,actorId:actor.id,entityType:v.entityType,entityId:v.entityId}});
   } else if(v.operation==='approval-decision'){
    const approval=await tx.approvalRequest.findFirst({where:{id:v.approvalId,tenantId,status:'PENDING'}});
    if(!approval)invalid('Pending approval not found');
    result=await tx.approvalRequest.update({where:{id:approval.id},data:{status:v.decision,decidedAt:new Date()}});
    if(approval.entityType==='VENDOR_BILL')await tx.vendorBill.updateMany({where:{id:approval.entityId,tenantId,status:{in:['DRAFT','PENDING']}},data:{status:v.decision}});
    if(approval.entityType==='PURCHASE_REQUEST')await tx.purchaseRequest.updateMany({where:{id:approval.entityId,tenantId,status:{in:['DRAFT','PENDING']}},data:{status:v.decision}});
   } else {
    const startsAt=new Date(v.startsAt),endsAt=new Date(v.endsAt);
    if(startsAt>=endsAt)invalid('Period end must follow start');
    result=await tx.accountingPeriod.create({data:{tenantId,code:v.code,startsAt,endsAt}});
   }
   await tx.auditLog.create({data:{tenantId,actorId:actor.id,action:v.operation.toUpperCase(),entity:'EnterpriseV4',entityId:result.id}});
   return result;
  });
  return Response.json({id:created.id,operation:v.operation},{status:201});
 }catch(e){
  if(e instanceof ValidationError)return Response.json({error:e.message},{status:422});
  if(e instanceof Prisma.PrismaClientKnownRequestError && e.code==='P2002')return Response.json({error:'Duplicate reference'},{status:409});
  return errorResponse(e);
 }
}
