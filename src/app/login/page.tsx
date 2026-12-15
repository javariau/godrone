'use client';
// /login — satu pintu untuk semua role. Redirect sesuai app_metadata.role.
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login gagal');
      router.replace(data.redirect || '/');
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Login gagal');
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh grid place-items-center px-4 py-10 bg-gradient-to-b from-emerald-50 to-neutral-50">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="text-5xl mb-2">🛸</div>
          <h1 className="text-2xl font-bold">FoodDrone</h1>
          <p className="text-sm text-neutral-500 mt-1">Pesan-antar makanan dengan drone — demo kuliah</p>
        </div>

        <form onSubmit={submit} className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-5 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium mb-1">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              placeholder="nama@email.com"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium mb-1">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg py-3 text-base transition"
          >
            {busy ? 'Memproses…' : 'Masuk'}
          </button>

          <p className="text-[11px] leading-4 text-neutral-400 text-center border-t border-dashed border-neutral-200 pt-3">
            Akun dibuat admin lewat dashboard Supabase.<br />
            Role ditentukan oleh <code>app_metadata.role</code> (user / merchant / admin).
          </p>
        </form>
      </div>
    </main>
  );
}
