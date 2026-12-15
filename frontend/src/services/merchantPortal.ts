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
  is_available: boolean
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

export const portal = {
  async getMerchantAccess() {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) throw sessionError
    if (!sessionData.session) return []

    const { data, error } = await supabase
      .from('merchants')
      .select('*')
      .order('name')
    if (error) throw error

    return (data ?? []).map((merchant) => ({
      id: `direct-${merchant.id}`,
      merchant_id: merchant.id,
      user_id: sessionData.session!.user.id,
      role: 'owner',
      merchants: merchant,
    })) as unknown as MerchantAccess[]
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

  async upsertMenu(merchantId: string, values: Partial<MenuItem>, id?: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const payload = { ...values, merchant_id: merchantId }
    const query = id
      ? supabase.from('menu_items').update(payload).eq('id', id).eq('merchant_id', merchantId).select('*').single()
      : supabase.from('menu_items').insert(payload).select('*').single()
    const { data, error } = await query
    if (error) throw error
    return data as MenuItem
  },

  async deleteMenu(id: string, merchantId: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { error } = await supabase.from('menu_items').delete().eq('id', id).eq('merchant_id', merchantId)
    if (error) throw error
  },

  async getTransactions(merchantId: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase.from('transactions').select('*').eq('merchant_id', merchantId).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Transaction[]
  },

  async updateTransactionStatus(id: string, merchantId: string, status: string) {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi')
    const { data, error } = await supabase
      .from('transactions')
      .update({ status })
      .eq('id', id)
      .eq('merchant_id', merchantId)
      .select('*')
      .single()
    if (error) throw error
    return data as Transaction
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

  async getCustomer(userIds: string[]) {
    if (!supabase || userIds.length === 0) return []
    const { data, error } = await supabase.from('users').select('id,full_name,phone').in('id', [...new Set(userIds)])
    if (error) throw error
    return data ?? []
  },
}
