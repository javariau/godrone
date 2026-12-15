import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Store, UtensilsCrossed, ClipboardList, Plane, ReceiptText,
  BarChart3, Users, Settings, LogOut, Search, Bell, ChevronDown, Plus,
  Pencil, Trash2, X, Check, LoaderCircle, AlertCircle, TrendingUp, PackageCheck,
} from 'lucide-react'
import './merchant.css'
import { supabase } from './lib/supabase'
import { portal, type Merchant, type MerchantAccess, type MenuItem, type Transaction } from './services/merchantPortal'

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

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true); setError('')
    if (!supabase) { setError('Supabase belum dikonfigurasi'); setLoading(false); return }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) setError(signInError.message)
    else navigate('/dashboard')
    setLoading(false)
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="portal-brand"><span className="brand-symbol"><Plane size={20} /></span><div><strong>FOOD DRONE</strong><small>RESTAURANT PORTAL</small></div></div>
        <div className="login-copy"><span>Merchant access</span><h1>Kelola restoran Anda</h1><p>Masuk untuk mengelola menu, pesanan, dan performa merchant.</p></div>
        <form onSubmit={submit} className="login-form">
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nama@restoran.com" /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="Masukkan password" /></label>
          {error && <ErrorState error={error} />}
          <button className="primary-button" disabled={loading}>{loading ? 'Memproses...' : 'Masuk'} <span>→</span></button>
        </form>
      </section>
      <aside className="login-visual"><div className="login-orb" /><div className="login-visual-card"><Plane size={38} /><strong>Selamat datang di<br />Food Drone Merchant Portal</strong><span>Operasional yang rapi. Pesanan yang terpantau.</span></div></aside>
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
          {navItems.map((item) => <NavLink key={item.to} to={item.to} className={({ isActive }) => isActive ? 'active' : ''}><item.icon size={18} /><span>{item.label}</span></NavLink>)}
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
  const [items, setItems] = useState<Record<string, number>>({})
  useEffect(() => { portal.getTransactionItems(transactions.map((item) => item.id)).then((rows) => setItems(rows.reduce<Record<string, number>>((acc, row: any) => { acc[row.transaction_id] = (acc[row.transaction_id] ?? 0) + row.qty; return acc }, {}))).catch(() => setItems({})) }, [transactions])
  return <div className="table-wrap"><table><thead><tr><th>Nomor</th><th>Status</th><th>Item</th><th>Total</th><th>Pembayaran</th><th>Waktu</th></tr></thead><tbody>{transactions.map((item) => <tr key={item.id}><td><strong>{item.code}</strong></td><td><StatusBadge status={item.status} /></td><td>{items[item.id] ?? '-'}</td><td>{item.total.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</td><td><StatusBadge status={item.payment_status} /></td><td>{new Date(item.created_at).toLocaleString('id-ID')}</td></tr>)}</tbody></table></div>
}

function StatusBadge({ status }: { status: string }) {
  const label: Record<string, string> = { placed: 'Pesanan baru', preparing: 'Diproses', ready: 'Siap diambil', pickup: 'Diambil', delivering: 'Dalam perjalanan', delivered: 'Selesai', cancelled: 'Dibatalkan', paid: 'Lunas', unpaid: 'Belum dibayar' }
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
  const [menu, setMenu] = useState<MenuItem[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [modal, setModal] = useState(false); const [editing, setEditing] = useState<MenuItem | null>(null); const [search, setSearch] = useState('')
  const load = () => { setLoading(true); portal.getMenu(merchant.id).then(setMenu).catch((err) => setError(err.message)).finally(() => setLoading(false)) }
  useEffect(load, [merchant.id])
  const remove = async (item: MenuItem) => { if (!confirm(`Hapus menu ${item.name}?`)) return; try { await portal.deleteMenu(item.id, merchant.id); load() } catch (err: any) { setError(err.message) } }
  const visible = menu.filter((item) => item.name.toLowerCase().includes(search.toLowerCase()))
  return <><PageHeader title="Menu" subtitle={`Kelola makanan ${merchant.name}`} action={<button className="primary-button" onClick={() => { setEditing(null); setModal(true) }}><Plus size={17} /> Tambah menu</button>} /><section className="panel"><div className="table-toolbar"><label><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama menu" /></label><span>{visible.length} menu</span></div>{loading ? <LoadingState /> : error ? <ErrorState error={error} /> : visible.length ? <div className="menu-table"><table><thead><tr><th>Menu</th><th>Kategori</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><div className="menu-name"><span><UtensilsCrossed size={17} /></span><div><strong>{item.name}</strong><small>{item.description || 'Tanpa deskripsi'}</small></div></div></td><td>{item.category || '-'}</td><td>{item.price.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</td><td><StatusBadge status={item.is_available ? 'available' : 'unavailable'} /></td><td><button className="row-action" onClick={() => { setEditing(item); setModal(true) }}><Pencil size={15} /></button><button className="row-action danger" onClick={() => remove(item)}><Trash2 size={15} /></button></td></tr>)}</tbody></table></div> : <EmptyState title="Menu belum tersedia" text="Tambahkan menu atau ubah kata pencarian." />}</section>{modal && <MenuModal merchant={merchant} item={editing} onClose={() => setModal(false)} onSaved={() => { setModal(false); load() }} />}</>
}

function MenuModal({ merchant, item, onClose, onSaved }: { merchant: Merchant; item: MenuItem | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: item?.name ?? '', description: item?.description ?? '', price: item?.price ?? 0, category: item?.category ?? '', is_available: item?.is_available ?? true })
  const [saving, setSaving] = useState(false); const [error, setError] = useState('')
  const submit = async (event: FormEvent) => { event.preventDefault(); setSaving(true); setError(''); try { await portal.upsertMenu(merchant.id, form, item?.id); onSaved() } catch (err: any) { setError(err.message) } finally { setSaving(false) } }
  return <div className="modal-backdrop"><section className="modal"><button className="modal-close" onClick={onClose}><X size={18} /></button><h2>{item ? 'Edit menu' : 'Tambah menu'}</h2><form onSubmit={submit}><div className="form-grid"><label>Nama menu<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label><label>Harga<input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} required /></label><label>Kategori<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label><label className="toggle-label"><span>Ketersediaan</span><input type="checkbox" checked={form.is_available} onChange={(e) => setForm({ ...form, is_available: e.target.checked })} /><i /></label><label className="full-field">Deskripsi<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label></div>{error && <ErrorState error={error} />}<div className="modal-actions"><button type="button" onClick={onClose}>Batal</button><button className="primary-button" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button></div></form></section></div>
}

function OrdersPage({ merchant }: { merchant: Merchant }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [filter, setFilter] = useState('all')
  const load = () => { setLoading(true); portal.getTransactions(merchant.id).then(setTransactions).catch((err) => setError(err.message)).finally(() => setLoading(false)) }
  useEffect(load, [merchant.id])
  const updateStatus = async (transaction: Transaction, status: string) => { try { await portal.updateTransactionStatus(transaction.id, merchant.id, status); load() } catch (err: any) { setError(err.message) } }
  const visible = transactions.filter((item) => filter === 'all' || item.status === filter)
  return <><PageHeader title="Pesanan" subtitle="Kelola pesanan yang masuk ke restoran" /><section className="panel"><div className="order-filters">{[['all','Semua'],['placed','Pesanan baru'],['preparing','Diproses'],['ready','Siap diambil'],['delivering','Dalam perjalanan'],['delivered','Selesai'],['cancelled','Dibatalkan']].map(([value,label]) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}</button>)}</div>{loading ? <LoadingState /> : error ? <ErrorState error={error} /> : visible.length ? <div className="order-cards">{visible.map((item) => <article key={item.id}><div className="order-card-head"><div><strong>#{item.code}</strong><small>{new Date(item.created_at).toLocaleString('id-ID')}</small></div><StatusBadge status={item.status} /></div><div className="order-card-values"><span><small>Total</small><strong>{item.total.toLocaleString('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })}</strong></span><span><small>Pembayaran</small><strong>{item.payment_status}</strong></span></div><div className="order-actions">{item.status === 'placed' && <><button className="secondary-button" onClick={() => updateStatus(item, 'cancelled')}>Tolak</button><button className="primary-button" onClick={() => updateStatus(item, 'preparing')}>Terima pesanan</button></>}{item.status === 'preparing' && <button className="primary-button" onClick={() => updateStatus(item, 'ready')}>Siapkan selesai</button>}{item.status === 'ready' && <button className="primary-button" onClick={() => updateStatus(item, 'pickup')}>Pesanan diambil</button>}</div></article>)}</div> : <EmptyState title="Tidak ada pesanan" text="Tidak ada transaksi pada filter ini." />}</section></>
}

function SimpleTransactions({ merchant }: { merchant: Merchant }) {
  const [rows, setRows] = useState<Transaction[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  useEffect(() => { portal.getTransactions(merchant.id).then(setRows).catch((err) => setError(err.message)).finally(() => setLoading(false)) }, [merchant.id])
  return <><PageHeader title="Transaksi" subtitle="Riwayat transaksi merchant" />{loading ? <LoadingState /> : error ? <ErrorState error={error} /> : <section className="panel">{rows.length ? <OrderTable transactions={rows} /> : <EmptyState title="Belum ada transaksi" text="Transaksi merchant belum tersedia." />}</section>}</>
}

function DeliveriesPage({ merchant }: { merchant: Merchant }) {
  const [rows, setRows] = useState<Transaction[]>([]); const [drones, setDrones] = useState<any[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  useEffect(() => { Promise.all([portal.getTransactions(merchant.id), portal.getDrones()]).then(([tx, droneRows]) => { setRows(tx.filter((item) => item.drone_id)); setDrones(droneRows) }).catch((err) => setError(err.message)).finally(() => setLoading(false)) }, [merchant.id])
  return <><PageHeader title="Pengiriman" subtitle="Pantau pengiriman drone transaksi restoran" />{loading ? <LoadingState /> : error ? <ErrorState error={error} /> : <div className="dashboard-grid"><section className="panel"><div className="panel-header"><div><span>Pesanan pengiriman</span><strong>{rows.length} pesanan</strong></div></div>{rows.length ? <OrderTable transactions={rows} /> : <EmptyState title="Belum ada pengiriman" text="Pesanan dengan drone belum ditugaskan." />}</section><section className="panel"><div className="panel-header"><div><span>Armada drone</span><strong>Informasi operasional</strong></div></div>{drones.length ? <div className="compact-list">{drones.map((drone) => <div key={drone.id}><span className="food-icon"><Plane size={16} /></span><div><strong>{drone.code}</strong><small>{drone.status} · Baterai {drone.battery}%</small></div></div>)}</div> : <EmptyState title="Tidak ada data drone" text="Armada belum tersedia atau belum dapat diakses." />}</section></div>}</>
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
        <Route path="/login" element={<LoginPage />} />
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

    const load = async () => {
      if (!supabase) {
        setError('Supabase belum dikonfigurasi.')
        setLoading(false)
        return
      }
      const { data } = await supabase.auth.getSession()
      if (!data.session) {
        setLoading(false)
        return
      }
      try {
        const rows = await portal.getMerchantAccess()
        if (!active) return
        setAccess(rows)
        if (rows[0]?.merchants) setMerchant(rows[0].merchants)
        if (!rows.length) setError('Akun Anda tidak memiliki akses ke merchant mana pun.')
      } catch (err: any) {
        if (active) setError(err.message)
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => { active = false }
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        {loading ? <Route path="*" element={<LoadingState />} /> : !merchant ? <Route path="*" element={error ? <div className="panel"><ErrorState error={error} /></div> : <Navigate to="/login" replace />} /> : (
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
