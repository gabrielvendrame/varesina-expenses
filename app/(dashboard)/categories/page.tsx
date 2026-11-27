"use client"

import React from 'react'
import { PlusSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import CreateCategoryDialog from '@/app/(dashboard)/_components/CreateCategoryDialog'
import CategoryManager from '@/app/(dashboard)/categories/_components/CategoryManager'

function CategoriesPage() {
    return (
        <>
            <div className="border-b bg-card flex items-center justify-center flex-col">
                <div className="container flex flex-wrap items-center justify-between gap-6 py-8 px-2">
                    <div>
                        <p className="text-xl md:text-3xl font-bold">Categorie</p>
                        <p className="text-sm text-muted-foreground">
                            L&apos;ordine scelto qui è quello con cui le vedi quando aggiungi una spesa e nella Shortcut
                        </p>
                    </div>
                    <CreateCategoryDialog trigger={
                        <Button>
                            <PlusSquare className="mr-2 h-4 w-4"/>
                            Nuova categoria
                        </Button>
                    }/>
                </div>
            </div>
            <div className="container mx-auto py-8 px-2">
                <CategoryManager/>
            </div>
        </>
    )
}

export default CategoriesPage
