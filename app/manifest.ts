import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'Varesina Expenses',
        short_name: 'Spese',
        description: 'Personal expense app',
        start_url: '/',
        display: 'standalone',
        // Deve combaciare con `.dark { --background: 0 0% 0% }`: se qui restasse
        // bianco, la splash lampeggerebbe in bianco prima di lasciare il posto
        // all'app nera.
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
            {
                src: '/web-app-manifest-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/web-app-manifest-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/web-app-manifest-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
        ],
    }
}
