import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/providers/theme-provider';
import { WorkspaceHydrator } from '@/components/providers/workspace-hydrator';
import { ToastViewport } from '@/components/ui/toast-viewport';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Blocera — Think Clearly. Organize Everything.',
  description:
    'A modern block-based note-taking and knowledge-management workspace for individuals and teams.',
  openGraph: {
    title: 'Blocera — Think Clearly. Organize Everything.',
    description:
      'A modern block-based note-taking and knowledge-management workspace for individuals and teams.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Blocera — Think Clearly. Organize Everything.',
    description:
      'A modern block-based note-taking and knowledge-management workspace for individuals and teams.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-background text-on-surface antialiased selection:bg-primary-container selection:text-on-primary-container">
        <ThemeProvider>
          <WorkspaceHydrator />
          {children}
          <ToastViewport />
        </ThemeProvider>
      </body>
    </html>
  );
}
