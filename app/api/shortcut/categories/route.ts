import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authenticateShortcutRequest } from '@/lib/shortcutTokens'

export const runtime = 'nodejs'

/**
 * Elenco delle categorie dell'utente del token, per costruire nella Shortcut
 * il menu "Scegli dall'elenco" senza doverle scrivere a mano.
 */
export async function GET(request: Request) {
    const shortcutAuth = await authenticateShortcutRequest(request)
    if (!shortcutAuth) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const categories = await prisma.category.findMany({
        where: { userId: shortcutAuth.userId },
        select: { name: true, icon: true },
        orderBy: { name: 'asc' },
    })

    return NextResponse.json({ categories: categories.map(c => c.name), details: categories })
}
