'use client';
// Dashboard mitra: pesanan masuk (realtime) + aksi preparing/ready + kelola menu.
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { rupiah, statusBadge, TX_STATUS_LABEL } from '@/lib/format';
import type { Merchant, MenuItem, Transaction, TransactionItem } from '@/lib/types';

const supabase = createClient(
  (process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:3000/supabase/').replace(/\/?$/, '/'),
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-anon-key'
);

type OrderWithItems = Transaction & { items: TransactionItem[] };

const ORDERED_STATUS = ['placed', 'preparing', 'ready', 'pickup', 'delivering', 'delivered', 'cancelled'];

export default function MitraClient({ merchant, userName }: { merchant: Merchant | null; userName: string }) {
  const [tab, setTab] = useState<'orders' | 'menu'>('orders');
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  const merchantId = merchant?.id || null;

  const load = useCallback(async () => {
    if (!merchantId) {
      setLoaded(true);
      return;
    }
    const [ordersRes, menuRes] = await Promise.all([
      fetch(`/api/merchant/orders`, { cache: 'no-store' }),
      fetch(`/api/merchant/menu`, { cache: 'no-store' }),
    ]);
    if (ordersRes.ok) {
      const data = await ordersRes.json();
      setOrders(data.orders || []);
    }
    if (menuRes.ok) {
      const data = await menuRes.json();
      setMenu(data.menu || []);
    }
    setLoaded(true);
  }, [merchantId]);

  useEffect(() => {
    load();
  }, [load]);

  // realtime: transactions & menu_items berubah → reload
  useEffect(() => {
    const channel = supabase
      .channel(`mitra-${merchantId || 'x'}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'transactions' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, () => load())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') load();
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load, merchantId]);

  async function setStatus(orderId: string, status: 'preparing' | 'ready') {
    setBusyId(orderId);
    setError('');
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal update status');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  }

  async function toggleAvailable(item: MenuItem) {
    setError('');
    const res = await fetch('/api/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, is_available: !item.is_available }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || 'Gagal update menu');
      return;
    }
    await load();
  }

  async function removeItem(item: MenuItem) {
    if (!confirm(`Hapus menu "${item.name}"?`)) return;
    setError('');
    const res = await fetch(`/api/menu?id=${item.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || 'Gagal menghapus menu');
      return;
    }
    await load();
  }

  async function addItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = e.currentTarget;
    const fd = new FormData(form);
    const res = await fetch('/api/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fd.get('name'),
        description: fd.get('description'),
        price: Number(fd.get('price')),
        category: fd.get('category'),
        emoji: fd.get('emoji') || '🍛',
      }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || 'Gagal menambah menu');
      return;
    }
    form.reset();
    await load();
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  const activeOrders = orders
    .filter((o) => ['placed', 'preparing', 'ready', 'pickup', 'delivering'].includes(o.status))
    .sort((a, b) => ORDERED_STATUS.indexOf(a.status) - ORDERED_STATUS.indexOf(b.status) || b.created_at.localeCompare(a.created_at));
  const doneOrders = orders.filter((o) => !['placed', 'preparing', 'ready', 'pickup', 'delivering'].includes(o.status));

  if (!loaded) {
    return <main className="min-h-dvh grid place-items-center"><p className="text-neutral-400 animate-pulse">Memuat…</p></main>;
  }

  if (!merchant) {
    return (
      <main className="min-h-dvh grid place-items-center px-4">
        <div className="text-center space-y-2">
          <p className="text-4xl">🏪</p>
          <h1 className="font-bold">Akun mitra belum terhubung ke resto</h1>
          <p className="text-sm text-neutral-500">Hubungi admin untuk mendaftarkan akun Anda ke merchant (tabel merchant_users).</p>
          <button onClick={logout} className="mt-3 text-sm text-emerald-700 underline">Keluar</button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh pb-16">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-neutral-200 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-neutral-500 truncate">{userName}</p>
            <h1 className="font-bold leading-tight truncate">{merchant.emoji} {merchant.name} <span className="text-xs font-normal text-neutral-400">(mitra)</span></h1>
          </div>
          <button onClick={logout} className="text-xs bg-neutral-100 hover:bg-neutral-200 rounded-full px-3 py-1.5 shrink-0">Keluar</button>
        </div>
        <nav className="mt-3 grid grid-cols-2 gap-1 bg-neutral-100 rounded-lg p-1">
          <button onClick={() => setTab('orders')} className={`rounded-md py-1.5 text-sm font-medium ${tab === 'orders' ? 'bg-white shadow-sm' : 'text-neutral-500'}`}>
            Pesanan {activeOrders.length > 0 && <span className="ml-1 bg-emerald-600 text-white text-[10px] rounded-full px-1.5 py-0.5">{activeOrders.length}</span>}
          </button>
          <button onClick={() => setTab('menu')} className={`rounded-md py-1.5 text-sm font-medium ${tab === 'menu' ? 'bg-white shadow-sm' : 'text-neutral-500'}`}>
            Kelola Menu
          </button>
        </nav>
      </header>

      {error && <p role="alert" className="m-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {tab === 'orders' && (
        <section className="px-4 pt-3 space-y-3">
          {activeOrders.length === 0 && <p className="text-sm text-neutral-400 py-6 text-center">Belum ada pesanan aktif. Pesanan baru muncul otomatis (realtime).</p>}
          {activeOrders.map((o) => (
            <article key={o.id} className="bg-white rounded-xl border border-neutral-200 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm">{o.code}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${statusBadge(o.status)}`}>{TX_STATUS_LABEL[o.status]}</span>
              </div>
              <ul className="text-sm text-neutral-700">
                {o.items?.map((it) => (
                  <li key={it.id} className="flex justify-between py-0.5">
                    <span>{it.name} ×{it.qty}</span>
                    <span className="text-neutral-500">{rupiah(it.subtotal)}</span>
                  </li>
                ))}
              </ul>
              {o.note && <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">📝 {o.note}</p>}
              <div className="flex items-center justify-between pt-1 border-t border-dashed border-neutral-200">
                <span className="text-xs text-neutral-400">{new Date(o.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                <div className="flex gap-2">
                  {o.status === 'placed' && (
                    <button
                      onClick={() => setStatus(o.id, 'preparing')}
                      disabled={busyId === o.id}
                      className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-semibold rounded-full px-3 py-1.5"
                    >
                      {busyId === o.id ? '…' : 'Mulai siapkan 👨‍🍳'}
                    </button>
                  )}
                  {o.status === 'preparing' && (
                    <button
                      onClick={() => setStatus(o.id, 'ready')}
                      disabled={busyId === o.id}
                      className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-full px-3 py-1.5"
                    >
                      {busyId === o.id ? '…' : 'Siap diambil 🛸'}
                    </button>
                  )}
                  {['ready', 'pickup', 'delivering'].includes(o.status) && (
                    <span className="text-xs text-neutral-400 self-center">
                      {o.status === 'ready' ? 'Menunggu drone…' : 'Drone bertugas 🛸'}
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}

          {doneOrders.length > 0 && (
            <details className="bg-white rounded-xl border border-neutral-200 p-3">
              <summary className="text-sm font-medium cursor-pointer">Selesai / batal ({doneOrders.length})</summary>
              <ul className="mt-2 space-y-1.5 max-h-64 overflow-y-auto">
                {doneOrders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between text-xs">
                    <span className="text-neutral-500">{o.code} · {rupiah(o.total)}</span>
                    <span className={`px-2 py-0.5 rounded-full border ${statusBadge(o.status)}`}>{TX_STATUS_LABEL[o.status]}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {tab === 'menu' && (
        <section className="px-4 pt-3 space-y-3">
          <form onSubmit={addItem} className="bg-white rounded-xl border border-neutral-200 p-3 space-y-2">
            <h2 className="font-semibold text-sm">Tambah menu</h2>
            <div className="grid grid-cols-[1fr_64px] gap-2">
              <input name="name" required placeholder="Nama menu" className="rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
              <input name="emoji" placeholder="🍛" maxLength={4} className="rounded-lg border border-neutral-300 px-2 py-2 text-sm text-center" />
            </div>
            <input name="description" placeholder="Deskripsi (opsional)" className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input name="price" type="number" min="0" required placeholder="Harga (Rp)" className="rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
              <input name="category" placeholder="Kategori" className="rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg py-2.5">
              Tambah menu
            </button>
          </form>

          <ul className="space-y-2">
            {menu.map((m) => (
              <li key={m.id} className={`bg-white rounded-xl border p-3 flex items-center gap-3 ${m.is_available ? 'border-neutral-200' : 'border-neutral-200 opacity-60'}`}>
                <span className="text-2xl w-10 h-10 grid place-items-center bg-neutral-100 rounded-lg">{m.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{m.name}</p>
                  <p className="text-xs text-neutral-500 truncate">{m.category || '—'} · {rupiah(m.price)}</p>
                </div>
                <button
                  onClick={() => toggleAvailable(m)}
                  className={`text-xs font-semibold rounded-full px-3 py-1.5 border ${m.is_available ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50' : 'border-neutral-300 text-neutral-500 hover:bg-neutral-50'}`}
                >
                  {m.is_available ? 'Tersedia' : 'Habis'}
                </button>
                <button onClick={() => removeItem(m)} aria-label={`hapus ${m.name}`} className="text-neutral-300 hover:text-red-500 text-lg">🗑</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
