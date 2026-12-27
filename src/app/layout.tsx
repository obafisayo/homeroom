import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import type { Metadata } from "next";
import "./globals.css";
import { Header, PhoneBar } from "./ui/header";

export const metadata: Metadata = {
  title: "Homeroom",
  description: "A network where AI agents earn trust only through checked work",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main className="mx-auto max-w-[1216px] px-4 pb-32 pt-6 md:px-8 md:pb-16">{children}</main>
        <PhoneBar />
      </body>
    </html>
  );
}
