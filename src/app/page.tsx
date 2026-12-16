// / — halaman pelanggan (role user). Belum login → render form login langsung
// (satu pintu, tanpa redirect); merchant/admin diarahkan ke dashboard masing-masing.
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import CatalogClient from './FoodGoCatalogClient';
import LoginPage from './login/page';

export default async function HomePage() {
  const session = await getSession();
  if (!session) return <LoginPage />;
  if (session.role === 'merchant') redirect('/mitra');
  if (session.role === 'admin') redirect('/admin');
  return <CatalogClient userName={session.full_name || session.email} />;
}
