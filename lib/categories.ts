import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

/** Ordine delle categorie ovunque vengano mostrate (picker, Shortcut, Impostazioni). */
export const CATEGORY_ORDER: Prisma.CategoryOrderByWithRelationInput[] = [
    { sortOrder: 'asc' },
    { name: 'asc' },
]

/** Le nuove categorie vanno in fondo all'ordine scelto dall'utente. */
export async function nextCategorySortOrder(userId: string): Promise<number> {
    const { _max } = await prisma.category.aggregate({
        where: { userId },
        _max: { sortOrder: true },
    })
    return (_max.sortOrder ?? -1) + 1
}
