// POST /api/sim/tick — dipanggil dari instrumentation (server) tiap interval;
// juga bisa dipanggil manual untuk demo. Menjalankan satu tick engine simulasi.
import { NextResponse } from 'next/server';
import { tick } from '@/lib/sim-engine';

export async function POST() {
  await tick(true);
  return NextResponse.json({ ok: true });
}
