import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase-server"; // Ganti dari getAnonClient ke getServiceClient
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (session.role !== "admin")
    return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const sb = getServiceClient(); // Gunakan service client (tanpa await jika fungsinya sinkron, sesuaikan dengan route drones)
  const [dronesRes, ordersRes, merchantsRes] = await Promise.all([
    sb.from("fleet_drones").select("*").order("code"),
    sb
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    sb.from("merchants").select("*").order("created_at"),
  ]);

  return NextResponse.json({
    drones: dronesRes.data || [],
    orders: ordersRes.data || [],
    merchants: merchantsRes.data || [],
  });
}
