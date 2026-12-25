"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "./client";

const TOO_MANY_REQUESTS = 429;

function errorMessage({ status, code }: { status: number; code?: string }) {
  if (status === TOO_MANY_REQUESTS) {
    return "Muitas tentativas. Aguarde alguns minutos ou redefina a senha.";
  }
  // Só aparece com a senha certa, então não revela a outra pessoa que a conta existe.
  if (code === "EMAIL_NOT_VERIFIED") {
    return "Falta confirmar o seu e-mail. Abra o link que enviamos para ele e confira também o spam.";
  }
  return "E-mail ou senha incorretos.";
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Mensagens próprias, em vez das do navegador, que mudam de idioma e de aparência.
    if (!String(form.get("email")).trim() || !String(form.get("password"))) {
      setError("Informe o e-mail e a senha.");
      return;
    }

    startTransition(async () => {
      setError(null);
      const result = await authClient.signIn.email({
        email: String(form.get("email")),
        password: String(form.get("password")),
      });

      if (result.error) {
        setError(errorMessage(result.error));
        return;
      }

      router.replace("/painel");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {error && (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <Label htmlFor="password">Senha</Label>
          <Link href="/esqueci-a-senha" className="text-primary text-sm font-medium underline">
            Esqueci a senha
          </Link>
        </div>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      <Button type="submit" size="lg" disabled={isPending} className="mt-1">
        {isPending ? "Entrando..." : "Entrar"}
      </Button>
    </form>
  );
}
