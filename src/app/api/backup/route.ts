import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { isSuperAdminAccess, requireAuthenticatedApi } from "@/lib/server-auth"
import {
  getClientDeviceId,
  getClientIp,
  getServerSupabase,
  isMissingRelationError,
  writeServerAuditLog,
} from "@/lib/server-audit"
import {
  BACKUP_TABLE_CATALOG,
  type BackupFormat,
  type BackupHistoryEntry,
  type BackupScheduleConfig,
  type TableInspectInfo,
} from "@/lib/backup-catalog"
import {
  computeSha256Hex,
  createGzipBuffer,
  createStandardZipBuffer,
  generateCsvFromRows,
  generatePostgresRestoreSql,
} from "@/lib/server-zip"
import {
  getObjectLockConfig,
  pushBackupToObjectLockStorage,
  verifyZipRestoreIntegrity,
} from "@/lib/object-lock-backup"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const DEFAULT_SCHEDULE: BackupScheduleConfig = {
  frequency: "daily",
  preferredFormat: "zip",
  includeCsv: true,
  includeSql: true,
  remindOnDue: true,
}

interface StoredBackupConfig {
  schedule?: BackupScheduleConfig
  history?: BackupHistoryEntry[]
}

function getEatFileStamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date())
  const map: Record<string, string> = {}
  parts.forEach((p) => {
    map[p.type] = p.value
  })
  return `${map.year || "2026"}-${map.month || "01"}-${map.day || "01"}_${map.hour || "00"}${map.minute || "00"}${map.second || "00"}_EAT`
}

async function readBackupConfigFromDb(schema: string): Promise<{
  schedule: BackupScheduleConfig
  history: BackupHistoryEntry[]
}> {
  const conn = getServerSupabase(schema)
  if (!conn) return { schedule: DEFAULT_SCHEDULE, history: [] }
  try {
    const { data, error } = await conn.client
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()
    if (error || !data) return { schedule: DEFAULT_SCHEDULE, history: [] }
    const sj = (data.settings_json || {}) as Record<string, unknown>
    const stored = (sj.backup_config_v1 || {}) as StoredBackupConfig
    return {
      schedule: { ...DEFAULT_SCHEDULE, ...(stored.schedule || {}) },
      history: Array.isArray(stored.history) ? stored.history : [],
    }
  } catch {
    return { schedule: DEFAULT_SCHEDULE, history: [] }
  }
}

async function saveBackupConfigToDb(
  schema: string,
  updater: (curr: { schedule: BackupScheduleConfig; history: BackupHistoryEntry[] }) => StoredBackupConfig
): Promise<boolean> {
  const conn = getServerSupabase(schema)
  if (!conn) return false
  try {
    const { data: existing, error: selErr } = await conn.client
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()
    if (selErr && isMissingRelationError(selErr)) return false

    const prevJson = ((existing?.settings_json || {}) as Record<string, unknown>) || {}
    const currStored = (prevJson.backup_config_v1 || {}) as StoredBackupConfig
    const nextConfig = updater({
      schedule: { ...DEFAULT_SCHEDULE, ...(currStored.schedule || {}) },
      history: Array.isArray(currStored.history) ? currStored.history : [],
    })

    const nextJson = {
      ...prevJson,
      backup_config_v1: nextConfig,
    }

    if (existing) {
      const { error } = await conn.client
        .from("app_settings")
        .update({ settings_json: nextJson, updated_at: new Date().toISOString() })
        .eq("station_id", 0)
      return !error
    }
    const { error } = await conn.client
      .from("app_settings")
      .insert([{ station_id: 0, settings_json: nextJson, updated_at: new Date().toISOString() }])
    return !error
  } catch {
    return false
  }
}

function resolveAllowedSchema(request: NextRequest, session: { schema: string; rid: number; rname: string; usr: string }, bodySchema?: string | null): {
  schema: string
  canCrossSchema: boolean
  isSuper: boolean
} {
  const isSuper = isSuperAdminAccess({
    roleId: session.rid,
    roleName: session.rname,
    username: session.usr,
  })
  const { searchParams } = new URL(request.url)
  const requested = bodySchema || searchParams.get("schema") || request.headers.get("x-db-schema")
  const sessionSchema = sanitizeDbSchema(session.schema || "public")
  const resolved = isSuper && requested ? sanitizeDbSchema(requested) : sessionSchema
  return { schema: resolved, canCrossSchema: isSuper, isSuper }
}

function sanitizeRowForBackup(tableName: string, row: Record<string, unknown>, includeSecrets: boolean): Record<string, unknown> {
  if (includeSecrets) return row
  if (tableName === "users_new") {
    return {
      ...row,
      password_hash: row.password_hash ? "[REDACTED]" : null,
    }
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

async function fetchPaginatedTable(
  client: NonNullable<ReturnType<typeof getServerSupabase>>["client"],
  tableName: string,
  maxRows = 50000
): Promise<{ exists: boolean; rows: Record<string, unknown>[] }> {
  const pageSize = 1000
  const allRows: Record<string, unknown>[] = []
  let offset = 0

  while (offset < maxRows) {
    const { data, error } = await client
      .from(tableName)
      .select("*")
      .range(offset, offset + pageSize - 1)

    if (error) {
      if (isMissingRelationError(error)) {
        return { exists: false, rows: [] }
      }
      throw new Error(`Failed reading ${tableName}: ${error.message}`)
    }

    const batch = (data || []) as Record<string, unknown>[]
    allRows.push(...batch)
    if (batch.length < pageSize) break
    offset += pageSize
  }

  return { exists: true, rows: allRows }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const { schema, canCrossSchema, isSuper } = resolveAllowedSchema(request, auth.session)
    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Supabase not configured" }, { status: 500 })
    }

    const inspectResults = await Promise.all(
      BACKUP_TABLE_CATALOG.map(async (tbl): Promise<TableInspectInfo> => {
        try {
          const { count, error } = await conn.client
            .from(tbl.name)
            .select("*", { count: "exact", head: true })
          if (error) {
            return {
              name: tbl.name,
              label: tbl.label,
              category: tbl.category,
              description: tbl.description,
              exists: false,
              rowCount: 0,
              estRawBytes: 0,
              estCompressedBytes: 0,
            }
          }
          const rows = Number(count || 0)
          const estRawBytes = rows * tbl.avgRowBytesEstimate
          // Typical JSON/CSV deflate ratio ~85-90% savings
          const estCompressedBytes = Math.round(estRawBytes * 0.14)
          return {
            name: tbl.name,
            label: tbl.label,
            category: tbl.category,
            description: tbl.description,
            exists: true,
            rowCount: rows,
            estRawBytes,
            estCompressedBytes,
          }
        } catch {
          return {
            name: tbl.name,
            label: tbl.label,
            category: tbl.category,
            description: tbl.description,
            exists: false,
            rowCount: 0,
            estRawBytes: 0,
            estCompressedBytes: 0,
          }
        }
      })
    )

    const { schedule, history } = await readBackupConfigFromDb(schema)
    const totalTablesPresent = inspectResults.filter((t) => t.exists).length
    const totalRows = inspectResults.reduce((s, t) => s + t.rowCount, 0)
    const estimatedRawBytes = inspectResults.reduce((s, t) => s + t.estRawBytes, 0)
    const estimatedCompressedBytes = inspectResults.reduce((s, t) => s + t.estCompressedBytes, 0)

    const objectLockConfig = getObjectLockConfig()

    return NextResponse.json({
      success: true,
      schema,
      canCrossSchema,
      canExportCredentials: isSuper,
      totalTablesPresent,
      totalCatalogTables: BACKUP_TABLE_CATALOG.length,
      totalRows,
      estimatedRawBytes,
      estimatedCompressedBytes,
      tables: inspectResults,
      schedule,
      history,
      objectLockConfig,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed inspecting database" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as {
      format?: BackupFormat
      categories?: string[]
      tables?: string[]
      includeCsv?: boolean
      includeSql?: boolean
      includeCredentials?: boolean
      pushToObjectLock?: boolean
      action?: "export" | "test_restore"
      schema?: string
    }

    const { schema, isSuper } = resolveAllowedSchema(request, auth.session, body.schema || null)
    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Supabase not configured" }, { status: 500 })
    }

    const isDryRunTest = body.action === "test_restore"
    const format: BackupFormat =
      isDryRunTest ? "zip" : body.format === "gzip" || body.format === "sql_gz" ? body.format : "zip"
    const includeCsv = body.includeCsv !== false
    const includeSql = body.includeSql !== false
    const includeSecrets = Boolean(body.includeCredentials) && isSuper

    const selectedCatalog = BACKUP_TABLE_CATALOG.filter((tbl) => {
      if (Array.isArray(body.tables) && body.tables.length > 0) {
        return body.tables.includes(tbl.name)
      }
      if (Array.isArray(body.categories) && body.categories.length > 0) {
        return body.categories.includes(tbl.category)
      }
      return true
    })

    if (selectedCatalog.length === 0) {
      return NextResponse.json({ success: false, error: "No tables selected for backup." }, { status: 400 })
    }

    const tableRowsMap: Record<string, Record<string, unknown>[]> = {}
    const tableCounts: Record<string, number> = {}
    const missingTables: string[] = []
    let totalRows = 0

    // Process tables in controlled concurrent batches of 6 so DB stays fast
    for (let i = 0; i < selectedCatalog.length; i += 6) {
      const slice = selectedCatalog.slice(i, i + 6)
      const results = await Promise.all(
        slice.map(async (tbl) => {
          const res = await fetchPaginatedTable(conn.client, tbl.name)
          return { tbl, res }
        })
      )
      for (const { tbl, res } of results) {
        if (!res.exists) {
          missingTables.push(tbl.name)
          continue
        }
        const sanitized = res.rows.map((r) => sanitizeRowForBackup(tbl.name, r, includeSecrets))
        tableRowsMap[tbl.name] = sanitized
        tableCounts[tbl.name] = sanitized.length
        totalRows += sanitized.length
      }
    }

    const exportedTablesCount = Object.keys(tableRowsMap).length
    const stamp = getEatFileStamp()
    const createdAtIso = new Date().toISOString()

    const manifest = {
      system: "AlphaPlus Petroleum ERP",
      backupVersion: "2.0",
      schema,
      generatedAtUtc: createdAtIso,
      generatedAtEat: stamp,
      generatedBy: `${auth.session.usr} (${auth.session.rname})`,
      credentialsRedacted: !includeSecrets,
      tablesExportedCount: exportedTablesCount,
      optionalMissingTablesCount: missingTables.length,
      totalRows,
      tableCounts,
      missingTables,
    }

    let outBuffer: Buffer
    let rawBytes: number
    let compressedBytes: number
    let filename: string
    let contentType: string

    if (format === "gzip") {
      const jsonPayload = JSON.stringify({ manifest, tables: tableRowsMap })
      const gz = createGzipBuffer(jsonPayload)
      outBuffer = gz.buffer
      rawBytes = gz.rawBytes
      compressedBytes = gz.compressedBytes
      filename = `alphaplus_${schema}_backup_${stamp}.json.gz`
      contentType = "application/gzip"
    } else if (format === "sql_gz") {
      const sqlPayload = generatePostgresRestoreSql(schema, tableRowsMap)
      const gz = createGzipBuffer(sqlPayload)
      outBuffer = gz.buffer
      rawBytes = gz.rawBytes
      compressedBytes = gz.compressedBytes
      filename = `alphaplus_${schema}_restore_${stamp}.sql.gz`
      contentType = "application/gzip"
    } else {
      const zipEntries: Array<{ name: string; content: string | Buffer }> = [
        { name: "00_manifest.json", content: JSON.stringify(manifest, null, 2) },
      ]

      for (const [tblName, rows] of Object.entries(tableRowsMap)) {
        zipEntries.push({
          name: `tables/${tblName}.json`,
          content: JSON.stringify(rows),
        })
        if (includeCsv && rows.length > 0) {
          zipEntries.push({
            name: `csv/${tblName}.csv`,
            content: generateCsvFromRows(rows),
          })
        }
      }

      if (includeSql) {
        zipEntries.push({
          name: "restore_database_postgresql.sql",
          content: generatePostgresRestoreSql(schema, tableRowsMap),
        })
      }

      const zip = createStandardZipBuffer(zipEntries)
      outBuffer = zip.buffer
      rawBytes = zip.rawBytes
      compressedBytes = zip.compressedBytes
      filename = `alphaplus_${schema}_backup_${stamp}.zip`
      contentType = "application/zip"
    }

    const sha256 = computeSha256Hex(outBuffer)
    const ratioPct =
      rawBytes > 0 ? Math.max(0, Math.round(((rawBytes - compressedBytes) / rawBytes) * 1000) / 10) : 0

    // Dry-Run Restore Integrity Test (verifies 0 restore errors)
    if (isDryRunTest) {
      const startedMs = Date.now()
      const verify = verifyZipRestoreIntegrity(outBuffer)
      const durationMs = Date.now() - startedMs
      await writeServerAuditLog(schema, {
        actor_user_id: auth.session.uid,
        actor_username: auth.session.usr,
        actor_role: auth.session.rname,
        action: verify.ok ? "BACKUP_RESTORE_TEST_PASSED" : "BACKUP_RESTORE_TEST_FAILED",
        entity_type: "backup",
        entity_id: filename,
        summary: `Dry-run restore test: ${verify.ok ? "0 errors" : verify.errors.join("; ")} (${verify.verifiedTables} tables, ${verify.verifiedRows} rows in ${durationMs}ms)`,
        ip_address: getClientIp(request),
        device_id: getClientDeviceId(request),
        source: "web",
      })
      return NextResponse.json({
        success: verify.ok,
        filename,
        durationMs,
        rawBytes,
        compressedBytes,
        ratioPct,
        ...verify,
      })
    }

    // Optional Off-Site WORM Object-Lock Push (Backblaze B2 / AWS S3)
    if (body.pushToObjectLock) {
      const uploadRes = await pushBackupToObjectLockStorage({
        schema,
        filename,
        payloadBuffer: outBuffer,
        contentType,
      })
      if (!uploadRes.ok) {
        return NextResponse.json(
          { success: false, error: uploadRes.error || "Object-Lock push failed", upload: uploadRes },
          { status: 400 }
        )
      }
      const historyEntry: BackupHistoryEntry = {
        id: `WORM-${Date.now()}`,
        createdAt: createdAtIso,
        createdBy: `${auth.session.usr} (WORM:${uploadRes.provider})`,
        schema,
        format,
        filename: uploadRes.objectKey,
        tablesCount: exportedTablesCount,
        totalRows,
        rawBytes,
        compressedBytes: uploadRes.uploadedBytes,
        ratioPct,
        sha256: uploadRes.sha256,
      }
      await saveBackupConfigToDb(schema, (curr) => ({
        schedule: curr.schedule,
        history: [historyEntry, ...curr.history].slice(0, 25),
      }))
      await writeServerAuditLog(schema, {
        actor_user_id: auth.session.uid,
        actor_username: auth.session.usr,
        actor_role: auth.session.rname,
        action: "BACKUP_OBJECT_LOCK_PUSHED",
        entity_type: "backup_worm",
        entity_id: uploadRes.objectKey,
        summary: `Uploaded ${uploadRes.lockMode} WORM backup (${uploadRes.encrypted ? "AES-256-GCM" : "Unencrypted"}) until ${uploadRes.retainUntilIso}`,
        ip_address: getClientIp(request),
        device_id: getClientDeviceId(request),
        source: "web",
      })
      return NextResponse.json({
        success: true,
        upload: uploadRes,
        historyEntry,
      })
    }

    const historyEntry: BackupHistoryEntry = {
      id: `BKP-${Date.now()}`,
      createdAt: createdAtIso,
      createdBy: auth.session.usr,
      schema,
      format,
      filename,
      tablesCount: exportedTablesCount,
      totalRows,
      rawBytes,
      compressedBytes,
      ratioPct,
      sha256,
    }

    await saveBackupConfigToDb(schema, (curr) => ({
      schedule: curr.schedule,
      history: [historyEntry, ...curr.history].slice(0, 25),
    }))

    await writeServerAuditLog(schema, {
      actor_user_id: auth.session.uid,
      actor_username: auth.session.usr,
      actor_role: auth.session.rname,
      action: "DATABASE_BACKUP_EXPORT",
      entity_type: "backup",
      entity_id: filename,
      summary: `Exported ${format.toUpperCase()} backup (${exportedTablesCount} tables, ${totalRows} rows, ${compressedBytes} bytes, -${ratioPct}% compression)`,
      ip_address: getClientIp(request),
      device_id: getClientDeviceId(request),
      source: "web",
    })

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Backup-Filename": filename,
        "X-Backup-Raw-Bytes": String(rawBytes),
        "X-Backup-Compressed-Bytes": String(compressedBytes),
        "X-Backup-Ratio": String(ratioPct),
        "X-Backup-Sha256": sha256,
        "X-Backup-Total-Rows": String(totalRows),
        "X-Backup-Table-Count": String(exportedTablesCount),
      },
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed generating compressed backup" },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as {
      schema?: string
      schedule?: Partial<BackupScheduleConfig>
    }

    const { schema } = resolveAllowedSchema(request, auth.session, body.schema || null)
    const incoming = body.schedule || {}
    const nextSchedule: BackupScheduleConfig = {
      frequency:
        incoming.frequency === "12h" ||
        incoming.frequency === "shift_close" ||
        incoming.frequency === "weekly"
          ? incoming.frequency
          : "daily",
      preferredFormat:
        incoming.preferredFormat === "gzip" || incoming.preferredFormat === "sql_gz"
          ? incoming.preferredFormat
          : "zip",
      includeCsv: incoming.includeCsv !== false,
      includeSql: incoming.includeSql !== false,
      remindOnDue: incoming.remindOnDue !== false,
      lastUpdatedAt: new Date().toISOString(),
      note: incoming.note ? String(incoming.note).slice(0, 300) : undefined,
    }

    const saved = await saveBackupConfigToDb(schema, (curr) => ({
      schedule: nextSchedule,
      history: curr.history,
    }))

    return NextResponse.json({
      success: true,
      savedToCloud: saved,
      schedule: nextSchedule,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed saving backup schedule" },
      { status: 500 }
    )
  }
}
