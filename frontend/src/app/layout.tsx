import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScopeForge AI — Evidence-Locked Project Brief Review",
  description:
    "Turn unclear client requests into confirmed, evidence-backed, editable project briefs without assumptions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
