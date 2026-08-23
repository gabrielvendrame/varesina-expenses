import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';

export async function GET(request: Request) {
    const { userId } = await auth()
    if (!userId) {
        redirect('/sign-in')
    }

    const categories = await prisma.category.findMany({
        where: {
            userId
        },
        orderBy: {
            name: "asc"
        }
    })

    return Response.json(categories)

}
