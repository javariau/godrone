// POST /api/admin/drones — admin: set status drone (maintenance/idle) & recall.
import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase-server";
import { getSession } from "@/lib/session";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session)
    return NextResponse.json(
      { error: "Silakan login dahulu" },
      { status: 401 },
    );
  if (session.role !== "admin")
    return NextResponse.json({ error: "Hanya admin" }, { status: 403 });

  let body: { drone_id?: string; action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body tidak valid" }, { status: 400 });
  }

  const sb = getServiceClient();
  const { data: drone } = await sb
    .from("fleet_drones")
    .select("*")
    .eq("id", body.drone_id || "")
    .maybeSingle();
  if (!drone)
    return NextResponse.json(
      { error: "Drone tidak ditemukan" },
      { status: 404 },
    );

  const now = new Date().toISOString();
  const sets: Record<string, unknown> = { updated_at: now };
  if (body.action === "maintenance") {
    if (["to_pickup", "to_destination"].includes(drone.status)) {
      return NextResponse.json(
        { error: "Drone sedang terbang; gunakan recall" },
        { status: 409 },
      );
    }
    sets.status = "maintenance";
  } else if (body.action === "idle") {
    if (drone.status !== "maintenance" && drone.status !== "charging") {
      return NextResponse.json(
        { error: "Drone tidak dalam kondisi maintenance/charging" },
        { status: 409 },
      );
    }
    sets.status = "idle";
  } else if (body.action === "recall") {
    if (
      !["to_pickup", "to_destination", "assigned", "returning"].includes(
        drone.status,
      )
    ) {
      return NextResponse.json(
        { error: "Drone tidak sedang bertugas" },
        { status: 409 },
      );
    }
    sets.status = "returning";
    sets.task_transaction_id = null;
    // bebaskan transaksi terkait agar bisa di-assign ulang bila masih ready
    if (drone.task_transaction_id) {
      await sb
        .from("transactions")
        .update({ drone_id: null, status: "ready" })
        .eq("id", drone.task_transaction_id)
        .in("status", ["pickup"]);
    }
  } else {
    return NextResponse.json({ error: "Aksi tidak dikenal" }, { status: 400 });
  }

  const { error } = await sb
    .from("fleet_drones")
    .update(sets)
    .eq("id", drone.id);
  if (error)
    return NextResponse.json(
      { error: "Gagal update drone: " + error.message },
      { status: 500 },
    );
  return NextResponse.json({ ok: true });
}
