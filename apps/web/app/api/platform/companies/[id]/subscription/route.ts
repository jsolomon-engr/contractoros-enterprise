import {NextRequest,NextResponse} from 'next/server';
import {prisma} from '@/lib/db';
import {ownerAuthorized,sameOrigin} from '@/lib/platform-owner';
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!(await ownerAuthorized())||!(await sameOrigin()))return NextResponse.json({error:'Forbidden'},{status:403});
 const {id}=await params;
 let input:unknown;try{input=await req.json()}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
 if(!input||typeof input!=='object')return NextResponse.json({error:'Invalid input'},{status:400});
 const {operation,days,plan,confirmation}=input as Record<string,unknown>;
 if(confirmation!==id)return NextResponse.json({error:'Confirm company ID'},{status:400});
 if(operation==='extend'&&(!Number.isInteger(days)||Number(days)<1||Number(days)>90))return NextResponse.json({error:'Days must be 1-90'},{status:400});
 if(operation==='approve'&&!['BASIC','PRO','ENTERPRISE'].includes(String(plan)))return NextResponse.json({error:'Invalid plan'},{status:400});
 if(operation!=='extend'&&operation!=='approve'&&operation!=='approveDirect')return NextResponse.json({error:'Invalid operation'},{status:400});
 try{
  const result=await prisma.$transaction(async tx=>{
   const tenant=await tx.tenant.findUnique({where:{id},include:{trial:true}});
   if(!tenant)throw Error('Company not found');
   if(operation==='approveDirect'){
    if(tenant.trial || !['BASIC','PRO','ENTERPRISE'].includes(tenant.subscriptionPlan))throw Error('Not a direct paid company');
    const created=await tx.auditLog.findFirst({where:{tenantId:id,action:'PLATFORM_COMPANY_CREATED',entity:'Tenant',entityId:id},orderBy:{id:'desc'}});
    if(!created || (created.metadata as any)?.accountType!==tenant.subscriptionPlan)throw Error('Direct paid provisioning audit not found');
    const prior=await tx.auditLog.findFirst({where:{tenantId:id,action:'PLATFORM_SUBSCRIPTION_APPROVED_'+tenant.subscriptionPlan,entity:'Tenant',entityId:id}});
    if(prior)throw Error('Subscription already approved');
    await tx.auditLog.create({data:{tenantId:id,actorId:'PLATFORM_OWNER',action:'PLATFORM_SUBSCRIPTION_APPROVED_'+tenant.subscriptionPlan,entity:'Tenant',entityId:id,metadata:{plan:tenant.subscriptionPlan,mode:'DIRECT_PAID',paymentVerified:false}}});
    return {operation,plan:tenant.subscriptionPlan};
   }
   if(!tenant.trial)throw Error('Company trial not found');
   if(operation==='extend'){
    if(tenant.subscriptionPlan!=='TRIAL'||tenant.trial.status==='CONVERTED')throw Error('Trial cannot be extended');
    const expiry=new Date(Math.max(Date.now(),tenant.trial.expiresAt.getTime())+Number(days)*86400000);
    await tx.trial.update({where:{tenantId:id},data:{status:'ACTIVE',expiresAt:expiry}});
    await tx.auditLog.create({data:{tenantId:id,actorId:'PLATFORM_OWNER',action:'PLATFORM_TRIAL_EXTENDED',entity:'Trial',entityId:tenant.trial.id,metadata:{days:Number(days),previousExpiry:tenant.trial.expiresAt.toISOString(),newExpiry:expiry.toISOString(),mode:'PLATFORM_PORTAL'}}});
    return {operation,expiresAt:expiry.toISOString()};
   }
   if(tenant.subscriptionPlan!=='TRIAL'||tenant.trial.status==='CONVERTED')throw Error('Company already converted or plan label changed');
   await tx.trial.update({where:{tenantId:id},data:{status:'CONVERTED'}});
   await tx.tenant.update({where:{id},data:{subscriptionPlan:String(plan)}});
   await tx.auditLog.create({data:{tenantId:id,actorId:'PLATFORM_OWNER',action:'PLATFORM_SUBSCRIPTION_APPROVED_'+String(plan),entity:'Tenant',entityId:id,metadata:{plan:String(plan),mode:'PLATFORM_PORTAL',paymentVerified:false}}});
   return {operation,plan};
  });
  return NextResponse.json(result);
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Operation failed'},{status:409})}
}
