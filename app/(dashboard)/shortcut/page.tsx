"use client"

import React, { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import CreateShortcutTokenDialog from '@/app/(dashboard)/shortcut/_components/CreateShortcutTokenDialog'
import ShortcutTokenList from '@/app/(dashboard)/shortcut/_components/ShortcutTokenList'

const EXAMPLE_BODY = `{
  "amount": 12.50,
  "description": "Bar",
  "category": "Cibo",
  "type": "expense"
}`

function ShortcutPage() {
    // L'origin è noto solo nel browser: serve a mostrare l'URL giusto anche sui preview.
    const [origin, setOrigin] = useState('')
    useEffect(() => setOrigin(window.location.origin), [])

    return (
        <>
            <div className="border-b bg-card flex items-center justify-center flex-col">
                <div className="container flex flex-wrap items-center justify-between gap-6 py-8 px-2">
                    <div>
                        <p className="text-xl md:text-3xl font-bold">Shortcut iOS</p>
                        <p className="text-sm text-muted-foreground">
                            Registra le spese in automatico dai pagamenti con Apple Pay
                        </p>
                    </div>
                    <CreateShortcutTokenDialog/>
                </div>
            </div>
            <div className="container mx-auto py-8 px-2 space-y-6">
                <ShortcutTokenList/>

                <Card>
                    <CardHeader>
                        <CardTitle>Come collegare la Shortcut</CardTitle>
                        <CardDescription>
                            Ogni token registra le spese solo sul tuo account.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm">
                        <ol className="list-decimal pl-5 space-y-1">
                            <li>Genera un token qui sopra e copialo.</li>
                            <li>Apri il link della Shortcut condivisa e tocca “Aggiungi Shortcut”.</li>
                            <li>Quando ti chiede il token, incollalo.</li>
                            <li>
                                Se la categoria inviata non esiste tra le tue, la spesa finisce in “Altro”:
                                puoi correggerla dalla pagina Transazioni.
                            </li>
                        </ol>
                        <div className="space-y-1">
                            <p className="font-medium">Per chi costruisce la Shortcut da zero</p>
                            <p className="text-muted-foreground">
                                <code>POST {origin}/api/shortcut/transactions</code> con header{' '}
                                <code>Authorization: Bearer &lt;token&gt;</code> e corpo JSON:
                            </p>
                            <pre className="rounded-md bg-muted p-3 text-xs overflow-x-auto">{EXAMPLE_BODY}</pre>
                            <p className="text-muted-foreground">
                                L&apos;elenco delle tue categorie è su{' '}
                                <code>GET {origin}/api/shortcut/categories</code> (stesso header).
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </>
    )
}

export default ShortcutPage
