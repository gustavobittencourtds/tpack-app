export type OutboxEmail =
  | {
      type: "NEW_SCHOOL_REQUEST";
      payload: { schoolName: string; managerName: string; managerEmail: string; reviewUrl: string };
    }
  | { type: "SCHOOL_APPROVED"; payload: { schoolName: string; loginUrl: string } }
  | { type: "SCHOOL_REJECTED"; payload: { schoolName: string } }
  | { type: "SCHOOL_SUSPENDED"; payload: { schoolName: string } }
  | { type: "SCHOOL_REACTIVATED"; payload: { schoolName: string; loginUrl: string } }
  | { type: "ACCOUNT_ALREADY_EXISTS"; payload: { loginUrl: string; resetUrl: string } };

export interface RoundEmailPayload {
  schoolName: string;
  /** ISO 8601. */
  closesAt: string;
  message: string | null;
  replyTo: string | null;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

interface EmailContent {
  subject: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footnote?: string;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function render({ subject, paragraphs, action, footnote }: EmailContent): RenderedEmail {
  const text = [
    ...paragraphs,
    ...(action ? [`${action.label}: ${action.url}`] : []),
    ...(footnote ? [footnote] : []),
  ].join("\n\n");

  const body = paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;line-height:1.5;white-space:pre-line">${escapeHtml(paragraph)}</p>`,
    )
    .join("");
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#14632f;color:#ffffff;font-weight:600;text-decoration:none">${escapeHtml(action.label)}</a></p>`
    : "";
  const note = footnote
    ? `<p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#3f5249">${escapeHtml(footnote)}</p>`
    : "";

  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f7f5;font-family:Arial,sans-serif;color:#10231a"><div style="max-width:560px;margin:0 auto;padding:24px 16px"><div style="padding:20px 24px;border-radius:16px 16px 0 0;background:#0e3b22;color:#ffffff;font-size:20px;font-weight:700">TPACK</div><div style="padding:24px;border-radius:0 0 16px 16px;background:#ffffff">${body}${button}${note}</div></div></body></html>`;

  return { subject, text, html };
}

export function renderOutboxEmail(email: OutboxEmail): RenderedEmail {
  switch (email.type) {
    case "NEW_SCHOOL_REQUEST":
      return render({
        subject: `Nova solicitação de acesso: ${email.payload.schoolName}`,
        paragraphs: [
          `${email.payload.managerName} (${email.payload.managerEmail}) solicitou acesso para ${email.payload.schoolName}.`,
        ],
        action: { label: "Analisar solicitação", url: email.payload.reviewUrl },
      });
    case "SCHOOL_APPROVED":
      return render({
        subject: "Seu acesso ao TPACK foi aprovado",
        paragraphs: [`O acesso de ${email.payload.schoolName} foi aprovado. Você já pode entrar.`],
        action: { label: "Entrar", url: email.payload.loginUrl },
      });
    case "SCHOOL_REJECTED":
      return render({
        subject: "Sua solicitação de acesso ao TPACK",
        paragraphs: [`A solicitação de acesso de ${email.payload.schoolName} não foi aprovada.`],
      });
    case "SCHOOL_SUSPENDED":
      return render({
        subject: "Seu acesso ao TPACK foi suspenso",
        paragraphs: [
          `O acesso de ${email.payload.schoolName} foi suspenso pela administração do TPACK.`,
          "Os professores, as rodadas e as respostas continuam guardados. Enquanto durar a suspensão, os links do questionário não recebem respostas.",
        ],
      });
    case "SCHOOL_REACTIVATED":
      return render({
        subject: "Seu acesso ao TPACK foi reativado",
        paragraphs: [
          `O acesso de ${email.payload.schoolName} foi reativado. Você já pode entrar.`,
          "Confira o prazo das rodadas abertas: ele continuou contando durante a suspensão.",
        ],
        action: { label: "Entrar", url: email.payload.loginUrl },
      });
    case "ACCOUNT_ALREADY_EXISTS":
      return render({
        subject: "Tentativa de cadastro com o seu e-mail",
        paragraphs: [
          "Alguém tentou criar uma conta no TPACK com este e-mail, mas ele já está cadastrado. Nenhuma alteração foi feita.",
          "Se foi você, entre com a sua senha ou redefina-a.",
        ],
        action: { label: "Entrar", url: email.payload.loginUrl },
        footnote: `Esqueceu a senha? Redefina em ${email.payload.resetUrl}. Se não foi você, ignore esta mensagem.`,
      });
  }
}

const deadlineFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "long",
  timeZone: "America/Sao_Paulo",
});

/** O link é gerado só na hora do envio, para nunca ficar gravado na fila. */
export function renderRoundEmail(
  type: "ROUND_INVITATION" | "ROUND_REMINDER",
  payload: RoundEmailPayload,
  link: string,
): RenderedEmail {
  const deadline = deadlineFormatter.format(new Date(payload.closesAt));
  const isReminder = type === "ROUND_REMINDER";

  return render({
    subject: isReminder
      ? `Lembrete: questionário TPACK de ${payload.schoolName}`
      : `Questionário TPACK de ${payload.schoolName}`,
    paragraphs: [
      isReminder
        ? `${payload.schoolName} ainda aguarda a sua resposta ao questionário TPACK.xs.`
        : `${payload.schoolName} convida você a responder ao questionário TPACK.xs, sobre o uso de tecnologia na prática docente.`,
      ...(payload.message ? [`Mensagem da escola:\n${payload.message}`] : []),
      `O preenchimento leva cerca de 8 minutos e pode ser retomado depois. Responda até ${deadline}.`,
    ],
    action: { label: "Responder ao questionário", url: link },
    footnote: "Este link é pessoal. Não o encaminhe a outras pessoas.",
  });
}

/** O link é gerado só na hora do envio, para nunca ficar gravado na fila. */
export function renderManagerInviteEmail(
  invite: { schoolName: string; inviterName: string | null; expiresAt: Date },
  link: string,
): RenderedEmail {
  const { schoolName, inviterName } = invite;
  return render({
    subject: `Convite para a gestão de ${schoolName} no TPACK`,
    paragraphs: [
      `${inviterName ?? schoolName} convidou você para a gestão de ${schoolName} no TPACK, o sistema que aplica o questionário TPACK.xs aos professores e mostra os resultados.`,
      "Com o acesso, você cadastra professores, envia rodadas e vê os relatórios, inclusive as respostas individuais.",
      `O convite vale até ${deadlineFormatter.format(invite.expiresAt)}.`,
    ],
    action: { label: "Aceitar convite", url: link },
    footnote:
      "Este link é pessoal. Não o encaminhe a outras pessoas. Se você não esperava este convite, ignore esta mensagem.",
  });
}

export interface ConfirmationSection {
  title: string;
  answers: { question: string; answer: string }[];
}

export function formatScaleValue(value: number | string) {
  return Number(value).toFixed(1).replace(".", ",");
}

/** As respostas são lidas do banco só na hora do envio, e nunca ficam copiadas na fila. */
export function renderSurveyConfirmationEmail(
  schoolName: string,
  sections: ConfirmationSection[],
): RenderedEmail {
  return render({
    subject: `Recebemos sua resposta: questionário TPACK de ${schoolName}`,
    paragraphs: [
      `Sua resposta ao questionário TPACK.xs de ${schoolName} foi registrada. Obrigado por participar!`,
      "Esta é a cópia do que você respondeu:",
      ...sections.map(
        ({ title, answers }) =>
          `${title}\n${answers.map(({ question, answer }) => `• ${question}: ${answer}`).join("\n")}`,
      ),
    ],
  });
}

export function renderEmailConfirmation(url: string): RenderedEmail {
  return render({
    subject: "Confirme o seu e-mail no TPACK",
    paragraphs: [
      "Este e-mail foi usado para pedir acesso ao TPACK. Confirme que ele é seu para o pedido seguir para análise. O link vale por 24 horas.",
    ],
    action: { label: "Confirmar e-mail", url },
    footnote:
      "Se não foi você, ignore esta mensagem. Sem a confirmação, ninguém entra com este e-mail.",
  });
}

export function renderPasswordResetEmail(url: string): RenderedEmail {
  return render({
    subject: "Redefinição de senha do TPACK",
    paragraphs: ["Recebemos um pedido para redefinir a sua senha. O link vale por 1 hora."],
    action: { label: "Redefinir senha", url },
    footnote: "Se não foi você, ignore esta mensagem. A sua senha continua a mesma.",
  });
}
