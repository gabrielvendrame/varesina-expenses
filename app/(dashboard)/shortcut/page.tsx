"use client"

import React, { useEffect, useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import CreateShortcutTokenDialog from '@/app/(dashboard)/shortcut/_components/CreateShortcutTokenDialog'
import ShortcutTokenList from '@/app/(dashboard)/shortcut/_components/ShortcutTokenList'
import { SHORTCUT_INSTALL_URL } from '@/lib/constants'

const EXAMPLE_BODY = `{
  "amount": 12.50,
  "description": "Bar",
  "category": "Cibo",
  "type": "expense"
}`

function Step({ n, title, children }: { n: number, title: string, children: React.ReactNode }) {
    return (
        <li className="flex gap-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {n}
            </span>
            <div className="space-y-2 pt-0.5">
                <p className="font-medium">{title}</p>
                <div className="text-sm text-muted-foreground space-y-2">{children}</div>
            </div>
        </li>
    )
}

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
                            Registra in automatico le spese che paghi con Apple Pay
                        </p>
                    </div>
                    <CreateShortcutTokenDialog/>
                </div>
            </div>
            <div className="container mx-auto py-8 px-2 space-y-6">
                <div className="space-y-2">
                    <p className="font-medium">I tuoi token</p>
                    <ShortcutTokenList/>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>Configurazione in 4 passi</CardTitle>
                        <CardDescription>
                            Fai tutto da iPhone. Le spese finiscono solo sul tuo account: è il token a deciderlo.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ol className="space-y-6">
                            <Step n={1} title="Genera il tuo token">
                                <p>
                                    Tocca <strong>Genera token</strong> in alto. Puoi ricopiarlo quando vuoi con il
                                    pulsante <Copy className="inline h-3.5 w-3.5"/> nella tabella.
                                </p>
                            </Step>
                            <Step n={2} title="Installa la Shortcut">
                                <p>Apri questo link da iPhone e conferma con “Aggiungi comando”.</p>
                                <Button asChild variant="outline">
                                    {/* Nuova finestra: dalla web app a schermo intero un link aperto
                                        nella stessa vista non avrebbe un tasto per tornare indietro. */}
                                    <a href={SHORTCUT_INSTALL_URL} target="_blank" rel="noopener noreferrer">
                                        <Download className="mr-2 h-4 w-4"/>
                                        Installa “Varesina Expenses”
                                    </a>
                                </Button>
                                <p>Quando ti chiede il token, incolla quello del passo 1.</p>
                            </Step>
                            <Step n={3} title="Crea l'automazione per Apple Pay">
                                <p>
                                    L&apos;automazione non si può condividere: va creata a mano, una volta sola.
                                </p>
                                <ol className="list-[lower-alpha] pl-5 space-y-1">
                                    <li>Apri l&apos;app <strong>Comandi</strong> → scheda <strong>Automazione</strong> → <strong>+</strong>.</li>
                                    <li>
                                        Cerca <strong>Wallet</strong> e scegli <strong>Quando avvicino una carta o un
                                        biglietto</strong> (su iOS meno recenti si chiama <strong>Transazione</strong>).
                                    </li>
                                    <li>
                                        Seleziona le carte con cui paghi; lascia <strong>Qualsiasi categoria</strong> e
                                        <strong> Qualsiasi esercente</strong>.
                                    </li>
                                    <li>
                                        Lascia <strong>Automazione</strong> attivo e <strong>Avvisa</strong> spento, così
                                        parte da sola a ogni pagamento.
                                    </li>
                                    <li>Aggiungi l&apos;azione <strong>Esegui</strong> e scegli <strong>Varesina-Expenses</strong>.</li>
                                    <li>
                                        <strong>Importante:</strong> in <strong>Input</strong> tocca “Scegli variabile” e
                                        seleziona <strong>Input comando rapido</strong>. Comparirà in alto un blocco
                                        “Ricevi … da”: è normale, lascialo così. Senza questo passaggio il pagamento non
                                        arriva alla Shortcut e ti verrà chiesto ogni volta l&apos;importo.
                                    </li>
                                </ol>
                            </Step>
                            <Step n={4} title="Prova">
                                <p>
                                    <strong>Senza pagare:</strong> apri l&apos;app Comandi e tocca
                                    <strong> Varesina Expenses</strong>. Non avendo un pagamento ti chiede importo e
                                    descrizione, poi la categoria, e registra la spesa: verifichi così token e
                                    collegamento. Poi eliminala dalla pagina Transazioni.
                                </p>
                                <p>
                                    <strong>Con un pagamento vero:</strong> è l&apos;unico modo per provare
                                    l&apos;automazione, perché eseguirla dall&apos;app non le passa nessun pagamento.
                                    Basta un acquisto piccolo con Apple Pay: se è tutto a posto ti viene chiesta
                                    <strong> solo la categoria</strong> e arriva la notifica “Spesa registrata”.
                                </p>
                            </Step>
                        </ol>
                    </CardContent>
                </Card>

                <Accordion type="single" collapsible className="rounded-md border px-4">
                    <AccordionItem value="problems">
                        <AccordionTrigger>Qualcosa non funziona?</AccordionTrigger>
                        <AccordionContent className="space-y-2 text-sm text-muted-foreground">
                            <p>
                                <strong>“Token non valido o server non raggiungibile”</strong>: il token è stato
                                revocato o incollato male. Generane uno nuovo, elimina la Shortcut dall&apos;app
                                Comandi e reinstallala.
                            </p>
                            <p>
                                <strong>Ti chiede l&apos;importo anche dopo un pagamento</strong>: controlla che
                                nell&apos;automazione l&apos;Input sia <strong>Input comando rapido</strong>. Se lo è,
                                la tua banca non passa l&apos;importo a Wallet: inseriscilo a mano.
                            </p>
                            <p>
                                <strong>La spesa è in “Altro”</strong>: la categoria scelta non esiste più tra le
                                tue. Correggila dalla pagina Transazioni.
                            </p>
                            <p>
                                <strong>Non succede nulla al pagamento</strong>: controlla che l&apos;automazione
                                abbia <strong>Automazione</strong> attivo e <strong>Avvisa</strong> spento, e che la carta usata sia tra quelle
                                selezionate.
                            </p>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="api" className="border-b-0">
                        <AccordionTrigger>Per chi vuole costruirsi la Shortcut da solo</AccordionTrigger>
                        <AccordionContent className="space-y-2 text-sm text-muted-foreground">
                            <p>
                                <code>POST {origin}/api/shortcut/transactions</code> con header{' '}
                                <code>Authorization: Bearer &lt;token&gt;</code> e corpo JSON:
                            </p>
                            <pre className="rounded-md bg-muted p-3 text-xs overflow-x-auto">{EXAMPLE_BODY}</pre>
                            <p>
                                Le tue categorie sono su <code>GET {origin}/api/shortcut/categories</code> (stesso
                                header).
                            </p>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </div>
        </>
    )
}

export default ShortcutPage
