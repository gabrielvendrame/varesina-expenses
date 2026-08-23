/**
 * Genera le immagini apple-touch-startup-image per iOS.
 *
 *   node scripts/generate-splash.mjs
 *
 * iOS non usa `background_color` del manifest: senza queste immagini una PWA
 * installata mostra una schermata vuota finché la pagina non renderizza.
 * Ogni immagine è il logo centrato sul colore di sfondo del tema scuro, così
 * non si vede nessuno stacco fra splash e app.
 *
 * L'output finisce in public/splash/ e i tag <link> corrispondenti sono
 * generati da components/AppleSplashScreens.tsx (stessa lista di device).
 */
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'public', 'splash')
const SOURCE_ICON = join(ROOT, 'public', 'web-app-manifest-512x512.png')

/** Deve combaciare con `.dark { --background: 0 0% 0% }` di globals.css. */
const BACKGROUND = { r: 0, g: 0, b: 0, alpha: 1 }

/** Quota della larghezza occupata dal logo. */
const LOGO_RATIO = 0.32

// [larghezza CSS, altezza CSS, devicePixelRatio, descrizione]
export const DEVICES = [
    [320, 568, 2, 'iPhone SE (1ª gen)'],
    [375, 667, 2, 'iPhone SE (2ª/3ª gen), 8, 7, 6s'],
    [414, 736, 3, 'iPhone 8 Plus, 7 Plus, 6s Plus'],
    [375, 812, 3, 'iPhone X, XS, 11 Pro, 12 mini, 13 mini'],
    [414, 896, 2, 'iPhone XR, 11'],
    [414, 896, 3, 'iPhone XS Max, 11 Pro Max'],
    [390, 844, 3, 'iPhone 12, 12 Pro, 13, 13 Pro, 14'],
    [428, 926, 3, 'iPhone 12 Pro Max, 13 Pro Max, 14 Plus'],
    [393, 852, 3, 'iPhone 14 Pro, 15, 15 Pro, 16'],
    [430, 932, 3, 'iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus'],
    [402, 874, 3, 'iPhone 16 Pro'],
    [440, 956, 3, 'iPhone 16 Pro Max'],
    [744, 1133, 2, 'iPad mini (6ª gen)'],
    [768, 1024, 2, 'iPad mini, iPad Air 9.7"'],
    [810, 1080, 2, 'iPad 10.2"'],
    [820, 1180, 2, 'iPad Air 10.9"'],
    [834, 1112, 2, 'iPad Pro 10.5"'],
    [834, 1194, 2, 'iPad Pro 11"'],
    [1024, 1366, 2, 'iPad Pro 12.9"'],
]

export const fileName = (w, h, dpr, orientation) =>
    `apple-splash-${w}x${h}-${dpr}x-${orientation}.png`

async function generate() {
    await mkdir(OUT_DIR, {recursive: true})

    let count = 0
    let bytes = 0

    for (const [cssWidth, cssHeight, dpr] of DEVICES) {
        for (const orientation of ['portrait', 'landscape']) {
            const width = (orientation === 'portrait' ? cssWidth : cssHeight) * dpr
            const height = (orientation === 'portrait' ? cssHeight : cssWidth) * dpr

            const logoSize = Math.round(Math.min(width, height) * LOGO_RATIO)

            // L'icona sorgente è un quadrato bianco pieno: senza maschera
            // stacca male sul fondo nero. La arrotondiamo come un'icona iOS.
            const radius = Math.round(logoSize * 0.2237)
            const mask = Buffer.from(
                `<svg width="${logoSize}" height="${logoSize}">` +
                `<rect width="${logoSize}" height="${logoSize}" rx="${radius}" ry="${radius}" fill="#fff"/>` +
                `</svg>`
            )
            const logo = await sharp(SOURCE_ICON)
                .resize(logoSize, logoSize)
                .composite([{input: mask, blend: 'dest-in'}])
                .png()
                .toBuffer()

            const image = await sharp({
                create: {width, height, channels: 4, background: BACKGROUND}
            })
                .composite([{input: logo, gravity: 'centre'}])
                .png({compressionLevel: 9})
                .toBuffer()

            const name = fileName(cssWidth, cssHeight, dpr, orientation)
            await writeFile(join(OUT_DIR, name), image)
            count++
            bytes += image.length
        }
    }

    console.log(`${count} immagini generate in public/splash/ (${(bytes / 1024).toFixed(0)} KB totali)`)
}

/**
 * Scrive anche il componente con i <link>, così la lista dei device e i file
 * su disco non possono divergere: si rigenerano insieme.
 */
async function generateComponent() {
    const links = DEVICES.flatMap(([w, h, dpr, label]) =>
        ['portrait', 'landscape'].map(orientation => {
            const media = `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: ${orientation})`
            return `            {/* ${label} — ${orientation} */}\n` +
                `            <link rel="apple-touch-startup-image" media="${media}" href="/splash/${fileName(w, h, dpr, orientation)}"/>`
        })
    ).join('\n')

    const content = `// GENERATO DA scripts/generate-splash.mjs — non modificare a mano.
// Rigenera con: node scripts/generate-splash.mjs

/**
 * Splash screen per iOS. Safari usa queste immagini quando la PWA è aperta da
 * schermata Home: senza un media query che combacia esattamente col device
 * mostra una schermata vuota finché la pagina non renderizza.
 */
export default function AppleSplashScreens() {
    return (
        <>
${links}
        </>
    )
}
`
    await writeFile(join(ROOT, 'components', 'AppleSplashScreens.tsx'), content)
    console.log('components/AppleSplashScreens.tsx rigenerato')
}

await generate()
await generateComponent()
