"use server"

import { CreateCategorySchema, CreateCategorySchemaType } from '@/schema/categories';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { auth } from '@clerk/nextjs/server';
import { nextCategorySortOrder } from '@/lib/categories';

export async function CreateCategory(form: CreateCategorySchemaType) {
    const parsedBody = CreateCategorySchema.safeParse(form)

    if (!parsedBody.success) {
        throw new Error("bad request")
    }
    const { userId } = await auth();
    if (!userId){
      redirect('/sign-in')
    }

    const {name, icon} = parsedBody.data;

    return prisma.category.create({
        data: {
          userId,
          name,
          icon,
          sortOrder: await nextCategorySortOrder(userId),
        }
    });
}
