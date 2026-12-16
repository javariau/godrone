// Tipe data bersama (sesuai skema supabase/schema.sql).
export type Role = "user" | "merchant" | "admin";

export type TxStatus =
  | "placed"
  | "preparing"
  | "ready"
  | "pickup"
  | "delivering"
  | "delivered"
  | "cancelled";

export type DroneStatus =
  | "idle"
  | "assigned"
  | "to_pickup"
  | "to_destination"
  | "returning"
  | "charging"
  | "maintenance";

export interface Merchant {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  lat: number;
  lng: number;
  emoji: string;
  is_active: boolean;
  created_at: string;
}

export interface MenuItem {
  id: string;
  merchant_id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  emoji: string;
  is_available: boolean;
  created_at: string;
}

export interface Transaction {
  id: string;
  code: string;
  user_id: string;
  merchant_id: string;
  drone_id: string | null;
  status: TxStatus;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  payment_status: string;
  destination_lat: number;
  destination_lng: number;
  address: string | null;
  note: string | null;
  placed_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  pickup_at: string | null;
  delivering_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
}

export interface TransactionItem {
  id: string;
  transaction_id: string;
  menu_item_id: string;
  name: string;
  price: number;
  qty: number;
  subtotal: number;
}

export interface FleetDrone {
  id: string;
  code: string;
  status: DroneStatus;
  lat: number;
  lng: number;
  battery: number;
  home_lat: number;
  home_lng: number;
  task_transaction_id: string | null;
  updated_at: string | null;
  created_at: string;
}

export interface OrderDetail extends Transaction {
  merchant?: Merchant;
  drone?: FleetDrone | null;
  items?: TransactionItem[];
}

export const TX_STATUS_LABEL: Record<TxStatus, string> = {
  placed: "Menunggu konfirmasi",
  preparing: "Disiapkan resto",
  ready: "Siap dijemput",
  pickup: "Drone menjemput",
  delivering: "Sedang diantar",
  delivered: "Terkirim",
  cancelled: "Dibatalkan",
};

export const DRONE_STATUS_LABEL: Record<DroneStatus, string> = {
  idle: "Idle",
  assigned: "Ditugaskan",
  to_pickup: "Menuju resto",
  to_destination: "Mengantar",
  returning: "Kembali ke base",
  charging: "Isi daya",
  maintenance: "Maintenance",
};

// Area operasi: Kampus Universitas Nusa Putra & Cisaat, Sukabumi
export const MAP_CENTER: [number, number] = [-6.9055, 106.8732];
export const MAP_BOUNDS: [[number, number], [number, number]] = [
  [-6.925, 106.855], // Batas Barat Daya (Cibolang - Cisaat Selatan)
  [-6.89, 106.895], // Batas Timur Laut (Cisaat Utara - Cibolang Kaler)
];
