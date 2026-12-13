import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Life & Games — Time & Rotation",
  description: "A private, persistent tracker for game time, plans, dailies, and deadlines.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
