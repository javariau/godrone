'use client';
// Tracking realtime: peta (resto, pin tujuan, drone bergerak) + timeline status.
// Subscribe UPDATE fleet_drones & transactions via Supabase Realtime.
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { createClient } from '@supabase/supabase-js';
import { rupiah, statusBadge, TX_STATUS_LABEL } from '@/lib/format';
import type { FleetDrone, Merchant, Transaction, TransactionItem } from '@/lib/types';

const LeafletMap = dynamic(() => import('@/components/LeafletMap'), {
  ssr: false,
  loading: () => <div className="h-72 rounded-xl bg-neutral-100 animate-pulse border border-neutral-200" />,
});

const supabase = createClient(
  (process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:3000/supabase/').replace(/\/?$/, '/'),
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-anon-key'
);

const FLOW = ['placed', 'preparing', 'ready', 'pickup', 'delivering', 'delivered'] as const;

export default function TrackClient({
  txn: initialTxn,
  merchant,
  items,
  drone: initialDrone,
}: {
  txn: Transaction;
  merchant: Merchant | null;
  items: TransactionItem[];
  drone: FleetDrone | null;
}) {
  const [txn, setTxn] = useState(initialTxn);
  const [drone, setDrone] = useState<FleetDrone | null>(initialDrone);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  const droneRef = useRef<FleetDrone | null>(initialDrone);
  const txnRef = useRef<Transaction>(initialTxn);
  useEffect(() => { droneRef.current = drone; }, [drone]);
  useEffect(() => { txnRef.current = txn; }, [txn]);

  async function fetchDrone(id: string) {
    const { data } = await supabase.from('fleet_drones').select('*').eq('id', id).maybeSingle();
    if (data) setDrone(data as FleetDrone);
  }

  // realtime subscriptions
  useEffect(() => {
    const channel = supabase.channel(`track-${txn.id}`);
    channel
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'transactions', filter: `id=eq.${txn.id}` }, (payload: any) => {
        setTxn((cur) => {
          const merged = { ...cur, ...payload.new };
          // drone baru ditugaskan? ambil datanya
          if (payload.new.drone_id && payload.new.drone_id !== cur.drone_id) {
            fetchDrone(payload.new.drone_id);
          }
          return merged;
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'fleet_drones' }, (payload: any) => {
        const row = payload.new;
        if (droneRef.current && row.id === droneRef.current.id) {
          setDrone({ ...droneRef.current, ...row });
        } else if (!droneRef.current && row.task_transaction_id === txnRef.current.id) {
          fetchDrone(row.id);
        }
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [txn.id]);

  // fallback poll ketika realtime belum tersubscribe
  useEffect(() => {
    const iv = setInterval(async () => {
      const { data: t } = await supabase.from('transactions').select('*').eq('id', txn.id).maybeSingle();
      if (t) setTxn((cur) => ({ ...cur, ...(t as Transaction) }));
      if (t?.drone_id) {
        const { data: d } = await supabase.from('fleet_drones').select('*').eq('id', t.drone_id).maybeSingle();
        if (d) setDrone(d as FleetDrone);
      }
    }, 5000);
    return () => clearInterval(iv);
  }, [txn.id]);

  const canCancel = ['placed', 'preparing'].includes(txn.status);

  async function cancel() {
    setCancelling(true);
    setError('');
    try {
      const res = await fetch(`/api/orders/${txn.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Dibatalkan pelanggan' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membatalkan');
      setTxn((cur) => ({ ...cur, status: 'cancelled' }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setCancelling(false);
    }
  }

  const points = useMemo(() => {
    const p: { lat: number; lng: number; kind: 'origin' | 'destination' | 'drone'; label: string; emoji?: string; flying?: boolean }[] = [];
    if (merchant) {
      p.push({ lat: merchant.lat, lng: merchant.lng, kind: 'origin', label: `${merchant.emoji} ${merchant.name}`, emoji: merchant.emoji });
    }
    p.push({ lat: txn.destination_lat, lng: txn.destination_lng, kind: 'destination', label: '📍 Titik antar', emoji: '📍' });
    if (drone && ['pickup', 'delivering', 'ready'].includes(txn.status)) {
      p.push({
        lat: Number(drone.lat), lng: Number(drone.lng), kind: 'drone',
        label: `🛸 ${drone.code} · baterai ${Math.round(drone.battery)}%`,
        flying: ['to_pickup', 'to_destination', 'returning'].includes(drone.status),
      });
    }
    return p;
  }, [merchant, drone, txn.status, txn.destination_lat, txn.destination_lng]);

  const stepIndex = FLOW.indexOf(txn.status as typeof FLOW[number]);

  return (
    <main className="min-h-dvh pb-10">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-neutral-200 px-4 py-3 flex items-center gap-3">
        <Link href="/" className="text-neutral-400 hover:text-neutral-700" aria-label="kembali">←</Link>
        <div className="flex-1 min-w-0">
          <h1 className="font-bold leading-tight">Pesanan {txn.code}</h1>
          <p className="text-xs text-neutral-500">{merchant?.name}</p>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full border shrink-0 ${statusBadge(txn.status)}`}>
          {TX_STATUS_LABEL[txn.status]}
        </span>
      </header>

      <div className="px-4 pt-3 space-y-4">
        <LeafletMap points={points} height={300} />

        {/* timeline */}
        <section className="bg-white rounded-xl border border-neutral-200 p-4">
          <h2 className="font-semibold text-sm mb-3">Status pesanan</h2>
          {txn.status === 'cancelled' ? (
            <p className="text-sm text-neutral-600">
              Pesanan dibatalkan{txn.cancel_reason ? ` — ${txn.cancel_reason}` : ''}.
            </p>
          ) : (
            <ol className="space-y-0">
              {FLOW.map((s, i) => {
                const done = i < stepIndex;
                const current = i === stepIndex;
                return (
                  <li key={s} className="flex items-start gap-3">
                    <div className="flex flex-col items-center">
                      <span className={`w-3 h-3 rounded-full mt-1 ${done ? 'bg-emerald-500' : current ? 'bg-emerald-600 ring-4 ring-emerald-100' : 'bg-neutral-300'}`} />
                      {i < FLOW.length - 1 && <span className={`w-0.5 h-6 ${done || current ? 'bg-emerald-400' : 'bg-neutral-200'}`} />}
                    </div>
                    <div className={current ? 'font-semibold text-sm' : done ? 'text-sm text-neutral-500' : 'text-sm text-neutral-300'}>
                      {TX_STATUS_LABEL[s]}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {drone && ['pickup', 'delivering'].includes(txn.status) && (
            <p className="mt-3 text-xs text-neutral-500 border-t border-dashed border-neutral-200 pt-2">
              🛸 Drone <b>{drone.code}</b> — baterai {Math.round(drone.battery)}%
            </p>
          )}
        </section>

        {/* rincian */}
        <section className="bg-white rounded-xl border border-neutral-200 p-4">
          <h2 className="font-semibold text-sm mb-2">Rincian</h2>
          <ul className="text-sm divide-y divide-neutral-100">
            {items.map((it) => (
              <li key={it.id} className="flex justify-between py-1.5">
                <span>{it.name} ×{it.qty}</span>
                <span className="text-neutral-600">{rupiah(it.subtotal)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 pt-2 border-t border-dashed border-neutral-200 text-sm space-y-0.5">
            <div className="flex justify-between text-neutral-600"><span>Subtotal</span><span>{rupiah(txn.subtotal)}</span></div>
            <div className="flex justify-between text-neutral-600"><span>Ongkir drone</span><span>{rupiah(txn.delivery_fee)}</span></div>
            <div className="flex justify-between font-bold"><span>Total (simulasi)</span><span>{rupiah(txn.total)}</span></div>
          </div>
          {txn.note && <p className="mt-2 text-xs text-neutral-500">Catatan: {txn.note}</p>}
        </section>

        {canCancel && (
          <div className="space-y-2">
            <button
              onClick={cancel}
              disabled={cancelling}
              className="w-full border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-50 rounded-xl py-2.5 text-sm font-semibold"
            >
              {cancelling ? 'Membatalkan…' : 'Batalkan pesanan'}
            </button>
            <p className="text-[11px] text-neutral-400 text-center">Pembatalan hanya bisa sebelum resto menyiapkan / drone terbang.</p>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      </div>
    </main>
  );
}
