"use server"

import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'

const ReorderCategoriesSchema = z.array(z.string().min(1)).max(500)

/** Riceve i nomi nel nuovo ordine e riscrive sortOrder come 0..n-1. */
export async function ReorderCategories(names: string[]) {
    const parsed = ReorderCategoriesSchema.safeParse(names)
    if (!parsed.success) throw new Error('Ordine non valido')

    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    // L'elenco deve coincidere con le categorie dell'utente: così una pagina
    // rimasta aperta mentre ne aggiungi una altrove non lascia buchi nell'ordine,
    // e non si possono toccare categorie che non sono tue.
    const existing = await prisma.category.findMany({ where: { userId }, select: { name: true } })
    const existingNames = new Set(existing.map(c => c.name))
    const requested = new Set(parsed.data)
    if (requested.size !== parsed.data.length
        || requested.size !== existingNames.size
        || parsed.data.some(name => !existingNames.has(name))) {
        throw new Error('Le categorie sono cambiate: ricarica la pagina')
    }

    await prisma.$transaction(parsed.data.map((name, index) =>
        prisma.category.update({
            where: { name_userId: { name, userId } },
            data: { sortOrder: index },
        })
    ))
}

/**
 * Le transazioni salvano nome ed emoji della categoria, quindi restano intatte:
 * semplicemente quella categoria non sarà più proposta per le nuove.
 */
export async function DeleteCategory(name: string) {
    const parsed = z.string().min(1).safeParse(name)
    if (!parsed.success) throw new Error('Categoria non valida')

    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    await prisma.category.deleteMany({ where: { userId, name: parsed.data } })
}
