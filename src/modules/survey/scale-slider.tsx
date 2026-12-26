"use client";

import { Minus, Plus, Pointer } from "lucide-react";
import { useRef, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatScale, ratioFromValue, stepValue, valueFromRatio } from "./scale";

const SCALE_POINTS = [1, 2, 3, 4, 5];

interface ScaleSliderProps {
  id: string;
  label: string;
  value: string | undefined;
  /** A pessoa tentou avançar sem responder. */
  isMissing?: boolean;
  onChange: (value: string) => void;
}

const DRAG_THRESHOLD_PX = 6;

/**
 * O controle nativo não serve sozinho: no Safari do iPhone, tocar na barra não move o marcador, e
 * um marcador invisível não pode ser arrastado. Ele continua na tela, transparente, para teclado
 * e leitores de tela, enquanto os gestos são tratados aqui.
 */
export function ScaleSlider({ id, label, value, isMissing, onChange }: ScaleSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ startX: number; isDragging: boolean } | null>(null);

  function setFromPointer(clientX: number) {
    const track = trackRef.current?.getBoundingClientRect();
    if (!track || track.width === 0) return;
    onChange(valueFromRatio((clientX - track.left) / track.width));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Alguns eventos não permitem captura. O gesto continua funcionando sem ela.
    }

    // No toque, só um toque completo ou um arraste na horizontal contam. Assim, rolar a página
    // passando o dedo pela barra não grava uma resposta sem querer.
    const isTouch = event.pointerType === "touch";
    gesture.current = { startX: event.clientX, isDragging: !isTouch };
    if (!isTouch) setFromPointer(event.clientX);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current) return;
    if (!current.isDragging) {
      if (Math.abs(event.clientX - current.startX) < DRAG_THRESHOLD_PX) return;
      current.isDragging = true;
    }
    setFromPointer(event.clientX);
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current && !gesture.current.isDragging) setFromPointer(event.clientX);
    gesture.current = null;
  }

  function handlePointerCancel() {
    // O navegador assumiu o gesto para rolar a página.
    gesture.current = null;
  }

  const percent = value === undefined ? 0 : ratioFromValue(value) * 100;

  return (
    <div className="flex flex-col gap-1">
      <div
        data-testid={`escala-${id}`}
        className="has-focus-visible:outline-primary relative h-11 cursor-pointer touch-pan-y px-3.5 select-none has-focus-visible:rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <div ref={trackRef} className="relative top-1/2 h-3 -translate-y-1/2">
          <div className="bg-track absolute inset-0 rounded-md" />
          {/* Pontos nos inteiros, para a barra vazia já mostrar onde fica cada número. */}
          {SCALE_POINTS.map((point) => (
            <span
              key={point}
              aria-hidden="true"
              className="bg-line-strong absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${ratioFromValue(String(point)) * 100}%` }}
            />
          ))}
          {value !== undefined && (
            <>
              <div
                className="bg-primary absolute inset-y-0 left-0 rounded-md"
                style={{ width: `${percent}%` }}
              />
              <div
                className="bg-primary absolute top-1/2 size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-md"
                style={{ left: `${percent}%` }}
              />
            </>
          )}
        </div>
        <input
          id={id}
          type="range"
          min="1"
          max="5"
          step="0.1"
          value={value ?? "3"}
          aria-label={label}
          aria-valuetext={value === undefined ? "Sem resposta" : formatScale(value)}
          onChange={(event) => onChange(Number(event.target.value).toFixed(1))}
          className="pointer-events-none absolute inset-0 size-full opacity-0"
        />
      </div>
      {/* Atalhos para os inteiros. Ficam fora do Tab, que já passa pela barra e pelos botões. */}
      <div className="relative mx-3.5 h-11">
        {SCALE_POINTS.map((point) => {
          const pointValue = point.toFixed(1);
          const isSelected = value === pointValue;
          return (
            <button
              key={point}
              type="button"
              tabIndex={-1}
              aria-label={`Marcar ${formatScale(pointValue)}`}
              aria-pressed={isSelected}
              onClick={() => onChange(pointValue)}
              className={cn(
                "absolute top-0.5 flex size-10 -translate-x-1/2 items-center justify-center rounded-full border font-semibold tabular-nums transition-colors",
                isSelected
                  ? "bg-primary border-primary text-on-primary"
                  : "border-line-strong bg-surface text-ink hover:bg-primary-soft",
              )}
              style={{ left: `${ratioFromValue(pointValue) * 100}%` }}
            >
              {point}
            </button>
          );
        })}
      </div>
      {/* O enunciado já diz isso a leitores de tela. Aqui, quem olha a barra vê o sentido dela. */}
      <div
        aria-hidden="true"
        className="text-muted flex justify-between gap-4 text-sm leading-tight"
      >
        <span>Discordo totalmente</span>
        <span className="text-right">Concordo totalmente</span>
      </div>
      {value === undefined ? (
        // Mesma altura dos botões de ajuste, para a tela não se mover quando a resposta chega.
        <div className="text-muted flex min-h-15 items-center justify-center gap-2 text-sm">
          <Pointer aria-hidden="true" className="size-4 shrink-0" />
          <div>
            {isMissing && <p className="text-danger font-semibold">Falta responder esta questão</p>}
            <p className="sm:hidden">Toque na barra ou em um número</p>
            <p className="hidden sm:block">Clique na barra ou em um número para responder</p>
            {!isMissing && <p>Depois, ajuste de 0,1 em 0,1 com − e +</p>}
          </div>
        </div>
      ) : (
        <div className="flex min-h-15 items-center justify-center gap-4">
          <Button
            variant="outline"
            aria-label="Diminuir 0,1"
            disabled={value === "1.0"}
            className="size-11 p-0"
            onClick={() => onChange(stepValue(value, -1))}
          >
            <Minus aria-hidden="true" />
          </Button>
          <output
            htmlFor={id}
            className="font-display w-20 text-center text-[32px] leading-none font-bold tabular-nums"
          >
            {formatScale(value)}
          </output>
          <Button
            variant="outline"
            aria-label="Aumentar 0,1"
            disabled={value === "5.0"}
            className="size-11 p-0"
            onClick={() => onChange(stepValue(value, 1))}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
