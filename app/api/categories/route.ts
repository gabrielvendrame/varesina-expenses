import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { CATEGORY_ORDER } from '@/lib/categories';

export async function GET(request: Request) {
    const { userId } = await auth()
    if (!userId) {
        redirect('/sign-in')
    }

    const categories = await prisma.category.findMany({
        where: {
            userId
        },
        orderBy: CATEGORY_ORDER
    })

    return Response.json(categories)

}
