import { prisma } from '@/lib/prisma'
import { createHash, timingSafeEqual } from 'crypto'
import { calculateNextRunAt } from '@/lib/helpers'
import { historyDeltaOperations } from '@/lib/history'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Numero massimo di occorrenze generate in un singolo run per ogni ricorrenza.
 * Evita che una periodica rimasta ferma a lungo (o con date incoerenti) generi
 * centinaia di transazioni o mandi il ciclo fuori controllo.
 */
const MAX_OCCURRENCES_PER_RUN = 24

/**
 * Confronto a tempo costante indipendente dalla lunghezza: confrontiamo i
 * digest SHA-256 invece dei byte grezzi. In questo modo un secret di lunghezza
 * diversa non provoca un ritorno anticipato e non si perde tempo a capire se il
 * 401 dipenda dalla lunghezza o dal contenuto.
 */
function secureCompare(a: string, b: string): boolean {
    const digestA = createHash('sha256').update(a).digest()
    const digestB = createHash('sha256').update(b).digest()
    return timingSafeEqual(digestA, digestB)
}

function isAuthorized(request: Request): { ok: true } | { ok: false; reason: string } {
    const secret = process.env.CRON_SECRET
    if (!secret) {
        return {ok: false, reason: 'CRON_SECRET non è definita in questo ambiente'}
    }

    const authHeader = request.headers.get('authorization')
    if (!authHeader) {
        return {ok: false, reason: 'header Authorization assente'}
    }
    if (!authHeader.startsWith('Bearer ')) {
        return {ok: false, reason: 'header Authorization senza prefisso "Bearer "'}
    }

    // trim su entrambi i lati: un a capo o uno spazio finale incollato per
    // sbaglio nel valore della variabile su Vercel è una causa classica di 401.
    const token = authHeader.slice('Bearer '.length).trim()
    if (!secureCompare(token, secret.trim())) {
        return {ok: false, reason: 'token non corrispondente a CRON_SECRET'}
    }

    return {ok: true}
}

export async function GET(request: Request) {
    const auth = isAuthorized(request)
    if (!auth.ok) {
        // Loggato per poter distinguere nei Runtime Logs di Vercel il 401 della
        // route da un 401 emesso prima, ad esempio da Deployment Protection:
        // in quel caso questo log non compare affatto.
        console.warn(`[cron] richiesta rifiutata: ${auth.reason}`, {
            hasCronSecret: Boolean(process.env.CRON_SECRET),
            hasAuthHeader: Boolean(request.headers.get('authorization')),
            isVercelCron: Boolean(request.headers.get('x-vercel-cron-schedule')),
        })
        // Il motivo resta nei log: in risposta direbbe a chiunque come è configurato il server.
        return Response.json({error: 'Unauthorized'}, {status: 401})
    }

    const now = new Date()
    const due = await prisma.periodicTransaction.findMany({
        where: {nextRunAt: {lte: now}}
    })

    let processed = 0
    const skipped: { id: string; reason: string }[] = []

    for (const periodic of due) {
        let current = periodic.nextRunAt
        let occurrences = 0

        try {
            while (current <= now && occurrences < MAX_OCCURRENCES_PER_RUN) {
                const date = current

                await prisma.$transaction([
                    prisma.transaction.create({
                        data: {
                            userId: periodic.userId,
                            amount: periodic.amount,
                            description: periodic.description ?? '',
                            date,
                            type: periodic.type,
                            category: periodic.category,
                            categoryIcon: periodic.categoryIcon,
                        }
                    }),
                    ...historyDeltaOperations({
                        userId: periodic.userId,
                        date,
                        type: periodic.type,
                        amount: periodic.amount,
                    }),
                ])

                processed++
                occurrences++
                current = calculateNextRunAt(current, periodic.intervalValue, periodic.intervalUnit)
            }

            if (occurrences > 0) {
                await prisma.periodicTransaction.update({
                    where: {id: periodic.id},
                    data: {lastRunAt: now, nextRunAt: current}
                })
            }
        } catch (error) {
            // Una ricorrenza con dati incoerenti non deve bloccare le altre.
            const reason = error instanceof Error ? error.message : String(error)
            console.error(`[cron] ricorrenza ${periodic.id} non elaborata: ${reason}`)
            skipped.push({id: periodic.id, reason})
        }
    }

    console.log(`[cron] ${processed} transazioni generate su ${due.length} ricorrenze scadute`)

    return Response.json({processed, due: due.length, skipped})
}
