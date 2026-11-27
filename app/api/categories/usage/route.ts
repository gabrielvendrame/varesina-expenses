import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'

async function getCategoryUsage(userId: string) {
    const [transactions, periodic] = await Promise.all([
        prisma.transaction.groupBy({ by: ['category'], where: { userId }, _count: { _all: true } }),
        prisma.periodicTransaction.groupBy({ by: ['category'], where: { userId }, _count: { _all: true } }),
    ])

    const usage: Record<string, { transactions: number; periodic: number }> = {}
    for (const row of transactions) {
        usage[row.category] = { transactions: row._count._all, periodic: 0 }
    }
    for (const row of periodic) {
        usage[row.category] = { transactions: usage[row.category]?.transactions ?? 0, periodic: row._count._all }
    }
    return usage
}

export type GetCategoryUsageResponseType = Awaited<ReturnType<typeof getCategoryUsage>>

/** Numero di transazioni e periodiche per categoria dell'utente corrente. */
export async function GET() {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    return Response.json(await getCategoryUsage(userId))
}
