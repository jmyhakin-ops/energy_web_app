import crypto from "node:crypto"
import zlib from "node:zlib"

// Precompute IEEE 802.3 CRC-32 lookup table for genuine PKZIP validation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function getDosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear())
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f)
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f)
  return { dosTime, dosDate }
}

/**
 * Create a genuine, standard PKZIP compressed archive (.zip) using zlib deflate-raw (level 9).
 * Compatible with Windows Explorer, macOS Archive Utility, 7-Zip, WinRAR, and Web DecompressionStream.
 */
export function createStandardZipBuffer(
  entries: Array<{ name: string; content: string | Buffer }>
): { buffer: Buffer; rawBytes: number; compressedBytes: number } {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  const { dosTime, dosDate } = getDosDateTime(new Date())

  let offset = 0
  let rawBytes = 0

  for (const entry of entries) {
    const raw = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content, "utf8")
    rawBytes += raw.length
    const compressed = zlib.deflateRawSync(raw, { level: 9 })
    const useDeflate = compressed.length < raw.length
    const payload = useDeflate ? compressed : raw
    const method = useDeflate ? 8 : 0
    const checksum = crc32(raw)
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, "/"), "utf8")

    // 30-byte Local File Header + filename
    const localHeader = Buffer.alloc(30 + nameBuf.length)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4) // version needed
    localHeader.writeUInt16LE(0x0800, 6) // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(dosTime, 10)
    localHeader.writeUInt16LE(dosDate, 12)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(payload.length, 18)
    localHeader.writeUInt32LE(raw.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28) // extra len
    nameBuf.copy(localHeader, 30)

    localParts.push(localHeader, payload)

    // 46-byte Central Directory Header + filename
    const centralHeader = Buffer.alloc(46 + nameBuf.length)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4) // version made by
    centralHeader.writeUInt16LE(20, 6) // version needed
    centralHeader.writeUInt16LE(0x0800, 8) // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(dosTime, 12)
    centralHeader.writeUInt16LE(dosDate, 14)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(payload.length, 20)
    centralHeader.writeUInt32LE(raw.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)
    nameBuf.copy(centralHeader, 46)

    centralParts.push(centralHeader)
    offset += localHeader.length + payload.length
  }

  const centralDirBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDirBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  const buffer = Buffer.concat([...localParts, centralDirBuf, eocd])
  return { buffer, rawBytes, compressedBytes: buffer.length }
}

export function createGzipBuffer(content: string | Buffer): {
  buffer: Buffer
  rawBytes: number
  compressedBytes: number
} {
  const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8")
  const compressed = zlib.gzipSync(raw, { level: 9 })
  return {
    buffer: compressed,
    rawBytes: raw.length,
    compressedBytes: compressed.length,
  }
}

export function computeSha256Hex(buf: Buffer | string): string {
  return crypto.createHash("sha256").update(buf).digest("hex")
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return ""
  const s = typeof val === "object" ? JSON.stringify(val) : String(val)
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export function generateCsvFromRows(rows: Record<string, unknown>[]): string {
  if (!rows.length) return ""
  const headersSet = new Set<string>()
  for (const row of rows) {
    Object.keys(row).forEach((k) => headersSet.add(k))
  }
  const headers = Array.from(headersSet)
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(",")),
  ]
  return lines.join("\n")
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL"
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL"
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE"
  if (typeof val === "object") {
    const json = JSON.stringify(val).replace(/'/g, "''")
    return `'${json}'::jsonb`
  }
  return `'${String(val).replace(/'/g, "''")}'`
}

export function generatePostgresRestoreSql(
  schema: string,
  tables: Record<string, Record<string, unknown>[]>
): string {
  const cleanSchema = schema.replace(/[^a-zA-Z0-9_]/g, "") || "public"
  const lines: string[] = [
    `-- ============================================================================`,
    `-- AlphaPlus Petroleum ERP — Compressed Backup & PostgreSQL Restore Script`,
    `-- Schema: ${cleanSchema}`,
    `-- Generated At (UTC): ${new Date().toISOString()}`,
    `-- ============================================================================`,
    `BEGIN;`,
    `SET search_path TO "${cleanSchema}", public;`,
    ``,
  ]

  for (const [tableName, rows] of Object.entries(tables)) {
    if (!rows.length) continue
    const cleanTable = tableName.replace(/[^a-zA-Z0-9_]/g, "")
    lines.push(`-- Table: ${cleanSchema}.${cleanTable} (${rows.length} rows)`)
    const colsSet = new Set<string>()
    for (const r of rows) {
      Object.keys(r).forEach((k) => colsSet.add(k))
    }
    const cols = Array.from(colsSet)
    const quotedCols = cols.map((c) => `"${c.replace(/"/g, "")}"`).join(", ")

    // Emit compact multi-row INSERTs in batches of 100 rows
    for (let i = 0; i < rows.length; i += 100) {
      const batch = rows.slice(i, i + 100)
      const valuesSql = batch
        .map((r) => `(${cols.map((c) => sqlLiteral(r[c])).join(", ")})`)
        .join(",\n  ")
      lines.push(
        `INSERT INTO "${cleanSchema}"."${cleanTable}" (${quotedCols})\nVALUES\n  ${valuesSql}\nON CONFLICT DO NOTHING;`
      )
    }
    lines.push("")
  }

  lines.push(`COMMIT;`)
  lines.push("")
  return lines.join("\n")
}
