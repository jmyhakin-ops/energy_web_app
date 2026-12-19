import { NextRequest } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { handleC2BValidation, handleC2BValidationHealth } from "@/lib/c2b-confirm-handler"

type RouteCtx = {
  params: Promise<{ schema: string; stationId: string }>
}

/**
 * Query-free Safaricom Daraja C2B Validation endpoint:
 * /api/pay/validate/<schema>/<stationId>
 */
export async function POST(request: NextRequest, ctx: RouteCtx) {
  const { schema, stationId } = await ctx.params
  const parsedId = parseInt(stationId, 10)
  return handleC2BValidation(request, {
    schema: sanitizeDbSchema(schema),
    stationId: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null,
  })
}

export async function GET(request: NextRequest, ctx: RouteCtx) {
  const { schema, stationId } = await ctx.params
  const parsedId = parseInt(stationId, 10)
  return handleC2BValidationHealth(request, {
    schema: sanitizeDbSchema(schema),
    stationId: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null,
  })
}
