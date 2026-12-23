import {definitions} from '@/lib/records';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';

export async function contractorosNavDefinitions(): Promise<Record<string, {title: string; roles: readonly string[]; fields: Readonly<Record<string, string>>}>> {
  let actor;
  try { actor = await requireActor(); } catch { return {}; }
  const entries = Object.entries(definitions).filter(([, definition]) =>
    (definition.roles as readonly string[]).includes(actor.role));
  return Object.fromEntries([
    ...entries,
    ...(canUseLedger(actor.role) ? [['ledger', {title: 'General Ledger', roles: ['ADMIN', 'ACCOUNTANT'], fields: {}}] as const] : []),
  ]);
}
