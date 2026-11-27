import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { CATEGORY_ORDER } from '@/lib/categories'
import { authenticateShortcutRequest, FALLBACK_CATEGORY } from '@/lib/shortcutTokens'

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
        orderBy: CATEGORY_ORDER,
    })

    // "Altro" c'è sempre: un utente nuovo senza categorie avrebbe altrimenti un
    // menu vuoto, e "Scegli dall'elenco" su una lista vuota blocca la Shortcut.
    const names = categories.map(c => c.name)
    if (!names.some(n => n.toLowerCase() === FALLBACK_CATEGORY.name.toLowerCase())) {
        names.push(FALLBACK_CATEGORY.name)
    }

    return NextResponse.json({ categories: names })
}
