"use client";

import { Minus, Plus } from "lucide-react";
import { useRef, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { formatScale, ratioFromValue, stepValue, valueFromRatio } from "./scale";

interface ScaleSliderProps {
  id: string;
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
}

const DRAG_THRESHOLD_PX = 6;

/**
 * O controle nativo não serve sozinho: no Safari do iPhone, tocar na barra não move o marcador, e
 * um marcador invisível não pode ser arrastado. Ele continua na tela, transparente, para teclado
 * e leitores de tela, enquanto os gestos são tratados aqui.
 */
export function ScaleSlider({ id, label, value, onChange }: ScaleSliderProps) {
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
    <div className="flex flex-col gap-3">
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
      <div
        aria-hidden="true"
        className="text-muted flex justify-between px-2.5 text-sm tabular-nums"
      >
        {[1, 2, 3, 4, 5].map((tick) => (
          <span key={tick}>{tick}</span>
        ))}
      </div>
      <div className="flex items-center justify-center gap-4">
        <Button
          variant="outline"
          aria-label="Diminuir 0,1"
          disabled={value === undefined || value === "1.0"}
          className="size-11 p-0"
          onClick={() => value !== undefined && onChange(stepValue(value, -1))}
        >
          <Minus aria-hidden="true" />
        </Button>
        <output
          htmlFor={id}
          className="font-display w-20 text-center text-[32px] leading-none font-bold tabular-nums"
        >
          {value === undefined ? "–" : formatScale(value)}
        </output>
        <Button
          variant="outline"
          aria-label="Aumentar 0,1"
          disabled={value === undefined || value === "5.0"}
          className="size-11 p-0"
          onClick={() => value !== undefined && onChange(stepValue(value, 1))}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
