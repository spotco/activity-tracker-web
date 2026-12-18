import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Activity Tracker — Time & Calendar",
  description: "A private, persistent tracker for game time, plans, dailies, and deadlines.",
  icons: {
    icon: "/spotco-icon.png",
    shortcut: "/spotco-icon.png",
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
