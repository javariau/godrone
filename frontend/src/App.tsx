import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Store, UtensilsCrossed, ClipboardList, Plane, ReceiptText,
  BarChart3, Users, Settings, LogOut, Search, Bell, ChevronDown, Plus,
  Pencil, Trash2, X, Check, LoaderCircle, AlertCircle, TrendingUp, PackageCheck,
} from 'lucide-react'
import './merchant.css'
import './auth.css'
import { apiUrl, supabase } from './lib/supabase'
import { portal, type Delivery, type Merchant, type MerchantAccess, type MenuItem, type Transaction } from './services/merchantPortal'

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/restaurant/profile', label: 'Restoran', icon: Store },
  { to: '/menu', label: 'Menu', icon: UtensilsCrossed },
  { to: '/orders', label: 'Pesanan', icon: ClipboardList },
  { to: '/deliveries', label: 'Pengiriman', icon: Plane },
  { to: '/transactions', label: 'Transaksi', icon: ReceiptText },
  { to: '/reports', label: 'Laporan', icon: BarChart3 },
  { to: '/staff', label: 'Staf', icon: Users },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
]

function LoadingState({ label = 'Memuat data...' }: { label?: string }) {
  return <div className="portal-loading"><LoaderCircle className="spin" size={22} /> {label}</div>
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="portal-empty"><PackageCheck size={28} /><strong>{title}</strong><span>{text}</span></div>
}

function ErrorState({ error }: { error: string }) {
  return <div className="portal-error" role="alert"><AlertCircle size={18} /> {error}</div>
}

function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="19" height="19">
    <path fill="#4285F4" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12S17.4 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34 6 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
    <path fill="#34A853" d="M24 44c5.4 0 10.1-2 13.5-5.3l-6.2-5.2C29.6 35.1 26.9 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.4 39.6 16.2 44 24 44z" />
    <path fill="#FBBC05" d="M12.7 28c-.5-1.3-.7-2.6-.7-4s.3-2.7.7-4l-6.5-5C4.8 17.4 4 20.6 4 24s.8 6.6 2.2 9l6.5-5z" />
    <path fill="#EA4335" d="M24 12c3 0 5.7 1.1 7.9 3.1l5.8-5.7C34.2 6 29.4 4 24 4 16.2 4 9.4 8.4 6.2 15l6.5 5C14.4 15.3 18.8 12 24 12z" />
  </svg>
}

function LoginPage({ onAuthenticated, authMessage }: { onAuthenticated?: (rows: MerchantAccess[]) => void; authMessage?: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const signInWithGoogle = async () => {
    if (!supabase) { setError('Supabase belum dikonfigurasi'); return }
    setLoading(true); setError('')
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/dashboard`,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (oauthError) throw oauthError
    } catch (oauthError) {
      setError(oauthError instanceof Error ? oauthError.message : 'Login Google belum dapat diproses.')
      setLoading(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true); setError('')
    if (!supabase) { setError('Supabase belum dikonfigurasi'); setLoading(false); return }
    let sessionEstablished = false
    try {
      const response = await fetch(`${apiUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      const result = await response.json() as { error?: string; access_token?: string; refresh_token?: string }
      if (!response.ok || !result.access_token || !result.refresh_token) throw new Error(result.error || 'Login gagal.')
      const { error: sessionError } = await supabase.auth.setSession({ access_token: result.access_token, refresh_token: result.refresh_token })
      if (sessionError) throw sessionError
      sessionEstablished = true
      const rows = await portal.getMerchantAccess()
      if (!rows.length) {
        await supabase.auth.signOut()
        setError('Akun belum ditautkan ke restoran. Hubungi pengelola untuk mendapat akses merchant.')
        return
      }
      onAuthenticated?.(rows)
      navigate('/dashboard')
    } catch (err) {
      if (sessionEstablished) await supabase.auth.signOut()
      setError(err instanceof Error ? err.message : 'Login belum dapat diproses.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="portal-brand"><span className="brand-symbol"><Plane size={20} /></span><div><strong>FOOD DRONE</strong><small>RESTAURANT PORTAL</small></div></div>
        <div className="login-copy"><span>Merchant access</span><h1>Kelola restoran Anda</h1><p>Masuk untuk mengelola menu, pesanan, dan performa merchant.</p></div>
        <form onSubmit={submit} className="login-form">
          <label>Username atau email<input autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required maxLength={254} placeholder="username atau nama@email.com" /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="Masukkan password" /></label>
          {new URLSearchParams(location.search).get('verified') === '1' && <p className="auth-feedback success">Email berhasil diverifikasi. Silakan masuk.</p>}
          {new URLSearchParams(location.search).get('registered') === '1' && <p className="auth-feedback">Akun dibuat. Periksa email untuk verifikasi sebelum masuk.</p>}
          {error && <ErrorState error={error} />}
          <button className="primary-button" disabled={loading}>{loading ? 'Memproses...' : 'Masuk'} <span>→</span></button>
        </form>
        <div className="auth-divider"><span>atau</span></div>
        <button type="button" className="google-button" onClick={signInWithGoogle} disabled={loading}><GoogleMark /> Lanjutkan dengan Google</button>
        {authMessage && <div className="auth-feedback">{authMessage}</div>}
        <p className="auth-links">Belum punya akun? <Link to="/register">Daftar</Link></p>
      </section>
      <aside className="login-visual"><div className="login-orb" /><div className="login-visual-card"><Plane size={38} /><strong>Selamat datang di<br />Food Drone Merchant Portal</strong><span>Operasional yang rapi. Pesanan yang terpantau.</span></div></aside>
    </main>
  )
}

function RegisterPage() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (password !== confirmation) { setError('Konfirmasi password tidak sama.'); return }
    setLoading(true)
    try {
      const response = await fetch(`${apiUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), email: email.trim(), phone: phone.trim(), password }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Pendaftaran gagal.')
      navigate('/login?registered=1')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pendaftaran belum dapat diproses.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel register-panel">
        <div className="portal-brand"><span className="brand-symbol"><Plane size={20} /></span><div><strong>FOOD DRONE</strong><small>RESTAURANT PORTAL</small></div></div>
        <div className="login-copy"><span>Merchant access</span><h1>Buat akun</h1><p>Daftar untuk mengelola restoran Anda.</p></div>
        <form onSubmit={submit} className="login-form">
          <label>Username<input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" title="Gunakan huruf, angka, atau garis bawah." /></label>
          <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} /></label>
          <label>Nomor HP<input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required maxLength={24} placeholder="+628123456789" /></label>
          <label>Password<input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={128} /></label>
          <label>Ulangi password<input type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required minLength={8} maxLength={128} /></label>
          {error && <ErrorState error={error} />}
          <button className="primary-button" disabled={loading}>{loading ? 'Membuat akun...' : 'Daftar'}</button>
        </form>
        <p className="auth-links">Sudah punya akun? <Link to="/login">Masuk</Link></p>
      </section>
      <aside className="login-visual"><div className="login-orb" /><div className="login-visual-card"><Plane size={38} /><strong>Mulai kelola<br />restoran Anda</strong><span>Verifikasi email diperlukan sebelum masuk.</span></div></aside>
    </main>
  )
}

function PortalShell({ access, merchant, onMerchantChange, children }: { access: MerchantAccess[]; merchant: Merchant; onMerchantChange: (merchant: Merchant) => void; children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [merchantMenu, setMerchantMenu] = useState(false)

  const logout = async () => {
    await supabase?.auth.signOut()
    navigate('/login')
  }

  return (
    <div className="portal-shell">
      <aside className="sidebar">
        <div className="portal-brand sidebar-brand"><span className="brand-symbol"><Plane size={18} /></span><div><strong>FOOD DRONE</strong><small>MERCHANT PORTAL</small></div></div>
        <nav>
          {navItems.map((item) => <NavLink key={item.to} to={item.to} onMouseEnter={() => portal.prefetchTab(item.to, merchant.id)} onFocus={() => portal.prefetchTab(item.to, merchant.id)} className={({ isActive }) => isActive ? 'active' : ''}><item.icon size={18} /><span>{item.label}</span></NavLink>)}
        </nav>
        <button className="sidebar-logout" onClick={logout}><LogOut size={18} /><span>Keluar</span></button>
      </aside>

      <section className="portal-main">
        <header className="portal-topbar">
          <div className="mobile-title"><strong>Food Drone</strong></div>
          <label className="topbar-search"><Search size={16} /><input placeholder="Cari pesanan atau menu..." /></label>
          <div className="topbar-actions">
            <button className="topbar-icon" aria-label="Notifikasi"><Bell size={18} /></button>
            <button className="merchant-switcher" onClick={() => setMerchantMenu(!merchantMenu)}>
              <span className="merchant-avatar"><Store size={17} /></span><span><small>Merchant aktif</small><strong>{merchant.name}</strong></span><ChevronDown size={15} />
            </button>
            {merchantMenu && <div className="merchant-menu">{access.map((item) => <button key={item.id} onClick={() => { onMerchantChange(item.merchants); setMerchantMenu(false) }}>{item.merchants.name}{item.role && <small>{item.role}</small>}</button>)}</div>}
          </div>
        </header>
        <main className="portal-content" key={location.pathname}>{children}</main>
      </section>
    </div>
  )
}

function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}

function DashboardPage({ merchant }: { merchant: Merchant }) {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([portal.getTransactions(merchant.id), portal.getMenu(merchant.id)])
      .then(([tx, menu]) => { if (active) { setTransactions(tx); setMenu(menu) } })
      .catch((err) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [merchant.id])

  if (loading) return <LoadingState label="Memuat ringkasan restoran..." />
  if (error) return <ErrorState error={error} />

  const today = new Date().toISOString().slice(0, 10)
  const todayOrders = transactions.filter((item) => item.created_at.slice(0, 10) === today)
  const revenue = transactions.reduce((sum, item) => sum + item.total, 0)
  const statusCount = (status: string) => transactions.filter((item) => item.status === status).length
  const cards = [
    ['Pesanan hari ini', todayOrders.length, ClipboardList],
    ['Pesanan baru', statusCount('placed'), PackageCheck],
    ['Sedang diproses', statusCount('preparing'), TrendingUp],
    ['Pesanan selesai', statusCount('delivered'), Check],
  ] as const

  return <>
    <PageHeader title="Dashboard" subtitle={`Ringkasan operasional ${merchant.name}`} />
    <div className="stats-grid">{cards.map(([label, value, Icon]) => <article className="stat-card" key={label}><div><span>{label}</span><strong>{value}</strong></div><span className="stat-icon"><Icon size={19} /></span></article>)}</div>
    <div className="dashboard-grid">
      <section className="panel sales-panel"><div className="panel-header"><div><span>Performa penjualan</span><strong>{revenue.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</strong></div></div><div className="sales-bars">{[35,48,42,68,54,78,62].map((height, index) => <div key={index}><span style={{ height: `${height}%` }} /><small>{['Sen','Sel','Rab','Kam','Jum','Sab','Min'][index]}</small></div>)}</div></section>
      <section className="panel"><div className="panel-header"><div><span>Menu restoran</span><strong>{menu.length} menu</strong></div></div>{menu.length ? <div className="compact-list">{menu.slice(0, 5).map((item) => <div key={item.id}><span className="food-icon"><UtensilsCrossed size={16} /></span><div><strong>{item.name}</strong><small>{item.is_available ? 'Tersedia' : 'Tidak tersedia'}</small></div><b>{item.price.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</b></div>)}</div> : <EmptyState title="Belum ada menu" text="Tambahkan menu pertama restoran Anda." />}</section>
    </div>
    <section className="panel"><div className="panel-header"><div><span>Pesanan terbaru</span><strong>{transactions.length} pesanan</strong></div></div>{transactions.length ? <OrderTable transactions={transactions.slice(0, 8)} /> : <EmptyState title="Belum ada pesanan" text="Pesanan merchant akan muncul di sini." />}</section>
  </>
}

function OrderTable({ transactions }: { transactions: Transaction[] }) {
  const { itemSummaries, customerNames } = useTransactionDetails(transactions)
  return <div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Pelanggan</th><th>Status</th><th>Pesanan</th><th>Total</th><th>Pembayaran</th><th>Waktu</th></tr></thead><tbody>{transactions.map((item) => <tr key={item.id}><td><strong>{item.code}</strong></td><td>{customerNames[item.user_id] ?? 'Pelanggan'}</td><td><StatusBadge status={item.status} /></td><td>{itemSummaries[item.id] ?? '-'}</td><td>{item.total.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</td><td><StatusBadge status={item.payment_status} /></td><td>{new Date(item.created_at).toLocaleString('id-ID')}</td></tr>)}</tbody></table></div>
}

function useTransactionDetails(transactions: Transaction[]) {
  const [itemSummaries, setItemSummaries] = useState<Record<string, string>>({})
  const [customerNames, setCustomerNames] = useState<Record<string, string>>({})
  const transactionIds = transactions.map((item) => item.id).join(',')
  const userIds = [...new Set(transactions.map((item) => item.user_id))].join(',')

  useEffect(() => {
    let active = true
    if (!transactionIds) {
      setItemSummaries({})
      setCustomerNames({})
      return () => { active = false }
    }
    Promise.all([
      portal.getTransactionItems(transactionIds.split(',')),
      portal.getCustomer(userIds.split(',')),
    ]).then(([rows, users]) => {
      if (!active) return
      const summaries: Record<string, string[]> = {}
      rows.forEach((row: { transaction_id: string; name: string; qty: number }) => {
        summaries[row.transaction_id] ??= []
        summaries[row.transaction_id].push(`${row.name} × ${row.qty}`)
      })
      setItemSummaries(Object.fromEntries(Object.entries(summaries).map(([id, names]) => [id, names.join(', ')])))
      setCustomerNames(Object.fromEntries(users.map((user: { id: string; full_name?: string | null; phone?: string | null }) => [user.id, user.full_name || user.phone || 'Pelanggan'])))
    }).catch(() => {
      if (active) { setItemSummaries({}); setCustomerNames({}) }
    })
    return () => { active = false }
  }, [transactionIds, userIds])

  return { itemSummaries, customerNames }
}

function StatusBadge({ status }: { status: string }) {
  const label: Record<string, string> = { placed: 'Pesanan baru', preparing: 'Sedang diproses', ready: 'Siap diambil', pickup: 'Sudah diambil', delivering: 'Dalam perjalanan', delivered: 'Terkirim', cancelled: 'Dibatalkan', paid: 'Lunas', unpaid: 'Belum dibayar', awaiting_assignment: 'Menunggu drone', assigned: 'Drone ditugaskan', drone_preparing: 'Drone disiapkan', picked_up: 'Sudah diambil', in_transit: 'Dalam perjalanan', failed: 'Pengiriman gagal', returned: 'Drone kembali', available: 'Tersedia', unavailable: 'Tidak tersedia' }
  return <span className={`status-badge status-${status}`}>{label[status] ?? status}</span>
}

function RestaurantPage({ merchant, onUpdated }: { merchant: Merchant; onUpdated: (merchant: Merchant) => void }) {
  const [form, setForm] = useState(merchant)
  const [saving, setSaving] = useState(false); const [message, setMessage] = useState('')
  useEffect(() => setForm(merchant), [merchant])
  const submit = async (event: FormEvent) => { event.preventDefault(); setSaving(true); setMessage(''); try { const updated = await portal.updateMerchant(merchant.id, form); onUpdated(updated); setMessage('Profil restoran berhasil diperbarui.') } catch (err: any) { setMessage(err.message) } finally { setSaving(false) } }
  return <><PageHeader title="Profil Restoran" subtitle="Kelola informasi yang ditampilkan merchant" /><form className="panel form-panel" onSubmit={submit}><div className="restaurant-cover"><span><Store size={26} /></span><div><strong>{merchant.name}</strong><small>{merchant.is_active ? 'Restoran aktif' : 'Restoran tidak aktif'}</small></div></div><div className="form-grid"><label>Nama restoran<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label><label>Alamat<textarea value={form.address ?? ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label><label>Deskripsi<textarea value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label><label>Latitude<input type="number" step="any" value={form.lat} onChange={(e) => setForm({ ...form, lat: Number(e.target.value) })} /></label><label>Longitude<input type="number" step="any" value={form.lng} onChange={(e) => setForm({ ...form, lng: Number(e.target.value) })} /></label></div>{message && <div className="form-message">{message}</div>}<button className="primary-button" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan perubahan'} <Check size={17} /></button></form></>
}

function MenuPage({ merchant }: { merchant: Merchant }) {
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState<MenuItem | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let active = true
    setError('')
    if (page === 0) setLoading(true)
    else setLoadingMore(true)
    portal.getMenuPage(merchant.id, page, search).then((result) => {
      if (!active) return
      setMenu((current) => page === 0 ? result.rows : [...current, ...result.rows])
      setHasMore(result.hasMore)
    }).catch((err) => { if (active) setError(err.message) }).finally(() => {
      if (active) { setLoading(false); setLoadingMore(false) }
    })
    return () => { active = false }
  }, [merchant.id, page, search, reloadKey])

  const remove = async (item: MenuItem) => {
    if (!confirm(`Hapus menu ${item.name}?`)) return
    try {
      await portal.deleteMenu(item.id, merchant.id)
      setPage(0); setMenu([]); setReloadKey((key) => key + 1)
    } catch (err: any) { setError(err.message) }
  }

  const changeSearch = (value: string) => {
    setSearch(value)
    setPage(0)
    setMenu([])
  }

  return <><PageHeader title="Menu" subtitle={`Kelola makanan ${merchant.name}`} action={<button className="primary-button" onClick={() => { setEditing(null); setModal(true) }}><Plus size={17} /> Tambah menu</button>} /><section className="panel"><div className="table-toolbar"><label><Search size={15} /><input value={search} onChange={(e) => changeSearch(e.target.value)} placeholder="Cari nama menu" /></label><span>{menu.length} menu dimuat</span></div>{error ? <ErrorState error={error} /> : menu.length ? <><div className="menu-table"><table><thead><tr><th>Menu</th><th>Kategori</th><th>Harga</th><th>Persiapan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{menu.map((item) => <tr key={item.id}><td><div className="menu-name"><span>{item.image_url ? <img src={item.image_url} alt="" style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 9 }} /> : <span aria-hidden="true">{item.emoji || '🍛'}</span>}</span><div><strong>{item.name}</strong><small>{item.description || 'Tanpa deskripsi'}</small></div></div></td><td>{item.category || '-'}</td><td>{item.price.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</td><td>{item.preparation_time_minutes ? `${item.preparation_time_minutes} menit` : '-'}</td><td><StatusBadge status={item.is_available ? 'available' : 'unavailable'} /></td><td><button className="row-action" aria-label={`Edit ${item.name}`} onClick={() => { setEditing(item); setModal(true) }}><Pencil size={15} /></button><button className="row-action danger" aria-label={`Hapus ${item.name}`} onClick={() => remove(item)}><Trash2 size={15} /></button></td></tr>)}</tbody></table></div>{hasMore && <div className="load-more-row"><button className="secondary-button" disabled={loadingMore} onClick={() => setPage((value) => value + 1)}>{loadingMore ? 'Memuat...' : 'Muat lainnya'}</button></div>}</> : loading ? <LoadingState label="Memuat menu..." /> : <EmptyState title="Menu belum tersedia" text="Tambahkan menu atau ubah kata pencarian." />}</section>{modal && <MenuModal merchant={merchant} item={editing} onClose={() => setModal(false)} onSaved={() => { setModal(false); setPage(0); setMenu([]); setReloadKey((key) => key + 1) }} />}</>
}

function MenuModal({ merchant, item, onClose, onSaved }: { merchant: Merchant; item: MenuItem | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: item?.name ?? '', description: item?.description ?? '', price: item?.price ?? 0, category: item?.category ?? '', emoji: item?.emoji ?? '🍛', image_url: item?.image_url ?? '', preparation_time_minutes: item?.preparation_time_minutes ?? 0, is_available: item?.is_available ?? true })
  const [saving, setSaving] = useState(false); const [error, setError] = useState('')
  const submit = async (event: FormEvent) => { event.preventDefault(); setSaving(true); setError(''); try { await portal.upsertMenu(merchant.id, form, item?.id); onSaved() } catch (err: any) { setError(err.message) } finally { setSaving(false) } }
  return <div className="modal-backdrop"><section className="modal"><button className="modal-close" onClick={onClose}><X size={18} /></button><h2>{item ? 'Edit menu' : 'Tambah menu'}</h2><form onSubmit={submit}><div className="form-grid"><label>Nama menu<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label><label>Harga<input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} required /></label><label>Kategori<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label><label>Emoji<input value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} maxLength={8} /></label><label>URL foto<input type="url" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://..." /></label><label>Waktu persiapan (menit)<input type="number" min="0" value={form.preparation_time_minutes} onChange={(e) => setForm({ ...form, preparation_time_minutes: Number(e.target.value) })} /></label><label className="toggle-label"><span>Ketersediaan</span><input type="checkbox" checked={form.is_available} onChange={(e) => setForm({ ...form, is_available: e.target.checked })} /><i /></label><label className="full-field">Deskripsi<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label></div>{error && <ErrorState error={error} />}<div className="modal-actions"><button type="button" onClick={onClose}>Batal</button><button className="primary-button" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button></div></form></section></div>
}

function OrdersPage({ merchant }: { merchant: Merchant }) {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    let active = true
    setError('')
    if (page === 0) setLoading(true)
    else setLoadingMore(true)
    portal.getTransactionPage(merchant.id, page, filter).then((result) => {
      if (!active) return
      setTransactions((current) => page === 0 ? result.rows : [...current, ...result.rows])
      setHasMore(result.hasMore)
    }).catch((err) => { if (active) setError(err.message) }).finally(() => {
      if (active) { setLoading(false); setLoadingMore(false) }
    })
    return () => { active = false }
  }, [merchant.id, page, filter])

  const updateStatus = async (transaction: Transaction, status: string) => {
    setUpdatingId(transaction.id); setError('')
    try {
      const updated = await portal.updateTransactionStatus(transaction.id, merchant.id, status)
      setTransactions((current) => current.map((item) => item.id === updated.id ? updated : item).filter((item) => filter === 'all' || item.status === filter))
    } catch (err: any) { setError(err.message) } finally { setUpdatingId(null) }
  }

  const changeFilter = (value: string) => {
    setFilter(value)
    setPage(0)
    setTransactions([])
  }
  const { itemSummaries, customerNames } = useTransactionDetails(transactions)
  return <><PageHeader title="Pesanan" subtitle="Kelola pesanan dari masuk hingga terkirim" /><section className="panel"><div className="order-filters">{[['all','Semua'],['placed','Pesanan baru'],['preparing','Diproses'],['ready','Siap diambil'],['pickup','Sudah diambil'],['delivering','Dalam perjalanan'],['delivered','Terkirim'],['cancelled','Dibatalkan']].map(([value,label]) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => changeFilter(value)}>{label}</button>)}</div>{error && <ErrorState error={error} />}{transactions.length ? <div className="order-cards">{transactions.map((item) => <article key={item.id}><div className="order-card-head"><div><strong>#{item.code}</strong><small>{new Date(item.created_at).toLocaleString('id-ID')}</small></div><StatusBadge status={item.status} /></div><p><strong>{customerNames[item.user_id] ?? 'Pelanggan'}</strong><br />{itemSummaries[item.id] ?? 'Detail item belum tersedia'}</p>{item.address && <small>{item.address}</small>}<div className="order-card-values"><span><small>Total</small><strong>{item.total.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</strong></span><span><small>Pembayaran</small><strong>{item.payment_status}</strong></span></div><div className="order-actions">{item.status === 'placed' && <><button className="secondary-button" disabled={updatingId === item.id} onClick={() => updateStatus(item, 'cancelled')}>Tolak pesanan</button><button className="primary-button" disabled={updatingId === item.id} onClick={() => updateStatus(item, 'preparing')}>{updatingId === item.id ? 'Menyimpan...' : 'Terima pesanan'}</button></>}{item.status === 'preparing' && <button className="primary-button" disabled={updatingId === item.id} onClick={() => updateStatus(item, 'ready')}>{updatingId === item.id ? 'Menyimpan...' : 'Siapkan selesai'}</button>}{item.status === 'ready' && <button className="primary-button" disabled={updatingId === item.id} onClick={() => updateStatus(item, 'pickup')}>{updatingId === item.id ? 'Menyimpan...' : 'Konfirmasi sudah diambil'}</button>}{item.status === 'pickup' && <div className="order-next-step">Menunggu drone memulai pengantaran</div>}{item.status === 'delivering' && <div className="order-next-step">Pesanan sedang menuju pelanggan</div>}{item.status === 'delivered' && <div className="order-next-step">Pesanan telah diterima pelanggan</div>}{item.status === 'cancelled' && <div className="order-next-step">Pesanan ini dibatalkan</div>}</div></article>)}</div> : loading ? <LoadingState label="Memuat pesanan..." /> : !error && <EmptyState title="Tidak ada pesanan" text="Tidak ada transaksi pada filter ini." />}{hasMore && <div className="load-more-row"><button className="secondary-button" disabled={loadingMore} onClick={() => setPage((value) => value + 1)}>{loadingMore ? 'Memuat...' : 'Muat pesanan lainnya'}</button></div>}</section></>
}

function SimpleTransactions({ merchant }: { merchant: Merchant }) {
  const [rows, setRows] = useState<Transaction[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    if (page === 0) setLoading(true)
    else setLoadingMore(true)
    portal.getTransactionPage(merchant.id, page).then((result) => {
      if (!active) return
      setRows((current) => page === 0 ? result.rows : [...current, ...result.rows])
      setHasMore(result.hasMore)
    }).catch((err) => { if (active) setError(err.message) }).finally(() => {
      if (active) { setLoading(false); setLoadingMore(false) }
    })
    return () => { active = false }
  }, [merchant.id, page])
  return <><PageHeader title="Transaksi" subtitle="Riwayat transaksi merchant" /><section className="panel">{error ? <ErrorState error={error} /> : rows.length ? <><OrderTable transactions={rows} />{hasMore && <div className="load-more-row"><button className="secondary-button" disabled={loadingMore} onClick={() => setPage((value) => value + 1)}>{loadingMore ? 'Memuat...' : 'Muat transaksi lainnya'}</button></div>}</> : loading ? <LoadingState label="Memuat transaksi..." /> : <EmptyState title="Belum ada transaksi" text="Transaksi merchant belum tersedia." />}</section></>
}

function DeliveriesPage({ merchant }: { merchant: Merchant }) {
  const [rows, setRows] = useState<Delivery[]>([])
  const [transactions, setTransactions] = useState<Record<string, Transaction>>({})
  const [drones, setDrones] = useState<Record<string, { code: string; status: string; battery: number }>>({})
  const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true); setError('')
      try {
        const orders = await portal.getTransactions(merchant.id)
        const deliveries = await portal.getDeliveries(orders.map((order) => order.id))
        const droneRows = await portal.getDronesByIds([...new Set(deliveries.map((delivery) => delivery.drone_id).filter((id): id is string => Boolean(id)))])
        if (!active) return
        setRows(deliveries)
        setTransactions(Object.fromEntries(orders.map((order) => [order.id, order])))
        setDrones(Object.fromEntries(droneRows.map((drone: { id: string; code: string; status: string; battery: number }) => [drone.id, drone])))
      } catch (err: any) {
        if (active) setError(err.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [merchant.id])
  const assignedDrones = Object.values(drones)
  return <><PageHeader title="Pengiriman" subtitle="Pantau status delivery dan drone untuk pesanan restoran" />{loading ? <LoadingState /> : error ? <ErrorState error={error} /> : <div className="dashboard-grid"><section className="panel"><div className="panel-header"><div><span>Pengiriman pesanan</span><strong>{rows.length} pengiriman</strong></div></div>{rows.length ? <div className="table-wrap"><table><thead><tr><th>Pesanan</th><th>Tujuan</th><th>Status delivery</th><th>Drone</th><th>Estimasi tiba</th></tr></thead><tbody>{rows.map((delivery) => { const order = transactions[delivery.transaction_id]; const drone = delivery.drone_id ? drones[delivery.drone_id] : null; return <tr key={delivery.id}><td><strong>{order?.code ?? '-'}</strong></td><td>{order?.address || `${delivery.destination_latitude.toFixed(5)}, ${delivery.destination_longitude.toFixed(5)}`}</td><td><StatusBadge status={delivery.delivery_status} /></td><td>{drone ? <><strong>{drone.code}</strong><br /><small>{drone.status} · Baterai {drone.battery}%</small></> : 'Belum ditugaskan'}</td><td>{delivery.estimated_arrival ? new Date(delivery.estimated_arrival).toLocaleString('id-ID') : '-'}</td></tr> })}</tbody></table></div> : <EmptyState title="Belum ada data pengiriman" text="Pengiriman pesanan merchant akan muncul setelah data delivery dibuat." />}</section><section className="panel"><div className="panel-header"><div><span>Drone yang digunakan</span><strong>{assignedDrones.length} unit</strong></div></div>{assignedDrones.length ? <div className="compact-list">{assignedDrones.map((drone) => <div key={drone.code}><span className="food-icon"><Plane size={16} /></span><div><strong>{drone.code}</strong><small>{drone.status} · Baterai {drone.battery}%</small></div></div>)}</div> : <EmptyState title="Belum ada drone ditugaskan" text="Drone hanya tampil di sini jika terhubung ke delivery pesanan restoran." />}</section></div>}</>
}

function ReportsPage({ merchant }: { merchant: Merchant }) {
  const [rows, setRows] = useState<Transaction[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  useEffect(() => { portal.getTransactions(merchant.id).then(setRows).catch((err) => setError(err.message)).finally(() => setLoading(false)) }, [merchant.id])
  const sales = rows.reduce((sum, item) => sum + item.total, 0)
  return <><PageHeader title="Laporan" subtitle="Ringkasan performa merchant" />{loading ? <LoadingState /> : error ? <ErrorState error={error} /> : <><div className="stats-grid"><article className="stat-card"><div><span>Total pesanan</span><strong>{rows.length}</strong></div><span className="stat-icon"><ClipboardList size={19} /></span></article><article className="stat-card"><div><span>Total penjualan</span><strong>{sales.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</strong></div><span className="stat-icon"><TrendingUp size={19} /></span></article></div><section className="panel"><div className="panel-header"><div><span>Riwayat transaksi</span><strong>{rows.length} data</strong></div></div>{rows.length ? <OrderTable transactions={rows} /> : <EmptyState title="Belum ada laporan" text="Data transaksi belum tersedia." />}</section></>}</>
}

function StaffPage() { return <><PageHeader title="Staf" subtitle="Anggota dan hak akses merchant" /><section className="panel"><EmptyState title="Data staf belum dapat ditampilkan" text="Gunakan merchant_users setelah relasi staf dan kebijakan RLS diverifikasi." /></section></> }
function SettingsPage({ merchant }: { merchant: Merchant }) { return <><PageHeader title="Pengaturan" subtitle="Pengaturan akun dan portal" /><section className="panel settings-panel"><div><Store size={20} /><span><strong>{merchant.name}</strong><small>Merchant aktif</small></span></div><div><Users size={20} /><span><strong>Akses merchant</strong><small>Dikelola melalui merchant_users</small></span></div></section></> }

function ProtectedPortal() {
  const [access, setAccess] = useState<MerchantAccess[]>([]); const [merchant, setMerchant] = useState<Merchant | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    portal.getMerchantAccess().then((rows) => { if (!active) return; setAccess(rows); if (rows[0]?.merchants) setMerchant(rows[0].merchants); if (!rows.length) setError('Akun Anda tidak memiliki akses ke merchant mana pun.') }).catch((err) => { if (active) setError(err.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  if (loading) return <LoadingState />
  if (error) return <div className="panel"><ErrorState error={error} /></div>
  if (!merchant) return <Navigate to="/login" />
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage onAuthenticated={(rows) => { setAccess(rows); setMerchant(rows[0]?.merchants ?? null) }} />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/" element={<Navigate to="/dashboard" />} />
        <Route path="*" element={<div>404</div>} />
        <Route path="/dashboard" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><DashboardPage merchant={merchant} /></PortalShell>} />
        <Route path="/restaurant/profile" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><RestaurantPage merchant={merchant} onUpdated={setMerchant} /></PortalShell>} />
        <Route path="/menu" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><MenuPage merchant={merchant} /></PortalShell>} />
        <Route path="/orders" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><OrdersPage merchant={merchant} /></PortalShell>} />
        <Route path="/deliveries" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><DeliveriesPage merchant={merchant} /></PortalShell>} />
        <Route path="/transactions" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><SimpleTransactions merchant={merchant} /></PortalShell>} />
        <Route path="/reports" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><ReportsPage merchant={merchant} /></PortalShell>} />
        <Route path="/staff" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><StaffPage /></PortalShell>} />
        <Route path="/settings" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><SettingsPage merchant={merchant} /></PortalShell>} />
      </Routes>
    </BrowserRouter>
  )
}

export default function App() {
  const [access, setAccess] = useState<MerchantAccess[]>([]) 
  const [merchant, setMerchant] = useState<Merchant | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let handlingAuthEvent = false

    const authSubscription = supabase?.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_IN' || !session || handlingAuthEvent) return
      handlingAuthEvent = true
      queueMicrotask(async () => {
        try {
          const rows = await portal.getMerchantAccess()
          if (!active) return
          if (!rows.length) {
            void supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined)
            setError('Akun belum ditautkan ke restoran. Hubungi pengelola untuk mendapat akses merchant.')
            setMerchant(null)
            return
          }
          setAccess(rows)
          setMerchant(rows[0].merchants)
          setError('')
        } catch (authError) {
          if (active) setError(authError instanceof Error ? authError.message : 'Tidak dapat memuat akses restoran.')
        } finally {
          handlingAuthEvent = false
          if (active) setLoading(false)
        }
      })
    })

    const load = async () => {
      try {
        if (!supabase) {
          setError('Supabase belum dikonfigurasi.')
          return
        }
        if (new URLSearchParams(window.location.search).get('verified') === '1') {
          void supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
          return
        }
        const { data, error: sessionError } = await supabase.auth.getSession()
        if (sessionError) throw sessionError
        if (!data.session) return

        const rows = await portal.getMerchantAccess()
        if (!active) return
        if (!rows.length) {
          void supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
          setError('Akun belum ditautkan ke restoran. Hubungi pengelola untuk mendapat akses merchant.')
          return
        }
        setAccess(rows)
        if (rows[0]?.merchants) setMerchant(rows[0].merchants)
      } catch (err: any) {
        if (active) setError(err.message)
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
      authSubscription?.data.subscription.unsubscribe()
    }
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={loading ? <LoadingState /> : merchant ? <Navigate to="/dashboard" replace /> : <LoginPage onAuthenticated={(rows) => { setAccess(rows); setMerchant(rows[0]?.merchants ?? null); setError('') }} authMessage={error} />} />
        <Route path="/register" element={<RegisterPage />} />
        {loading ? <Route path="*" element={<LoadingState />} /> : !merchant ? <Route path="*" element={<Navigate to="/login?oauth=unlinked" replace />} /> : (
          <>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><DashboardPage merchant={merchant} /></PortalShell>} />
            <Route path="/restaurant/profile" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><RestaurantPage merchant={merchant} onUpdated={setMerchant} /></PortalShell>} />
            <Route path="/menu" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><MenuPage merchant={merchant} /></PortalShell>} />
            <Route path="/orders" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><OrdersPage merchant={merchant} /></PortalShell>} />
            <Route path="/deliveries" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><DeliveriesPage merchant={merchant} /></PortalShell>} />
            <Route path="/transactions" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><SimpleTransactions merchant={merchant} /></PortalShell>} />
            <Route path="/reports" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><ReportsPage merchant={merchant} /></PortalShell>} />
            <Route path="/staff" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><StaffPage /></PortalShell>} />
            <Route path="/settings" element={<PortalShell access={access} merchant={merchant} onMerchantChange={setMerchant}><SettingsPage merchant={merchant} /></PortalShell>} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  )
}

export { ProtectedPortal }
