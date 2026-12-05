import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';

export const metadata: Metadata = {
  title: 'MedBridge — Unstructured Medical History to Verified Life-Saving Actions',
  description:
    'Gemini-powered universal bridge turning messy pill photos, voice notes, and medical histories into FDA/RxNorm-verified actions and ER SBAR briefs.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Force per-request dynamic SSR so Next.js binds the request's CSP nonce from proxy headers.
  await headers();

  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
