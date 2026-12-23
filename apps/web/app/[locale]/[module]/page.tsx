import {definitions,isModule} from '@/lib/records';import {notFound,redirect} from 'next/navigation';import {requireActor} from '@/lib/guard';import RecordWorkbench from '@/components/record-workbench';export const dynamic='force-dynamic';export default async function ModulePage({params}:{params:{locale:string,module:string}}){if(!isModule(params.module))notFound();const definition = definitions[params.module];
let actor;
try { actor = await requireActor(); } catch { redirect('/login'); }
if (!(definition.roles as readonly string[]).includes(actor.role)) {
  return <section className="panel" role="alert">
    <h1 className="text-xl font-semibold">Access denied</h1>
    <p>Your role does not have access to {definition.title}.</p>
  </section>;
}
return <RecordWorkbench module={params.module} definition={definitions[params.module]}/>}
