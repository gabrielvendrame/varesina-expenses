"use server"

import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { UpdateTransactionSchema, UpdateTransactionSchemaType } from '@/schema/transacton';
import { historyDeltaOperations } from '@/lib/history';

export async function UpdateTransaction(id: string, updateBody: UpdateTransactionSchemaType) {
    const parsedBody = UpdateTransactionSchema.safeParse(updateBody)
    if (!parsedBody.success) {
        throw new Error(parsedBody.error.message)
    }

    const user = await currentUser();
    if (!user) {
        redirect('/sign-in')
    }

    const transaction = await prisma.transaction.findUnique({
        where: {
            userId: user.id,
            id
        }
    })

    if (!transaction) {
        throw new Error('Transaction not found')
    }

    const {amount, category, date, description, type} = parsedBody.data

    const categoryRow = await prisma.category.findFirst({
        where: {
            userId: user.id,
            name: category,
        }
    })

    if (!categoryRow) {
        throw new Error('Category not found')
    }

    // Lo storico va sempre stornato sul bucket vecchio e riapplicato su quello
    // nuovo: data, tipo e importo possono cambiare tutti nello stesso update.
    // Se il bucket è lo stesso i due upsert si compensano correttamente perché
    // dentro $transaction vengono eseguiti in sequenza.
    await prisma.$transaction([
        prisma.transaction.update({
            where: {
                id,
                userId: user.id
            },
            data: {
                amount,
                date,
                description: description || "",
                type,
                category: categoryRow.name,
                categoryIcon: categoryRow.icon,
                updatedAt: new Date(),
            }
        }),
        ...historyDeltaOperations({
            userId: user.id,
            date: transaction.date,
            type: transaction.type,
            amount: -transaction.amount,
        }),
        ...historyDeltaOperations({userId: user.id, date, type, amount}),
    ])
}
