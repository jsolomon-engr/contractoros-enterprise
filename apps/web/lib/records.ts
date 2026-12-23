import {z} from 'zod';
export const definitions={
 employees:{title:'Employees',roles:['ADMIN','HR'],fields:{employeeNo:'text',name:'text',email:'text',department:'text',position:'text',salary:'number'}},
 clients:{title:'Clients',roles:['ADMIN','SALES'],fields:{name:'text',email:'text',country:'text'}},
 vendors:{title:'Vendors',roles:['ADMIN','ACCOUNTANT','PROJECT_MANAGER'],fields:{name:'text',email:'text',country:'text'}},
 projects:{title:'Projects',roles:['ADMIN','PROJECT_MANAGER'],fields:{code:'text',name:'text',budget:'number',currency:'text'}},
 leads:{title:'Leads',roles:['ADMIN','SALES'],fields:{title:'text',stage:'text',value:'number',currency:'text'}},
 expenses:{title:'Expenses',roles:['ADMIN','ACCOUNTANT'],fields:{description:'text',amount:'number',currency:'text'}},
 inventory:{title:'Inventory',roles:['ADMIN','PROJECT_MANAGER'],fields:{sku:'text',name:'text',quantity:'number',reorderLevel:'number'}},
 quotes:{title:'Quotes',roles:['ADMIN','SALES'],fields:{number:'text',clientName:'text',currency:'text',total:'number'}},
 invoices:{title:'Invoices',roles:['ADMIN','ACCOUNTANT'],fields:{number:'text',clientId:'text',currency:'text',amount:'number'}},
 purchaseOrders:{title:'Purchase Orders',roles:['ADMIN','PROJECT_MANAGER'],fields:{number:'text',vendorId:'text',currency:'text',total:'number'}}
} as const;
export type Module=keyof typeof definitions;
export function isModule(s:string):s is Module{return Object.prototype.hasOwnProperty.call(definitions,s);}
export function recordSchema(module:Module){
 const fields=definitions[module].fields as Record<string,string>;
 const shape:Record<string,z.ZodTypeAny>={};
 for(const [key,type] of Object.entries(fields)){
   if(type==='number') shape[key]=z.coerce.number().finite().nonnegative();
   else if(key==='currency') shape[key]=z.string().trim().regex(/^[A-Z]{3}$/).optional().or(z.literal(''));
   else if(key==='email') shape[key]=z.union([z.literal(''),z.string().email()]);
   else shape[key]=z.string().trim().min(1).max(240);
 }
 return z.object(shape).strict();
}
