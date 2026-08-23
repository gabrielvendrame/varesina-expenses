"use server"

import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { historyDeltaOperations } from '@/lib/history';

export async function DeleteTransaction(id: string) {
    const { userId } = await auth();
    if (!userId) {
        redirect('/sign-in')
    }
    const transaction = await prisma.transaction.findUnique({
        where: {
            userId,
            id
        }
    })

    if (!transaction) {
        throw new Error('Transaction not found')
    }

    await prisma.$transaction([
        prisma.transaction.delete({
            where: {
                id,
                userId
            }
        }),
        ...historyDeltaOperations({
            userId,
            date: transaction.date,
            type: transaction.type,
            amount: -transaction.amount,
        }),
    ])
}
