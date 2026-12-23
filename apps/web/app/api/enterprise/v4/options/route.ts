import {requireActor} from '@/lib/guard';
import {prisma} from '@/lib/db';
export const dynamic='force-dynamic';
export async function GET(){
 let actor;try{actor=await requireActor()}catch{return Response.json({error:'Unauthorized'},{status:401})}
 const t=actor.tenantId;const role=actor.role;
 if(!['ADMIN','ACCOUNTANT','PROJECT_MANAGER'].includes(role))return Response.json({error:'Forbidden'},{status:403});
 const [invoices,vendors,bills,projects,items,requests,approvals,periods]=await Promise.all([
 prisma.invoice.findMany({where:{tenantId:t,status:'APPROVED'},select:{id:true,number:true,currency:true,amount:true,paid:true},take:100}),
 prisma.vendor.findMany({where:{tenantId:t},select:{id:true,name:true},take:100}),
 prisma.vendorBill.findMany({where:{tenantId:t},select:{id:true,reference:true,status:true,currency:true,amount:true,paid:true},take:100}),
 prisma.project.findMany({where:{tenantId:t},select:{id:true,name:true,code:true},take:100}),
 prisma.inventoryItem.findMany({where:{tenantId:t},select:{id:true,name:true,sku:true,quantity:true},take:100}),
 prisma.purchaseRequest.findMany({where:{tenantId:t},select:{id:true,reference:true,status:true},take:100}),
 prisma.approvalRequest.findMany({where:{tenantId:t,status:'PENDING'},select:{id:true,entityType:true,entityId:true},take:100}),
 prisma.accountingPeriod.findMany({where:{tenantId:t},select:{id:true,code:true,startsAt:true,endsAt:true,closedAt:true},take:100})
 ]);
 return Response.json({role,invoices,vendors,bills,projects,items,requests,approvals,periods},{headers:{'Cache-Control':'no-store'}});
}
