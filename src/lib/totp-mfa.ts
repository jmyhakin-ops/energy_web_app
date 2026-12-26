import crypto from "node:crypto"

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

function encodeBase32(buf: Buffer): string {
  let bits = 0
  let value = 0
  let output = ""
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i]
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return output
}

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "")
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i])
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

export function generateTotpSecret(bytes = 20): string {
  return encodeBase32(crypto.randomBytes(bytes))
}

export function buildTotpOtpAuthUri(params: {
  secret: string
  username: string
  schema: string
  issuer?: string
}): string {
  const issuer = params.issuer || "AlphaPlus Energy"
  const label = `${issuer}:${params.username}@${params.schema}`
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${encodeURIComponent(
    params.secret
  )}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`
}

export function computeHotpCode(secretBase32: string, counter: number, digits = 6): string {
  const key = decodeBase32(secretBase32)
  const msg = Buffer.alloc(8)
  const hi = Math.floor(counter / 0x100000000)
  const lo = counter >>> 0
  msg.writeUInt32BE(hi, 0)
  msg.writeUInt32BE(lo, 4)

  const hmac = crypto.createHmac("sha1", key).update(msg).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)

  const mod = 10 ** digits
  return String(binCode % mod).padStart(digits, "0")
}

export function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  windowSteps = 1,
  nowMs = Date.now()
): boolean {
  const clean = String(candidateCode || "").replace(/\s+/g, "").trim()
  if (!/^\d{6}$/.test(clean) || !secretBase32) return false

  const step = Math.floor(nowMs / 1000 / 30)
  const candidateBuf = Buffer.from(clean, "utf8")

  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const expected = computeHotpCode(secretBase32, step + delta, 6)
    const expectedBuf = Buffer.from(expected, "utf8")
    if (
      expectedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      return true
    }
  }
  return false
}
