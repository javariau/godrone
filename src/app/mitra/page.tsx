// /mitra — guard role merchant. Ambil merchant_id milik user, render client.
import { redirect } from 'next/navigation';
import { getAnonClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';
import MitraClient from './MitraClient';

export default async function MitraPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.role !== 'merchant') {
    redirect(session.role === 'admin' ? '/admin' : '/');
  }

  const sb = await getAnonClient();
  const { data: mu } = await sb.from('merchant_users').select('merchant_id').eq('user_id', session.id).maybeSingle();
  const merchantId = mu?.merchant_id || null;
  const { data: merchant } = merchantId
    ? await sb.from('merchants').select('*').eq('id', merchantId).maybeSingle()
    : { data: null };

  return <MitraClient merchant={merchant} userName={session.full_name || session.email} />;
}
