import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireActor} from '@/lib/guard';
import EnterpriseV4Workbench from '@/components/enterprise-v4-workbench';
export const dynamic='force-dynamic';
export default async function EnterpriseV4({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;try{actor=await requireActor()}catch (error) { redirectForAuthError(error); }
 if(!['ADMIN','ACCOUNTANT','PROJECT_MANAGER'].includes(actor.role))return <section className="panel">Access denied</section>;
 return <div className="space-y-6"><header><Link href={`/${params.locale}/dashboard`} className="text-brand-600">← Dashboard</Link><h1 className="text-3xl font-bold mt-3">Enterprise v4 Operations</h1><p className="text-slate-500">Company-scoped workflow forms · {actor.role}</p></header><EnterpriseV4Workbench/><p className="text-sm text-amber-700">Development environment only. Do not use for statutory accounting or payroll until full controls and tests are complete.</p></div>;
}
