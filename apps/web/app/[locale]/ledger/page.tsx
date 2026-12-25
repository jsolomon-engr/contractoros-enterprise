import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {prisma} from '@/lib/db';
import { requireActor } from '@/lib/guard';
import { canUseLedger } from '@/lib/ledger-access';
import { ledgerAction } from './actions';
import ReversalControl from './reversal-control';

export const dynamic = 'force-dynamic';
const input = 'w-full rounded-md border border-slate-300 bg-transparent p-2';
const button = 'rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white';
const money = (value: {toFixed(n: number): string} | null | undefined) => value?.toFixed(2) ?? '0.00';

export default async function LedgerPage({params:paramsPromise, searchParams:searchParamsPromise}: {
  params: Promise<{locale: string}>; searchParams: Promise<{notice?: string; error?: string; account?: string}>;
}) {
  const params = await paramsPromise;
  const searchParams = await searchParamsPromise;
  let actor;
  try { actor = await requireActor()
 await requireSubscriptionModule(actor.tenantId,'ledger');; } catch (error) { redirectForAuthError(error); }
  const home = `/${params.locale}/dashboard`;
  if (!canUseLedger(actor.role)) return <section className="panel" role="alert">
    <h1 className="text-xl font-semibold">Access denied</h1>
    <p>Your role does not have access to General Ledger.</p><Link href={home}>Back to dashboard</Link>
  </section>;
  const tenantId = actor.tenantId;
  const posted = {journal: {tenantId, postedAt: {not: null}}, account: {tenantId}};
  const [tenant, accounts, journals, totals] = await Promise.all([
    prisma.tenant.findUniqueOrThrow({where: {id: tenantId}, select: {currency: true}}),
    prisma.ledgerAccount.findMany({where: {tenantId}, orderBy: {code: 'asc'}}),
    prisma.journal.findMany({where: {tenantId}, orderBy: {id: 'desc'}, take: 25,
      include: {lines: {where: {account: {tenantId}}, include: {account: {select: {code: true}}}}}}),
    prisma.journalLine.groupBy({by: ['accountId'], where: posted, _sum: {debit: true, credit: true}}),
  ]);
  const selected = accounts.find(account => account.id === searchParams.account);
  const entries = await prisma.journalLine.findMany({
    where: {...posted, ...(selected ? {accountId: selected.id} : {})},
    orderBy: [{journal: {postedAt: 'desc'}}, {id: 'desc'}], take: 50,
    include: {account: {select: {code: true, name: true}}, journal: {select: {reference: true, postedAt: true}}},
  });
  const reversed = new Set((await prisma.accountingPosting.findMany({where:{tenantId,sourceType:'JOURNAL',postingEvent:'REVERSAL'},select:{sourceId:true}})).map(p=>p.sourceId));
  const testReversals=process.env.V51_TEST_REVERSALS==='enabled' && new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').pathname==='/contractoros_v45_test';
  const balances = new Map(totals.map(row => [row.accountId, row._sum]));
  const action = ledgerAction.bind(null, params.locale);
  return <div className="space-y-6">
    <p className="mb-4"><Link className="text-brand-600 font-semibold" href={`/${params.locale}/finance-reports`}>View Financial Reports →</Link></p><header><Link href={home} className="text-sm text-brand-600">Back to dashboard</Link>
      <p className="mt-4 text-xs font-bold uppercase tracking-widest text-brand-600">Finance</p>
      <h1 className="mt-2 text-3xl font-bold">General Ledger</h1>
      <p className="mt-2 text-sm text-slate-500">Company base currency: {tenant.currency}. Demo use only. Invoices and expenses are not posted automatically.</p>
    </header>
    {searchParams.notice && <p role="status" className="panel">{searchParams.notice}</p>}
    {searchParams.error && <p role="alert" className="panel text-red-700">{searchParams.error}</p>}
    <section className="panel space-y-4">
      <h2 className="text-xl font-semibold">Chart of accounts</h2>
      <form action={action} className="grid gap-3 sm:grid-cols-4">
        <input type="hidden" name="operation" value="account" />
        <label>Code<input className={input} name="code" maxLength={32} required /></label>
        <label>Name<input className={input} name="name" maxLength={120} required /></label>
        <label>Type<select className={input} name="type" required>
          {['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'].map(type => <option key={type}>{type}</option>)}
        </select></label>
        <button className={`${button} self-end`}>Add account</button>
      </form>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <caption className="mb-2 text-left font-semibold">Trial balance (posted only, {tenant.currency})</caption>
        <thead><tr><th>Account</th><th>Type</th><th>Debit balance</th><th>Credit balance</th></tr></thead>
        <tbody>{accounts.map(account => {
          const sum = balances.get(account.id);
          const net = sum?.debit?.minus(sum.credit ?? 0);
          return <tr className="border-t" key={account.id}>
            <td className="py-2">{account.code} · {account.name}</td><td>{account.type}</td>
            <td>{money(net?.gt(0) ? net : null)}</td><td>{money(net?.lt(0) ? net.abs() : null)}</td>
          </tr>;
        })}</tbody>
      </table></div>
      {!accounts.length && <p>No accounts yet. Add two accounts to create a demo journal.</p>}
    </section>
    <section className="panel space-y-4">
      <h2 className="text-xl font-semibold">New draft journal</h2>
      <form action={action} className="space-y-3">
        <input type="hidden" name="operation" value="draft" />
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Reference<input className={input} name="reference" maxLength={64} required /></label>
          <label>Description<input className={input} name="description" maxLength={240} required /></label>
        </div>
        {Array.from({length: 6}, (_, i) => <fieldset className="grid gap-2 sm:grid-cols-3" key={i}>
          <legend className="text-sm text-slate-500">Line {i + 1}</legend>
          <label>Account<select className={input} name={`account${i}`} defaultValue="">
            <option value="">Select account</option>
            {accounts.map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </select></label>
          <label>Debit<input className={input} name={`debit${i}`} inputMode="decimal" /></label>
          <label>Credit<input className={input} name={`credit${i}`} inputMode="decimal" /></label>
        </fieldset>)}
        <button className={`${button} disabled:opacity-50`} disabled={accounts.length < 2}>Save draft</button>
      </form>
    </section>
    <section className="panel space-y-3">
      <h2 className="text-xl font-semibold">Journals <span className="text-sm font-normal">(up to 25)</span></h2>
      {!journals.length && <p>No journals yet.</p>}
      {journals.map(journal => <article key={journal.id} className="rounded-md border p-3">
        <h3 className="font-semibold">{journal.reference} · {journal.postedAt ? 'Posted' : 'Draft'}</h3>
        <p>{journal.description}</p>
        <ul className="my-2 text-sm">{journal.lines.map(line => <li key={line.id}>
          {line.account.code}: debit {money(line.debit)}, credit {money(line.credit)}
        </li>)}</ul>
        {!journal.postedAt ? <form action={action}>
          <input type="hidden" name="journal" value={journal.id}/>
          <input type="hidden" name="operation" value="post"/>
          <button className={button}>Post journal</button>
        </form> : testReversals && !journal.reference.startsWith('REV-') && !reversed.has(journal.id) ?
          <ReversalControl journalId={journal.id} reference={journal.reference}/> : null}
      </article>)}
    </section>
    <section className="panel space-y-3">
      <h2 className="text-xl font-semibold">Posted ledger lines <span className="text-sm font-normal">(latest 50)</span></h2>
      <form className="flex flex-wrap items-end gap-2" method="get">
        <label>Account<select className={input} name="account" defaultValue={selected?.id ?? ''}>
          <option value="">All accounts</option>
          {accounts.map(account => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
        </select></label><button className={button}>Filter</button>
      </form>
      {!entries.length && <p>No posted entries for this view.</p>}
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th>Posted (UTC)</th><th>Reference</th><th>Account</th><th>Debit</th><th>Credit</th></tr></thead>
        <tbody>{entries.map(line => <tr key={line.id} className="border-t">
          <td className="py-2">{line.journal.postedAt?.toISOString().slice(0, 10)}</td><td>{line.journal.reference}</td>
          <td>{line.account.code} · {line.account.name}</td><td>{money(line.debit)}</td><td>{money(line.credit)}</td>
        </tr>)}</tbody>
      </table></div>
    </section>
  </div>;
}
