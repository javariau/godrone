// /track/[id] — server guard + ambil data awal, render client tracking.
// Read via anon client (RLS authenticated); guard ownership tetap di server.
import { redirect, notFound } from 'next/navigation';
import { getAnonClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';
import TrackClient from './TrackClient';

export default async function TrackPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect('/login');

  const { id } = await params;
  const sb = await getAnonClient();
  const { data: txn } = await sb.from('transactions').select('*').eq('id', id).maybeSingle();
  if (!txn) notFound();

  const isOwner = txn.user_id === session.id;
  const isAdmin = session.role === 'admin';
  if (!isOwner && !isAdmin) notFound();

  const { data: merchant } = await sb.from('merchants').select('*').eq('id', txn.merchant_id).maybeSingle();
  const { data: items } = await sb.from('transaction_items').select('*').eq('transaction_id', txn.id);
  let drone = null;
  if (txn.drone_id) {
    const { data: d } = await sb.from('fleet_drones').select('*').eq('id', txn.drone_id).maybeSingle();
    drone = d || null;
  }

  return <TrackClient txn={txn} merchant={merchant} items={items || []} drone={drone} />;
}
