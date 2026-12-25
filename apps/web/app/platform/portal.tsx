"use client";
import {useEffect,useState} from "react";
import SubscriptionPlanBadge from "@/components/subscription-plan-badge";
type Company={id:string;name:string;currency:string;websiteTitle?:string|null;logoUrl?:string|null;primaryColor?:string;accountStatus?:string;subscriptionPlan?:string;subscriptionApproved?:boolean;trial?:{status:string;expiresAt:string}|null};

function LifecyclePanel({companyId,refreshKey}:{companyId:string;refreshKey:number}){
 const [data,setData]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[days,setDays]=useState('30'),[plan,setPlan]=useState('PRO');
 async function reload(){const r=await fetch('/api/platform/companies/'+encodeURIComponent(companyId)+'/lifecycle',{cache:'no-store'});const d=await r.json().catch(()=>({}));if(r.ok){setData(d);setPlan(d.tenant?.subscriptionTerm?.plan||d.tenant?.subscriptionPlan||'PRO');setError('');}else{setData(null);setError(d.error||'Unable to load subscription');}}
 useEffect(()=>{setData(null);void reload();},[companyId,refreshKey]);
 async function act(operation:string){
  if(!window.confirm('Confirm '+operation+' for '+companyId+'? This modifies subscription records.'))return;
  setBusy(true);
  try{const r=await fetch('/api/platform/companies/'+encodeURIComponent(companyId)+'/lifecycle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,confirmation:companyId,days:Number(days),plan})});const d=await r.json().catch(()=>({}));if(!r.ok){setError(d.error||'Operation failed');}else{await reload();}}catch(e){setError('Network request failed');}finally{setBusy(false);}
 }
 const t=data?.tenant?.subscriptionTerm;
 const eligible=data?.eligible===true;
 return <div className="lifecycle"><h2>Paid subscription lifecycle</h2>{error&&<p role="alert" className="notice">{error}</p>}{!data?<p>Loading subscription...</p>:<><p><strong>Plan:</strong> {data.tenant.subscriptionPlan} · <strong>Term:</strong> {t?.status||'Not started'}</p><p>Starts: {t?.startsAt?.slice(0,10)||'N/A'} · Expires: {t?.expiresAt?.slice(0,10)||'N/A'}</p><p>Cancel at term end: {t?.cancelAtPeriodEnd?'Yes':'No'}</p><label>Term length (days, 1–366)<input type="number" min="1" max="366" value={days} onChange={e=>setDays(e.target.value)}/></label><button type="button" disabled={busy||!eligible||!!t} onClick={()=>act('start')}>Start paid term</button><button type="button" disabled={busy||!t||t.status!=='ACTIVE'} onClick={()=>act('renew')}>Renew term</button><button type="button" disabled={busy||!eligible||!t||!(t.status==='CANCELLED'||(t.status==='ACTIVE'&&new Date(t.expiresAt)<=new Date()))} onClick={()=>act('reactivate')}>Reactivate Subscription (manual)</button><button type="button" disabled={busy||!t||t.status!=='ACTIVE'||t.cancelAtPeriodEnd} onClick={()=>act('cancelEnd')}>Cancel at term end</button><button type="button" disabled={busy||!t||t.status!=='ACTIVE'} onClick={()=>act('cancelNow')}>Cancel immediately</button><label>Change plan<select value={plan} onChange={e=>setPlan(e.target.value)}>{['BASIC','PRO','ENTERPRISE'].map(p=><option key={p}>{p}</option>)}</select></label><button type="button" disabled={busy||!t||t.status!=='ACTIVE'||t.plan===plan} onClick={()=>act('changePlan')}>Apply plan change (manual)</button><h2>Lifecycle history</h2><ul>{(data.history||[]).map((h:any)=><li key={h.id}><small>{new Date(h.createdAt).toLocaleString()} · {h.action}</small></li>)}</ul><small>Manual administrative actions are not payment verification.</small></>}</div>;
}

export default function Portal({initiallyAuthorized}:{initiallyAuthorized:boolean}){
 const [auth,setAuth]=useState(initiallyAuthorized),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [companies,setCompanies]=useState<Company[]>([]),[selected,setSelected]=useState('');
 const [form,setForm]=useState({companyId:'',companyName:'',adminEmail:'',adminName:'',adminPassword:'',currency:'PHP',accountType:'TRIAL'});
 const [edit,setEdit]=useState({name:'',websiteTitle:'',logoUrl:'',primaryColor:'#2563EB',accountStatus:'ACTIVE',subscriptionPlan:'TRIAL'});
 async function json(r:Response){return r.json().catch(()=>({error:`HTTP ${r.status}`}));}
 async function load(){const r=await fetch('/api/platform/companies',{cache:'no-store'});const d=await json(r);if(!r.ok){setError(d.error||'Directory unavailable');return;}setCompanies(d.tenants||[]);}
 useEffect(()=>{if(auth)void load();},[auth]);
 async function login(e:React.FormEvent){e.preventDefault();setBusy(true);const r=await fetch('/api/platform/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});setPassword('');setBusy(false);if(r.ok){setAuth(true);setError('');}else{const d=await json(r);setError(d.error||'Login failed');}}
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);const r=await fetch('/api/platform/companies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...form,trialDays:30})});const d=await json(r);setBusy(false);setForm(v=>({...v,adminPassword:''}));setError(r.ok?`Created ${d.companyId}${form.accountType==='TRIAL'?' (trial)':' (pending plan approval)'}`:(d.error||'Creation failed'));if(r.ok)await load();}
 function choose(c:Company){setSelected(c.id);setEdit({name:c.name,websiteTitle:c.websiteTitle||'',logoUrl:c.logoUrl||'',primaryColor:c.primaryColor||'#2563EB',accountStatus:c.accountStatus||'ACTIVE',subscriptionPlan:c.subscriptionPlan||'TRIAL'});}
 async function save(e:React.FormEvent){e.preventDefault();if(!selected)return;setBusy(true);const r=await fetch('/api/platform/companies/'+encodeURIComponent(selected),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(edit)});const d=await json(r);setBusy(false);setError(r.ok?'Company updated':(d.error||'Update failed'));if(r.ok)await load();}
 const [extensionDays,setExtensionDays]=useState('7'),[convertPlan,setConvertPlan]=useState('PRO');
 async function subscriptionAction(operation:'extend'|'approve'|'approveDirect'){
  if(!selected||!window.confirm(`Confirm ${operation} for ${selected}? This changes subscription records.`))return;
  setBusy(true);
  const r=await fetch('/api/platform/companies/'+encodeURIComponent(selected)+'/subscription',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,days:Number(extensionDays),plan:convertPlan,confirmation:selected})});
  const d=await json(r);setBusy(false);setError(r.ok?'Subscription updated':(d.error||'Operation failed'));if(r.ok)await load();
 }
 const selectedCompany=companies.find(c=>c.id===selected);
 const canManageTrial=selectedCompany?.subscriptionPlan==='TRIAL' && !!selectedCompany.trial && selectedCompany.trial.status!=='CONVERTED';
 const canApproveDirect=!!selectedCompany && ['BASIC','PRO','ENTERPRISE'].includes(selectedCompany.subscriptionPlan||'') && !selectedCompany.trial && !selectedCompany.subscriptionApproved;
 const field=(key:keyof typeof form,label:string,type='text')=><label>{label}<input required type={type} value={form[key]} onChange={e=>setForm(v=>({...v,[key]:e.target.value}))}/></label>;
 return <main className="owner"><style>{`.owner{box-sizing:border-box;max-width:1440px;margin:0 auto;padding:32px 36px 64px;font-family:Inter,ui-sans-serif,system-ui,Arial,sans-serif;color:#17263d;line-height:1.5}
.owner *{box-sizing:border-box}
.owner header{display:flex;align-items:center;justify-content:space-between;gap:24px;background:linear-gradient(115deg,#101e36,#1e4072);padding:30px 36px;border-radius:20px;margin:0 0 28px;box-shadow:0 12px 32px rgba(18,35,62,.15)}
.owner header h1{font-size:clamp(23px,2.5vw,34px);line-height:1.2;letter-spacing:-.6px;font-weight:800;color:#fff!important;margin:0 0 8px}
.owner header p{color:#dce9ff!important;font-size:15px;margin:0}
.owner h2{font-size:20px;letter-spacing:-.25px;line-height:1.35;font-weight:750;color:inherit;margin:0 0 22px}
.owner .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:22px}
.owner section{min-width:0;background:#fff;color:#17263d;border:1px solid #dce5f0;border-radius:18px;padding:26px;box-shadow:0 6px 24px rgba(17,38,72,.07)}
.owner label{display:block;font-size:13px;font-weight:700;color:#344763;margin:0 0 17px}
.owner input,.owner select{display:block;width:100%;height:46px;margin-top:7px;padding:10px 13px;border:1px solid #b9c8dc;border-radius:10px;background:#fff;color:#15263f;font-size:14px;font-weight:500;outline:none;transition:border-color .15s,box-shadow .15s}
.owner input:focus,.owner select:focus{border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.18)}
.owner button{display:inline-flex;align-items:center;justify-content:center;min-height:43px;border:1px solid transparent;border-radius:10px;padding:10px 17px;margin:4px 8px 4px 0;background:#225be1;color:#fff;font-size:14px;font-weight:700;cursor:pointer;transition:background .15s,transform .15s}
.owner button:hover{background:#1746b5}.owner button:focus-visible{outline:3px solid #7ca9ff;outline-offset:2px}.owner button:disabled{opacity:.55;cursor:not-allowed}
.owner .secondary{background:#eef3fc;color:#17345c;border-color:#d7e2f3}.owner .secondary:hover{background:#dce8fb}
.owner header .secondary{background:#fff;color:#17345c;border-color:#fff}
.owner .notice{background:#eaf3ff;color:#163a6d;border-left:4px solid #2b65e5;padding:13px 16px;border-radius:10px;margin:0 0 22px;font-weight:650}
.owner ul{list-style:none;margin:16px 0 0;padding:0;max-height:600px;overflow:auto}
.owner li{list-style:none;padding:13px 4px;border-bottom:1px solid #e4eaf3}.owner li:last-child{border-bottom:0}
.owner li button{max-width:100%;white-space:normal;text-align:left;overflow-wrap:anywhere;margin:0 0 6px}
.owner small{display:block;color:#526581;font-size:13px;font-weight:600;line-height:1.5;overflow-wrap:anywhere}
.owner strong{overflow-wrap:anywhere}
@media(max-width:1050px){.owner .grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:700px){.owner{padding:16px}.owner header{padding:24px;align-items:flex-start;flex-direction:column}.owner .grid{grid-template-columns:1fr}.owner section{padding:22px}}

/* ContractorOS v5.29 Platform Owner mobile improvements */
@media(max-width:767px){
  .owner{
    width:100%;
    max-width:100%;
    padding:12px;
    overflow-x:clip;
  }

  .owner header{
    padding:20px 16px;
    border-radius:16px;
  }

  .owner header h1{
    font-size:clamp(22px,6vw,30px);
    line-height:1.2;
    overflow-wrap:anywhere;
  }

  .owner .grid{
    display:grid;
    grid-template-columns:minmax(0,1fr);
    gap:14px;
  }

  .owner section{
    min-width:0;
    padding:18px 14px;
    border-radius:16px;
  }

  .owner input,
  .owner select,
  .owner textarea{
    display:block;
    width:100%;
    min-width:0;
    min-height:46px;
    font-size:16px;
  }

  .owner button{
    min-height:46px;
    max-width:100%;
    white-space:normal;
    overflow-wrap:anywhere;
    text-align:center;
  }

  .owner form{
    min-width:0;
  }

  .owner .lifecycle{
    min-width:0;
    max-width:100%;
  }

  .owner .lifecycle button{
    margin:5px 5px 5px 0;
  }

  .owner li,
  .owner small,
  .owner p{
    overflow-wrap:anywhere;
  }
}

@media(prefers-color-scheme:dark){.owner{color:#e8f0ff}.owner section{background:#19253a;color:#e8f0ff;border-color:#34445e}.owner label{color:#d6e2f6}.owner input,.owner select{background:#101c30;color:#fff;border-color:#566983}.owner small{color:#c0cfe4}.owner li{border-color:#34445e}.owner .notice{background:#19385e;color:#e9f2ff}}`}</style><header><div><h1>ContractorOS | Platform Owner</h1><p>Company onboarding and management</p></div>{auth&&<button className="secondary" onClick={async()=>{await fetch('/api/platform/session',{method:'DELETE'});setAuth(false);}}>Sign out</button>}</header>{error&&<p className="notice" role="status">{error}</p>}{!auth?<section><h2>Owner sign in</h2><form onSubmit={login}><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={busy}>Sign in</button></form></section>:<div className="grid"><section><h2>Create company</h2><form onSubmit={create}><label>Account type<select value={form.accountType} onChange={e=>setForm(v=>({...v,accountType:e.target.value}))}><option value="TRIAL">30-day trial</option><option value="BASIC">BASIC (pending approval)</option><option value="PRO">PRO (pending approval)</option><option value="ENTERPRISE">ENTERPRISE (pending approval)</option></select></label>{field('companyId','Company ID')}{field('companyName','Company name')}{field('adminEmail','Administrator email','email')}{field('adminName','Administrator name')}{field('adminPassword','Initial password (16+ characters)','password')}{field('currency','Currency')}<button disabled={busy}>Create company</button></form></section><section><h2>Company directory</h2><button className="secondary" onClick={load}>Refresh</button><ul>{companies.map(c=><li key={c.id}><button className="secondary" onClick={()=>choose(c)}>{c.name}</button><br/><small>{c.id} · {c.currency} · <SubscriptionPlanBadge plan={c.subscriptionPlan} compact /> · {c.trial?.status||'No trial'} · {c.subscriptionApproved?'APPROVED':c.subscriptionPlan==='TRIAL'?'TRIAL':'PENDING'}</small></li>)}</ul></section><section><h2>Edit company</h2>{!selected?<p>Select a company from the directory.</p>:<form onSubmit={save}><p><strong>{selected}</strong></p>{(['name','websiteTitle','logoUrl','primaryColor'] as const).map(k=><label key={k}>{k}<input value={edit[k]} onChange={e=>setEdit(v=>({...v,[k]:e.target.value}))}/></label>)}<label>Status<select value={edit.accountStatus} onChange={e=>setEdit(v=>({...v,accountStatus:e.target.value}))}><option>ACTIVE</option><option>SUSPENDED</option></select></label><p><strong>Plan:</strong> {companies.find(c=>c.id===selected)?.subscriptionPlan||"TRIAL"} · <strong>Trial:</strong> {companies.find(c=>c.id===selected)?.trial?.status||"None"} · <strong>Expires:</strong> {companies.find(c=>c.id===selected)?.trial?.expiresAt?.slice(0,10)||"N/A"}</p>{selectedCompany?.trial && !canManageTrial && <p role="status" className="notice">Trial extension and initial conversion are unavailable for this company.</p>}
{selectedCompany && !selectedCompany.trial && ['BASIC','PRO','ENTERPRISE'].includes(selectedCompany.subscriptionPlan||'') && <p role="status" className="notice">Direct {selectedCompany.subscriptionPlan} subscription: <strong>{selectedCompany.subscriptionApproved?'APPROVED':'PENDING APPROVAL'}</strong>. Trial controls do not apply. {selectedCompany.subscriptionApproved?'Paid term status is shown below.':'Administrator login is blocked until approval.'}</p>}<label>Extend trial (days)<input type="number" min="1" max="90" value={extensionDays} onChange={e=>setExtensionDays(e.target.value)}/></label><button type="button" disabled={busy||!canManageTrial} onClick={()=>subscriptionAction("extend")}>Extend trial</button><label>Convert to plan<select value={convertPlan} onChange={e=>setConvertPlan(e.target.value)}>{["BASIC","PRO","ENTERPRISE"].map(p=><option key={p}>{p}</option>)}</select></label><button type="button" disabled={busy||!canManageTrial} onClick={()=>subscriptionAction("approve")}>Approve conversion (manual, not payment)</button>{canApproveDirect&&<button type="button" disabled={busy} onClick={()=>subscriptionAction('approveDirect')}>Approve direct {selectedCompany?.subscriptionPlan} subscription (manual)</button>}<button disabled={busy}>Save changes</button></form>}{selected&&<LifecyclePanel key={selected} companyId={selected} refreshKey={0}/>}</section></div>}</main>;
}
