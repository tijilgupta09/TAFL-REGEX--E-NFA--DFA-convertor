import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Regex → ε-NFA → NFA → DFA → Min-DFA → Regex Converter',
  description:
    "Interactive Theory of Computation visualizer: full automata pipeline from regular expressions through Thompson's Construction (ε-NFA), ε-removal (NFA), Subset Construction (DFA), Hopcroft's Minimization (Min-DFA), and Arden's Theorem (back to Regex), with live graph visualization, step-by-step animation, and string simulation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-slate-950 text-slate-100 antialiased font-sans" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
