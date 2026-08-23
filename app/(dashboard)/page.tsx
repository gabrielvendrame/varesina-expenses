import React from 'react'
import { auth, currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import CreateTransactionForm from '@/app/(dashboard)/_components/CreateTransactionForm';
import Overview from '@/app/(dashboard)/_components/Overview';
import History from '@/app/(dashboard)/_components/History';
import TransactionsCard from '@/app/(dashboard)/_components/TransactionsCard';


async function Page() {
    // auth() legge il token di sessione senza chiamate di rete, quindi lo userId
    // è disponibile subito: la query Prisma e la fetch dell'utente Clerk (che
    // serve solo per il nome nel saluto) possono partire in parallelo invece che
    // in serie.
    const {userId} = await auth()
    if (!userId) {
        redirect('/sign-in')
    }

    const [user, userSettings] = await Promise.all([
        currentUser(),
        prisma.userSettings.findUnique({where: {userId}}),
    ])

    if (!userSettings) {
        redirect('/wizard')
    }


    return (
        <div className="h-full bg-background ">
            <div className="border-b bg-card flex justify-center">
                <div className="container flex flex-wrap items-center justify-between gap-6 py-0 pb-5 md:py-8 px-2 mb-4">
                    <p className="text-2xl md:text-3xl font-bold md:block hidden">
                        Ciao, {user?.firstName}!
                    </p>
                    <CreateTransactionForm></CreateTransactionForm>
                </div>
            </div>
            <div className="px-2 flex items-center flex-col mt-4">
                <Overview userSettings={userSettings}></Overview>
                <History userSettings={userSettings}></History>
            </div>

</div>
)
}

export default Page
