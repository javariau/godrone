"use client";
// Dashboard admin: tabel drone (posisi realtime), pesanan, mitra.
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@supabase/supabase-js";
import {
  rupiah,
  statusBadge,
  TX_STATUS_LABEL,
  DRONE_STATUS_LABEL,
} from "@/lib/format";
import type { FleetDrone, Merchant, Transaction } from "@/lib/types";

const supabase = createClient(
  (
    process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:3000/supabase/"
  ).replace(/\/?$/, "/"),
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "local-anon-key",
);

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), {
  ssr: false,
  loading: () => (
    <div className="h-56 rounded-xl bg-neutral-100 animate-pulse border border-neutral-200" />
  ),
});

type Tab = "drones" | "orders" | "merchants";

export default function AdminClient({ userName }: { userName: string }) {
  const [tab, setTab] = useState<Tab>("drones");
  const [drones, setDrones] = useState<FleetDrone[]>([]);
  const [orders, setOrders] = useState<Transaction[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/data", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setDrones(d.drones || []);
      setOrders(d.orders || []);
      setMerchants(d.merchants || []);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel("admin")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "fleet_drones" },
        () => load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transactions" },
        () => load(),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") load();
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  async function droneAction(droneId: string, action: string) {
    setBusyId(droneId + action);
    setError("");
    try {
      const res = await fetch("/api/admin/drones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drone_id: droneId, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId("");
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const flying = drones.filter((d) =>
    ["to_pickup", "to_destination", "returning"].includes(d.status),
  );
  const mapPoints = drones.map((d) => ({
    lat: Number(d.lat),
    lng: Number(d.lng),
    kind: "drone" as const,
    label: `🛸 ${d.code} — ${DRONE_STATUS_LABEL[d.status] || d.status} · ${Math.round(d.battery)}%`,
    flying: ["to_pickup", "to_destination"].includes(d.status),
  }));

  return (
    <main className="min-h-dvh pb-10">
      <header className="sticky top-0 z-20 bg-neutral-900 text-white px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs opacity-60 truncate">{userName}</p>
            <h1 className="font-bold leading-tight">FoodDrone Admin 🛸</h1>
          </div>
          <button
            onClick={logout}
            className="text-xs bg-white/10 hover:bg-white/20 rounded-full px-3 py-1.5 shrink-0"
          >
            Keluar
          </button>
        </div>
        <nav className="mt-3 grid grid-cols-3 gap-1 bg-white/10 rounded-lg p-1">
          {(
            [
              ["drones", `Armada (${drones.length})`],
              ["orders", "Pesanan"],
              ["merchants", "Mitra"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-md py-1.5 text-xs sm:text-sm font-medium ${tab === t ? "bg-white text-neutral-900" : "text-white/70"}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {error && (
        <p
          role="alert"
          className="m-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}

      {!loaded ? (
        <p className="text-sm text-neutral-400 text-center py-10 animate-pulse">
          Memuat…
        </p>
      ) : tab === "drones" ? (
        <section className="px-4 pt-3 space-y-3">
          <LeafletMap points={mapPoints} height={240} />
          <p className="text-xs text-neutral-500 -mt-1">
            Posisi drone diperbarui otomatis (realtime) setiap drone bergerak.
          </p>
          {/* tabel scroll-x di mobile */}
          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[560px]">
                <thead>
                  <tr className="bg-neutral-50 text-left text-xs text-neutral-500 uppercase">
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Posisi</th>
                    <th className="px-3 py-2">Baterai</th>
                    <th className="px-3 py-2">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {drones.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-2 font-semibold whitespace-nowrap">
                        {d.code}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full border ${
                            ["to_pickup", "to_destination"].includes(d.status)
                              ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                              : d.status === "returning"
                                ? "bg-sky-50 text-sky-700 border-sky-200"
                                : d.status === "maintenance"
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {DRONE_STATUS_LABEL[d.status] || d.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-xs text-neutral-500 whitespace-nowrap">
                        {Number(d.lat).toFixed(4)}, {Number(d.lng).toFixed(4)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <div className="w-12 h-1.5 bg-neutral-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${d.battery > 50 ? "bg-emerald-500" : d.battery > 20 ? "bg-amber-500" : "bg-red-500"}`}
                              style={{ width: `${Math.min(100, d.battery)}%` }}
                            />
                          </div>
                          <span className="text-xs text-neutral-500">
                            {Math.round(d.battery)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1.5">
                          {d.status === "idle" && (
                            <button
                              onClick={() => droneAction(d.id, "maintenance")}
                              disabled={!!busyId}
                              className="text-xs border border-red-200 text-red-600 hover:bg-red-50 rounded-full px-2.5 py-1 disabled:opacity-50"
                            >
                              Maintenance
                            </button>
                          )}
                          {(d.status === "maintenance" ||
                            d.status === "charging") && (
                            <button
                              onClick={() => droneAction(d.id, "idle")}
                              disabled={!!busyId}
                              className="text-xs border border-emerald-200 text-emerald-700 hover:bg-emerald-50 rounded-full px-2.5 py-1 disabled:opacity-50"
                            >
                              Aktifkan
                            </button>
                          )}
                          {[
                            "to_pickup",
                            "to_destination",
                            "assigned",
                            "returning",
                          ].includes(d.status) && (
                            <button
                              onClick={() => droneAction(d.id, "recall")}
                              disabled={!!busyId}
                              className="text-xs border border-amber-200 text-amber-700 hover:bg-amber-50 rounded-full px-2.5 py-1 disabled:opacity-50"
                            >
                              Recall
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {drones.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-6 text-center text-sm text-neutral-400"
                      >
                        Belum ada drone. Jalankan seed.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {flying.length === 0 && (
            <p className="text-xs text-neutral-400">
              Semua drone idle di base.
            </p>
          )}
        </section>
      ) : tab === "orders" ? (
        <section className="px-4 pt-3">
          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="bg-neutral-50 text-left text-xs text-neutral-500 uppercase">
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Drone</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {orders.map((o) => {
                    const drone = drones.find((d) => d.id === o.drone_id);
                    return (
                      <tr key={o.id}>
                        <td className="px-3 py-2 font-semibold whitespace-nowrap">
                          {o.code}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full border ${statusBadge(o.status)}`}
                          >
                            {TX_STATUS_LABEL[o.status] || o.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-xs text-neutral-500">
                          {drone ? drone.code : "—"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {rupiah(o.total)}
                        </td>
                        <td className="px-3 py-2 text-xs text-neutral-500 whitespace-nowrap">
                          {new Date(o.created_at).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                      </tr>
                    );
                  })}
                  {orders.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-6 text-center text-sm text-neutral-400"
                      >
                        Belum ada pesanan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : (
        <section className="px-4 pt-3">
          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead>
                  <tr className="bg-neutral-50 text-left text-xs text-neutral-500 uppercase">
                    <th className="px-3 py-2">Resto</th>
                    <th className="px-3 py-2">Alamat</th>
                    <th className="px-3 py-2">Koordinat</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {merchants.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 font-semibold whitespace-nowrap">
                        {m.emoji} {m.name}
                      </td>
                      <td className="px-3 py-2 text-xs text-neutral-500">
                        {m.address || "—"}
                      </td>
                      <td className="px-3 py-2 text-xs text-neutral-500 whitespace-nowrap">
                        {m.lat.toFixed(4)}, {m.lng.toFixed(4)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full border ${m.is_active ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-neutral-100 text-neutral-500 border-neutral-200"}`}
                        >
                          {m.is_active ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {merchants.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-6 text-center text-sm text-neutral-400"
                      >
                        Belum ada resto.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
