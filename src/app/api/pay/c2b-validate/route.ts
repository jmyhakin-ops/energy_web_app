import { NextRequest } from "next/server"
import { handleC2BValidation, handleC2BValidationHealth } from "@/lib/c2b-confirm-handler"

/**
 * POST /api/pay/c2b-validate?station_id=...&schema=...
 * Safaricom Daraja C2B Validation URL.
 */
export async function POST(request: NextRequest) {
  return handleC2BValidation(request)
}

export async function GET(request: NextRequest) {
  return handleC2BValidationHealth(request)
}
