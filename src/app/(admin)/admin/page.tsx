import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { countFailedPlatformEmails } from "@/modules/email/service";
import { AdminSchoolForm } from "@/modules/schools/admin-school-form";
import { RetryEmailsButton, ReviewActions } from "@/modules/schools/review-actions";
import { listSchoolsForReview } from "@/modules/schools/service";

export const metadata: Metadata = { title: "Administração", robots: { index: false } };

const STATUS_LABELS: Record<string, string> = {
  APPROVED: "Aprovada",
  REJECTED: "Recusada",
};

export default async function AdminPage() {
  const admin = await requirePlatformAdmin();

  const [{ pending, reviewed }, failedEmails] = await Promise.all([
    listSchoolsForReview(),
    countFailedPlatformEmails(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[44px] leading-[1.05]">Administração</h1>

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
        <h2 className="text-2xl">Solicitações pendentes</h2>
        {pending.length === 0 ? (
          <p className="text-muted mt-2">Nenhuma solicitação pendente.</p>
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
                    {school.managerName} · {school.managerEmail}
                  </p>
                  <p className="text-muted mt-1 text-sm">
                    Solicitado em {formatDateTime(school.createdAt)}
                  </p>
                </div>
                <ReviewActions schoolId={school.id} schoolName={school.name} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {reviewed.length > 0 && (
        <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
          <h2 className="text-2xl">Analisadas recentemente</h2>
          <ul className="mt-3">
            {reviewed.map((school) => (
              <li
                key={school.id}
                className="border-line flex flex-wrap items-center justify-between gap-4 border-t py-4 first:border-t-0"
              >
                <div className="min-w-0 flex-[1_1_280px]">
                  <p className="font-semibold">{school.name}</p>
                  <p className="text-muted mt-1 wrap-break-word">{school.managerEmail}</p>
                  <p className="text-muted mt-1 text-sm">
                    {STATUS_LABELS[school.status]}
                    {school.reviewedAt && ` em ${formatDateTime(school.reviewedAt)}`}
                  </p>
                </div>
                {school.status === "REJECTED" && (
                  <ReviewActions schoolId={school.id} schoolName={school.name} canReject={false} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
