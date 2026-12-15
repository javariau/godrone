// POST /api/orders — pelanggan membuat pesanan (intent).
// Server yang validasi menu, harga, hitung total, insert transaction (status=placed)
// + transaction_items, set payment simulated=paid.
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';
import { MAP_BOUNDS } from '@/lib/types';

const DELIVERY_FEE = 5000;

function inBounds(lat: number, lng: number) {
  const [[s, w], [n, e]] = MAP_BOUNDS;
  return lat >= s && lat <= n && lng >= w && lng <= e;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Silakan login dahulu' }, { status: 401 });
  if (session.role !== 'user') {
    return NextResponse.json({ error: 'Hanya akun pelanggan yang dapat memesan' }, { status: 403 });
  }

  let body: {
    merchant_id?: string;
    items?: { menu_item_id: string; qty: number }[];
    destination_lat?: number;
    destination_lng?: number;
    address?: string;
    note?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body tidak valid' }, { status: 400 });
  }

  const { merchant_id, items, destination_lat, destination_lng } = body;
  if (!merchant_id || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'Pesanan tidak lengkap' }, { status: 400 });
  }
  if (typeof destination_lat !== 'number' || typeof destination_lng !== 'number') {
    return NextResponse.json({ error: 'Lokasi tujuan (pin peta) wajib ditentukan' }, { status: 400 });
  }
  if (!inBounds(destination_lat, destination_lng)) {
    return NextResponse.json({ error: 'Lokasi tujuan di luar area layanan demo (kampus)' }, { status: 400 });
  }

  const sb = getServiceClient();

  // pastikan profil users ada (di cloud dibuat trigger; di shim oleh seed/login)
  const { data: userProfile } = await sb.from('users').select('id').eq('id', session.id).maybeSingle();
  if (!userProfile) {
    await sb.from('users').insert({ id: session.id, full_name: session.full_name || session.email });
  }

  const { data: merchant } = await sb.from('merchants').select('*').eq('id', merchant_id).eq('is_active', true).maybeSingle();
  if (!merchant) return NextResponse.json({ error: 'Resto tidak ditemukan / tidak aktif' }, { status: 404 });

  // ambil menu + validasi
  const ids = items.map((i) => i.menu_item_id);
  const { data: menuRows } = await sb.from('menu_items').select('*').in('id', ids).eq('merchant_id', merchant_id);
  const menuMap = new Map((menuRows || []).map((m) => [m.id, m]));
  const lines: { menu_item_id: string; name: string; price: number; qty: number; subtotal: number }[] = [];
  for (const it of items) {
    const menu = menuMap.get(it.menu_item_id);
    const qty = Math.floor(Number(it.qty));
    if (!menu || !menu.is_available) {
      return NextResponse.json({ error: 'Ada menu yang tidak tersedia' }, { status: 400 });
    }
    if (!Number.isFinite(qty) || qty < 1 || qty > 20) {
      return NextResponse.json({ error: 'Jumlah item tidak valid' }, { status: 400 });
    }
    lines.push({ menu_item_id: menu.id, name: menu.name, price: menu.price, qty, subtotal: menu.price * qty });
  }

  const subtotal = lines.reduce((a, l) => a + l.subtotal, 0);
  const total = subtotal + DELIVERY_FEE;
  const code = 'FD-' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase();
  const now = new Date().toISOString();

  const { data: txn, error: txnErr } = await sb
    .from('transactions')
    .insert({
      code,
      user_id: session.id,
      merchant_id,
      status: 'placed',
      subtotal,
      delivery_fee: DELIVERY_FEE,
      total,
      payment_method: 'simulated',
      payment_status: 'paid',
      destination_lat,
      destination_lng,
      address: body.address || null,
      note: body.note || null,
      placed_at: now,
    })
    .select()
    .single();
  if (txnErr || !txn) {
    return NextResponse.json({ error: 'Gagal menyimpan pesanan: ' + (txnErr?.message || '?') }, { status: 500 });
  }

  const { error: itemsErr } = await sb
    .from('transaction_items')
    .insert(lines.map((l) => ({ ...l, transaction_id: txn.id })));
  if (itemsErr) {
    await sb.from('transactions').delete().eq('id', txn.id);
    return NextResponse.json({ error: 'Gagal menyimpan detail item: ' + itemsErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, transaction: txn });
}
