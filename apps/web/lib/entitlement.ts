import {prisma} from './db';
// A paid plan label is NOT proof of approval. A platform approval audit event is required.
export async function tenantEntitled(tenantId:string):Promise<boolean>{
 const [tenant,trial]=await Promise.all([
  prisma.tenant.findUnique({where:{id:tenantId},select:{accountStatus:true,subscriptionPlan:true}}),
  prisma.trial.findUnique({where:{tenantId}})
 ]);
 if(!tenant || tenant.accountStatus!=='ACTIVE')return false;
 if(trial?.status==='ACTIVE' && trial.expiresAt>new Date() && tenant.subscriptionPlan==='TRIAL')return true;
 const term=await prisma.subscriptionTerm.findUnique({where:{tenantId}});
 if(term){
  if(term.status!=='ACTIVE'||term.startsAt>new Date()||term.expiresAt<=new Date())return false;
  if(term.plan!==tenant.subscriptionPlan)return false;
 }
 if(trial?.status==='CONVERTED' && ['BASIC','PRO','ENTERPRISE'].includes(tenant.subscriptionPlan)){
  const approved=await prisma.auditLog.findFirst({where:{tenantId,action:'PLATFORM_SUBSCRIPTION_APPROVED_'+tenant.subscriptionPlan,entity:'Tenant',entityId:tenantId},orderBy:{id:'desc'},select:{id:true}});
  return !!approved;
 }
 // Direct paid onboarding requires both a provisioning audit and explicit owner approval.
 if(!trial && ['BASIC','PRO','ENTERPRISE'].includes(tenant.subscriptionPlan)){
  const [created,approved]=await Promise.all([
   prisma.auditLog.findFirst({where:{tenantId,action:'PLATFORM_COMPANY_CREATED',entity:'Tenant',entityId:tenantId},orderBy:{id:'desc'},select:{metadata:true}}),
   prisma.auditLog.findFirst({where:{tenantId,action:'PLATFORM_SUBSCRIPTION_APPROVED_'+tenant.subscriptionPlan,entity:'Tenant',entityId:tenantId},select:{id:true}})
  ]);
  return ['BASIC','PRO','ENTERPRISE'].includes(String((created?.metadata as any)?.accountType||'')) && !!approved && !!term;
 }
 // Preserve historical no-trial tenants; do not silently lock out V45.
 if(!trial && tenant.subscriptionPlan==='TRIAL')return true;
 return false;
}
