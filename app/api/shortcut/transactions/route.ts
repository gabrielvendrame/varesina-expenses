import { NextResponse } from 'next/server'
import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { historyDeltaOperations } from '@/lib/history'
import { StartOfUTCDayInAppTimeZone } from '@/lib/helpers'
import { authenticateShortcutRequest, getBearerToken } from '@/lib/shortcutTokens'

export const runtime = 'nodejs'

/** Usata quando la Shortcut invia una categoria che l'utente non ha. */
const FALLBACK_CATEGORY = { name: 'Altro', icon: '📦' }

const ShortcutTransactionSchema = z.object({
    amount: z.coerce.number().positive().multipleOf(0.01),
    description: z.string().optional(),
    date: z.coerce.date().optional(),
    category: z.string().trim().optional(),
    type: z.union([z.literal('expense'), z.literal('income')]).default('expense'),
})

function secureCompare(a: string, b: string): boolean {
    const digestA = createHash('sha256').update(a).digest()
    const digestB = createHash('sha256').update(b).digest()
    return timingSafeEqual(digestA, digestB)
}

/**
 * @deprecated Vecchio token unico da env (SHORTCUT_API_TOKEN/SHORTCUT_USER_ID).
 * Resta solo per non rompere la Shortcut già installata finché non passa a un
 * token personale: rimuovere insieme alle due env var.
 */
function authenticateLegacyToken(request: Request): string | null {
    const configuredToken = process.env.SHORTCUT_API_TOKEN
    const targetUserId = process.env.SHORTCUT_USER_ID
    if (!configuredToken || !targetUserId) return null

    const providedToken = getBearerToken(request.headers.get('authorization'))
    if (!providedToken || !secureCompare(providedToken, configuredToken)) return null

    console.warn('[shortcut] richiesta autenticata con il token legacy SHORTCUT_API_TOKEN')
    return targetUserId
}

async function resolveCategory(userId: string, requested: string | undefined) {
    if (requested) {
        const match = await prisma.category.findFirst({
            where: { userId, name: { equals: requested, mode: 'insensitive' } },
        })
        if (match) return { category: match, fallback: false }
    }

    const category = await prisma.category.upsert({
        where: { name_userId: { name: FALLBACK_CATEGORY.name, userId } },
        create: { ...FALLBACK_CATEGORY, userId },
        update: {},
    })
    return { category, fallback: true }
}

export async function POST(request: Request) {
    const shortcutAuth = await authenticateShortcutRequest(request)
    const userId = shortcutAuth?.userId ?? authenticateLegacyToken(request)
    if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let body: unknown
    try {
        body = await request.json()
    } catch {
        return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
    }

    const parsedBody = ShortcutTransactionSchema.safeParse(body)
    if (!parsedBody.success) {
        return NextResponse.json(
            { error: 'Validation error', details: parsedBody.error.flatten() },
            { status: 400 },
        )
    }

    const { amount, description, type } = parsedBody.data
    // Normalizziamo a mezzanotte UTC del giorno di calendario italiano: il
    // runtime Vercel gira in UTC, quindi una richiesta fatta alle 00:30 italiane
    // finirebbe altrimenti nel giorno precedente.
    const date = StartOfUTCDayInAppTimeZone(parsedBody.data.date ?? new Date())

    const { category, fallback } = await resolveCategory(userId, parsedBody.data.category)

    const [transaction] = await prisma.$transaction([
        prisma.transaction.create({
            data: {
                userId,
                amount,
                date,
                description: description || '',
                type,
                category: category.name,
                categoryIcon: category.icon,
            },
        }),
        ...historyDeltaOperations({ userId, date, type, amount }),
        ...(shortcutAuth
            ? [prisma.shortcutToken.update({
                where: { id: shortcutAuth.tokenId },
                data: { lastUsedAt: new Date() },
            })]
            : []),
    ])

    return NextResponse.json(
        {
            ok: true,
            transactionId: transaction.id,
            category: category.name,
            categoryFallback: fallback,
        },
        { status: 201 },
    )
}
