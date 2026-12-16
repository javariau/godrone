// Format bersama (client & server).
export function rupiah(n: number): string {
  return 'Rp' + Math.round(n).toLocaleString('id-ID');
}

export const TX_BADGE: Record<string, string> = {
  placed: 'bg-amber-100 text-amber-800 border-amber-200',
  preparing: 'bg-amber-100 text-amber-800 border-amber-200',
  ready: 'bg-sky-100 text-sky-800 border-sky-200',
  pickup: 'bg-sky-100 text-sky-800 border-sky-200',
  delivering: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  delivered: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  cancelled: 'bg-neutral-200 text-neutral-600 border-neutral-300',
};

export const TX_STATUS_LABEL: Record<string, string> = {
  placed: 'Menunggu konfirmasi',
  preparing: 'Disiapkan resto',
  ready: 'Siap dijemput',
  pickup: 'Drone menjemput',
  delivering: 'Sedang diantar',
  delivered: 'Terkirim',
  cancelled: 'Dibatalkan',
};

export const DRONE_STATUS_LABEL: Record<string, string> = {
  idle: 'Idle',
  assigned: 'Ditugaskan',
  to_pickup: 'Menuju resto',
  to_destination: 'Mengantar',
  returning: 'Kembali ke base',
  charging: 'Isi daya',
  maintenance: 'Maintenance',
};

export function statusBadge(status: string): string {
  return TX_BADGE[status] || 'bg-neutral-100 text-neutral-700 border-neutral-200';
}
