import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const instrumentSans = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument-sans" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });

export const metadata: Metadata = {
  title: { default: "TPACK", template: "%s | TPACK" },
  description:
    "Aplicação do questionário TPACK.xs e análise automática das competências docentes em um único ambiente.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // O atributo faz o Next.js desligar a rolagem suave ao trocar de página, e não só em âncoras.
    <html
      lang="pt-BR"
      data-scroll-behavior="smooth"
      className={`${instrumentSans.variable} ${bricolage.variable}`}
    >
      <body className="min-h-dvh">
        <a
          href="#conteudo"
          className="bg-primary text-on-primary sr-only z-50 rounded-full px-5 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
