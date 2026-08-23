"use server"

import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { historyDeltaOperations } from '@/lib/history';

export async function DeleteTransaction(id: string) {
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

    await prisma.$transaction([
        prisma.transaction.delete({
            where: {
                id,
                userId: user.id
            }
        }),
        ...historyDeltaOperations({
            userId: user.id,
            date: transaction.date,
            type: transaction.type,
            amount: -transaction.amount,
        }),
    ])
}
