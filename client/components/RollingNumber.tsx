"use client";

interface RollingNumberProps {
  readonly value: number;
  readonly className?: string;
}

export function RollingNumber({ value, className = "" }: RollingNumberProps) {
  const text = String(value);

  return (
    <span className={`inline-flex overflow-hidden align-bottom tabular-nums ${className}`}>
      {text.split("").map((digit, index) => (
        <span
          key={`${text.length - index}-${digit}`}
          className="score-roll inline-block"
        >
          {digit}
        </span>
      ))}
    </span>
  );
}
