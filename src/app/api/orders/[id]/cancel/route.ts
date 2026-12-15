// POST /api/orders/[id]/cancel — pelanggan membatalkan pesanan (hanya sebelum preparing).
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Silakan login dahulu' }, { status: 401 });

  const { id } = await params;
  let body: { reason?: string };
  try {
    body = await req.json().catch(() => ({}));
  } catch {
    body = {};
  }

  const sb = getServiceClient();
  const { data: txn } = await sb.from('transactions').select('*').eq('id', id).maybeSingle();
  if (!txn) return NextResponse.json({ error: 'Pesanan tidak ditemukan' }, { status: 404 });

  const isOwner = txn.user_id === session.id;
  const isAdmin = session.role === 'admin';
  if (!isOwner && !isAdmin) return NextResponse.json({ error: 'Bukan pesanan Anda' }, { status: 403 });

  if (!['placed', 'preparing'].includes(txn.status)) {
    return NextResponse.json({ error: 'Pesanan sudah diproses/drone terbang, tidak bisa dibatalkan' }, { status: 409 });
  }

  const now = new Date().toISOString();
  const { error } = await sb
    .from('transactions')
    .update({ status: 'cancelled', cancelled_at: now, cancel_reason: body?.reason || 'Dibatalkan pelanggan' })
    .eq('id', id);
  if (error) return NextResponse.json({ error: 'Gagal membatalkan: ' + error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
