import type { BallRecord } from "@/types/krikbuzz";

export type BallTone = "wicket" | "boundary" | "legal" | "extra" | "dot";

export function getBallChipLabel(ball: BallRecord): string {
  if (ball.isWicket) {
    return "W";
  }
  if (ball.extraType === "WD") {
    return ball.runs > 0 ? `${ball.runs}WD` : "WD";
  }
  if (ball.extraType === "NB") {
    return ball.runs > 0 ? `${ball.runs}NB` : "NB";
  }
  return String(ball.runs);
}

export function getBallTone(ball: BallRecord): BallTone {
  if (ball.isWicket) {
    return "wicket";
  }
  if (ball.runs === 4 || ball.runs === 6) {
    return "boundary";
  }
  if (!ball.isLegal) {
    return "extra";
  }
  if (ball.runs === 0) {
    return "dot";
  }
  return "legal";
}

export function getBallChipClasses(tone: BallTone): string {
  switch (tone) {
    case "wicket":
      return "bg-rose-500/15 text-rose-400";
    case "boundary":
      return "bg-amber-500/15 text-amber-400";
    case "extra":
      return "bg-white/10 text-slate-200";
    default:
      return "bg-white/5 text-slate-300";
  }
}

export function getTeamBadgeClasses(team: string): string {
  switch (team.toUpperCase()) {
    case "IND":
      return "bg-[#1D4ED8]/20 text-[#60A5FA]";
    case "AUS":
      return "bg-amber-500/15 text-amber-300";
    default:
      return "bg-white/10 text-slate-200";
  }
}

export function stripOverPrefix(commentary: string): string {
  return commentary.replace(/^\s*\d+\.\d+\s*[:\-–—]\s*/, "").trim();
}

export function isRefusalAnswer(answer: string): boolean {
  const normalized = answer.toLowerCase();
  return (
    normalized.includes("only answer questions using this match's data") ||
    normalized.includes("information is not available") ||
    normalized.includes("not available in this match")
  );
}
