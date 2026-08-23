import { prisma } from '@/lib/prisma'

type HistoryDelta = {
    userId: string
    /** Data della transazione: i bucket sono calcolati in UTC. */
    date: Date
    type: string
    /** Importo da applicare. Negativo per stornare una transazione. */
    amount: number
}

/**
 * Operazioni Prisma che applicano un delta a MonthHistory e YearHistory.
 * Da passare dentro un prisma.$transaction([...]) insieme alla scrittura
 * sulla Transaction, così storico e transazioni non possono divergere.
 *
 * Usa upsert (non update) perché uno storno può arrivare su un bucket che non
 * esiste ancora, ad esempio quando si sposta la data di una transazione.
 */
export function historyDeltaOperations({ userId, date, type, amount }: HistoryDelta) {
    const day = date.getUTCDate()
    const month = date.getUTCMonth()
    const year = date.getUTCFullYear()

    const income = type === 'income' ? amount : 0
    const expense = type === 'expense' ? amount : 0

    return [
        prisma.monthHistory.upsert({
            where: { userId_day_month_year: { userId, day, month, year } },
            create: { userId, day, month, year, income, expense },
            update: {
                income: { increment: income },
                expense: { increment: expense },
            },
        }),
        prisma.yearHistory.upsert({
            where: { userId_month_year: { userId, month, year } },
            create: { userId, month, year, income, expense },
            update: {
                income: { increment: income },
                expense: { increment: expense },
            },
        }),
    ]
}
