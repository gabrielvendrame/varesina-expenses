import { Currencies } from '@/lib/currencies';

/**
 * Fuso orario di riferimento dell'app. Usato solo lato server, dove il runtime
 * gira in UTC e serve comunque sapere in che giorno di calendario si trova l'utente.
 */
export const APP_TIME_ZONE = 'Europe/Rome'

/**
 * Converte una data locale nella stessa lettura di orologio ma in UTC.
 * Es. 01/08/2026 00:00 +02:00 -> 2026-08-01T00:00:00.000Z
 *
 * Serve perché tutta l'app ragiona per giorno di calendario: i bucket dello
 * storico usano getUTC*() e i filtri confrontano istanti. Senza questa
 * conversione la mezzanotte locale finisce nel giorno UTC precedente.
 */
export function DateToUTCDate(date: Date): Date {
    return new Date(
        Date.UTC(
            date.getFullYear(),
            date.getMonth(),
            date.getDate(),
            date.getHours(),
            date.getMinutes(),
            date.getSeconds(),
            date.getMilliseconds()
        )
    )
}

/**
 * Mezzanotte UTC del giorno di calendario indicato (letto in ora locale).
 * È la forma canonica in cui salviamo Transaction.date.
 */
export function StartOfUTCDay(date: Date): Date {
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
}

/**
 * Come StartOfUTCDay, ma il giorno di calendario viene letto nel fuso dell'app
 * invece che nel fuso del processo. Da usare lato server (Vercel gira in UTC),
 * dove `new Date()` alle 00:30 italiane cadrebbe altrimenti nel giorno prima.
 */
export function StartOfUTCDayInAppTimeZone(date: Date, timeZone: string = APP_TIME_ZONE): Date {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date)

    const part = (type: string) => Number(parts.find(p => p.type === type)?.value)

    return new Date(Date.UTC(part('year'), part('month') - 1, part('day')))
}

/**
 * Serializza un intervallo di date per le query API.
 * Normalizza sempre a giornata intera (00:00:00.000 -> 23:59:59.999 in UTC) e
 * usa il formato ISO: `${date}` produrrebbe "GMT+0200", il cui "+" viene
 * decodificato come spazio da URLSearchParams facendo perdere l'offset.
 */
export function DateRangeToQueryParams(from: Date, to: Date): string {
    const fromUTC = StartOfUTCDay(from)
    const toUTC = new Date(StartOfUTCDay(to).getTime() + 24 * 60 * 60 * 1000 - 1)

    return `from=${fromUTC.toISOString()}&to=${toUTC.toISOString()}`
}

/** Aggiunge giorni restando in UTC (immune ai cambi di ora legale). */
function addUTCDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
}

/**
 * Aggiunge mesi restando in UTC, con clamp sull'ultimo giorno del mese:
 * 31 gennaio + 1 mese -> 28/29 febbraio.
 */
function addUTCMonths(date: Date, months: number): Date {
    const year = date.getUTCFullYear()
    const month = date.getUTCMonth() + months
    const day = date.getUTCDate()
    const lastDayOfTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

    return new Date(Date.UTC(year, month, Math.min(day, lastDayOfTargetMonth)))
}

export function calculateFirstNextRunAt(
    startDate: Date,
    intervalUnit: string,
    weekDay?: number | null
): Date {
    if (intervalUnit !== 'weeks' || weekDay === undefined || weekDay === null) {
        return startDate
    }
    // startDate è mezzanotte UTC: leggiamo il giorno della settimana in UTC
    // per non sfasare la ricorrenza in base al fuso di chi la crea.
    const startDayOfWeek = startDate.getUTCDay() // 0=Dom, 1=Lun, ..., 6=Sab
    const daysUntilTarget = (weekDay - startDayOfWeek + 7) % 7
    return daysUntilTarget === 0 ? startDate : addUTCDays(startDate, daysUntilTarget)
}

export function calculateNextRunAt(
    current: Date,
    intervalValue: number,
    intervalUnit: string
): Date {
    if (!Number.isInteger(intervalValue) || intervalValue < 1) {
        // Senza questo controllo il ciclo di recupero del cron non avanzerebbe mai.
        throw new Error(`intervalValue non valido: ${intervalValue}`)
    }
    switch (intervalUnit) {
        case 'days': return addUTCDays(current, intervalValue)
        case 'weeks': return addUTCDays(current, intervalValue * 7)
        case 'months': return addUTCMonths(current, intervalValue)
        case 'years': return addUTCMonths(current, intervalValue * 12)
        default: throw new Error(`Unknown intervalUnit: ${intervalUnit}`)
    }
}

export function GetFormatterForCurrency(currency: string): Intl.NumberFormat {
    const locale = Currencies.find(c => c.value === currency)?.locale || 'it-IT';
    return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
    });
}
