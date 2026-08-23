import { Skeleton } from '@/components/ui/skeleton';

/**
 * Fallback mostrato mentre il server component della dashboard risolve Clerk e
 * Prisma. Prima restituiva `null`: con il tema scuro attivo questo significava
 * schermo nero per tutta la durata del cold start.
 *
 * Le misure ricalcano quelle della pagina reale (card stat, card categorie,
 * grafico storico) così il contenuto non "salta" quando arriva.
 */
function Loading() {
    return (
        <div className="h-full bg-background" aria-busy="true" aria-label="Caricamento della dashboard">
            {/* intestazione: saluto + form di inserimento rapido */}
            <div className="border-b bg-card flex justify-center">
                <div className="container flex flex-wrap items-center justify-between gap-6 py-0 pb-5 md:py-8 px-2 mb-4">
                    <Skeleton className="h-9 w-48 hidden md:block"/>
                    <div className="flex w-full md:w-auto items-center gap-2">
                        <Skeleton className="h-10 flex-1 md:w-40"/>
                        <Skeleton className="h-10 w-28"/>
                    </div>
                </div>
            </div>

            <div className="px-2 flex items-center flex-col mt-4">
                {/* Riepilogo + selettore periodo */}
                <div className="container flex flex-wrap justify-between items-center gap-2 py-6">
                    <Skeleton className="h-8 w-40"/>
                    <Skeleton className="h-10 w-64"/>
                </div>

                <div className="container flex w-full flex-col gap-2">
                    {/* tre card statistiche */}
                    <div className="relative flex w-full gap-2">
                        {[0, 1, 2].map(i => <Skeleton key={i} className="h-24 w-full"/>)}
                    </div>
                    {/* elenco transazioni */}
                    <Skeleton className="h-64 w-full"/>
                    {/* due card categorie */}
                    <div className="flex w-full flex-wrap gap-2 md:flex-nowrap">
                        <Skeleton className="h-80 w-full"/>
                        <Skeleton className="h-80 w-full hidden md:block"/>
                    </div>
                </div>

                {/* Storico */}
                <div className="container mt-8">
                    <Skeleton className="h-8 w-32"/>
                    <Skeleton className="h-[380px] w-full md:mt-12 mt-3"/>
                </div>
            </div>
        </div>
    )
}

export default Loading
