"use server"

import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'

export async function DeletePeriodicTransaction(id: string) {
    const { userId } = await auth()
    if (!userId) redirect('/sign-in')

    await prisma.periodicTransaction.deleteMany({
        where: { id, userId }
    })
}
