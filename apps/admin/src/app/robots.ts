import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://farmsaas-delta.vercel.app';

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/auth/login', '/verify/'],
        disallow: ['/dashboard/', '/api/'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
