'use client';
// Daftar pesanan aktif pelanggan di halaman utama + link ke halaman tracking.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { rupiah, statusBadge, TX_STATUS_LABEL } from '@/lib/format';
import type { Transaction } from '@/lib/types';

const supabase = createClient(
  (process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:3000/supabase/').replace(/\/?$/, '/'),
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-anon-key'
);

const ACTIVE = ['placed', 'preparing', 'ready', 'pickup', 'delivering'];

export default function ActiveOrders({ refreshKey, onChanged }: { refreshKey: number; onChanged?: () => void }) {
  const [orders, setOrders] = useState<Transaction[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/my/orders', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // realtime: status pesanan berubah → reload
  useEffect(() => {
    const channel = supabase
      .channel(`my-orders`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'transactions' }, () => load())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') load();
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  if (!loaded) return null;
  if (orders.length === 0) return null;

  const active = orders.filter((o) => ACTIVE.includes(o.status));
  const history = orders.filter((o) => !ACTIVE.includes(o.status)).slice(0, 5);

  return (
    <div className="space-y-3">
      {active.length > 0 && (
        <section>
          <h2 className="font-semibold mb-2">Pesanan berjalan</h2>
          <ul className="space-y-2">
            {active.map((o) => (
              <li key={o.id}>
                <Link href={`/track/${o.id}`} className="block bg-white rounded-xl border border-emerald-200 p-3 hover:border-emerald-400 transition">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{o.code}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${statusBadge(o.status)}`}>{TX_STATUS_LABEL[o.status]}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1 text-xs text-neutral-500">
                    <span>{rupiah(o.total)}</span>
                    <span className="text-emerald-700 font-medium">Lacak di peta →</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <details className="bg-white rounded-xl border border-neutral-200 p-3">
          <summary className="text-sm font-medium cursor-pointer">Riwayat ({history.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {history.map((o) => (
              <li key={o.id} className="flex items-center justify-between text-xs">
                <Link href={`/track/${o.id}`} className="text-neutral-600 hover:text-emerald-700">{o.code}</Link>
                <span className={`px-2 py-0.5 rounded-full border ${statusBadge(o.status)}`}>{TX_STATUS_LABEL[o.status]}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
