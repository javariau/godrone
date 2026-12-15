// POST/PATCH/DELETE /api/menu — mitra mengelola menu miliknya.
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

async function getMyMerchantId(session: { id: string; role: string }): Promise<string | null> {
  const sb = getServiceClient();
  const { data: mu } = await sb.from('merchant_users').select('merchant_id').eq('user_id', session.id).maybeSingle();
  return mu?.merchant_id || null;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Silakan login dahulu' }, { status: 401 });
  if (session.role !== 'merchant') return NextResponse.json({ error: 'Hanya mitra' }, { status: 403 });

  let body: { name?: string; description?: string; price?: number; category?: string; emoji?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Body tidak valid' }, { status: 400 }); }

  const name = String(body.name || '').trim();
  const price = Math.floor(Number(body.price));
  if (!name) return NextResponse.json({ error: 'Nama menu wajib diisi' }, { status: 400 });
  if (!Number.isFinite(price) || price < 0 || price > 10_000_000) {
    return NextResponse.json({ error: 'Harga tidak valid' }, { status: 400 });
  }

  const merchantId = await getMyMerchantId(session);
  if (!merchantId) return NextResponse.json({ error: 'Akun mitra belum terhubung ke resto' }, { status: 400 });

  const sb = getServiceClient();
  const { data, error } = await sb.from('menu_items').insert({
    merchant_id: merchantId,
    name,
    description: body.description?.trim() || null,
    price,
    category: body.category?.trim() || null,
    emoji: body.emoji || '🍛',
    is_available: true,
  }).select().single();
  if (error) return NextResponse.json({ error: 'Gagal menambah menu: ' + error.message }, { status: 500 });
  return NextResponse.json({ ok: true, item: data });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Silakan login dahulu' }, { status: 401 });
  if (session.role !== 'merchant') return NextResponse.json({ error: 'Hanya mitra' }, { status: 403 });

  let body: { id?: string; name?: string; description?: string; price?: number; category?: string; emoji?: string; is_available?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Body tidak valid' }, { status: 400 }); }
  if (!body.id) return NextResponse.json({ error: 'id menu wajib' }, { status: 400 });

  const merchantId = await getMyMerchantId(session);
  if (!merchantId) return NextResponse.json({ error: 'Akun mitra belum terhubung ke resto' }, { status: 400 });

  const sb = getServiceClient();
  // pastikan menu milik merchant ini
  const { data: item } = await sb.from('menu_items').select('id').eq('id', body.id).eq('merchant_id', merchantId).maybeSingle();
  if (!item) return NextResponse.json({ error: 'Menu tidak ditemukan' }, { status: 404 });

  const sets: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return NextResponse.json({ error: 'Nama menu tidak boleh kosong' }, { status: 400 });
    sets.name = name;
  }
  if (body.description !== undefined) sets.description = body.description?.trim() || null;
  if (body.price !== undefined) {
    const price = Math.floor(Number(body.price));
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) return NextResponse.json({ error: 'Harga tidak valid' }, { status: 400 });
    sets.price = price;
  }
  if (body.category !== undefined) sets.category = body.category?.trim() || null;
  if (body.emoji !== undefined) sets.emoji = body.emoji || '🍛';
  if (body.is_available !== undefined) sets.is_available = Boolean(body.is_available);
  if (!Object.keys(sets).length) return NextResponse.json({ error: 'Tidak ada perubahan' }, { status: 400 });

  const { error } = await sb.from('menu_items').update(sets).eq('id', body.id);
  if (error) return NextResponse.json({ error: 'Gagal update: ' + error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Silakan login dahulu' }, { status: 401 });
  if (session.role !== 'merchant') return NextResponse.json({ error: 'Hanya mitra' }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id menu wajib' }, { status: 400 });

  const merchantId = await getMyMerchantId(session);
  if (!merchantId) return NextResponse.json({ error: 'Akun mitra belum terhubung ke resto' }, { status: 400 });

  const sb = getServiceClient();
  const { data: item } = await sb.from('menu_items').select('id').eq('id', id).eq('merchant_id', merchantId).maybeSingle();
  if (!item) return NextResponse.json({ error: 'Menu tidak ditemukan' }, { status: 404 });
  const { error } = await sb.from('menu_items').delete().eq('id', id);
  if (error) return NextResponse.json({ error: 'Gagal menghapus: ' + error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
