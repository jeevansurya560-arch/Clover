import './globals.css';

export const metadata = {
  title: 'Clover (RoomSync) — Architectural Household Ledger',
  description: 'Shared household ledger, minimal debt settlements, rotating chores, recurring bills, and roommate decisions.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased bg-editorial-canvas text-[var(--rs-ink)] min-h-screen selection:bg-[var(--rs-ultramarine)] selection:text-[var(--rs-paper)]">
        {children}
      </body>
    </html>
  );
}
