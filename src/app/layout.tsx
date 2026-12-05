import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MedBridge — Unstructured Medical History to Verified Life-Saving Actions',
  description:
    'Gemini-powered universal bridge turning messy pill photos, voice notes, and medical histories into FDA/RxNorm-verified actions and ER SBAR briefs.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
