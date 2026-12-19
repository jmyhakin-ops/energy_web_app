import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import {
  buildDefaultConfirmationUrl,
  buildDefaultValidationUrl,
  validateDarajaCallbackUrl,
} from "@/lib/mpesa-station-config"
import {
  appendWebhookTokenToUrl,
  resolveDarajaWebhookSecurity,
  saveDarajaWebhookSettingsJson,
} from "@/lib/daraja-webhook-security"

function getPrimaryDb(schema = "public") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { db: { schema } })
}

async function getDarajaAccessToken(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string
): Promise<{ token?: string; error?: string; raw?: unknown }> {
  const basic = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64")
  const res = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: "application/json",
    },
    cache: "no-store",
  })
  const text = await res.text()
  let parsed: Record<string, unknown> = {}
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    parsed = { raw: text }
  }

  if (!res.ok || !parsed.access_token) {
    return {
      error:
        (parsed.errorMessage as string) ||
        (parsed.error_description as string) ||
        `OAuth failed (HTTP ${res.status})`,
      raw: parsed,
    }
  }
  return { token: String(parsed.access_token) }
}

/**
 * POST /api/pay/c2b-register
 * Supports:
 * - action: "register" (default): Calls Safaricom Daraja C2B v2/v1 registerurl API
 * - action: "simulate": Triggers Daraja Sandbox C2B simulation OR local callback test
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: "register" | "simulate" | "test_oauth"
      stationId?: number
      schema?: string
      environment?: "production" | "sandbox"
      version?: "v2" | "v1"
      shortCode?: string
      consumerKey?: string
      consumerSecret?: string
      responseType?: "Completed" | "Cancelled"
      confirmationUrl?: string
      validationUrl?: string
      simulateAmount?: number
      simulatePhone?: string
      simulateRef?: string
      commandId?: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline"
    }

    const action = body.action || "register"
    const stationId = Number(body.stationId || 1)
    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )

    const auth = await requireAuthenticatedApi(request, {
      requireSuperAdmin: true,
      schemaOverride: schema,
    })
    if (!auth.ok) {
      return NextResponse.json({ success: false, message: auth.message }, { status: auth.status })
    }
    const environment = body.environment === "sandbox" ? "sandbox" : "production"
    const version = body.version === "v1" ? "v1" : "v2"

    // Resolve saved C2B credentials (separated c2b_* first, then fallback stations.mpesa_*)
    let consumerKey = (body.consumerKey || "").trim()
    let consumerSecret = (body.consumerSecret || "").trim()
    let shortCode = (body.shortCode || "").trim()

    const primaryDb = getPrimaryDb(schema)
    if (primaryDb && (!consumerKey || !consumerSecret || !shortCode)) {
      try {
        const { data: extCfg } = await primaryDb
          .from("c2b_station_settings")
          .select("c2b_consumer_key, c2b_consumer_secret, c2b_shortcode")
          .eq("station_id", stationId)
          .maybeSingle()
        if (extCfg) {
          consumerKey = consumerKey || String(extCfg.c2b_consumer_key || "").trim()
          consumerSecret = consumerSecret || String(extCfg.c2b_consumer_secret || "").trim()
          shortCode = shortCode || String(extCfg.c2b_shortcode || "").trim()
        }
      } catch {
        // c2b_station_settings optional
      }

      if (!consumerKey || !consumerSecret || !shortCode) {
        const { data: st } = await primaryDb
          .from("stations")
          .select("mpesa_consumer_key, mpesa_consumer_secret, mpesa_shortcode, mpesa_till_number")
          .eq("station_id", stationId)
          .maybeSingle()

        if (st) {
          consumerKey = consumerKey || String(st.mpesa_consumer_key || "").trim()
          consumerSecret = consumerSecret || String(st.mpesa_consumer_secret || "").trim()
          shortCode = shortCode || String(st.mpesa_shortcode || st.mpesa_till_number || "").trim()
        }
      }
    }

    if (!consumerKey || !consumerSecret || (!shortCode && action !== "test_oauth")) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Missing Daraja Consumer Key, Consumer Secret, or Store/ShortCode. Fill & save them for this station first.",
        },
        { status: 400 }
      )
    }

    const darajaBaseUrl =
      environment === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke"

    const origin =
      request.headers.get("origin") ||
      (request.headers.get("host") ? `https://${request.headers.get("host")}` : undefined)

    const webhookSec = await resolveDarajaWebhookSecurity(schema, stationId)

    let confirmationUrl = (
      body.confirmationUrl || buildDefaultConfirmationUrl(stationId, origin, schema)
    ).trim()
    let validationUrl = (
      body.validationUrl || buildDefaultValidationUrl(stationId, origin, schema)
    ).trim()

    if (webhookSec.token) {
      confirmationUrl = appendWebhookTokenToUrl(confirmationUrl, webhookSec.token)
      validationUrl = appendWebhookTokenToUrl(validationUrl, webhookSec.token)
    }
    const responseType = body.responseType === "Cancelled" ? "Cancelled" : "Completed"

    if (action === "register") {
      const confCheck = validateDarajaCallbackUrl(confirmationUrl)
      if (!confCheck.valid) {
        return NextResponse.json(
          { success: false, message: `Invalid ConfirmationURL: ${confCheck.reason}` },
          { status: 400 }
        )
      }
      const valCheck = validateDarajaCallbackUrl(validationUrl)
      if (!valCheck.valid) {
        return NextResponse.json(
          { success: false, message: `Invalid ValidationURL: ${valCheck.reason}` },
          { status: 400 }
        )
      }
    }

    // 1. Obtain Safaricom OAuth Token
    const authRes = await getDarajaAccessToken(darajaBaseUrl, consumerKey, consumerSecret)
    if (!authRes.token) {
      return NextResponse.json(
        {
          success: false,
          message: authRes.error || "Failed to authenticate with Safaricom Daraja OAuth",
          details: authRes.raw,
        },
        { status: 401 }
      )
    }

    if (action === "test_oauth") {
      return NextResponse.json({
        success: true,
        environment,
        shortCode,
        stationId,
        schema,
        message: `Daraja OAuth Verified! Live Access Token issued by ${environment} gateway.`,
      })
    }

    if (action === "simulate") {
      if (environment !== "sandbox") {
        return NextResponse.json(
          {
            success: false,
            message:
              "Safaricom's C2B Simulate endpoint only runs in Sandbox mode. For live Production testing, send KES 1 via real M-Pesa Till or use the 'Test Callback' button.",
          },
          { status: 400 }
        )
      }

      const simEndpoint = `${darajaBaseUrl}/mpesa/c2b/${version}/simulate`
      const simPayload = {
        ShortCode: shortCode,
        CommandID: body.commandId || "CustomerBuyGoodsOnline",
        Amount: String(Math.max(1, Math.floor(Number(body.simulateAmount || 100)))),
        Msisdn: (body.simulatePhone || "254708374149").replace(/\D/g, ""),
        BillRefNumber: (body.simulateRef || `STN${stationId}`).slice(0, 20),
      }

      const simResp = await fetch(simEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authRes.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(simPayload),
      })

      const simText = await simResp.text()
      let simJson: Record<string, unknown> = {}
      try {
        simJson = simText ? (JSON.parse(simText) as Record<string, unknown>) : {}
      } catch {
        simJson = { raw: simText }
      }

      return NextResponse.json(
        {
          success: simResp.ok && !simJson.errorCode,
          endpoint: simEndpoint,
          message:
            (simJson.ResponseDescription as string) ||
            (simJson.errorMessage as string) ||
            "Simulation call finished",
          darajaResponse: simJson,
        },
        { status: simResp.ok ? 200 : simResp.status }
      )
    }

    // 2. Register C2B Confirmation + Validation URLs (supports NEW Daraja v2 and legacy v1)
    const registerEndpoint = `${darajaBaseUrl}/mpesa/c2b/${version}/registerurl`
    const registerPayload = {
      ShortCode: shortCode,
      ResponseType: responseType,
      ConfirmationURL: confirmationUrl,
      ValidationURL: validationUrl,
    }

    const regResp = await fetch(registerEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authRes.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(registerPayload),
    })

    const regText = await regResp.text()
    let regJson: Record<string, unknown> = {}
    try {
      regJson = regText ? (JSON.parse(regText) as Record<string, unknown>) : {}
    } catch {
      regJson = { raw: regText }
    }

    const isSuccess =
      regResp.ok &&
      !regJson.errorCode &&
      (regJson.ResponseCode === "0" ||
        regJson.ResponseCode === "00000000" ||
        String(regJson.ResponseDescription || "").toLowerCase().includes("success"))

    const statusMsg =
      (regJson.ResponseDescription as string) ||
      (regJson.errorMessage as string) ||
      `Daraja returned HTTP ${regResp.status}`

    const alreadyRegistered =
      !isSuccess && statusMsg.toLowerCase().includes("already registered")

    // Record registration status if optional table exists
    if (primaryDb) {
      try {
        await primaryDb
          .from("c2b_station_settings")
          .upsert(
            {
              station_id: stationId,
              daraja_environment: environment,
              register_version: version,
              response_type: responseType,
              ...(alreadyRegistered
                ? {}
                : { confirmation_url: confirmationUrl, validation_url: validationUrl }),
              last_registered_at: new Date().toISOString(),
              last_register_status: alreadyRegistered
                ? `ACTIVE (${version}): ${statusMsg}`
                : `${isSuccess ? "OK" : "ERR"} (${version}): ${statusMsg}`,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "station_id" }
          )
      } catch {
        // ignore if table not migrated yet
      }
    }

    // If Safaricom confirms new tokenized URLs, lock C2B token check.
    // If Safaricom says "URLs are already registered", keep C2B open (protected by ShortCode verification) so live Till payments never break!
    if (isSuccess && webhookSec.token) {
      await saveDarajaWebhookSettingsJson(schema, {
        enforce_c2b_webhook_token: true,
        enforce_stk_webhook_token: true,
      })
    } else if (alreadyRegistered) {
      await saveDarajaWebhookSettingsJson(schema, {
        enforce_c2b_webhook_token: false,
        ...(webhookSec.token ? { enforce_stk_webhook_token: true } : {}),
      })
    }

    return NextResponse.json(
      {
        success: isSuccess,
        alreadyRegistered,
        endpoint: registerEndpoint,
        shortCode,
        stationId,
        schema,
        version,
        confirmationUrl,
        validationUrl,
        message: alreadyRegistered
          ? "URLs are already registered on Safaricom Production! Your live Till C2B URLs remain active & protected by ShortCode validation, and STK Push uses your Webhook Key dynamically."
          : statusMsg,
        darajaResponse: regJson,
      },
      {
        status: isSuccess || alreadyRegistered ? 200 : regResp.status >= 400 ? regResp.status : 400,
      }
    )
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Failed to register C2B URLs",
      },
      { status: 500 }
    )
  }
}
