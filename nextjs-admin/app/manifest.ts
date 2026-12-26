import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Cross Country Admin Dashboard',
    short_name: 'Cross Country',
    description: 'Denim Store Kochi — Cross Country Wholesale Admin Dashboard',
    id: '/login',
    start_url: '/login',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    theme_color: '#0B1A34',
    background_color: '#0B1A34',
    categories: ['business', 'productivity'],
    icons: [
      {
        src: '/assets/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/assets/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/assets/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
