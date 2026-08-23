/**
 * Ricalcolo dello storico aggregato e normalizzazione delle date.
 *
 *   node --env-file=.env scripts/recalculate-history.mjs             # dry-run (default)
 *   node --env-file=.env scripts/recalculate-history.mjs --apply     # scrive su DB
 *
 * Opzioni:
 *   --skip-dates       non normalizza le date delle transazioni
 *   --skip-periodic    non riallinea le transazioni periodiche
 *   --backfill         genera gli arretrati delle periodiche invece di saltarli
 *
 * Cosa fa, in ordine:
 *  1. Porta a mezzanotte UTC le transazioni salvate a mezzanotte LOCALE italiana
 *     (le 22:00/23:00 UTC prodotte quando DateToUTCDate era disattivata).
 *  2. Ricostruisce MonthHistory e YearHistory da zero a partire da Transaction.
 *  3. Riallinea nextRunAt delle periodiche scadute alla prossima occorrenza futura.
 */

import { PrismaClient } from '@prisma/client'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const prisma = new PrismaClient()

const args = new Set(process.argv.slice(2))
const APPLY = args.has('--apply')
const SKIP_DATES = args.has('--skip-dates')
const SKIP_PERIODIC = args.has('--skip-periodic')
const BACKFILL = args.has('--backfill')
const RESTORE = process.argv.includes('--restore') ? process.argv[process.argv.indexOf('--restore') + 1] : null

const BACKUP_DIR = join(dirname(fileURLToPath(import.meta.url)), 'backups')

const APP_TIME_ZONE = 'Europe/Rome'
const eur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })
const round = (n) => Math.round(n * 100) / 100

function log(...a) { console.log(...a) }
function section(title) { log(`\n${'─'.repeat(72)}\n${title}\n${'─'.repeat(72)}`) }

/** Parti data/ora di un istante lette nel fuso dell'app. */
function partsInAppTimeZone(date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: APP_TIME_ZONE,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hour12: false,
    }).formatToParts(date)
    const get = (t) => Number(parts.find(p => p.type === t).value)
    return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24, minute: get('minute'), second: get('second') }
}

function startOfUTCDayInAppTimeZone(date) {
    const { year, month, day } = partsInAppTimeZone(date)
    return new Date(Date.UTC(year, month - 1, day))
}

/** true se l'istante corrisponde esattamente alla mezzanotte italiana. */
function isAppLocalMidnight(date) {
    const { hour, minute, second } = partsInAppTimeZone(date)
    return hour === 0 && minute === 0 && second === 0 && date.getUTCMilliseconds() === 0
}

const addUTCDays = (d, n) => new Date(d.getTime() + n * 86400000)
function addUTCMonths(d, n) {
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate()
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
    return new Date(Date.UTC(y, m, Math.min(day, last)))
}
function nextRunAfter(current, intervalValue, intervalUnit) {
    if (!Number.isInteger(intervalValue) || intervalValue < 1) {
        throw new Error(`intervalValue non valido: ${intervalValue}`)
    }
    switch (intervalUnit) {
        case 'days': return addUTCDays(current, intervalValue)
        case 'weeks': return addUTCDays(current, intervalValue * 7)
        case 'months': return addUTCMonths(current, intervalValue)
        case 'years': return addUTCMonths(current, intervalValue * 12)
        default: throw new Error(`intervalUnit sconosciuto: ${intervalUnit}`)
    }
}

// ───────────────────────────── 1. date ─────────────────────────────
async function normalizeDates() {
    section('1. NORMALIZZAZIONE DATE TRANSAZIONI')
    if (SKIP_DATES) { log('saltata (--skip-dates)'); return [] }

    const transactions = await prisma.transaction.findMany({ orderBy: { date: 'asc' } })
    const toFix = transactions
        .filter(t => isAppLocalMidnight(t.date))
        .map(t => ({ transaction: t, newDate: startOfUTCDayInAppTimeZone(t.date) }))
        .filter(({ transaction, newDate }) => transaction.date.getTime() !== newDate.getTime())

    log(`transazioni totali: ${transactions.length}`)
    log(`salvate a mezzanotte italiana (giorno UTC sbagliato): ${toFix.length}`)

    if (toFix.length === 0) return []

    const byYear = {}
    for (const { transaction } of toFix) {
        const y = partsInAppTimeZone(transaction.date).year
        byYear[y] = (byYear[y] || 0) + 1
    }
    log('per anno:', byYear)
    log('\nesempi (prime 5):')
    for (const { transaction, newDate } of toFix.slice(0, 5)) {
        log(`  ${transaction.date.toISOString()}  ->  ${newDate.toISOString()}   ${transaction.type} ${eur.format(transaction.amount)} ${transaction.category}`)
    }

    if (APPLY) {
        for (const chunk of chunks(toFix, 100)) {
            await prisma.$transaction(
                chunk.map(({ transaction, newDate }) =>
                    prisma.transaction.update({ where: { id: transaction.id }, data: { date: newDate } })
                )
            )
        }
        log(`\n✓ ${toFix.length} date aggiornate`)
    } else {
        log(`\n[dry-run] ${toFix.length} date da aggiornare`)
    }
    return toFix
}

function* chunks(arr, size) {
    for (let i = 0; i < arr.length; i += size) yield arr.slice(i, i + size)
}

// ─────────────────────── 2. storico aggregato ───────────────────────
async function rebuildHistory(pendingDateFixes = []) {
    section('2. RICOSTRUZIONE MONTHHISTORY / YEARHISTORY')

    const transactions = await prisma.transaction.findMany()

    // In dry-run lo step 1 non ha scritto nulla: applichiamo le date corrette in
    // memoria, altrimenti l'anteprima non rifletterebbe il risultato finale.
    if (!APPLY && pendingDateFixes.length) {
        const fixes = new Map(pendingDateFixes.map(f => [f.transaction.id, f.newDate]))
        for (const t of transactions) {
            const fixed = fixes.get(t.id)
            if (fixed) t.date = fixed
        }
        log(`(anteprima calcolata applicando in memoria le ${fixes.size} date da normalizzare)\n`)
    }

    const monthMap = new Map()
    const yearMap = new Map()

    for (const t of transactions) {
        const day = t.date.getUTCDate()
        const month = t.date.getUTCMonth()
        const year = t.date.getUTCFullYear()
        const field = t.type === 'expense' ? 'expense' : 'income'

        const mKey = `${t.userId}|${day}|${month}|${year}`
        if (!monthMap.has(mKey)) monthMap.set(mKey, { userId: t.userId, day, month, year, income: 0, expense: 0 })
        monthMap.get(mKey)[field] += t.amount

        const yKey = `${t.userId}|${month}|${year}`
        if (!yearMap.has(yKey)) yearMap.set(yKey, { userId: t.userId, month, year, income: 0, expense: 0 })
        yearMap.get(yKey)[field] += t.amount
    }

    const monthRows = [...monthMap.values()].map(r => ({ ...r, income: round(r.income), expense: round(r.expense) }))
    const yearRows = [...yearMap.values()].map(r => ({ ...r, income: round(r.income), expense: round(r.expense) }))

    const currentMonth = await prisma.monthHistory.findMany()
    const currentYear = await prisma.yearHistory.findMany()

    const sum = (rows, f) => round(rows.reduce((s, r) => s + r[f], 0))

    log('                     income          expense')
    log(`Transaction     ${sum(transactions.filter(t => t.type === 'income'), 'amount').toFixed(2).padStart(12)}  ${sum(transactions.filter(t => t.type === 'expense'), 'amount').toFixed(2).padStart(14)}`)
    log(`MonthHistory ora${sum(currentMonth, 'income').toFixed(2).padStart(12)}  ${sum(currentMonth, 'expense').toFixed(2).padStart(14)}`)
    log(`MonthHistory new${sum(monthRows, 'income').toFixed(2).padStart(12)}  ${sum(monthRows, 'expense').toFixed(2).padStart(14)}`)
    log(`YearHistory  ora${sum(currentYear, 'income').toFixed(2).padStart(12)}  ${sum(currentYear, 'expense').toFixed(2).padStart(14)}`)
    log(`YearHistory  new${sum(yearRows, 'income').toFixed(2).padStart(12)}  ${sum(yearRows, 'expense').toFixed(2).padStart(14)}`)
    log(`\nrighe MonthHistory: ${currentMonth.length} -> ${monthRows.length}`)
    log(`righe YearHistory:  ${currentYear.length} -> ${yearRows.length}`)

    // differenze per anno/utente, per capire dove si sposta il saldo
    const diffs = []
    const currentYearMap = new Map(currentYear.map(r => [`${r.userId}|${r.month}|${r.year}`, r]))
    for (const r of yearRows) {
        const before = currentYearMap.get(`${r.userId}|${r.month}|${r.year}`)
        const di = round(r.income - (before?.income ?? 0))
        const de = round(r.expense - (before?.expense ?? 0))
        if (Math.abs(di) > 0.005 || Math.abs(de) > 0.005) {
            diffs.push({ utente: r.userId.slice(5, 13), periodo: `${r.year}-${String(r.month + 1).padStart(2, '0')}`, delta_entrate: di, delta_spese: de })
        }
    }
    if (diffs.length) {
        log(`\nmesi che cambiano valore: ${diffs.length}`)
        console.table(diffs.sort((a, b) => a.periodo.localeCompare(b.periodo)))
    }

    if (APPLY) {
        await prisma.$transaction([
            prisma.monthHistory.deleteMany({}),
            prisma.yearHistory.deleteMany({}),
            prisma.monthHistory.createMany({ data: monthRows }),
            prisma.yearHistory.createMany({ data: yearRows }),
        ])
        log('\n✓ storico ricostruito')
    } else {
        log('\n[dry-run] storico non modificato')
    }
}

// ────────────────────── 3. transazioni periodiche ──────────────────────
async function realignPeriodic() {
    section('3. TRANSAZIONI PERIODICHE')
    if (SKIP_PERIODIC) { log('saltata (--skip-periodic)'); return }

    const now = new Date()
    const periodics = await prisma.periodicTransaction.findMany()
    log(`ricorrenze totali: ${periodics.length}`)

    for (const p of periodics) {
        const normalizedStart = startOfUTCDayInAppTimeZone(p.startDate)
        let cursor = p.nextRunAt.getTime() === p.startDate.getTime() ? normalizedStart : startOfUTCDayInAppTimeZone(p.nextRunAt)

        const missed = []
        let guard = 0
        while (cursor <= now && guard++ < 1000) {
            missed.push(cursor)
            cursor = nextRunAfter(cursor, p.intervalValue, p.intervalUnit)
        }

        log(`\n${p.category} ${eur.format(p.amount)} ogni ${p.intervalValue} ${p.intervalUnit}`)
        log(`  startDate  ${p.startDate.toISOString()} -> ${normalizedStart.toISOString()}`)
        log(`  lastRunAt  ${p.lastRunAt?.toISOString() ?? 'mai eseguita'}`)
        log(`  nextRunAt  ${p.nextRunAt.toISOString()} -> ${cursor.toISOString()}`)
        log(`  occorrenze arretrate: ${missed.length}${missed.length ? ` (${missed.map(d => d.toISOString().slice(0, 10)).join(', ')}) = ${eur.format(round(missed.length * p.amount))}` : ''}`)

        if (BACKFILL && missed.length) {
            log(`  -> --backfill attivo: le ${missed.length} occorrenze verranno create`)
            if (APPLY) {
                for (const date of missed) {
                    await prisma.transaction.create({
                        data: {
                            userId: p.userId, amount: p.amount, description: p.description ?? '',
                            date, type: p.type, category: p.category, categoryIcon: p.categoryIcon,
                        }
                    })
                }
                log(`  ✓ ${missed.length} transazioni create (rilancia lo step 2 per aggiornare lo storico)`)
            }
        } else if (missed.length) {
            log(`  -> arretrati SALTATI: nessuna transazione creata`)
        }

        if (APPLY) {
            await prisma.periodicTransaction.update({
                where: { id: p.id },
                data: { startDate: normalizedStart, nextRunAt: cursor, lastRunAt: BACKFILL && missed.length ? now : p.lastRunAt },
            })
            log('  ✓ ricorrenza riallineata')
        }
    }
}

// ────────────────────────────── backup ──────────────────────────────
/** Fotografia dello stato prima delle modifiche, per poter tornare indietro. */
async function backup() {
    const [transactions, monthHistory, yearHistory, periodicTransactions] = await Promise.all([
        prisma.transaction.findMany({ select: { id: true, date: true } }),
        prisma.monthHistory.findMany(),
        prisma.yearHistory.findMany(),
        prisma.periodicTransaction.findMany(),
    ])

    await mkdir(BACKUP_DIR, { recursive: true })
    const file = join(BACKUP_DIR, `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
    await writeFile(file, JSON.stringify({ createdAt: new Date().toISOString(), transactions, monthHistory, yearHistory, periodicTransactions }, null, 2))

    log(`\n💾 backup salvato in ${file}`)
    log(`   ripristino: node --env-file=.env scripts/recalculate-history.mjs --restore ${file} --apply`)
    return file
}

async function restore(file) {
    section(`RIPRISTINO DA ${file}`)
    const snapshot = JSON.parse(await readFile(file, 'utf8'))
    log(`snapshot del ${snapshot.createdAt}`)
    log(`  transazioni: ${snapshot.transactions.length}, monthHistory: ${snapshot.monthHistory.length}, yearHistory: ${snapshot.yearHistory.length}, periodiche: ${snapshot.periodicTransactions.length}`)

    if (!APPLY) { log('\n[dry-run] nessun ripristino eseguito (aggiungi --apply)'); return }

    const revive = (rows, keys) => rows.map(r => {
        const out = { ...r }
        for (const k of keys) if (out[k]) out[k] = new Date(out[k])
        return out
    })

    await prisma.$transaction([
        prisma.monthHistory.deleteMany({}),
        prisma.yearHistory.deleteMany({}),
        prisma.monthHistory.createMany({ data: snapshot.monthHistory }),
        prisma.yearHistory.createMany({ data: snapshot.yearHistory }),
    ])
    for (const chunk of chunks(snapshot.transactions, 100)) {
        await prisma.$transaction(chunk.map(t => prisma.transaction.update({ where: { id: t.id }, data: { date: new Date(t.date) } })))
    }
    for (const p of revive(snapshot.periodicTransactions, ['createdAt', 'updatedAt', 'startDate', 'lastRunAt', 'nextRunAt'])) {
        await prisma.periodicTransaction.update({ where: { id: p.id }, data: { startDate: p.startDate, nextRunAt: p.nextRunAt, lastRunAt: p.lastRunAt } })
    }
    log('\n✓ stato ripristinato')
}

// ─────────────────────────────── main ───────────────────────────────
try {
    log(APPLY ? '### MODALITÀ APPLY — le modifiche verranno scritte su DB ###' : '### DRY-RUN — nessuna modifica al DB (usa --apply per scrivere) ###')

    if (RESTORE) {
        await restore(RESTORE)
        process.exit(0)
    }

    if (APPLY) await backup()

    const dateFixes = await normalizeDates()
    if (BACKFILL && !SKIP_PERIODIC) await realignPeriodic()
    await rebuildHistory(dateFixes)
    if (!BACKFILL) await realignPeriodic()

    section('FATTO')
    if (!APPLY) log('Nessuna modifica scritta. Rilancia con --apply per applicare.')
} finally {
    await prisma.$disconnect()
}
