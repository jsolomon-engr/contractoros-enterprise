 'use client';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
export default function ReversalControl({journalId,reference}:{journalId:string;reference:string}){
 const router=useRouter();const [reason,setReason]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 return <div className="space-y-2 border-t pt-3"><label className="block text-sm">Reversal reason (at least 10 characters)
 <textarea className="block w-full border rounded p-2" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <button className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50" disabled={busy||reason.trim().length<10} onClick={async()=>{
 if(!window.confirm(`TEST DATABASE ONLY: Reverse posted journal ${reference}?`))return;
 setBusy(true);setMessage('Submitting...');try{
 const response=await fetch('/api/finance/reverse',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({journalId,reason:reason.trim(),confirm:true})});
 const data=await response.json();setMessage(response.ok?`Reversal journal: ${data.journalId}${data.alreadyReversed?' (already reversed)':''}`:`Not reversed: ${data.error||response.status}. Check ledger before retrying.`);
 if(response.ok)router.refresh();
 }catch{setMessage('Network error: check reversal status before retrying.')}finally{setBusy(false)}
 }}>{busy?'Submitting...':'Post reversal (TEST ONLY)'}</button><p role="status" className="text-sm">{message}</p></div>
}
