"use client"

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Copy, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '@/components/ui/alert-dialog'
import SkeletonWrapper from '@/components/SkeletonWrapper'
import { GetShortcutTokensResponseType } from '@/app/api/shortcut-tokens/route'
import { RevealShortcutToken, RevokeShortcutToken } from '@/app/(dashboard)/shortcut/_actions/shortcutTokens'

type TokenRow = GetShortcutTokensResponseType[0]

function formatDateTime(value: Date | string | null): string {
    if (!value) return 'Mai'
    return new Date(value).toLocaleString('it-IT', {
        timeZone: 'Europe/Rome',
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    })
}

function ShortcutTokenList() {
    const query = useQuery<GetShortcutTokensResponseType>({
        queryKey: ['shortcut-tokens'],
        queryFn: () => fetch('/api/shortcut-tokens').then(res => res.json()),
    })

    return (
        <SkeletonWrapper isLoading={query.isFetching}>
            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-12"/>
                            <TableHead>Nome</TableHead>
                            <TableHead>Token</TableHead>
                            <TableHead>Creato</TableHead>
                            <TableHead>Ultimo utilizzo</TableHead>
                            <TableHead/>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {query.data?.length ? query.data.map(token => (
                            <TableRow key={token.id}>
                                <TableCell><CopyButton token={token}/></TableCell>
                                <TableCell className="font-medium">{token.name}</TableCell>
                                <TableCell className="font-mono text-xs text-muted-foreground">
                                    {token.tokenPrefix}…
                                </TableCell>
                                <TableCell className="text-muted-foreground">{formatDateTime(token.createdAt)}</TableCell>
                                <TableCell className="text-muted-foreground">{formatDateTime(token.lastUsedAt)}</TableCell>
                                <TableCell className="text-right"><RevokeButton token={token}/></TableCell>
                            </TableRow>
                        )) : (
                            <TableRow>
                                <TableCell colSpan={6} className="h-24 text-center">
                                    Nessun token. Generane uno per collegare la Shortcut.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </SkeletonWrapper>
    )
}

/**
 * Safari (iOS compreso) accetta la scrittura negli appunti solo dentro il gesto
 * dell'utente: dopo un `await` sul server il permesso è perso. Con un
 * ClipboardItem che riceve una Promise la scrittura parte subito e il testo
 * arriva quando la Promise si risolve.
 */
async function copyFromServer(load: () => Promise<string>) {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blob = load().then(text => new Blob([text], { type: 'text/plain' }))
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
        return
    }
    await navigator.clipboard.writeText(await load())
}

function CopyButton({ token }: { token: TokenRow }) {
    const [copied, setCopied] = useState(false)

    if (!token.copyable) {
        return (
            <Button variant="ghost" size="icon" disabled title="Token creato prima della copia: generane uno nuovo">
                <Copy className="h-4 w-4"/>
            </Button>
        )
    }

    const copy = async () => {
        try {
            await copyFromServer(() => RevealShortcutToken(token.id))
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
            toast.success('Token copiato', { id: `copy-${token.id}` })
        } catch (e) {
            const message = e instanceof Error && e.message ? e.message : 'Copia non riuscita'
            toast.error(message, { id: `copy-${token.id}` })
        }
    }

    return (
        <Button variant="ghost" size="icon" onClick={copy} title="Copia token">
            <span className="sr-only">Copia token</span>
            {copied ? <Check className="h-4 w-4"/> : <Copy className="h-4 w-4"/>}
        </Button>
    )
}

function RevokeButton({ token }: { token: TokenRow }) {
    const [open, setOpen] = useState(false)
    const queryClient = useQueryClient()

    const { mutate } = useMutation({
        mutationFn: RevokeShortcutToken,
        onSuccess: async () => {
            toast.success('Token revocato', { id: token.id })
            await queryClient.invalidateQueries({ queryKey: ['shortcut-tokens'] })
        },
        onError: () => toast.error('Errore durante la revoca', { id: token.id }),
    })

    return (
        <>
            <Button variant="ghost" size="icon" onClick={() => setOpen(true)}>
                <span className="sr-only">Revoca</span>
                <Trash2 className="h-4 w-4"/>
            </Button>
            <AlertDialog open={open} onOpenChange={setOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Revocare “{token.name}”?</AlertDialogTitle>
                        <AlertDialogDescription>
                            La Shortcut che usa questo token smetterà subito di registrare spese.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Annulla</AlertDialogCancel>
                        <AlertDialogAction onClick={() => {
                            toast.loading('Revoca in corso...', { id: token.id })
                            mutate(token.id)
                        }}>
                            Revoca
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}

export default ShortcutTokenList
