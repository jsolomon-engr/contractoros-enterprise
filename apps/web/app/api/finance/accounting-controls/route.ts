import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {accountingControls} from '@/lib/accounting-controls';
export const dynamic='force-dynamic';
const cell=(v:string)=>{const safe=/^[=+@\t\r-]/.test(v)?"'"+v:v;return '"'+safe.replace(/"/g,'""')+'"';};
export async function GET(){
 let actor;try{actor=await requireActor()}catch{return Response.json({error:'Unauthenticated'},{status:401})}
 if(!canUseLedger(actor.role))return Response.json({error:'Forbidden'},{status:403});
 const r=await accountingControls(actor.tenantId);
 const lines=[['Category','Reference','Detail'],...r.issues.map(x=>[x.category,x.reference,x.detail])];
 return new Response('\uFEFF'+lines.map(line=>line.map(cell).join(',')).join('\r\n')+'\r\n',{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="contractoros-accounting-controls.csv"','Cache-Control':'no-store'}});
}
