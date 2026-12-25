import {redirectForAuthError} from "@/lib/auth-redirect";
import {definitions,isModule} from '@/lib/records';import {notFound,redirect} from 'next/navigation';import {requireActor} from '@/lib/guard';import {requireSubscriptionModule} from '@/lib/subscription-module-access';import RecordWorkbench from '@/components/record-workbench';export const dynamic='force-dynamic';export default async function ModulePage({params}:{params:Promise<{locale:string,module:string}>}){const {module} = await params;if(!isModule(module))notFound();const definition = definitions[module];
let actor;
try { actor = await requireActor(); } catch (error) { redirectForAuthError(error); }
if (!(definition.roles as readonly string[]).includes(actor.role)) {
  return <section className="panel" role="alert">
    <h1 className="text-xl font-semibold">Access denied</h1>
    <p>Your role does not have access to {definition.title}.</p>
  </section>;
}
try { await requireSubscriptionModule(actor.tenantId,module); } catch { return <section className="panel" role="alert"><h1>Subscription upgrade required</h1><p>This module is unavailable on the current subscription.</p></section>; }
return <RecordWorkbench module={module} definition={definitions[module]}/>}
