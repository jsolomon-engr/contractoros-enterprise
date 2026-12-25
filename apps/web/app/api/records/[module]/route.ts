import {NextRequest} from 'next/server';
import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {definitions,isModule,recordSchema,Module} from '@/lib/records';
export const dynamic='force-dynamic';

const models:Record<Module,string> = {
  employees:'employee', clients:'client', vendors:'vendor', projects:'project',
  leads:'lead', expenses:'expense', inventory:'inventoryItem', quotes:'quote',
  invoices:'invoice', purchaseOrders:'purchaseOrder'
};
const currencyModules = new Set<Module>(['projects','leads','expenses','quotes','invoices','purchaseOrders']);
const numeric = (value:unknown) => new Prisma.Decimal(String(value));

async function actorFor(module:Module){
  const actor=await requireActor();
  if (!(definitions[module].roles as readonly string[]).includes(actor.role)) return null;
  await requireSubscriptionModule(actor.tenantId,module);
  return actor;
}
export async function GET(request:NextRequest,{params:paramsPromise}:{params:Promise<{module:string}>}){
const params = await paramsPromise;

  try {
    if(!isModule(params.module)) return Response.json({error:'Not found'},{status:404});
    const actor=await actorFor(params.module);
    if(!actor) return Response.json({error:'Forbidden'},{status:403});
    const raw=Number(request.nextUrl.searchParams.get('page') ?? '1');
    const page=Number.isSafeInteger(raw) && raw>0?Math.min(raw,10000):1;
    const model=(prisma as any)[models[params.module as Module]];
    const rows=await model.findMany({where:{tenantId:actor.tenantId},orderBy:{id:'desc'},skip:(page-1)*20,take:20});
    return Response.json({rows,page});
  } catch(e){return errorResponse(e);}
}
export async function POST(request:NextRequest,{params:paramsPromise}:{params:Promise<{module:string}>}){
const params = await paramsPromise;

  try {
    if(!isModule(params.module)) return Response.json({error:'Not found'},{status:404});
    const actor=await actorFor(params.module);
    if(!actor) return Response.json({error:'Forbidden'},{status:403});
    const parsed=recordSchema(params.module).safeParse(await request.json());
    if(!parsed.success) return Response.json({error:parsed.error.flatten()},{status:422});
    const data={...parsed.data} as Record<string,any>;
    if(currencyModules.has(params.module)){
      const tenant=await prisma.tenant.findUniqueOrThrow({where:{id:actor.tenantId},select:{currency:true}});
      if(!data.currency) data.currency=tenant.currency;
      if(data.currency!==tenant.currency) return Response.json({error:'This basic editor supports the company base currency only. Use a dedicated FX workflow for foreign currency.'},{status:422});
    }
    if(params.module==='invoices'){
      const client=await prisma.client.findFirst({where:{id:data.clientId,tenantId:actor.tenantId},select:{id:true}});
      if(!client) return Response.json({error:'Client does not belong to this company.'},{status:422});
      if(numeric(data.amount).lte(0)) return Response.json({error:'Invoice amount must be positive.'},{status:422});
    }
    if(params.module==='purchaseOrders'){
      const vendor=await prisma.vendor.findFirst({where:{id:data.vendorId,tenantId:actor.tenantId},select:{id:true}});
      if(!vendor) return Response.json({error:'Vendor does not belong to this company.'},{status:422});
    }
    if(params.module==='employees'){
      if(numeric(data.salary).lt(0)) return Response.json({error:'Salary cannot be negative.'},{status:422});
    }
    const row=await prisma.$transaction(async tx=>{
      const created=await (tx as any)[models[params.module as Module]].create({data:{...data,tenantId:actor.tenantId}});
      await tx.auditLog.create({data:{tenantId:actor.tenantId,actorId:actor.id,action:'CREATE',entity:params.module,entityId:created.id}});
      return created;
    });
    return Response.json(row,{status:201});
  }catch(e){
    if(e instanceof Prisma.PrismaClientKnownRequestError && e.code==='P2002')return Response.json({error:'A record with that unique identifier already exists.'},{status:409});
    return errorResponse(e);
  }
}
