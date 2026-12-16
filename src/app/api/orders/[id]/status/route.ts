// POST /api/orders/[id]/status — intent status dari mitra.
// Hanya mengizinkan: placed→preparing, preparing→ready (state machine server).
// Transisi lain ditolak; transisi sistem (pickup/delivering/delivered) milik engine.
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';
import { tick } from '@/lib/sim-engine';

const ALLOWED: Record<string, string> = {
  preparing: 'placed',   // target ← from
  ready: 'preparing',
};

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Silakan login dahulu' }, { status: 401 });
  if (session.role !== 'merchant' && session.role !== 'admin') {
    return NextResponse.json({ error: 'Hanya mitra yang dapat mengubah status pesanan' }, { status: 403 });
  }

  const { id } = await params;
  let body: { status?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body tidak valid' }, { status: 400 });
  }
  const target = body?.status;
  if (target !== 'preparing' && target !== 'ready') {
    return NextResponse.json({ error: 'Status yang diizinkan mitra hanya preparing / ready' }, { status: 400 });
  }

  const sb = getServiceClient();
  const { data: txn } = await sb.from('transactions').select('*').eq('id', id).maybeSingle();
  if (!txn) return NextResponse.json({ error: 'Pesanan tidak ditemukan' }, { status: 404 });

  // mitra harus terhubung ke merchant pesanan itu (admin boleh semua)
  if (session.role === 'merchant') {
    const { data: mu } = await sb.from('merchant_users').select('id').eq('user_id', session.id).eq('merchant_id', txn.merchant_id).maybeSingle();
    if (!mu) return NextResponse.json({ error: 'Pesanan bukan milik resto Anda' }, { status: 403 });
  }

  const requiredFrom = ALLOWED[target];
  if (txn.status !== requiredFrom) {
    return NextResponse.json({ error: `Transisi ${txn.status} → ${target} tidak diizinkan` }, { status: 409 });
  }

  const now = new Date().toISOString();
  const { error } = await sb
    .from('transactions')
    .update({ status: target, [`${target}_at`]: now })
    .eq('id', id);
  if (error) return NextResponse.json({ error: 'Gagal update: ' + error.message }, { status: 500 });

  // kalau jadi ready, langsung coba assign drone (tidak menunggu tick)
  if (target === 'ready') {
    tick(true).catch(() => {});
  }
  return NextResponse.json({ ok: true, status: target });
}
