import { redirect } from 'next/navigation';

export default function RouteAlias() { redirect('/admin/settings?tab=payments'); }
