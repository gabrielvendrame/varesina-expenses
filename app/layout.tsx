import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ClerkProvider } from '@clerk/nextjs';
import { ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import RootProviders from '@/components/providers/RootProviders';
import { Inter } from 'next/font/google';
import { dark } from '@clerk/themes'
import { itIT } from '@clerk/localizations'
import AppleSplashScreens from '@/components/AppleSplashScreens'

const inter = Inter({subsets: ["latin"]});


export const metadata: Metadata = {
    title: "Varesina expenses",
    description: "Aiutati a capire come mai sei povero",
    // Senza questi meta iOS apre la PWA come una scheda Safari e non mostra
    // nessuna splash, anche con le apple-touch-startup-image presenti.
    appleWebApp: {
        capable: true,
        title: "Spese",
        statusBarStyle: "black",
    },
    icons: {
        icon: [
            {url: "/favicon.svg", type: "image/svg+xml"},
            {url: "/favicon-96x96.png", sizes: "96x96", type: "image/png"},
        ],
        apple: "/apple-touch-icon.png",
    },
    other: {
        // Next emette solo `mobile-web-app-capable`, il nome standardizzato che
        // Safari onora da iOS 16.4. Il vecchio nome con prefisso apple- serve
        // ancora alle versioni precedenti per aprire in standalone.
        "apple-mobile-web-app-capable": "yes",
    },
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    themeColor: '#000000',
}

export default function RootLayout({
                                       children,
                                   }: Readonly<{
    children: ReactNode;
}>) {
    return (
        <html lang="it" suppressHydrationWarning>
        <ClerkProvider localization={itIT} appearance={{
            baseTheme: dark,
        }} afterSignOutUrl="/sign-in">
            <body className={inter.className}>
            {/* React solleva da sé questi <link> dentro <head>: avvolgerli in un
                <head> esplicito li duplicherebbe. */}
            <AppleSplashScreens/>
            <Toaster richColors position="bottom-right"/>
            <RootProviders>{children}</RootProviders>
            </body>
        </ClerkProvider>

        </html>
    )
}
