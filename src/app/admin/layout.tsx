import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdmin } from '@/lib/adminSession';

export const metadata: Metadata = {
  title: 'Admin Console | Meetrix',
  description: 'Workspace operations, member directory, and audit trail.',
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await getAdmin())) redirect('/dashboard');
  return children;
}
