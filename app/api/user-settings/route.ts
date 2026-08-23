import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';

export async function GET(){
    const { userId } = await auth()
    if (!userId){
        redirect('/sign-in')
    }

    let userSettings = await prisma.userSettings.findUnique({
        where: {
            userId
        }
    })

    if(!userSettings){
        userSettings = await prisma.userSettings.create({
            data: {
                userId,
                currency: 'EUR'
            }
        });
    }
    revalidatePath("/")
    return Response.json(userSettings);
}
