import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { ResetPasswordForm } from "@/modules/auth/reset-password-form";

export const metadata: Metadata = { title: "Redefinir senha", robots: { index: false } };

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string; error?: string }>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const { token, error } = await searchParams;

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-4xl">Redefinir senha</h1>
      {token && !error ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="flex flex-col items-start gap-4">
          <Alert variant="danger" role="alert">
            Este link não é válido ou já expirou.
          </Alert>
          <Link href="/esqueci-a-senha" className="text-primary font-semibold underline">
            Pedir um novo link
          </Link>
        </div>
      )}
    </div>
  );
}
