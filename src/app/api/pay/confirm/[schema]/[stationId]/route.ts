import { NextRequest } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { handleC2BConfirmHealth, handleC2BConfirmation } from "@/lib/c2b-confirm-handler"

type RouteCtx = {
  params: Promise<{ schema: string; stationId: string }>
}

/**
 * Query-free Safaricom Daraja C2B Confirmation endpoint:
 * /api/pay/confirm/<schema>/<stationId> (zero ? or & characters).
 */
export async function POST(request: NextRequest, ctx: RouteCtx) {
  const { schema, stationId } = await ctx.params
  const parsedId = parseInt(stationId, 10)
  return handleC2BConfirmation(request, {
    schema: sanitizeDbSchema(schema),
    stationId: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null,
  })
}

export async function GET(request: NextRequest, ctx: RouteCtx) {
  const { schema, stationId } = await ctx.params
  const parsedId = parseInt(stationId, 10)
  return handleC2BConfirmHealth(request, {
    schema: sanitizeDbSchema(schema),
    stationId: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null,
  })
}
