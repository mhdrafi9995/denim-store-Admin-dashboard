import type { Metadata, Viewport } from 'next';
import { Inter, Oswald } from 'next/font/google';
import PwaRegister from '@/components/PwaRegister';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
});

const oswald = Oswald({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-oswald',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0B1A34',
};

export const metadata: Metadata = {
  title: 'Cross Country Admin — Denim Store Kochi',
  description: 'Next.js + Supabase Admin Dashboard for Denim Store Kochi Wholesale Division',
  applicationName: 'Cross Country Admin',
  appleWebApp: {
    capable: true,
    title: 'Cross Country',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/assets/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/assets/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${oswald.variable}`}>
      <body>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
