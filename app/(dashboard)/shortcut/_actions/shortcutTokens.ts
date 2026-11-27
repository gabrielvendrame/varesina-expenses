"use server"

import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { decryptShortcutToken, encryptShortcutToken, generateShortcutToken } from '@/lib/shortcutTokens'
import { CreateShortcutTokenSchema, CreateShortcutTokenSchemaType } from '@/schema/shortcutToken'

const MAX_TOKENS_PER_USER = 10

/** Restituisce il token in chiaro, da mostrare subito nel dialog di creazione. */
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
        data: {
            userId,
            name: parsed.data.name,
            tokenHash,
            tokenPrefix,
            tokenEncrypted: encryptShortcutToken(token),
        },
    })

    return { token }
}

export async function RevokeShortcutToken(id: string) {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    // Il filtro su userId impedisce di revocare token altrui conoscendone l'id.
    await prisma.shortcutToken.deleteMany({ where: { id, userId } })
}

/** Token in chiaro per il pulsante "Copia", solo per il proprietario. */
export async function RevealShortcutToken(id: string): Promise<string> {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    const row = await prisma.shortcutToken.findFirst({
        where: { id, userId },
        select: { tokenEncrypted: true },
    })
    const token = row?.tokenEncrypted ? decryptShortcutToken(row.tokenEncrypted) : null
    if (!token) throw new Error('Questo token non si può copiare: generane uno nuovo')
    return token
}
