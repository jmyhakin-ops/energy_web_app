import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sanitizeDbSchema } from '@/lib/supabase'
import { requireAuthenticatedApi } from '@/lib/server-auth'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.message }, { status: auth.status })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
    }
    const schema = sanitizeDbSchema(request.headers.get('x-db-schema') || auth.session.schema)
    const supabase = createClient(supabaseUrl, supabaseKey, { db: { schema } })

    const { searchParams } = new URL(request.url)
    const startDate = searchParams.get('start_date') || new Date().toISOString().split('T')[0]
    const endDate = searchParams.get('end_date') || new Date().toISOString().split('T')[0]
    const stationId = searchParams.get('station_id')

    let query = supabase
      .from('mpesa_transactions')
      .select(`
        *,
        station:stations(station_name)
      `)
      .gte('created_at', `${startDate}T00:00:00`)
      .lte('created_at', `${endDate}T23:59:59`)
      .order('created_at', { ascending: false })

    if (stationId) {
      query = query.eq('station_id', parseInt(stationId))
    }

    const [{ data: mpesaData, error }, usersRes, salesRes] = await Promise.all([
      query,
      supabase.from('users_new').select('user_id, full_name'),
      supabase
        .from('sales')
        .select('mpesa_receipt_number, checkout_request_id, liters_sold, pump:pumps(pump_name), fuel_type:fuel_types(fuel_name)')
        .gte('created_at', `${startDate}T00:00:00`)
        .lte('created_at', `${endDate}T23:59:59`),
    ])

    if (error) throw error

    const userMap = new Map<string, string>()
    for (const u of usersRes.data || []) {
      userMap.set(String(u.user_id), u.full_name)
    }

    const saleByKey = new Map<string, any>()
    for (const s of salesRes.data || []) {
      if (s.mpesa_receipt_number) saleByKey.set(s.mpesa_receipt_number, s)
      if (s.checkout_request_id) saleByKey.set(s.checkout_request_id, s)
    }

    const entries = (mpesaData || []).map((m: any) => {
      const receipt = m.mpesa_receipt_number || m.mpesa_receipt || null
      const matchedSale = (receipt && saleByKey.get(receipt)) || (m.checkout_request_id && saleByKey.get(m.checkout_request_id))
      const pumpObj = Array.isArray(matchedSale?.pump) ? matchedSale.pump[0] : matchedSale?.pump
      const ftObj = Array.isArray(matchedSale?.fuel_type) ? matchedSale.fuel_type[0] : matchedSale?.fuel_type
      return {
        date: m.created_at?.split('T')[0] || startDate,
        time: m.created_at?.split('T')[1]?.substring(0, 5) || '00:00',
        ref: m.checkout_request_id || `MPESA-${m.id}`,
        phone: m.phone || m.phone_number || 'Unknown',
        receipt,
        station: m.station?.station_name || 'Unknown',
        pump: pumpObj?.pump_name || 'Unknown',
        user: (m.user_id && userMap.get(String(m.user_id))) || 'Unknown',
        fuelType: ftObj?.fuel_name || 'Fuel',
        liters: matchedSale?.liters_sold || 0,
        amount: m.amount || 0,
        status: m.status || 'success',
      }
    })

    return NextResponse.json({
      entries,
      count: entries.length,
    })
  } catch (error: unknown) {
    console.error('M-Pesa book error:', error)
    const msg = error instanceof Error ? error.message : (typeof error === 'object' && error && 'message' in error ? String((error as { message: string }).message) : 'Unknown error')
    return NextResponse.json(
      { error: 'Failed to fetch M-Pesa book', details: msg },
      { status: 500 }
    )
  }
}
