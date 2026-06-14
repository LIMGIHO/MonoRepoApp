import type { Metadata } from 'next';
import './globals.css';
import { BuildSeal } from '@/components/BuildSeal';
import { APP_VERSION, APP_AUTHOR, APP_BUILD_DATE } from '@/lib/version';

export const metadata: Metadata = {
  title: 'MoneyBook',
  description: '가계부',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>
        {children}
        <BuildSeal
          version={APP_VERSION}
          author={APP_AUTHOR}
          buildDate={APP_BUILD_DATE}
          visitEndpoint="/api/visit"
        />
      </body>
    </html>
  );
}
