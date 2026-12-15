import { NextRequest } from "next/server"
import { handleC2BConfirmHealth, handleC2BConfirmation } from "@/lib/c2b-confirm-handler"

/**
 * POST /api/pay/c2b-confirm?station_id=1&schema=stn_riva
 * Safaricom Daraja C2B Confirmation URL (clean path: zero reserved words).
 */
export async function POST(request: NextRequest) {
  return handleC2BConfirmation(request)
}

export async function GET(request: NextRequest) {
  return handleC2BConfirmHealth(request)
}
