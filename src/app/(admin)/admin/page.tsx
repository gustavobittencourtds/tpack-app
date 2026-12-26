import { Inbox } from "lucide-react";
import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { countFailedPlatformEmails } from "@/modules/email/service";
import { AdminSchoolForm } from "@/modules/schools/admin-school-form";
import { RetryEmailsButton, SchoolActions } from "@/modules/schools/review-actions";
import { listSchoolsForReview, type ReviewItem } from "@/modules/schools/service";

export const metadata: Metadata = { title: "Administração", robots: { index: false } };

const STATUS_LABELS: Record<string, string> = {
  APPROVED: "Aprovada",
  REJECTED: "Recusada",
  SUSPENDED: "Suspensa",
};

interface AdminPageProps {
  searchParams: Promise<{ q?: string | string[] }>;
}

function reviewedDecisions({ status, isAdminSchool, isEmailConfirmed }: ReviewItem) {
  if (status === "SUSPENDED") return ["reactivate" as const];
  if (status === "APPROVED") return isAdminSchool ? [] : ["suspend" as const];
  return isEmailConfirmed ? ["approve" as const] : [];
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const admin = await requirePlatformAdmin();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";

  const [{ pending, reviewed }, failedEmails] = await Promise.all([
    listSchoolsForReview(search),
    countFailedPlatformEmails(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-[44px] leading-[1.05]">Administração</h1>
        <p className="text-muted max-w-3xl leading-relaxed">
          Aqui você libera o acesso das escolas que se cadastram no sistema. Cada escola só vê os
          próprios professores e resultados.
        </p>
      </div>

      {!admin.school && (
        <section className="border-line bg-surface flex flex-wrap gap-x-10 gap-y-5 rounded-[18px] border p-4 sm:p-6">
          <div className="min-w-0 flex-[1_1_280px]">
            <h2 className="text-2xl">Aplicar o questionário</h2>
            <p className="text-muted mt-2 leading-relaxed">
              Para cadastrar professores e enviar rodadas com esta conta, crie a sua escola. Ela já
              começa aprovada, e você continua administrando a plataforma.
            </p>
          </div>
          <div className="min-w-0 flex-[1_1_320px]">
            <AdminSchoolForm />
          </div>
        </section>
      )}

      {failedEmails > 0 && (
        <Alert variant="warning" className="flex flex-col items-start gap-3">
          <p>
            {failedEmails === 1
              ? "1 e-mail não foi enviado."
              : `${failedEmails} e-mails não foram enviados.`}
          </p>
          <RetryEmailsButton />
        </Alert>
      )}

      <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        <h2 className="text-2xl">Escolas aguardando aprovação</h2>
        <p className="text-muted mt-2 max-w-3xl leading-relaxed">
          Quando uma escola pede acesso pela página de cadastro, ela aparece aqui. Você recebe um
          e-mail assim que o gestor confirma o endereço dele, e só então pode aprovar.
        </p>
        {pending.length === 0 ? (
          <div className="bg-page text-muted mt-5 flex items-center gap-3 rounded-xl p-4">
            <Inbox aria-hidden="true" className="size-5 shrink-0" />
            <p>Nenhuma escola aguardando. As próximas solicitações vão aparecer aqui.</p>
          </div>
        ) : (
          <ul className="mt-3">
            {pending.map((school) => (
              <li
                key={school.id}
                className="border-line flex flex-wrap items-center justify-between gap-4 border-t py-4 first:border-t-0"
              >
                <div className="min-w-0 flex-[1_1_280px]">
                  <p className="font-semibold">{school.name}</p>
                  <p className="text-muted mt-1 wrap-break-word">
                    {school.managers.map(({ name, email }) => `${name} · ${email}`).join(", ")}
                  </p>
                  <p className="text-muted mt-1 text-sm">
                    Solicitado em {formatDateTime(school.createdAt)}
                  </p>
                  {!school.isEmailConfirmed && (
                    <p className="mt-1 text-sm font-medium">
                      Aguardando o gestor confirmar o e-mail.
                    </p>
                  )}
                </div>
                <SchoolActions
                  schoolId={school.id}
                  schoolName={school.name}
                  decisions={school.isEmailConfirmed ? ["approve", "reject"] : ["reject"]}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {(reviewed.length > 0 || search) && (
        <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl">Escolas analisadas</h2>
            <form action="/admin" role="search" className="flex min-w-0 flex-[0_1_380px] gap-2">
              <div className="min-w-0 flex-1">
                <Label htmlFor="q" className="sr-only">
                  Buscar por escola, gestor ou e-mail
                </Label>
                <Input
                  id="q"
                  name="q"
                  type="search"
                  placeholder="Escola, gestor ou e-mail"
                  defaultValue={search}
                />
              </div>
              <button
                type="submit"
                className={buttonVariants({ variant: "outline", className: "min-h-12" })}
              >
                Buscar
              </button>
            </form>
          </div>
          <p className="text-muted mt-2 max-w-3xl leading-relaxed">
            As 20 decisões mais recentes. Use a busca para achar outra escola. Suspender bloqueia o
            gestor e os links do questionário, sem apagar nada, e pode ser desfeito.
          </p>
          {reviewed.length === 0 ? (
            <p className="text-muted mt-5">Nenhuma escola encontrada nessa busca.</p>
          ) : (
            <ul className="mt-3">
              {reviewed.map((school) => (
                <li
                  key={school.id}
                  className="border-line flex flex-wrap items-center justify-between gap-4 border-t py-4 first:border-t-0"
                >
                  <div className="min-w-0 flex-[1_1_280px]">
                    <p className="font-semibold">{school.name}</p>
                    <p className="text-muted mt-1 wrap-break-word">
                      {school.managers.map(({ email }) => email).join(", ") ||
                        "Sem ninguém na gestão"}
                    </p>
                    <p className="text-muted mt-1 text-sm">
                      {school.id === admin.school?.id
                        ? "Sua escola, criada"
                        : STATUS_LABELS[school.status]}
                      {school.reviewedAt && ` em ${formatDateTime(school.reviewedAt)}`}
                    </p>
                  </div>
                  <SchoolActions
                    key={school.status}
                    schoolId={school.id}
                    schoolName={school.name}
                    decisions={reviewedDecisions(school)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
