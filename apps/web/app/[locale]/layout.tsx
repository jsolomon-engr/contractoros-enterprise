import MobileNavigation from "@/components/mobile-navigation";
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/auth';
import {prisma} from '@/lib/db';
import {moduleAllowedForPlan} from '@/lib/subscription-module-access';
import CompanyBrand from "@/components/company-brand";
import SubscriptionPlanBadge from "@/components/subscription-plan-badge";
import {contractorosNavDefinitions} from '@/lib/ledger-navigation';
import Link from 'next/link';import {definitions} from '@/lib/records';export default async function LocaleLayout({children,params:paramsPromise}:{children:React.ReactNode,params:Promise<{locale:string}>}){
const params = await paramsPromise;
const session=await getServerSession(authOptions);
const tenantId=(session as any)?.user?.tenantId as string|undefined;
const tenant=tenantId?await prisma.tenant.findUnique({where:{id:tenantId},select:{subscriptionPlan:true,trial:{select:{status:true,expiresAt:true}}}}):null;
const plan=tenant?.subscriptionPlan||null;
const trialAllowed=plan==='TRIAL'&&(!tenant?.trial||(tenant.trial.status==='ACTIVE'&&tenant.trial.expiresAt>new Date()));
const navItems=await contractorosNavDefinitions();
const visibleNav=Object.entries(navItems).filter(([key])=>!!tenant&&(trialAllowed||moduleAllowedForPlan(plan||'',key==='purchaseOrders'?'purchase-orders':key)));

return <div className="min-h-screen flex"><aside className="w-64 shrink-0 bg-navy-900 text-white p-6 hidden md:block md:sticky md:top-0 md:h-screen md:overflow-y-auto md:self-start"><div className="text-xl font-extrabold mb-10">◈ <CompanyBrand /></div><div className="text-xs text-slate-400 uppercase tracking-widest mb-3">Workspace {plan&&<span className="ml-2"><SubscriptionPlanBadge plan={plan} compact /></span>}</div><Link className="nav" href={`/${params.locale}/dashboard`}>Overview</Link>{visibleNav.map(([key,v])=><Link className="nav" key={key} href={`/${params.locale}/${key}`}>{v.title}</Link>)}<Link className="nav" href="/login">Account</Link></aside><div className="flex-1 min-w-0">
<div className="cos-mobile-topbar">
<MobileNavigation
  brand="ContractorOS"
  plan={plan}
  items={[
    {href:`/${params.locale}/dashboard`,title:"Overview"},
    ...visibleNav.map(([key,v])=>({
      href:`/${params.locale}/${key}`,
      title:v.title
    })),
    {href:"/login",title:"Account"}
  ]}
/>
<div className="cos-mobile-topbar-brand">
  <CompanyBrand />
  {plan && <SubscriptionPlanBadge plan={plan} compact />}
</div>
</div>
<header className="bg-white border-b border-slate-200 p-5 flex justify-between"><span className="font-semibold"><CompanyBrand /> / Workspace</span><span className="text-slate-500 text-sm">
  ContractorOS · {plan ? <><SubscriptionPlanBadge plan={plan} compact /> <span className="ml-1">Plan</span></> : 'Workspace'}
</span></header><main className="p-6 md:p-10 max-w-7xl mx-auto">{children}</main></div></div>}
