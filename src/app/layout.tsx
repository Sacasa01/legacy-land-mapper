import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Legacy Land Mapper — Mapa Catastral Privado',
  description:
    'PWA Local-First conectada al Catastro de España y ortofoto PNOA para visualizar, medir en hectáreas o ferrados y gestionar tus fincas sin subir datos a la nube.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Mis Fincas',
  },
  icons: {
    icon: '/icons/icon-192.svg',
    apple: '/icons/apple-touch-icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#15803d',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="h-dvh w-screen overflow-hidden bg-slate-950 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
