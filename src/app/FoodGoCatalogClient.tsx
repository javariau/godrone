'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowDown, ArrowRight, Check, ChevronDown, Clock3, Heart, Home, LogOut,
  MapPin, Minus, Plus, Search, ShoppingBag, SlidersHorizontal, Utensils,
} from 'lucide-react';
import type { Merchant, MenuItem } from '@/lib/types';
import { rupiah } from '@/lib/format';
import ActiveOrders from '@/components/ActiveOrders';

const LeafletMap = dynamic(() => import('@/components/LeafletMap'), {
  ssr: false,
  loading: () => <div className="checkout-map-skeleton" />,
});

type CatalogResponse = {
  merchant: Merchant | null;
  merchants?: Merchant[];
  menu: MenuItem[];
  error?: string;
};

const FOOD_PHOTOS = {
  burger: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=82',
  rice: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=82',
  noodles: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=82',
  pizza: 'https://images.unsplash.com/photo-157 pizza?auto=format&fit=crop&w=900&q=82',
  chicken: 'https://images.unsplash.com/photo-1606755962773-d324e0a13086?auto=format&fit=crop&w=900&q=82',
  salad: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=82',
  drink: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=900&q=82',
} as const;

function photoFor(item?: MenuItem | null) {
  if (item?.image_url) return item.image_url;
  const name = `${item?.name ?? ''} ${item?.category ?? ''}`.toLowerCase();
  if (/burger|roti|sandwich/.test(name)) return FOOD_PHOTOS.burger;
  if (/pizza/.test(name)) return FOOD_PHOTOS.pizza;
  if (/mie|mi |noodle|pasta/.test(name)) return FOOD_PHOTOS.noodles;
  if (/teh|kopi|jus|minum|drink/.test(name)) return FOOD_PHOTOS.drink;
  if (/ayam|chicken|goreng|sate/.test(name)) return FOOD_PHOTOS.chicken;
  if (/nasi|rice/.test(name)) return FOOD_PHOTOS.rice;
  return FOOD_PHOTOS.salad;
}

function FoodPhoto({ item, className = '' }: { item?: MenuItem | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`food-photo ${className}`}>
      {failed ? <span className="food-photo-fallback">{item?.emoji || '🍽️'}</span> : (
        <img
          src={photoFor(item)}
          alt={item?.name || 'Hidangan GoDrone'}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function formatAddress(address: string | null | undefined) {
  return address?.trim() || 'Alamat restoran belum tersedia';
}

export default function FoodGoCatalogClient({ userName }: { userName: string }) {
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [merchantId, setMerchantId] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [activeNav, setActiveNav] = useState('explore');
  const [loading, setLoading] = useState(true);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ordersVersion, setOrdersVersion] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      try {
        const response = await fetch('/api/catalog', { cache: 'no-store' });
        const data = await response.json() as CatalogResponse;
        if (!response.ok) throw new Error(data.error || 'Katalog belum dapat dimuat.');
        if (!active) return;
        const rows = data.merchants ?? (data.merchant ? [data.merchant] : []);
        setMerchants(rows);
        setMerchantId(rows[0]?.id ?? '');
        setMenu(data.menu ?? []);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Katalog belum dapat dimuat.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadCatalog();
    return () => { active = false; };
  }, []);

  const selectedMerchant = merchants.find((merchant) => merchant.id === merchantId) ?? null;
  const merchantMenu = useMemo(() => menu.filter((item) => item.merchant_id === merchantId), [menu, merchantId]);
  const categories = useMemo(() => ['Semua', ...new Set(merchantMenu.map((item) => item.category?.trim()).filter((value): value is string => Boolean(value)))], [merchantMenu]);
  const filteredMenu = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id-ID');
    return merchantMenu.filter((item) => {
      const matchesQuery = !query || `${item.name} ${item.description ?? ''} ${item.category ?? ''}`.toLocaleLowerCase('id-ID').includes(query);
      const matchesCategory = category === 'Semua' || item.category === category;
      const matchesFavorite = !favoritesOnly || favorites.includes(item.id);
      return matchesQuery && matchesCategory && matchesFavorite;
    });
  }, [merchantMenu, search, category, favoritesOnly, favorites]);
  const visibleMerchants = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id-ID');
    if (!query) return merchants;
    return merchants.filter((merchant) => `${merchant.name} ${merchant.address ?? ''} ${merchant.description ?? ''}`.toLocaleLowerCase('id-ID').includes(query));
  }, [merchants, search]);

  const cartLines = useMemo(() => merchantMenu
    .filter((item) => cart[item.id])
    .map((item) => ({ item, qty: cart[item.id], subtotal: item.price * cart[item.id] })), [merchantMenu, cart]);
  const cartCount = cartLines.reduce((sum, line) => sum + line.qty, 0);
  const cartSubtotal = cartLines.reduce((sum, line) => sum + line.subtotal, 0);
  const deliveryFee = cartCount > 0 ? 5000 : 0;
  const orderTotal = cartSubtotal + deliveryFee;

  function setQty(id: string, delta: number) {
    setCart((current) => {
      const next = { ...current };
      const quantity = (next[id] ?? 0) + delta;
      if (quantity <= 0) delete next[id];
      else next[id] = Math.min(20, quantity);
      return next;
    });
  }

  function selectMerchant(nextMerchant: Merchant) {
    if (nextMerchant.id === merchantId) return;
    if (cartCount > 0 && !window.confirm('Keranjang saat ini akan dikosongkan saat berganti restoran. Lanjutkan?')) return;
    setCart({});
    setMerchantId(nextMerchant.id);
    setCategory('Semua');
    setFavoritesOnly(false);
    setActiveNav('explore');
  }

  function navigateTo(target: 'home' | 'explore' | 'favorites' | 'orders') {
    setActiveNav(target);
    if (target === 'favorites') setFavoritesOnly(true);
    else if (target === 'explore') setFavoritesOnly(false);
    const element = document.getElementById(target === 'orders' ? 'customer-orders' : target === 'home' ? 'customer-home' : 'customer-menu');
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toggleFavorite(id: string) {
    setFavorites((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedMerchant || cartLines.length === 0) return;
    if (!pin) { setError('Pilih titik pengantaran pada peta terlebih dahulu.'); return; }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchant_id: selectedMerchant.id,
          items: cartLines.map((line) => ({ menu_item_id: line.item.id, qty: line.qty })),
          destination_lat: pin[0],
          destination_lng: pin[1],
          address,
          note,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Pesanan belum dapat dibuat.');
      setCart({});
      setCheckoutOpen(false);
      setPin(null);
      setAddress('');
      setNote('');
      setOrdersVersion((version) => version + 1);
      setNotice(`Pesanan ${data.transaction?.code ? `#${data.transaction.code} ` : ''}berhasil dibuat.`);
      window.setTimeout(() => setNotice(''), 4200);
    } catch (orderError) {
      setError(orderError instanceof Error ? orderError.message : 'Pesanan belum dapat dibuat.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  const heroItem = merchantMenu.find((item) => item.is_available) ?? merchantMenu[0] ?? null;

  if (loading) {
    return (
      <main className="market-loading">
        <div className="market-loading-inner">
          <div className="market-loading-brand"><span>G</span><i>GoDrone</i></div>
          <div className="market-loading-hero" />
          <div className="market-loading-row"><i /><i /><i /></div>
          <div className="market-loading-grid">{Array.from({ length: 6 }, (_, index) => <i key={index} />)}</div>
        </div>
      </main>
    );
  }

  return (
    <main className="market-app" id="customer-home">
      <aside className="market-sidebar">
        <a className="market-brand" href="#customer-home" onClick={(event) => { event.preventDefault(); navigateTo('home'); }}>
          <span className="market-brand-mark"><span /><span /><span /><span /></span>
          <span>GoDrone<small>FOOD, FROM ABOVE</small></span>
        </a>

        <p className="sidebar-label">MENU</p>
        <nav className="market-nav" aria-label="Navigasi pelanggan">
          <button className={activeNav === 'home' ? 'active' : ''} onClick={() => navigateTo('home')}><Home size={18} /><span>Beranda</span></button>
          <button className={activeNav === 'explore' ? 'active' : ''} onClick={() => navigateTo('explore')}><SlidersHorizontal size={18} /><span>Jelajahi</span></button>
          <button className={activeNav === 'favorites' ? 'active' : ''} onClick={() => navigateTo('favorites')}><Heart size={18} /><span>Favorit</span>{favorites.length > 0 && <b>{favorites.length}</b>}</button>
          <button className={activeNav === 'orders' ? 'active' : ''} onClick={() => navigateTo('orders')}><ShoppingBag size={18} /><span>Pesanan saya</span></button>
        </nav>

        <div className="sidebar-flight-card">
          <div className="flight-card-icon"><ShoppingBag size={19} /></div>
          <strong>Pesanan datang dari langit.</strong>
          <p>Ikuti perjalanan makananmu sampai tiba di tujuan.</p>
          <button onClick={() => navigateTo('explore')}>Jelajahi menu <ArrowRight size={14} /></button>
        </div>

        <div className="sidebar-profile">
          <span className="profile-avatar">{userName.trim().charAt(0).toUpperCase() || 'G'}</span>
          <span className="profile-copy"><strong>{userName}</strong><small>Pelanggan GoDrone</small></span>
          <button onClick={logout} aria-label="Keluar"><LogOut size={17} /></button>
        </div>
      </aside>

      <section className="market-main">
        <header className="market-topbar">
          <div className="mobile-brand"><span className="market-brand-mark"><span /><span /><span /><span /></span>GoDrone</div>
          <div className="topbar-location">
            <MapPin size={17} />
            <span><small>Lokasi pengantaran</small><strong>{selectedMerchant?.address || 'Area layanan GoDrone'}</strong></span>
            <ChevronDown size={15} />
          </div>
          <label className="market-search"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari restoran atau makanan..." /><kbd>/</kbd></label>
          <button className="topbar-cart" onClick={() => setCheckoutOpen(true)} aria-label="Buka keranjang"><ShoppingBag size={19} />{cartCount > 0 && <span>{cartCount}</span>}</button>
          <button className="topbar-logout" onClick={logout} aria-label="Keluar"><LogOut size={17} /></button>
        </header>

        <div className="market-content">
          <section className="market-hero">
            <div className="hero-copy">
              <span className="hero-eyebrow"><span /> ANTARAN DRONE, LANGSUNG KE KAMU</span>
              <h1>Rasa favorit,<br /><em>perjalanan baru.</em></h1>
              <p>Pilih makanan dari restoran sekitar. Kami terbangkan pesananmu dengan aman sampai titik tujuan.</p>
              <button onClick={() => navigateTo('explore')}>Jelajahi makanan <ArrowRight size={17} /></button>
              <div className="hero-proof"><span><Check size={13} /></span> Pembayaran simulasi untuk demo GoDrone</div>
            </div>
            <div className="hero-visual">
              <div className="hero-lime-disc" />
              <FoodPhoto item={heroItem} className="hero-food-photo" />
              <div className="hero-flight-tag"><span className="flight-dot" /><span><b>GoDrone</b><small>Siap mengantar</small></span><ArrowDown size={16} /></div>
              <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
              <span className="hero-sticker">FRESH<br />& FAST</span>
            </div>
          </section>

          <div className="market-section-heading restaurant-heading" id="customer-restaurants">
            <div><span className="section-kicker">PILIH DARI SEKITARMU</span><h2>Restoran tersedia</h2></div>
            <span className="section-count">{visibleMerchants.length} restoran aktif</span>
          </div>

          {error && <div className="market-error" role="alert">{error}</div>}
          {merchants.length === 0 ? (
            <div className="market-empty"><span><Utensils size={21} /></span><strong>Belum ada restoran aktif</strong><p>Restoran yang tersedia akan muncul di sini setelah diaktifkan.</p></div>
          ) : visibleMerchants.length === 0 ? (
            <div className="market-empty compact"><strong>Restoran tidak ditemukan</strong><p>Coba kata pencarian lain.</p></div>
          ) : (
            <div className="restaurant-strip">
              {visibleMerchants.map((restaurant) => {
                const restaurantMenu = menu.filter((item) => item.merchant_id === restaurant.id);
                const coverItem = restaurantMenu.find((item) => item.is_available) ?? restaurantMenu[0] ?? null;
                const selected = restaurant.id === merchantId;
                return (
                  <button key={restaurant.id} className={`restaurant-card ${selected ? 'selected' : ''}`} onClick={() => selectMerchant(restaurant)} aria-pressed={selected}>
                    <FoodPhoto item={coverItem} className="restaurant-photo" />
                    <span className="restaurant-card-info"><span className="restaurant-name"><i>{restaurant.emoji || '🍽️'}</i><b>{restaurant.name}</b></span><small><MapPin size={12} />{formatAddress(restaurant.address)}</small><span className="restaurant-meta"><span>{restaurantMenu.length} menu</span><span className="restaurant-open"><i /> Aktif</span></span></span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="catalog-layout" id="customer-menu">
            <section className="catalog-column">
              <div className="market-section-heading menu-heading">
                <div><span className="section-kicker">DARI {selectedMerchant?.name || 'RESTORAN PILIHAN'}</span><h2>{favoritesOnly ? 'Menu favoritmu' : 'Jelajahi menu'}</h2></div>
                <span className="section-count">{filteredMenu.length} menu</span>
              </div>

              <div className="category-row" aria-label="Filter kategori">
                {categories.map((value) => <button key={value} className={category === value ? 'active' : ''} onClick={() => setCategory(value)}>{value}</button>)}
              </div>

              {filteredMenu.length === 0 ? (
                <div className="market-empty menu-empty"><span><Search size={20} /></span><strong>{favoritesOnly ? 'Belum ada menu favorit' : 'Menu tidak ditemukan'}</strong><p>{favoritesOnly ? 'Tekan ikon hati pada menu untuk menyimpannya.' : 'Ubah kata pencarian atau pilih kategori lain.'}</p>{favoritesOnly && <button onClick={() => { setFavoritesOnly(false); setActiveNav('explore'); }}>Lihat semua menu</button>}</div>
              ) : (
                <div className="food-grid">
                  {filteredMenu.map((item) => {
                    const quantity = cart[item.id] ?? 0;
                    return (
                      <article key={item.id} className={`food-card ${!item.is_available ? 'sold-out' : ''}`}>
                        <div className="food-card-image-wrap">
                          <FoodPhoto item={item} className="food-card-image" />
                          <span className="food-category">{item.category || 'Pilihan resto'}</span>
                          <button className={`favorite-button ${favorites.includes(item.id) ? 'is-favorite' : ''}`} onClick={() => toggleFavorite(item.id)} aria-label={favorites.includes(item.id) ? `Hapus ${item.name} dari favorit` : `Tambah ${item.name} ke favorit`} aria-pressed={favorites.includes(item.id)}><Heart size={16} fill={favorites.includes(item.id) ? 'currentColor' : 'none'} /></button>
                          {!item.is_available && <span className="sold-out-label">Habis</span>}
                        </div>
                        <div className="food-card-body">
                          <div className="food-title-row"><h3>{item.name}</h3><span className="food-emoji">{item.emoji}</span></div>
                          <p>{item.description || 'Dibuat segar oleh restoran pilihan.'}</p>
                          <div className="food-card-footer"><strong>{rupiah(item.price)}</strong>
                            {item.is_available ? quantity > 0 ? (
                              <div className="quantity-control"><button onClick={() => setQty(item.id, -1)} aria-label={`Kurangi ${item.name}`}><Minus size={13} /></button><span>{quantity}</span><button onClick={() => setQty(item.id, 1)} aria-label={`Tambah ${item.name}`}><Plus size={13} /></button></div>
                            ) : <button className="add-food" onClick={() => setQty(item.id, 1)}><Plus size={14} /> Tambah</button> : <span className="unavailable-label">Tidak tersedia</span>}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <aside className="cart-rail">
              <div className="cart-panel">
                <div className="cart-panel-heading"><span><ShoppingBag size={18} /></span><div><h2>Keranjang</h2><small>{cartCount} item dipilih</small></div></div>
                {selectedMerchant && <div className="cart-merchant"><span>{selectedMerchant.emoji || '🍽️'}</span><b>{selectedMerchant.name}</b><Check size={14} /></div>}
                {cartLines.length === 0 ? (
                  <div className="cart-empty"><div className="cart-empty-icon"><ShoppingBag size={23} /></div><strong>Keranjangmu masih kosong</strong><p>Tambahkan hidangan untuk mulai memesan.</p></div>
                ) : (
                  <ul className="cart-lines">{cartLines.map((line) => <li key={line.item.id}><span className="cart-line-emoji">{line.item.emoji}</span><span className="cart-line-detail"><b>{line.item.name}</b><small>{line.qty} × {rupiah(line.item.price)}</small></span><strong>{rupiah(line.subtotal)}</strong><button onClick={() => setQty(line.item.id, -line.qty)} aria-label={`Hapus ${line.item.name}`}><Minus size={13} /></button></li>)}</ul>
                )}
                <div className="cart-totals"><div><span>Subtotal</span><b>{rupiah(cartSubtotal)}</b></div><div><span>Ongkir drone</span><b>{rupiah(deliveryFee)}</b></div><div className="cart-total"><span>Total</span><strong>{rupiah(orderTotal)}</strong></div></div>
                <button className="checkout-button" disabled={!cartCount} onClick={() => { setError(''); setCheckoutOpen(true); }}><span>Lanjut checkout</span><ArrowRight size={17} /></button>
                <p className="cart-payment-note">Pembayaran demo diproses setelah pesanan dikirim.</p>
              </div>
              <div className="cart-delivery-note"><span className="delivery-note-mark">G</span><p><b>Antaran GoDrone</b><small>Lokasi drone mengikuti data pengiriman yang tersedia.</small></p></div>
            </aside>
          </div>

          <section className="active-orders-section" id="customer-orders"><div className="market-section-heading"><div><span className="section-kicker">PANTAU PESANAN</span><h2>Pesanan saya</h2></div></div><ActiveOrders refreshKey={ordersVersion} onChanged={() => setOrdersVersion((version) => version + 1)} /></section>
          <footer className="market-footer"><span>GoDrone <i>·</i> Rasa favorit, perjalanan baru.</span><span>Demo pemesanan dengan pengiriman drone simulasi</span></footer>
        </div>
      </section>

      {cartCount > 0 && !checkoutOpen && <button className="mobile-checkout-bar" onClick={() => setCheckoutOpen(true)}><span><ShoppingBag size={18} /> {cartCount} item</span><strong>{rupiah(orderTotal)}</strong><b>Checkout <ArrowRight size={15} /></b></button>}

      {notice && <div className="market-toast" role="status"><Check size={17} />{notice}</div>}

      {checkoutOpen && (
        <div className="checkout-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setCheckoutOpen(false); }}>
          <form onSubmit={placeOrder} className="checkout-dialog" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
            <div className="checkout-heading"><div><span className="section-kicker">PESANANMU</span><h2 id="checkout-title">Checkout</h2></div><button type="button" className="checkout-close" onClick={() => setCheckoutOpen(false)} disabled={busy} aria-label="Tutup checkout">×</button></div>
            <p className="checkout-store"><span>{selectedMerchant?.emoji || '🍽️'}</span><b>{selectedMerchant?.name}</b><small>{formatAddress(selectedMerchant?.address)}</small></p>
            <ul className="checkout-lines">{cartLines.map((line) => <li key={line.item.id}><span>{line.item.emoji} {line.item.name} <i>× {line.qty}</i></span><b>{rupiah(line.subtotal)}</b></li>)}</ul>
            <div className="checkout-total-lines"><div><span>Subtotal</span><b>{rupiah(cartSubtotal)}</b></div><div><span>Ongkir drone</span><b>{rupiah(deliveryFee)}</b></div><div className="checkout-grand-total"><span>Total</span><strong>{rupiah(orderTotal)}</strong></div></div>
            <div className="checkout-map-wrap"><div className="checkout-map-label"><MapPin size={16} /><span><b>Titik pengantaran</b><small>{pin ? `${pin[0].toFixed(5)}, ${pin[1].toFixed(5)}` : 'Pilih titik di peta'}</small></span></div><LeafletMap height={230} pickupPinOnClick={(lat, lng) => { setPin([lat, lng]); setError(''); }} points={pin ? [{ lat: pin[0], lng: pin[1], kind: 'destination' as const, label: 'Titik antar', emoji: '📍' }] : (selectedMerchant ? [{ lat: selectedMerchant.lat, lng: selectedMerchant.lng, kind: 'origin' as const, label: selectedMerchant.name, emoji: selectedMerchant.emoji }] : [])} showBounds /></div>
            <input className="checkout-input" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Patokan alamat (opsional)" maxLength={180} />
            <textarea className="checkout-input checkout-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Catatan untuk restoran (opsional)" maxLength={300} />
            <div className="checkout-demo-note"><Clock3 size={15} /> Pembayaran demo. Status mengikuti konfigurasi backend demo.</div>
            {error && <p className="checkout-error" role="alert">{error}</p>}
            <button type="submit" className="checkout-submit" disabled={busy || cartCount === 0 || !selectedMerchant}>{busy ? 'Mengirim pesanan…' : `Konfirmasi pesanan · ${rupiah(orderTotal)}`}</button>
          </form>
        </div>
      )}
    </main>
  );
}