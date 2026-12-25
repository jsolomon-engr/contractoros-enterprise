import {ownerAuthorized} from '@/lib/platform-owner';
import Portal from './portal';
export const dynamic='force-dynamic';
export default async function Page(){return <Portal initiallyAuthorized={await ownerAuthorized()}/>;}
