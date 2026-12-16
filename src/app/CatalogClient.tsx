'use client';
// Katalog + keranjang + checkout (pin peta) + daftar pesanan aktif.
// Mobile-first. Semua mutasi via /api/orders (server-side state machine).
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { Merchant, MenuItem } from '@/lib/types';
import { rupiah, statusBadge } from '@/lib/format';
import ActiveOrders from '@/components/ActiveOrders';

const LeafletMap = dynamic(() => import('@/components/LeafletMap'), {
  ssr: false,
  loading: () => <div className="h-64 rounded-xl bg-neutral-100 animate-pulse border border-neutral-200" />,
});

export default function CatalogClient({ userName }: { userName: string }) {
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ordersVersion, setOrdersVersion] = useState(0);

  const loadCatalog = useCallback(async () => {
    const res = await fetch('/api/catalog', { cache: 'no-store' });
    const data = await res.json();
    if (res.ok) {
      setMerchant(data.merchant);
      setMenu(data.menu || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const cartLines = useMemo(() => {
    return menu
      .filter((m) => cart[m.id])
      .map((m) => ({ item: m, qty: cart[m.id], subtotal: m.price * cart[m.id] }));
  }, [menu, cart]);
  const cartCount = cartLines.reduce((a, l) => a + l.qty, 0);
  const cartSubtotal = cartLines.reduce((a, l) => a + l.subtotal, 0);
  const deliveryFee = cartCount > 0 ? 5000 : 0;

  function setQty(id: string, delta: number) {
    setCart((c) => {
      const next = { ...c };
      const q = (next[id] || 0) + delta;
      if (q <= 0) delete next[id];
      else next[id] = Math.min(20, q);
      return next;
    });
  }

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!merchant || cartLines.length === 0) return;
    if (!pin) {
      setError('Tap lokasi tujuan di peta dulu (pin biru)');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchant_id: merchant.id,
          items: cartLines.map((l) => ({ menu_item_id: l.item.id, qty: l.qty })),
          destination_lat: pin[0],
          destination_lng: pin[1],
          address,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat pesanan');
      setCart({});
      setCheckoutOpen(false);
      setPin(null);
      setAddress('');
      setNote('');
      setOrdersVersion((v) => v + 1);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  if (loading) {
    return (
      <main className="min-h-dvh grid place-items-center">
        <p className="text-neutral-400 animate-pulse">Memuat katalog…</p>
      </main>
    );
  }

  return (
    <main className="min-h-dvh pb-28">
      {/* header */}
      <header className="sticky top-0 z-20 bg-emerald-600 text-white px-4 pt-4 pb-3 shadow">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs opacity-80 truncate">Halo, {userName}</p>
            <h1 className="text-lg font-bold leading-tight">FoodDrone 🛸</h1>
          </div>
          <button onClick={logout} className="text-xs bg-white/15 hover:bg-white/25 rounded-full px-3 py-1.5">
            Keluar
          </button>
        </div>
        {merchant && (
          <div className="mt-2 bg-white/10 rounded-lg px-3 py-2 text-xs flex items-center gap-2">
            <span className="text-base">{merchant.emoji}</span>
            <span className="font-medium">{merchant.name}</span>
            <span className="opacity-75 truncate">· {merchant.address}</span>
          </div>
        )}
        <p className="mt-2 text-[10px] bg-amber-400/90 text-amber-950 font-semibold rounded px-2 py-1 inline-block">
          DEMO — pembayaran simulasi
        </p>
      </header>

      <div className="px-4 pt-3">
        <ActiveOrders refreshKey={ordersVersion} onChanged={() => setOrdersVersion((v) => v + 1)} />
      </div>

      {/* menu */}
      <section className="px-4 mt-2">
        <h2 className="font-semibold mb-2">Menu</h2>
        {menu.length === 0 ? (
          <p className="text-sm text-neutral-400">Belum ada menu.</p>
        ) : (
          <ul className="space-y-2">
            {menu.map((m) => (
              <li key={m.id} className={`bg-white rounded-xl border p-3 flex items-center gap-3 ${m.is_available ? 'border-neutral-200' : 'border-neutral-200 opacity-50'}`}>
                <span className="text-2xl w-10 h-10 grid place-items-center bg-neutral-100 rounded-lg">{m.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{m.name}</p>
                  <p className="text-xs text-neutral-500 truncate">{m.description || m.category || '—'}</p>
                  <p className="text-emerald-700 font-semibold text-sm mt-0.5">{rupiah(m.price)}</p>
                </div>
                {m.is_available ? (
                  cart[m.id] ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button aria-label="kurangi" onClick={() => setQty(m.id, -1)} className="w-8 h-8 rounded-full border border-neutral-300 font-bold">−</button>
                      <span className="w-6 text-center font-semibold">{cart[m.id]}</span>
                      <button aria-label="tambah" onClick={() => setQty(m.id, +1)} className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold">+</button>
                    </div>
                  ) : (
                    <button onClick={() => setQty(m.id, +1)} className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-full px-4 py-2">
                      Tambah
                    </button>
                  )
                ) : (
                  <span className="text-xs text-neutral-400 shrink-0">Habis</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* bottom bar keranjang */}
      {cartCount > 0 && !checkoutOpen && (
        <div className="fixed bottom-0 inset-x-0 z-20 p-3 bg-white/95 backdrop-blur border-t border-neutral-200 shadow-[0_-4px_16px_rgba(0,0,0,.06)]">
          <button
            onClick={() => setCheckoutOpen(true)}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl py-3 flex items-center justify-between px-4"
          >
            <span>{cartCount} item · {rupiah(cartSubtotal + deliveryFee)}</span>
            <span>Checkout →</span>
          </button>
        </div>
      )}

      {/* sheet checkout */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true">
          <form
            onSubmit={placeOrder}
            className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-4 space-y-3 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Checkout</h3>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="text-neutral-400 text-sm">Tutup</button>
            </div>

            <ul className="text-sm divide-y divide-neutral-100">
              {cartLines.map((l) => (
                <li key={l.item.id} className="flex justify-between py-1.5">
                  <span>{l.item.emoji} {l.item.name} ×{l.qty}</span>
                  <span className="text-neutral-600">{rupiah(l.subtotal)}</span>
                </li>
              ))}
            </ul>
            <div className="text-sm space-y-0.5 border-t border-dashed border-neutral-200 pt-2">
              <div className="flex justify-between text-neutral-600"><span>Subtotal</span><span>{rupiah(cartSubtotal)}</span></div>
              <div className="flex justify-between text-neutral-600"><span>Ongkir drone</span><span>{rupiah(deliveryFee)}</span></div>
              <div className="flex justify-between font-bold"><span>Total</span><span>{rupiah(cartSubtotal + deliveryFee)}</span></div>
            </div>

            <div>
              <p className="text-sm font-medium mb-1">Lokasi antar — tap peta untuk pasang pin 📍</p>
              <LeafletMap
                height={220}
                pickupPinOnClick={(lat, lng) => {
                  setPin([lat, lng]);
                  setError('');
                }}
                points={pin ? [{ lat: pin[0], lng: pin[1], kind: 'destination' as const, label: 'Titik antar', emoji: '📍' }] : (merchant ? [{ lat: merchant.lat, lng: merchant.lng, kind: 'origin' as const, label: merchant.name, emoji: merchant.emoji }] : [])}
                showBounds
              />
              <p className={`text-xs mt-1 ${pin ? 'text-emerald-600' : 'text-neutral-400'}`}>
                {pin ? `Pin dipasang: ${pin[0].toFixed(5)}, ${pin[1].toFixed(5)}` : 'Belum ada pin. Tap di area kampus (garis putus-putus).'}
              </p>
            </div>

            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Patokan alamat (opsional, mis. depan Gedung M) "
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan untuk resto (opsional)"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-sm"
            />

            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
              Pembayaran <b>simulasi</b> — otomatis dianggap lunas saat pesanan dibuat.
            </div>

            {error && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-xl py-3"
            >
              {busy ? 'Memproses…' : `Bayar & Pesan · ${rupiah(cartSubtotal + deliveryFee)}`}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
