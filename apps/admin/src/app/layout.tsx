import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Farmacias Dr. Chase | Panel ISP y Ley 21.719',
  description:
    'Sistema de gestión sanitaria ISP (RM 2271) y cumplimiento Ley 21.719 para Farmacias Dr. Chase.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      className="scroll-smooth"
      style={
        {
          '--font-poppins': "'Inter', system-ui, Arial, sans-serif",
          '--font-dm-sans': "'Inter', system-ui, Arial, sans-serif",
        } as React.CSSProperties
      }
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased text-[#222222] bg-white selection:bg-[#FEF2F2] selection:text-[#D0090C]">
        {children}
      </body>
    </html>
  );
}
