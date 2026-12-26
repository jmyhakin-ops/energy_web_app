import crypto from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { getServerSupabase, writeServerAuditLog } from "@/lib/server-audit"
import { BACKUP_TABLE_CATALOG } from "@/lib/backup-catalog"
import {
  computeSha256Hex,
  createStandardZipBuffer,
  generateCsvFromRows,
  generatePostgresRestoreSql,
} from "@/lib/server-zip"
import {
  getObjectLockConfig,
  pushBackupToObjectLockStorage,
} from "@/lib/object-lock-backup"

export const dynamic = "force-dynamic"
export const maxDuration = 60

async function readAllRowsForCron(
  client: NonNullable<ReturnType<typeof getServerSupabase>>["client"],
  tableName: string
): Promise<Record<string, unknown>[] | null> {
  const rows: Record<string, unknown>[] = []
  let offset = 0
  while (offset < 40000) {
    const { data, error } = await client
      .from(tableName)
      .select("*")
      .range(offset, offset + 999)
    if (error) return null
    const batch = (data || []) as Record<string, unknown>[]
    rows.push(...batch)
    if (batch.length < 1000) break
    offset += 1000
  }
  return rows
}

function redactSecretsForCron(tableName: string, row: Record<string, unknown>): Record<string, unknown> {
  if (tableName === "users_new") {
    return { ...row, password_hash: row.password_hash ? "[REDACTED]" : null }
  }
  if (tableName === "c2b_station_settings") {
    return {
      ...row,
      consumer_secret: row.consumer_secret ? "[REDACTED]" : null,
      stk_consumer_secret: row.stk_consumer_secret ? "[REDACTED]" : null,
      stk_passkey: row.stk_passkey ? "[REDACTED]" : null,
    }
  }
  return row
}

/**
 * GET /api/backup/cron
 * Scheduled daily WORM Object-Lock backup worker (Vercel Cron / GitHub Actions).
 * Requires `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(request: NextRequest) {
  const cronSecret = (process.env.CRON_SECRET || "").trim()
  if (!cronSecret || cronSecret.length < 12) {
    return NextResponse.json(
      { success: false, error: "CRON_SECRET must be set in Vercel Environment Variables." },
      { status: 500 }
    )
  }

  const authHeader = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim()
  if (
    !authHeader ||
    authHeader.length !== cronSecret.length ||
    !crypto.timingSafeEqual(Buffer.from(authHeader), Buffer.from(cronSecret))
  ) {
    return NextResponse.json({ success: false, error: "Unauthorized cron token" }, { status: 401 })
  }

  const objCfg = getObjectLockConfig()
  if (!objCfg.configured) {
    return NextResponse.json(
      {
        success: false,
        error: "Object-Lock Backblaze B2 / AWS S3 variables are not configured in Vercel.",
      },
      { status: 400 }
    )
  }

  const pubConn = getServerSupabase("public")
  if (!pubConn) {
    return NextResponse.json({ success: false, error: "Supabase not configured" }, { status: 500 })
  }

  const schemas = new Set<string>([sanitizeDbSchema(process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "public")])
  try {
    const { data: tenants } = await pubConn.client
      .from("tenant_directory")
      .select("schema_name")
      .eq("is_active", true)
    for (const t of (tenants || []) as Array<{ schema_name?: string }>) {
      if (t.schema_name) schemas.add(sanitizeDbSchema(t.schema_name))
    }
  } catch {
    // tenant_directory optional
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + "Z"
  const results: Array<{ schema: string; ok: boolean; objectKey?: string; sha256?: string; error?: string }> = []

  for (const schema of schemas) {
    const conn = getServerSupabase(schema)
    if (!conn) continue

    const tableRowsMap: Record<string, Record<string, unknown>[]> = {}
    let totalRows = 0
    for (const tbl of BACKUP_TABLE_CATALOG) {
      const rows = await readAllRowsForCron(conn.client, tbl.name)
      if (!rows) continue
      const safeRows = rows.map((r) => redactSecretsForCron(tbl.name, r))
      tableRowsMap[tbl.name] = safeRows
      totalRows += safeRows.length
    }

    const manifest = {
      system: "AlphaPlus Petroleum ERP",
      mode: "automated_cron_worm",
      schema,
      generatedAtUtc: new Date().toISOString(),
      totalRows,
      tablesCount: Object.keys(tableRowsMap).length,
    }

    const zipEntries: Array<{ name: string; content: string | Buffer }> = [
      { name: "00_manifest.json", content: JSON.stringify(manifest, null, 2) },
      { name: "restore_database_postgresql.sql", content: generatePostgresRestoreSql(schema, tableRowsMap) },
    ]
    for (const [tblName, rows] of Object.entries(tableRowsMap)) {
      zipEntries.push({ name: `tables/${tblName}.json`, content: JSON.stringify(rows) })
      if (rows.length > 0) {
        zipEntries.push({ name: `csv/${tblName}.csv`, content: generateCsvFromRows(rows) })
      }
    }

    const zip = createStandardZipBuffer(zipEntries)
    const filename = `alphaplus_${schema}_cron_${stamp}.zip`
    const upload = await pushBackupToObjectLockStorage({
      schema,
      filename,
      payloadBuffer: zip.buffer,
      contentType: "application/zip",
    })

    if (upload.ok) {
      await writeServerAuditLog(schema, {
        actor_username: "system-cron",
        actor_role: "Automation",
        action: "BACKUP_CRON_WORM_UPLOADED",
        entity_type: "backup_worm",
        entity_id: upload.objectKey,
        summary: `Automated ${upload.lockMode} WORM backup (${Object.keys(tableRowsMap).length} tables, ${totalRows} rows) retained until ${upload.retainUntilIso}`,
        source: "api",
      })
    }

    results.push({
      schema,
      ok: upload.ok,
      objectKey: upload.objectKey,
      sha256: upload.sha256 || computeSha256Hex(zip.buffer),
      error: upload.error,
    })
  }

  return NextResponse.json({
    success: results.every((r) => r.ok),
    provider: objCfg.provider,
    bucket: objCfg.bucket,
    lockMode: objCfg.lockMode,
    retentionDays: objCfg.retentionDays,
    results,
  })
}
