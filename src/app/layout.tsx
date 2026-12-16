import type { Metadata, Viewport } from 'next';
import './globals.css';
import './customer-marketplace.css';

export const metadata: Metadata = {
  title: 'GoDrone — Pesan makanan, kami terbangkan',
  description: 'Jelajahi restoran sekitar dan pesan makanan dengan pengantaran drone GoDrone.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
