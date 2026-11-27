import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { historyDeltaOperations } from '@/lib/history'
import { StartOfUTCDayInAppTimeZone } from '@/lib/helpers'
import { authenticateShortcutRequest, FALLBACK_CATEGORY } from '@/lib/shortcutTokens'
import { nextCategorySortOrder } from '@/lib/categories'

export const runtime = 'nodejs'

const ShortcutTransactionSchema = z.object({
    amount: z.coerce.number().positive().multipleOf(0.01),
    description: z.string().optional(),
    date: z.coerce.date().optional(),
    category: z.string().trim().optional(),
    type: z.union([z.literal('expense'), z.literal('income')]).default('expense'),
})

async function resolveCategory(userId: string, requested: string | undefined) {
    if (requested) {
        const match = await prisma.category.findFirst({
            where: { userId, name: { equals: requested, mode: 'insensitive' } },
        })
        if (match) return { category: match, fallback: false }
    }

    const category = await prisma.category.upsert({
        where: { name_userId: { name: FALLBACK_CATEGORY.name, userId } },
        create: { ...FALLBACK_CATEGORY, userId, sortOrder: await nextCategorySortOrder(userId) },
        update: {},
    })
    return { category, fallback: true }
}

export async function POST(request: Request) {
    const shortcutAuth = await authenticateShortcutRequest(request)
    if (!shortcutAuth) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const { userId } = shortcutAuth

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
        prisma.shortcutToken.update({
            where: { id: shortcutAuth.tokenId },
            data: { lastUsedAt: new Date() },
        }),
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
