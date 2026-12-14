import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/pay/c2b-validate?station_id=...
 * Safaricom Daraja C2B Validation URL.
 * Returns ResultCode "0" to accept payment cleanly so confirmation proceeds.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const amount = parseFloat(String((body as Record<string, unknown>).TransAmount || "1"))
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({
        ResultCode: "C2B00013",
        ResultDesc: "Invalid Amount",
      })
    }
    return NextResponse.json({
      ResultCode: "0",
      ResultDesc: "Accepted",
    })
  } catch {
    return NextResponse.json({
      ResultCode: "0",
      ResultDesc: "Accepted",
    })
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  return NextResponse.json({
    ok: true,
    endpoint: "c2b-validate",
    station_id: searchParams.get("station_id") || "default",
  })
}
