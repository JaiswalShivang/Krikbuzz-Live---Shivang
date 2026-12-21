"use client";

import { useEffect, useRef, useState } from "react";

interface RollingNumberProps {
  readonly value: number;
  readonly className?: string;
}

function RollingDigit({ digit }: { readonly digit: string }) {
  const [strip, setStrip] = useState<{
    readonly prev: string;
    readonly curr: string;
    readonly rolling: boolean;
  }>({ prev: digit, curr: digit, rolling: false });
  const prevDigitRef = useRef(digit);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const previous = prevDigitRef.current;
    if (previous === digit) {
      return;
    }
    prevDigitRef.current = digit;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    const startId = requestAnimationFrame(() => {
      setStrip({ prev: previous, curr: digit, rolling: true });
      timerRef.current = setTimeout(() => {
        setStrip({ prev: digit, curr: digit, rolling: false });
      }, 230);
    });

    return () => {
      cancelAnimationFrame(startId);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [digit]);

  return (
    <span className="relative inline-flex h-[1em] overflow-hidden leading-none tabular-nums">
      <span
        className={`flex flex-col leading-none ${
          strip.rolling
            ? "transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] -translate-y-1/2"
            : "translate-y-0"
        }`}
      >
        <span className="flex h-[1em] items-center justify-center leading-none">
          {strip.rolling ? strip.prev : strip.curr}
        </span>
        <span
          className="flex h-[1em] items-center justify-center leading-none"
          aria-hidden="true"
        >
          {strip.curr}
        </span>
      </span>
    </span>
  );
}

export function RollingNumber({ value, className = "" }: RollingNumberProps) {
  const text = String(value);

  return (
    <span className={`inline-flex items-baseline align-bottom tabular-nums ${className}`}>
      {text.split("").map((digit, index) => (
        <RollingDigit key={text.length - index} digit={digit} />
      ))}
    </span>
  );
}
