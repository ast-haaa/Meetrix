import { redirect } from 'next/navigation';
import { getAdmin } from '@/lib/adminSession';
import IntegrationSettings from './IntegrationSettings';

export default async function IntegrationSettingsPage() {
  if (!(await getAdmin())) redirect('/dashboard');
  return <IntegrationSettings />;
}
