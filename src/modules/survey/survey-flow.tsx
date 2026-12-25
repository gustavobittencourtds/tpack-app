"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type FocusEvent,
} from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { giveConsentAction, submitSurveyAction } from "./actions";
import { consentParagraphs } from "./consent";
import { formatScale, normalizeScaleInput } from "./scale";
import { ScaleSlider } from "./scale-slider";
import { MAX_COMMENT_LENGTH } from "./schemas";
import type { SurveySection } from "./service";
import { useAnswerSaver, type SaveStatus } from "./use-answer-saver";

interface SurveyFlowProps {
  token: string;
  schoolName: string;
  deadlineLabel: string;
  contactEmail: string | null;
  intro: string[];
  hasConsented: boolean;
  sections: SurveySection[];
  initialAnswers: Record<string, string>;
}

function normalizeInitialAnswers(sections: SurveySection[], answers: Record<string, string>) {
  const normalized: Record<string, string> = {};
  for (const question of sections.flatMap((section) => section.questions)) {
    const answer = answers[question.id];
    if (answer !== undefined) {
      normalized[question.id] = question.type === "SCALE" ? normalizeScaleInput(answer) : answer;
    }
  }
  return normalized;
}

function unanswered(section: SurveySection, answers: Record<string, string>) {
  return section.questions.filter(
    (question) => question.type === "SCALE" && answers[question.id] === undefined,
  );
}

function firstIncompleteStep(sections: SurveySection[], answers: Record<string, string>) {
  const index = sections.findIndex((section) => unanswered(section, answers).length > 0);
  return index === -1 ? sections.length : index;
}

function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === "error") {
    return (
      <button type="button" onClick={onRetry} className="font-semibold underline">
        Não foi possível salvar. Tentar de novo
      </button>
    );
  }
  return (
    <span role="status">
      {status === "saving" ? "Salvando..." : status === "saved" ? "Salvo automaticamente" : ""}
    </span>
  );
}

export function SurveyFlow({
  token,
  schoolName,
  deadlineLabel,
  contactEmail,
  intro,
  hasConsented,
  sections,
  initialAnswers,
}: SurveyFlowProps) {
  const router = useRouter();
  const [answers, setAnswers] = useState(() => normalizeInitialAnswers(sections, initialAnswers));
  const [hasConsent, setHasConsent] = useState(hasConsented);
  const [step, setStep] = useState(() => firstIncompleteStep(sections, initialAnswers));
  const [isDone, setIsDone] = useState(false);
  const [isReturningToReview, setIsReturningToReview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Depois de uma tentativa de avançar, as questões sem resposta ficam destacadas.
  const [showMissing, setShowMissing] = useState(false);
  const [showMissingAlert, setShowMissingAlert] = useState(false);
  const [isPending, startTransition] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);
  const footerRef = useRef<HTMLElement>(null);

  const handleUnavailable = useCallback(() => router.refresh(), [router]);
  const saver = useAnswerSaver(token, handleUnavailable);

  const reviewStep = sections.length;
  const isReview = step === reviewStep;
  const section = sections[step];
  const missing = section ? unanswered(section, answers) : [];

  // Ao trocar de tela, leitores de tela e o teclado precisam acompanhar o novo conteúdo. Roda antes
  // de a tela aparecer: se o foco mudasse depois, o que já estivesse sendo digitado se perderia.
  useLayoutEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    // Sem "instant", valeria a rolagem suave do CSS, que outra rolagem pode interromper no meio.
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus();
  }, [step, isDone, hasConsent]);

  // O rodapé fixo não pode cobrir o campo focado com o teclado. Nem todo navegador respeita
  // scroll-margin ao focar, então o ajuste é feito aqui.
  function keepFocusVisible(event: FocusEvent<HTMLElement>) {
    const { target } = event;
    // O rodapé está sempre visível. Rolar por causa dele tiraria a nova seção do topo.
    if (footerRef.current?.contains(target)) return;
    // Na barra, o que precisa aparecer é a questão inteira, com os números e o valor marcado.
    const area = (target instanceof HTMLInputElement && target.closest("section")) || target;
    // No próximo quadro, porque o Safari rola até o campo depois de disparar o evento de foco.
    requestAnimationFrame(() => {
      const footerTop = footerRef.current?.getBoundingClientRect().top;
      const { bottom } = area.getBoundingClientRect();
      if (footerTop !== undefined && bottom > footerTop - 8) {
        // Se a questão não couber na tela, a rolagem para antes de esconder o campo no topo.
        const top = Math.min(bottom - footerTop + 16, target.getBoundingClientRect().top - 8);
        window.scrollBy({ top, behavior: "instant" });
      }
    });
  }

  function handleAnswer(questionId: string, value: string) {
    setError(null);
    setShowMissingAlert(false);
    setAnswers((current) => ({ ...current, [questionId]: value }));
    saver.schedule(questionId, value);
  }

  function goTo(target: number) {
    setError(null);
    setShowMissing(false);
    setShowMissingAlert(false);
    startTransition(async () => {
      if (await saver.flush()) setStep(target);
      else setError("Não foi possível salvar as respostas. Verifique a conexão e tente de novo.");
    });
  }

  function handleNext() {
    if (missing.length > 0) {
      setShowMissing(true);
      setShowMissingAlert(true);
      const control = document.getElementById(String(missing[0]?.id));
      control?.focus({ preventScroll: true });
      // Com "instant", a posição já é a final quando o ajuste do rodapé confere a questão.
      control?.closest("section")?.scrollIntoView({ behavior: "instant", block: "center" });
      return;
    }
    if (isReturningToReview) setIsReturningToReview(false);
    goTo(isReturningToReview ? reviewStep : step + 1);
  }

  function handleConsent() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await giveConsentAction(token);
        if (result.ok) setHasConsent(true);
        else if (result.reason === "unavailable") router.refresh();
        else setError("Não foi possível continuar agora. Tente de novo em instantes.");
      } catch {
        setError("Não foi possível continuar agora. Verifique a conexão e tente de novo.");
      }
    });
  }

  function handleSubmit() {
    setError(null);
    startTransition(async () => {
      const failure = "Não foi possível enviar. Suas respostas estão salvas: tente de novo.";
      try {
        if (!(await saver.flush())) {
          setError(failure);
          return;
        }
        const result = await submitSurveyAction(token);
        if (result.ok) setIsDone(true);
        else if (result.reason === "incomplete") {
          setError("Ainda faltam respostas. Confira as seções marcadas abaixo.");
        } else if (result.reason === "rate_limited") setError(failure);
        // O link pode ter expirado ou a resposta já ter sido registrada em outra aba.
        else router.refresh();
      } catch {
        setError(failure);
      }
    });
  }

  const errorAlert = error && (
    <Alert variant="danger" role="alert">
      {error}
    </Alert>
  );

  if (isDone) {
    return (
      <main
        id="conteudo"
        className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-4 py-10"
      >
        <h1 ref={headingRef} tabIndex={-1} className="text-4xl outline-none">
          Resposta enviada
        </h1>
        <Alert variant="success" role="status">
          Sua resposta para {schoolName} foi registrada. Obrigado por participar!
        </Alert>
        <p className="text-muted">
          Enviamos uma cópia das respostas para o seu{" "}
          <span className="whitespace-nowrap">e-mail</span>.
        </p>
      </main>
    );
  }

  if (!hasConsent) {
    return (
      <main id="conteudo" className="min-h-dvh">
        <header className="bg-brand px-4 py-8 text-white">
          <div className="mx-auto max-w-2xl">
            <p className="text-brand-accent font-semibold">Convite de {schoolName}</p>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="mt-2 text-[clamp(2rem,6vw,2.75rem)] leading-[1.05] outline-none"
            >
              Questionário TPACK.xs
            </h1>
            <p className="text-brand-muted mt-3">Responda até {deadlineLabel}.</p>
          </div>
        </header>
        <div className="mx-auto flex max-w-176 flex-col gap-4 px-4 py-6">
          <section className="border-line bg-surface flex flex-col gap-3 rounded-2xl border p-5">
            {intro.map((paragraph) => (
              <p key={paragraph} className="leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
          <section className="border-line bg-surface flex flex-col gap-3 rounded-2xl border p-5">
            <h2 className="text-2xl">Como suas respostas são usadas</h2>
            {consentParagraphs(schoolName, contactEmail).map((paragraph) => (
              <p key={paragraph} className="leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
          {errorAlert}
          <Button size="lg" disabled={isPending} onClick={handleConsent}>
            {isPending ? "Abrindo..." : "Aceito e quero começar"}
          </Button>
          <p className="text-muted text-center text-sm">
            Se não quiser participar, basta fechar esta página.
          </p>
        </div>
      </main>
    );
  }

  const progressStep = Math.min(step + 1, sections.length);
  const progress = isReview ? 100 : Math.round((step / sections.length) * 100);

  return (
    <main id="conteudo" className="flex min-h-dvh flex-col" onFocus={keepFocusVisible}>
      <header className="bg-brand px-4 pt-5 pb-6 text-white">
        <div className="mx-auto max-w-2xl">
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm font-medium">
            <span>{isReview ? "Revisão" : `Seção ${progressStep} de ${sections.length}`}</span>
            <SaveIndicator status={saver.status} onRetry={() => void saver.flush()} />
          </div>
          <div
            role="progressbar"
            aria-label="Progresso do questionário"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="mt-3 h-2 rounded bg-white/25"
          >
            <div className="h-2 rounded bg-white" style={{ width: `${progress}%` }} />
          </div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-5 text-[clamp(1.75rem,5vw,2.25rem)] leading-[1.1] outline-none"
          >
            {isReview ? "Revise suas respostas" : section?.title}
          </h1>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-176 flex-1 flex-col gap-3 px-4 py-4">
        {errorAlert}

        {isReview ? (
          <>
            <p className="text-muted">
              Depois de enviar, as respostas não podem mais ser alteradas.
            </p>
            {sections.map((item, index) => (
              <section
                key={item.id}
                className="border-line bg-surface rounded-2xl border p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="min-w-0 text-xl">{item.title}</h2>
                  <Button
                    variant="outline"
                    className="shrink-0"
                    aria-label={`Alterar ${item.title}`}
                    onClick={() => {
                      setIsReturningToReview(true);
                      goTo(index);
                    }}
                  >
                    Alterar
                  </Button>
                </div>
                {unanswered(item, answers).length > 0 && (
                  <p className="text-danger mt-1 text-sm font-medium">Faltam respostas.</p>
                )}
                <dl className="mt-2">
                  {item.questions.map((question) => {
                    const answer = answers[question.id];
                    return (
                      <div
                        key={question.id}
                        className={cn(
                          "border-line flex gap-x-4 gap-y-1.5 border-t py-2.5",
                          question.type === "SCALE" ? "items-baseline justify-between" : "flex-col",
                        )}
                      >
                        <dt className="min-w-0 text-sm leading-snug">{question.text}</dt>
                        <dd
                          className={
                            question.type === "SCALE"
                              ? "shrink-0 font-bold tabular-nums"
                              : "text-sm wrap-break-word whitespace-pre-line"
                          }
                        >
                          {answer === undefined
                            ? "–"
                            : question.type === "SCALE"
                              ? formatScale(answer)
                              : answer}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </section>
            ))}
          </>
        ) : (
          section?.questions.map((question) => {
            const isMissing =
              showMissing && question.type === "SCALE" && answers[question.id] === undefined;
            return (
              <section
                key={question.id}
                className={cn(
                  "bg-surface scroll-mt-4 rounded-2xl border p-4 sm:p-5",
                  isMissing ? "border-danger ring-danger/20 ring-2" : "border-line",
                )}
              >
                {question.type === "SCALE" ? (
                  <>
                    <p
                      id={`${question.id}-texto`}
                      className="mb-3 text-[17px] leading-snug font-medium"
                    >
                      {question.text}
                    </p>
                    {question.note && <p className="text-muted mb-3 text-sm">{question.note}</p>}
                    <ScaleSlider
                      id={question.id}
                      label={question.text}
                      value={answers[question.id]}
                      isMissing={isMissing}
                      onChange={(value) => handleAnswer(question.id, value)}
                    />
                  </>
                ) : (
                  <>
                    <Label htmlFor={question.id} className="text-[17px] leading-snug font-medium">
                      {question.text} (opcional)
                    </Label>
                    <textarea
                      id={question.id}
                      rows={5}
                      maxLength={MAX_COMMENT_LENGTH}
                      value={answers[question.id] ?? ""}
                      onChange={(event) => handleAnswer(question.id, event.target.value)}
                      className="border-line-strong bg-surface mt-3 w-full rounded-xl border px-3.5 py-3 text-base"
                    />
                  </>
                )}
              </section>
            );
          })
        )}
      </div>

      <footer ref={footerRef} className="border-line bg-surface sticky bottom-0 border-t px-4 py-3">
        <div className="mx-auto max-w-2xl">
          {/* O aviso fica no rodapé para nada mudar de lugar no conteúdo quando ele some. */}
          {missing.length > 0 &&
            (showMissingAlert ? (
              <p role="alert" className="text-danger mb-2 text-center text-sm font-semibold">
                Falta responder {missing.length} {missing.length === 1 ? "questão" : "questões"}{" "}
                desta seção
              </p>
            ) : (
              <p className="text-muted mb-2 text-center text-sm">
                {missing.length === 1
                  ? "Falta 1 resposta nesta seção"
                  : `Faltam ${missing.length} respostas nesta seção`}
              </p>
            ))}
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="lg"
              disabled={isPending || step === 0}
              className="flex-1"
              onClick={() => goTo(step - 1)}
            >
              Voltar
            </Button>
            {isReview ? (
              <Button size="lg" disabled={isPending} className="flex-2" onClick={handleSubmit}>
                {isPending ? "Enviando..." : "Enviar respostas"}
              </Button>
            ) : (
              <Button size="lg" disabled={isPending} className="flex-2" onClick={handleNext}>
                {isReturningToReview
                  ? "Voltar à revisão"
                  : step === reviewStep - 1
                    ? "Revisar"
                    : "Avançar"}
              </Button>
            )}
          </div>
        </div>
      </footer>
    </main>
  );
}
