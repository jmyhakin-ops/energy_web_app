import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import { getClientIp } from "@/lib/server-audit"
import {
  applyWebhookTokenProtection,
  resolveDarajaWebhookSecurity,
} from "@/lib/daraja-webhook-security"
import {
  DEFAULT_APP_ORIGIN,
  buildDefaultConfirmationUrl,
  buildDefaultStkCallbackUrl,
  buildDefaultValidationUrl,
} from "@/lib/mpesa-station-config"

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireSuperAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const { searchParams } = new URL(request.url)
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        auth.session.schema
    )
    const stationId = Number(searchParams.get("station_id") || 0)
    const security = await resolveDarajaWebhookSecurity(schema, stationId || null)

    return NextResponse.json({
      success: true,
      configured: Boolean(security.token),
      source: security.source,
      enforceStk: security.enforceStk,
      enforceC2b: security.enforceC2b,
      envSecretConfigured: security.envSecretConfigured,
      tokenPreview: security.token
        ? `${security.token.slice(0, 6)}...${security.token.slice(-4)}`
        : null,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed checking webhook security" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      schema?: string
      stationId?: number
      origin?: string
      customToken?: string
      rotate?: boolean
      enforceC2b?: boolean
      confirmationUrl?: string
      validationUrl?: string
      stkCallbackUrl?: string
    }

    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )
    const auth = await requireAuthenticatedApi(request, {
      requireSuperAdmin: true,
      schemaOverride: schema,
    })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const origin =
      body.origin ||
      request.headers.get("origin") ||
      (request.headers.get("host") ? `https://${request.headers.get("host")}` : DEFAULT_APP_ORIGIN)

    const result = await applyWebhookTokenProtection({
      schema,
      stationId: body.stationId,
      origin,
      customToken: body.customToken,
      rotate: body.rotate,
      enforceC2b: body.enforceC2b,
      confirmationUrl: body.confirmationUrl,
      validationUrl: body.validationUrl,
      stkCallbackUrl: body.stkCallbackUrl,
      actor: {
        uid: auth.session.uid,
        usr: auth.session.usr,
        rname: auth.session.rname,
        ip: getClientIp(request),
      },
      defaultsBuilder: {
        buildDefaultConfirmationUrl,
        buildDefaultValidationUrl,
        buildDefaultStkCallbackUrl,
        defaultOrigin: DEFAULT_APP_ORIGIN,
      },
    })

    return NextResponse.json(result)
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed protecting Daraja webhooks" },
      { status: 400 }
    )
  }
}
