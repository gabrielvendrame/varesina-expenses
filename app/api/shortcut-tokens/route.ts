import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'

async function getShortcutTokens(userId: string) {
    // Né l'hash né la versione cifrata escono dal server: solo se è copiabile.
    const rows = await prisma.shortcutToken.findMany({
        where: { userId },
        select: { id: true, name: true, tokenPrefix: true, createdAt: true, lastUsedAt: true, tokenEncrypted: true },
        orderBy: { createdAt: 'desc' },
    })
    return rows.map(({ tokenEncrypted, ...row }) => ({ ...row, copyable: tokenEncrypted !== null }))
}

export type GetShortcutTokensResponseType = Awaited<ReturnType<typeof getShortcutTokens>>

export async function GET() {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    return Response.json(await getShortcutTokens(userId))
}
