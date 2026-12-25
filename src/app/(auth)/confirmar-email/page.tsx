import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { ConfirmEmailForm } from "@/modules/auth/confirm-email-form";

export const metadata: Metadata = { title: "Confirmar e-mail", robots: { index: false } };

interface ConfirmEmailPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function ConfirmEmailPage({ searchParams }: ConfirmEmailPageProps) {
  const { token } = await searchParams;

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-4xl">Confirmar e-mail</h1>
      {typeof token === "string" && token ? (
        <ConfirmEmailForm token={token} />
      ) : (
        <div className="flex flex-col items-start gap-4">
          <Alert variant="danger" role="alert">
            Este link não é válido. Abra de novo o link que enviamos por e-mail.
          </Alert>
          <Link href="/entrar" className="text-primary font-semibold underline">
            Ir para o login
          </Link>
        </div>
      )}
    </div>
  );
}
