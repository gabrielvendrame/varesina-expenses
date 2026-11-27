import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'

const TOKEN_PREFIX = 'gvx_'

/** Usata quando la Shortcut invia una categoria che l'utente non ha. */
export const FALLBACK_CATEGORY = { name: 'Altro', icon: '📦' }

/** Genera un token da 256 bit. In chiaro non va mai salvato: si salvano hash e versione cifrata. */
export function generateShortcutToken(): { token: string; tokenHash: string; tokenPrefix: string } {
    const token = TOKEN_PREFIX + randomBytes(32).toString('base64url')
    return {
        token,
        tokenHash: hashShortcutToken(token),
        // Abbastanza per riconoscere il token nella lista, troppo poco per indovinarlo.
        tokenPrefix: token.slice(0, TOKEN_PREFIX.length + 6),
    }
}

/**
 * Un token da 256 bit casuali non è attaccabile a dizionario: basta un digest
 * veloce, e cercarlo per hash nel DB evita confronti non a tempo costante.
 */
export function hashShortcutToken(token: string): string {
    return createHash('sha256').update(token).digest('hex')
}

// --- Cifratura reversibile, per poter ricopiare il token dalla pagina ---------
//
// L'hash serve ad autenticare; la copia cifrata serve solo a mostrarlo di nuovo
// al suo proprietario. Chiave: SHORTCUT_TOKEN_KEY, 32 byte in hex o base64
// (`openssl rand -hex 32`). Senza chiave i token funzionano ma non si ricopiano.

const ENCRYPTION_VERSION = 'v1'

function getEncryptionKey(): Buffer | null {
    const raw = process.env.SHORTCUT_TOKEN_KEY?.trim()
    if (!raw) return null
    const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64')
    if (key.length !== 32) {
        console.error('[shortcut] SHORTCUT_TOKEN_KEY non valida: servono 32 byte (hex o base64)')
        return null
    }
    return key
}

/** AES-256-GCM: "v1.<iv>.<tag>.<ciphertext>" in base64url, o null senza chiave. */
export function encryptShortcutToken(token: string): string | null {
    const key = getEncryptionKey()
    if (!key) return null
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
    return [ENCRYPTION_VERSION, iv, cipher.getAuthTag(), ciphertext]
        .map(part => typeof part === 'string' ? part : part.toString('base64url'))
        .join('.')
}

export function decryptShortcutToken(payload: string): string | null {
    const key = getEncryptionKey()
    const [version, iv, tag, ciphertext] = payload.split('.')
    if (!key || version !== ENCRYPTION_VERSION || !iv || !tag || !ciphertext) return null
    try {
        const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'))
        decipher.setAuthTag(Buffer.from(tag, 'base64url'))
        return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8')
    } catch {
        // Chiave ruotata o dato alterato: il token resta valido, solo non ricopiabile.
        return null
    }
}

export function getBearerToken(authorizationHeader: string | null): string | null {
    if (!authorizationHeader?.startsWith('Bearer ')) return null
    const token = authorizationHeader.slice('Bearer '.length).trim()
    return token.length > 0 ? token : null
}

export type ShortcutAuth = { userId: string; tokenId: string }

/** Risolve l'header Authorization nell'utente proprietario del token, o null. */
export async function authenticateShortcutRequest(request: Request): Promise<ShortcutAuth | null> {
    const token = getBearerToken(request.headers.get('authorization'))
    if (!token) return null

    const row = await prisma.shortcutToken.findUnique({
        where: { tokenHash: hashShortcutToken(token) },
        select: { id: true, userId: true },
    })
    return row ? { userId: row.userId, tokenId: row.id } : null
}
