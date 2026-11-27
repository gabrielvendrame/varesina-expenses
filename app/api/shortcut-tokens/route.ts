import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'

async function getShortcutTokens(userId: string) {
    // tokenHash non esce mai dal server.
    return prisma.shortcutToken.findMany({
        where: { userId },
        select: { id: true, name: true, tokenPrefix: true, createdAt: true, lastUsedAt: true },
        orderBy: { createdAt: 'desc' },
    })
}

export type GetShortcutTokensResponseType = Awaited<ReturnType<typeof getShortcutTokens>>

export async function GET() {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    return Response.json(await getShortcutTokens(userId))
}
