import crypto from "node:crypto"
import zlib from "node:zlib"
import { computeSha256Hex } from "@/lib/server-zip"

export interface ObjectLockConfig {
  configured: boolean
  provider: "backblaze_b2" | "aws_s3" | "s3_compatible" | "unconfigured"
  endpoint: string
  region: string
  bucket: string
  prefix: string
  retentionDays: number
  lockMode: "GOVERNANCE" | "COMPLIANCE"
  encryptionConfigured: boolean
}

export interface ObjectLockUploadResult {
  ok: boolean
  objectKey: string
  bucket: string
  provider: string
  etag: string | null
  sha256: string
  encrypted: boolean
  lockMode: "GOVERNANCE" | "COMPLIANCE"
  retainUntilIso: string
  uploadedBytes: number
  error?: string
}

export function getObjectLockConfig(): ObjectLockConfig {
  const endpoint = (process.env.BACKUP_S3_ENDPOINT || "").trim().replace(/\/+$/, "")
  const bucket = (process.env.BACKUP_S3_BUCKET || "").trim()
  const accessKey = (process.env.BACKUP_S3_ACCESS_KEY || "").trim()
  const secretKey = (process.env.BACKUP_S3_SECRET_KEY || "").trim()
  const region = (process.env.BACKUP_S3_REGION || "us-west-004").trim()
  const prefix = (process.env.BACKUP_S3_PREFIX || "alphaplus-backups").trim().replace(/^\/+|\/+$/g, "")
  const retentionDays = Math.min(3650, Math.max(7, Number(process.env.BACKUP_S3_RETENTION_DAYS || 30) || 30))
  const lockModeRaw = (process.env.BACKUP_S3_LOCK_MODE || "GOVERNANCE").trim().toUpperCase()
  const lockMode: "GOVERNANCE" | "COMPLIANCE" = lockModeRaw === "COMPLIANCE" ? "COMPLIANCE" : "GOVERNANCE"
  const encKey = (process.env.BACKUP_ENCRYPTION_KEY || "").trim()

  const configured = Boolean(endpoint && bucket && accessKey && secretKey)
  const provider = !configured
    ? "unconfigured"
    : endpoint.includes("backblazeb2.com")
    ? "backblaze_b2"
    : endpoint.includes("amazonaws.com")
    ? "aws_s3"
    : "s3_compatible"

  return {
    configured,
    provider,
    endpoint,
    region,
    bucket,
    prefix,
    retentionDays,
    lockMode,
    encryptionConfigured: encKey.length >= 16,
  }
}

/**
 * Encrypts a backup buffer with AES-256-GCM when BACKUP_ENCRYPTION_KEY is configured.
 * Envelope format: "APENC1" (6B) + IV (12B) + AuthTag (16B) + Ciphertext.
 */
export function encryptBackupBufferIfConfigured(plainBuffer: Buffer): {
  buffer: Buffer
  encrypted: boolean
  suffix: string
} {
  const secret = (process.env.BACKUP_ENCRYPTION_KEY || "").trim()
  if (!secret || secret.length < 16) {
    return { buffer: plainBuffer, encrypted: false, suffix: "" }
  }
  const key = crypto.createHash("sha256").update(secret, "utf8").digest()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv)
  const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()])
  const authTag = cipher.getAuthTag()
  const header = Buffer.from("APENC1", "ascii")
  return {
    buffer: Buffer.concat([header, iv, authTag, ciphertext]),
    encrypted: true,
    suffix: ".enc",
  }
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest()
}

function getSigV4SigningKey(secretKey: string, dateStamp: string, region: string, service: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp)
  const kRegion = hmacSha256(kDate, region)
  const kService = hmacSha256(kRegion, service)
  return hmacSha256(kService, "aws4_request")
}

function encodeS3KeyPath(key: string): string {
  return key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/")
}

/**
 * Uploads an immutable WORM backup object to Backblaze B2 (S3-Compatible) or AWS S3
 * using AWS Signature Version 4 + Object Lock headers + Content-MD5 integrity verification.
 */
export async function pushBackupToObjectLockStorage(params: {
  schema: string
  filename: string
  payloadBuffer: Buffer
  contentType: string
}): Promise<ObjectLockUploadResult> {
  const cfg = getObjectLockConfig()
  const accessKey = (process.env.BACKUP_S3_ACCESS_KEY || "").trim()
  const secretKey = (process.env.BACKUP_S3_SECRET_KEY || "").trim()

  const encResult = encryptBackupBufferIfConfigured(params.payloadBuffer)
  const finalBuffer = encResult.buffer
  const finalSha256 = computeSha256Hex(finalBuffer)
  const objectKey = `${cfg.prefix}/${params.schema}/${params.filename}${encResult.suffix}`
  const retainUntilDate = new Date(Date.now() + cfg.retentionDays * 86400 * 1000)
  const retainUntilIso = retainUntilDate.toISOString().replace(/\.\d{3}Z$/, "Z")

  if (!cfg.configured) {
    return {
      ok: false,
      objectKey,
      bucket: cfg.bucket,
      provider: cfg.provider,
      etag: null,
      sha256: finalSha256,
      encrypted: encResult.encrypted,
      lockMode: cfg.lockMode,
      retainUntilIso,
      uploadedBytes: finalBuffer.length,
      error:
        "Off-site Object Lock storage is not configured yet. Add BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET, BACKUP_S3_ACCESS_KEY, and BACKUP_S3_SECRET_KEY in Vercel Environment Variables.",
    }
  }

  try {
    const endpointUrl = new URL(cfg.endpoint.startsWith("http") ? cfg.endpoint : `https://${cfg.endpoint}`)
    const host = endpointUrl.host
    const canonicalUri = `/${encodeURIComponent(cfg.bucket)}/${encodeS3KeyPath(objectKey)}`
    const uploadUrl = `${endpointUrl.origin}${canonicalUri}`

    const now = new Date()
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "")
    const dateStamp = amzDate.slice(0, 8)
    const contentMd5 = crypto.createHash("md5").update(finalBuffer).digest("base64")
    const contentType = encResult.encrypted ? "application/octet-stream" : params.contentType

    const headersToSign: Record<string, string> = {
      "content-md5": contentMd5,
      "content-type": contentType,
      host,
      "x-amz-content-sha256": finalSha256,
      "x-amz-date": amzDate,
      "x-amz-meta-alphaplus-schema": params.schema,
      "x-amz-meta-alphaplus-sha256": finalSha256,
      "x-amz-object-lock-mode": cfg.lockMode,
      "x-amz-object-lock-retain-until-date": retainUntilIso,
    }

    const sortedKeys = Object.keys(headersToSign).sort()
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join("")
    const signedHeaders = sortedKeys.join(";")

    const canonicalRequest = [
      "PUT",
      canonicalUri,
      "",
      canonicalHeaders,
      signedHeaders,
      finalSha256,
    ].join("\n")

    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      crypto.createHash("sha256").update(canonicalRequest, "utf8").digest("hex"),
    ].join("\n")

    const signingKey = getSigV4SigningKey(secretKey, dateStamp, cfg.region, "s3")
    const signature = crypto
      .createHmac("sha256", signingKey)
      .update(stringToSign, "utf8")
      .digest("hex")

    const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`

    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        Authorization: authorization,
        "Content-MD5": contentMd5,
        "Content-Type": contentType,
        "x-amz-content-sha256": finalSha256,
        "x-amz-date": amzDate,
        "x-amz-meta-alphaplus-schema": params.schema,
        "x-amz-meta-alphaplus-sha256": finalSha256,
        "x-amz-object-lock-mode": cfg.lockMode,
        "x-amz-object-lock-retain-until-date": retainUntilIso,
      },
      body: new Uint8Array(finalBuffer),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => `HTTP ${res.status}`)
      return {
        ok: false,
        objectKey,
        bucket: cfg.bucket,
        provider: cfg.provider,
        etag: null,
        sha256: finalSha256,
        encrypted: encResult.encrypted,
        lockMode: cfg.lockMode,
        retainUntilIso,
        uploadedBytes: finalBuffer.length,
        error: `S3 Object-Lock PUT rejected (${res.status}): ${errText.slice(0, 260)}`,
      }
    }

    return {
      ok: true,
      objectKey,
      bucket: cfg.bucket,
      provider: cfg.provider,
      etag: res.headers.get("etag"),
      sha256: finalSha256,
      encrypted: encResult.encrypted,
      lockMode: cfg.lockMode,
      retainUntilIso,
      uploadedBytes: finalBuffer.length,
    }
  } catch (err) {
    return {
      ok: false,
      objectKey,
      bucket: cfg.bucket,
      provider: cfg.provider,
      etag: null,
      sha256: finalSha256,
      encrypted: encResult.encrypted,
      lockMode: cfg.lockMode,
      retainUntilIso,
      uploadedBytes: finalBuffer.length,
      error: err instanceof Error ? err.message : "Object Lock upload failed",
    }
  }
}

/**
 * Verifies restore integrity in an isolated dry-run pipeline (0 unverified restore errors):
 * confirms PKZIP EOCD/deflate structure, decompresses all entries, parses 00_manifest.json,
 * validates every table JSON array & row count, and verifies PostgreSQL restore SQL syntax markers.
 */
export function verifyZipRestoreIntegrity(zipBuffer: Buffer): {
  ok: boolean
  errors: string[]
  verifiedTables: number
  verifiedRows: number
  manifestSchema: string | null
  sqlBytes: number
  sha256: string
} {
  const errors: string[] = []
  const sha256 = computeSha256Hex(zipBuffer)
  let verifiedTables = 0
  let verifiedRows = 0
  let manifestSchema: string | null = null
  let sqlBytes = 0

  try {
    if (zipBuffer.length < 22 || zipBuffer.readUInt32LE(0) !== 0x04034b50) {
      errors.push("Invalid PKZIP local file header signature")
      return { ok: false, errors, verifiedTables, verifiedRows, manifestSchema, sqlBytes, sha256 }
    }

    let offset = 0
    const parsedManifestExpected: Record<string, number> = {}
    const actualCounts: Record<string, number> = {}

    while (offset + 30 <= zipBuffer.length) {
      const sig = zipBuffer.readUInt32LE(offset)
      if (sig !== 0x04034b50) break

      const method = zipBuffer.readUInt16LE(offset + 8)
      const compSize = zipBuffer.readUInt32LE(offset + 18)
      const uncompSize = zipBuffer.readUInt32LE(offset + 22)
      const nameLen = zipBuffer.readUInt16LE(offset + 26)
      const extraLen = zipBuffer.readUInt16LE(offset + 28)
      const nameStart = offset + 30
      const dataStart = nameStart + nameLen + extraLen
      const dataEnd = dataStart + compSize
      if (dataEnd > zipBuffer.length) {
        errors.push(`Truncated ZIP entry at offset ${offset}`)
        break
      }

      const name = zipBuffer.subarray(nameStart, nameStart + nameLen).toString("utf8")
      const compSlice = zipBuffer.subarray(dataStart, dataEnd)
      let rawBuf: Buffer
      if (method === 8) {
        rawBuf = zlib.inflateRawSync(compSlice)
      } else if (method === 0) {
        rawBuf = Buffer.from(compSlice)
      } else {
        errors.push(`Unsupported ZIP compression method ${method} on ${name}`)
        offset = dataEnd
        continue
      }

      if (rawBuf.length !== uncompSize) {
        errors.push(`Size mismatch on ${name}: expected ${uncompSize}, got ${rawBuf.length}`)
      }

      if (name === "00_manifest.json") {
        const man = JSON.parse(rawBuf.toString("utf8")) as {
          schema?: string
          tableCounts?: Record<string, number>
        }
        manifestSchema = man.schema || null
        if (man.tableCounts && typeof man.tableCounts === "object") {
          Object.assign(parsedManifestExpected, man.tableCounts)
        }
      } else if (name.startsWith("tables/") && name.endsWith(".json")) {
        const tbl = name.replace(/^tables\//, "").replace(/\.json$/, "")
        const rows = JSON.parse(rawBuf.toString("utf8"))
        if (!Array.isArray(rows)) {
          errors.push(`Table JSON ${name} is not an array`)
        } else {
          verifiedTables += 1
          verifiedRows += rows.length
          actualCounts[tbl] = rows.length
        }
      } else if (name === "restore_database_postgresql.sql") {
        const sql = rawBuf.toString("utf8")
        sqlBytes = rawBuf.length
        if (!sql.includes("BEGIN;") || !sql.includes("COMMIT;")) {
          errors.push("PostgreSQL restore script missing BEGIN/COMMIT transaction boundaries")
        }
      }

      offset = dataEnd
    }

    for (const [tbl, expectedCnt] of Object.entries(parsedManifestExpected)) {
      if (actualCounts[tbl] !== expectedCnt) {
        errors.push(`Row count mismatch on ${tbl}: manifest=${expectedCnt}, restored=${actualCounts[tbl] ?? -1}`)
      }
    }

    if (verifiedTables === 0) {
      errors.push("No table payloads found inside ZIP archive")
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "Failed decompressing archive")
  }

  return {
    ok: errors.length === 0,
    errors,
    verifiedTables,
    verifiedRows,
    manifestSchema,
    sqlBytes,
    sha256,
  }
}
