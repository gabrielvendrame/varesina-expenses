import React from 'react'
import CategoryManager from '@/app/(dashboard)/manage/_components/CategoryManager'

function ManagePage() {
    return (
        <>
            <div className="border-b bg-card flex items-center justify-center flex-col">
                <div className="container flex flex-wrap items-center justify-between gap-6 py-8 px-2">
                    <div>
                        <p className="text-xl md:text-3xl font-bold">Impostazioni</p>
                        <p className="text-sm text-muted-foreground">Gestisci le tue categorie</p>
                    </div>
                </div>
            </div>
            <div className="container mx-auto py-8 px-2">
                <CategoryManager/>
            </div>
        </>
    )
}

export default ManagePage
