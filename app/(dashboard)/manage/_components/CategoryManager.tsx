"use client"

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Category } from '@prisma/client'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, PlusSquare, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '@/components/ui/alert-dialog'
import SkeletonWrapper from '@/components/SkeletonWrapper'
import CreateCategoryDialog from '@/app/(dashboard)/_components/CreateCategoryDialog'
import { DeleteCategory, ReorderCategories } from '@/app/(dashboard)/manage/_actions/categories'
import { GetCategoryUsageResponseType } from '@/app/api/categories/usage/route'

const CATEGORIES_KEY = ['categories']

function usageLabel(usage?: { transactions: number; periodic: number }): string {
    if (!usage) return 'Mai usata'
    const parts = []
    if (usage.transactions) parts.push(`${usage.transactions} ${usage.transactions === 1 ? 'transazione' : 'transazioni'}`)
    if (usage.periodic) parts.push(`${usage.periodic} ${usage.periodic === 1 ? 'periodica' : 'periodiche'}`)
    return parts.length ? parts.join(' · ') : 'Mai usata'
}

function CategoryManager() {
    const queryClient = useQueryClient()

    const categoriesQuery = useQuery<Category[]>({
        queryKey: CATEGORIES_KEY,
        queryFn: () => fetch('/api/categories').then(res => res.json()),
    })
    const usageQuery = useQuery<GetCategoryUsageResponseType>({
        queryKey: ['categories', 'usage'],
        queryFn: () => fetch('/api/categories/usage').then(res => res.json()),
    })

    const reorder = useMutation({
        mutationFn: ReorderCategories,
        onError: async (e) => {
            toast.error(e.message || 'Errore durante il riordino', { id: 'reorder-categories' })
            await queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY })
        },
    })

    const categories = categoriesQuery.data ?? []

    const move = (index: number, direction: -1 | 1) => {
        const target = index + direction
        if (target < 0 || target >= categories.length) return

        const next = [...categories]
        ;[next[index], next[target]] = [next[target], next[index]]
        // Aggiornamento ottimistico: anche il picker della dashboard legge questa cache.
        queryClient.setQueryData(CATEGORIES_KEY, next)
        reorder.mutate(next.map(c => c.name))
    }

    return (
        <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
                <div className="space-y-1.5">
                    <CardTitle>Categorie</CardTitle>
                    <CardDescription>
                        L&apos;ordine scelto qui è quello con cui le vedi quando aggiungi una spesa e nella Shortcut.
                    </CardDescription>
                </div>
                <CreateCategoryDialog trigger={
                    <Button variant="outline">
                        <PlusSquare className="mr-2 h-4 w-4"/>
                        Nuova categoria
                    </Button>
                }/>
            </CardHeader>
            <CardContent>
                <SkeletonWrapper isLoading={categoriesQuery.isLoading}>
                    {categories.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            Nessuna categoria. Creane una per iniziare.
                        </p>
                    ) : (
                        <ul className="divide-y rounded-md border">
                            {categories.map((category, index) => (
                                <li key={category.name} className="flex items-center gap-3 px-3 py-2">
                                    <span className="text-2xl" role="img">{category.icon}</span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-medium">{category.name}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {usageLabel(usageQuery.data?.[category.name])}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center">
                                        <Button variant="ghost" size="icon" title="Sposta su"
                                                disabled={index === 0 || reorder.isPending}
                                                onClick={() => move(index, -1)}>
                                            <span className="sr-only">Sposta su</span>
                                            <ArrowUp className="h-4 w-4"/>
                                        </Button>
                                        <Button variant="ghost" size="icon" title="Sposta giù"
                                                disabled={index === categories.length - 1 || reorder.isPending}
                                                onClick={() => move(index, 1)}>
                                            <span className="sr-only">Sposta giù</span>
                                            <ArrowDown className="h-4 w-4"/>
                                        </Button>
                                        <DeleteCategoryButton
                                            category={category}
                                            usage={usageQuery.data?.[category.name]}
                                        />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </SkeletonWrapper>
            </CardContent>
        </Card>
    )
}

function DeleteCategoryButton({ category, usage }: {
    category: Category
    usage?: { transactions: number; periodic: number }
}) {
    const [open, setOpen] = useState(false)
    const queryClient = useQueryClient()
    const toastId = `delete-category-${category.name}`

    const { mutate } = useMutation({
        mutationFn: DeleteCategory,
        onSuccess: async () => {
            toast.success('Categoria eliminata', { id: toastId })
            await queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY })
        },
        onError: () => toast.error("Errore durante l'eliminazione", { id: toastId }),
    })

    const inUse = Boolean(usage?.transactions || usage?.periodic)

    return (
        <>
            <Button variant="ghost" size="icon" title="Elimina" onClick={() => setOpen(true)}>
                <span className="sr-only">Elimina</span>
                <Trash2 className="h-4 w-4"/>
            </Button>
            <AlertDialog open={open} onOpenChange={setOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Eliminare “{category.icon} {category.name}”?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {inUse
                                ? `È usata da ${usageLabel(usage)}: resteranno com'è, con questa categoria, ma non potrai più sceglierla per le nuove spese.`
                                : 'Non è usata da nessuna transazione.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Annulla</AlertDialogCancel>
                        <AlertDialogAction onClick={() => {
                            toast.loading('Eliminazione in corso...', { id: toastId })
                            mutate(category.name)
                        }}>
                            Elimina
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}

export default CategoryManager
