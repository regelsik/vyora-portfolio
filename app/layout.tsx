import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "VYORA — Your Work. Your World.", description: "Personal creative portfolio" };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="ru"><body>{children}</body></html>;
}