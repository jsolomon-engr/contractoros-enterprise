import {prisma} from './db';
import {tenantEntitled} from './entitlement';
// v5.26 proposed plan matrix. Authorization must also check user role and tenant.
export const MODULE_PLANS = {
 employees:['BASIC','PRO','ENTERPRISE'],clients:['BASIC','PRO','ENTERPRISE'],vendors:['BASIC','PRO','ENTERPRISE'],
 projects:['BASIC','PRO','ENTERPRISE'],leads:['BASIC','PRO','ENTERPRISE'],quotes:['BASIC','PRO','ENTERPRISE'],
 invoices:['BASIC','PRO','ENTERPRISE'],expenses:['BASIC','PRO','ENTERPRISE'],
 inventory:['PRO','ENTERPRISE'],'purchase-orders':['PRO','ENTERPRISE'],
 ledger:['PRO','ENTERPRISE'],'finance-reports':['PRO','ENTERPRISE'],'period-reports':['PRO','ENTERPRISE'],
 'accounting-workspace':['ENTERPRISE'],'financial-control-center':['ENTERPRISE'],
 'accounting-controls':['ENTERPRISE'],'finance-reconciliation':['ENTERPRISE'],
 'document-reconciliation':['ENTERPRISE'],'flexible-posting':['ENTERPRISE'],
 'finance-posting-preview':['ENTERPRISE']
} as const;
export type SubscriptionModule=keyof typeof MODULE_PLANS;
export function moduleAllowedForPlan(plan:string,module:string):boolean{
 if(!Object.prototype.hasOwnProperty.call(MODULE_PLANS,module))return false;
 return (MODULE_PLANS as Record<string,readonly string[]>)[module].includes(plan);
}
export async function requireSubscriptionModule(tenantId:string,module:string):Promise<void>{
 if(!(await tenantEntitled(tenantId)))throw new Error('SUBSCRIPTION_INACTIVE');
 const tenant=await prisma.tenant.findUnique({where:{id:tenantId},select:{subscriptionPlan:true,trial:true}});
 if(!tenant)throw new Error('SUBSCRIPTION_INACTIVE');
 // Active trial tenants retain full evaluation access. Legacy no-trial tenants are
 // deliberately not silently downgraded while migration policy is unresolved.
 if(tenant.subscriptionPlan==='TRIAL')return;
 if(!moduleAllowedForPlan(tenant.subscriptionPlan,module==='purchaseOrders'?'purchase-orders':module))throw new Error('PLAN_UPGRADE_REQUIRED');
}
