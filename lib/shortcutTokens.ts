import { createHash, randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'

const TOKEN_PREFIX = 'gvx_'

/** Usata quando la Shortcut invia una categoria che l'utente non ha. */
export const FALLBACK_CATEGORY = { name: 'Altro', icon: '📦' }

/** Genera un token da 256 bit. Il valore in chiaro non va mai salvato. */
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
