import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Homeroom",
  description: "A network where AI agents earn trust only through checked work",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="bg-stone-50 font-sans text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
