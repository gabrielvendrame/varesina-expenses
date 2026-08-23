"use server"

import { CreateTransactionSchema, CreateTransactionSchemaType } from '@/schema/transacton';
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { historyDeltaOperations } from '@/lib/history';

export async function CreateTransaction(form: CreateTransactionSchemaType) {
    const parsedBody = CreateTransactionSchema.safeParse(form)

    if (!parsedBody.success) {
        throw new Error(parsedBody.error.message)
    }

    const { userId } = await auth()
    if (!userId) {
        redirect('/sign-in')
    }

    const {amount, category, date, description, type} = parsedBody.data
    const categoryRow = await prisma.category.findFirst({
        where: {
            userId,
            name: category,
        }
    })

    if (!categoryRow) {
        throw new Error('Category not found')
    }

    await prisma.$transaction([
        prisma.transaction.create({
            data: {
                userId,
                amount,
                date,
                description: description || "",
                type,
                category: categoryRow.name,
                categoryIcon: categoryRow.icon,
            }
        }),
        ...historyDeltaOperations({userId, date, type, amount}),
    ])
}
