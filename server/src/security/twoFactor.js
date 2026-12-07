import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto'
import { generateSecret, generateURI, verify } from 'otplib'
import QRCode from 'qrcode'

const issuer = 'Pawan Digital Studio'

export function encryptTotpSecret(secret, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [iv, tag, encrypted].map((part) => part.toString('base64url')).join('.')
}

export function decryptTotpSecret(encryptedSecret, key) {
  const [encodedIv, encodedTag, encodedCiphertext, extra] = encryptedSecret.split('.')
  if (!encodedIv || !encodedTag || !encodedCiphertext || extra) {
    throw new Error('Stored two-factor secret is invalid.')
  }

  const iv = Buffer.from(encodedIv, 'base64url')
  const tag = Buffer.from(encodedTag, 'base64url')
  const ciphertext = Buffer.from(encodedCiphertext, 'base64url')
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error('Stored two-factor secret is invalid.')
  }

  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

export async function createTotpSetup(email) {
  const secret = generateSecret()
  const uri = generateURI({ issuer, label: email, secret })
  const qrCodeDataUrl = await QRCode.toDataURL(uri, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 240,
  })
  return { secret, qrCodeDataUrl }
}

export async function verifyTotp(secret, token) {
  const result = await verify({ secret, token })
  return result.valid ? result.timeStep + result.delta : null
}

export function createRecoveryCodes() {
  const codes = Array.from({ length: 10 }, () => {
    const rawCode = randomBytes(10).toString('hex').toUpperCase()
    return rawCode.match(/.{4}/g).join('-')
  })
  return {
    codes,
    hashes: codes.map(hashRecoveryCode),
  }
}

export function hashRecoveryCode(code) {
  return createHash('sha256')
    .update(code.replace(/-/g, '').toUpperCase())
    .digest('hex')
}
