import { supabase } from '../lib/supabase'

export type Merchant = {
  id: string
  name: string
  description?: string | null
  address?: string | null
  lat: number
  lng: number
  emoji?: string | null
  is_active: boolean
  created_at: string
}

export type MenuItem = {
  id: string
  merchant_id: string
  name: string
  description?: string | null
  price: number
  category?: string | null
  emoji?: string | null
  image_url?: string | null
  preparation_time_minutes?: number | null
  is_available: boolean
  created_at: string
}

export type Delivery = {
  id: string
  transaction_id: string
  drone_id?: string | null
  pickup_dock_id?: string | null
  delivery_status: string
  pickup_latitude?: number | null
  pickup_longitude?: number | null
  destination_latitude: number
  destination_longitude: number
  estimated_arrival?: string | null
  picked_up_at?: string | null
  delivered_at?: string | null
  failure_reason?: string | null
  created_at: string
}

export type Transaction = {
  id: string
  code: string
  user_id: string
  merchant_id: string
  drone_id?: string | null
  status: string
  subtotal: number
  delivery_fee: number
  total: number
  payment_method: string
  payment_status: string
  destination_lat: number
  destination_lng: number
  address?: string | null
  note?: string | null
  placed_at?: string | null
  preparing_at?: string | null
  ready_at?: string | null
  pickup_at?: string | null
  delivering_at?: string | null
  delivered_at?: string | null
  cancelled_at?: string | null
  cancel_reason?: string | null
  created_at: string
}

export type MerchantAccess = {
  id: string
  merchant_id: string
  user_id: string
  role: string
  merchants: Merchant
}

export type PageResult<T> = {
  rows: T[]
  hasMore: boolean
}

const PAGE_SIZE = 25
const CACHE_TTL_MS = 20_000
const readCache = new Map<string, { expiresAt: number; promise: Promise<unknown> }>()

function cachedRead<T>(key: string, load: () => Promise<T>): Promise<T> {
  const cached = readCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.promise as Promise<T>

  const promise = load().catch((error) => {
    readCache.delete(key)
    throw error
  })
  readCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, promise })
  return promise
}

function invalidateReads(prefix: string) {
  for (const key of readCache.keys()) {
    if (key.startsWith(prefix)) readCache.delete(key)
  }
}

export const portal = {
  async getMerchantAccess() {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) throw sessionError
    if (!sessionData.session) return []

    const { data, error } = await supabase
      .from('merchant_users')
      .select('id, merchant_id, user_id, role, merchants(*)')
      .eq('user_id', sessionData.session.user.id)
      .order('created_at')
    if (error) throw error
    return (data ?? []).filter((row) => row.merchants).map((row) => ({
      ...row,
      merchants: row.merchants as unknown as Merchant,
    })) as MerchantAccess[]
  },

  async getMerchants() {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase.from('merchants').select('*').order('name')
    if (error) throw error
    return (data ?? []) as Merchant[]
  },

  async updateMerchant(id: string, values: Partial<Merchant>) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase.from('merchants').update(values).eq('id', id).select('*').single()
    if (error) throw error
    return data as Merchant
  },

  async getMenu(merchantId: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase.from('menu_items').select('*').eq('merchant_id', merchantId).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as MenuItem[]
  },

  async getMenuPage(merchantId: string, page: number, search = ''): Promise<PageResult<MenuItem>> {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const key = `menu:${merchantId}:${page}:${search.trim().toLowerCase()}`
    return cachedRead(key, async () => {
      let query = supabase!
        .from('menu_items')
        .select('*')
        .eq('merchant_id', merchantId)
        .order('created_at', { ascending: false })
      if (search.trim()) query = query.ilike('name', `%${search.trim()}%`)
      const start = page * PAGE_SIZE
      const { data, error } = await query.range(start, start + PAGE_SIZE)
      if (error) throw error
      const rows = (data ?? []) as MenuItem[]
      return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE }
    })
  },

  async upsertMenu(merchantId: string, values: Partial<MenuItem>, id?: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const payload = { ...values, merchant_id: merchantId }
    const query = id
      ? supabase.from('menu_items').update(payload).eq('id', id).eq('merchant_id', merchantId).select('*').single()
      : supabase.from('menu_items').insert(payload).select('*').single()
    const { data, error } = await query
    if (error) throw error
    invalidateReads(`menu:${merchantId}:`)
    return data as MenuItem
  },

  async deleteMenu(id: string, merchantId: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { error } = await supabase.from('menu_items').delete().eq('id', id).eq('merchant_id', merchantId)
    if (error) throw error
    invalidateReads(`menu:${merchantId}:`)
  },

  async getTransactions(merchantId: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase.from('transactions').select('*').eq('merchant_id', merchantId).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Transaction[]
  },

  async getTransactionPage(merchantId: string, page: number, status = 'all'): Promise<PageResult<Transaction>> {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const key = `transactions:${merchantId}:${status}:${page}`
    return cachedRead(key, async () => {
      let query = supabase!
        .from('transactions')
        .select('*')
        .eq('merchant_id', merchantId)
        .order('created_at', { ascending: false })
      if (status !== 'all') query = query.eq('status', status)
      const start = page * PAGE_SIZE
      const { data, error } = await query.range(start, start + PAGE_SIZE)
      if (error) throw error
      const rows = (data ?? []) as Transaction[]
      return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE }
    })
  },

  async updateTransactionStatus(id: string, merchantId: string, status: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase
      .from('transactions')
      .update({ status })
      .eq('id', id)
      .eq('merchant_id', merchantId)
      .select('*')
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error('Pesanan tidak diperbarui. Periksa akses UPDATE RLS untuk merchant ini atau muat ulang pesanan.')
    invalidateReads(`transactions:${merchantId}:`)
    return data as Transaction
  },

  prefetchTab(path: string, merchantId: string) {
    if (path === '/menu') void this.getMenuPage(merchantId, 0).catch(() => undefined)
    if (path === '/orders') void this.getTransactionPage(merchantId, 0).catch(() => undefined)
    if (path === '/transactions') void this.getTransactionPage(merchantId, 0).catch(() => undefined)
  },

  async getTransactionItems(transactionIds: string[]) {
    if (!supabase || transactionIds.length === 0) return []
    const { data, error } = await supabase.from('transaction_items').select('*').in('transaction_id', transactionIds)
    if (error) throw error
    return data ?? []
  },

  async getDrones() {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase.from('fleet_drones').select('*').order('code')
    if (error) throw error
    return data ?? []
  },

  async getDeliveries(transactionIds: string[]) {
    if (!supabase || transactionIds.length === 0) return []
    const { data, error } = await supabase
      .from('deliveries')
      .select('*')
      .in('transaction_id', transactionIds)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Delivery[]
  },

  async getDronesByIds(droneIds: string[]) {
    if (!supabase || droneIds.length === 0) return []
    const { data, error } = await supabase
      .from('fleet_drones')
      .select('id, code, status, battery')
      .in('id', droneIds)
    if (error) throw error
    return data ?? []
  },

  async getCustomer(userIds: string[]) {
    if (!supabase || userIds.length === 0) return []
    const { data, error } = await supabase.from('users').select('id,full_name,phone').in('id', [...new Set(userIds)])
    if (error) throw error
    return data ?? []
  },
}
