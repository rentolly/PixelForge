import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/common/theme-provider';
import { cn } from '@/lib/utils';
import './globals.css';

export const metadata: Metadata = {
  title: 'PixelForge',
  description: '文字驅動的像素風遊戲素材生成器',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant-TW"
      suppressHydrationWarning
      className={cn('h-full antialiased font-sans')}
    >
      <body className="min-h-full bg-background text-foreground">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
