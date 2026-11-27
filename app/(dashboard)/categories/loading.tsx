import { Skeleton } from '@/components/ui/skeleton';

/**
 * Senza questo file la rotta erediterebbe lo scheletro della dashboard
 * (card statistiche + grafico), che qui non c'entra nulla.
 */
function Loading() {
    return (
        <div className="border-b bd-card flex items-center justify-center flex-col">
            <div className="container flex flex-wrap items-center justify-between gap-6 py-8 px-2">
                <Skeleton className="h-9 w-40"/>
                <Skeleton className="h-10 w-64"/>
            </div>
            <div className="container w-full md:mx-2 space-y-2 pb-8">
                <Skeleton className="h-12 w-full"/>
                {Array.from({length: 8}).map((_, i) => <Skeleton key={i} className="h-14 w-full"/>)}
            </div>
        </div>
    )
}

export default Loading
