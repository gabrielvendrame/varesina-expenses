"use server"

import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { generateShortcutToken } from '@/lib/shortcutTokens'
import { CreateShortcutTokenSchema, CreateShortcutTokenSchemaType } from '@/schema/shortcutToken'

const MAX_TOKENS_PER_USER = 10

/** Restituisce il token in chiaro: è l'unica occasione in cui è visibile. */
export async function CreateShortcutToken(form: CreateShortcutTokenSchemaType): Promise<{ token: string }> {
    const parsed = CreateShortcutTokenSchema.safeParse(form)
    if (!parsed.success) throw new Error(parsed.error.message)

    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    const existing = await prisma.shortcutToken.count({ where: { userId } })
    if (existing >= MAX_TOKENS_PER_USER) {
        throw new Error(`Puoi avere al massimo ${MAX_TOKENS_PER_USER} token: revocane uno`)
    }

    const { token, tokenHash, tokenPrefix } = generateShortcutToken()
    await prisma.shortcutToken.create({
        data: { userId, name: parsed.data.name, tokenHash, tokenPrefix },
    })

    return { token }
}

export async function RevokeShortcutToken(id: string) {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    // Il filtro su userId impedisce di revocare token altrui conoscendone l'id.
    await prisma.shortcutToken.deleteMany({ where: { id, userId } })
}
