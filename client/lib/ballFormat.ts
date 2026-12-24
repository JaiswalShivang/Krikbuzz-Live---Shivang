import type { BallRecord } from "@/types/krikbuzz";

export type BallTone = "wicket" | "six" | "four" | "legal" | "extra" | "dot";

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
  if (ball.runs === 6) {
    return "six";
  }
  if (ball.runs === 4) {
    return "four";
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
      return "bg-[#D91636] text-white border border-[#F43F5E]/70 font-extrabold";
    case "six":
      return "bg-gradient-to-br from-[#F5B700] to-[#FB8500] text-[#07080B] border border-[#F5B700] font-extrabold shadow-[0_0_12px_rgba(245,183,0,0.28)]";
    case "four":
      return "bg-[#22D3EE]/14 text-[#22D3EE] border border-[#22D3EE]/50 font-extrabold";
    case "extra":
      return "bg-[#A78BFA]/16 text-[#C4B5FD] border border-[#A78BFA]/45 font-bold";
    case "dot":
      return "bg-[#0B0D12] text-[#9CA3AF] border border-white/[0.12] font-semibold";
    default:
      return "bg-[#1C202B] text-[#F4F5F7] border border-white/[0.12] font-bold";
  }
}

export function getTeamBadgeClasses(team: string): string {
  switch (team.toUpperCase()) {
    case "IND":
      return "bg-[#1D4ED8]/22 text-[#22D3EE]";
    case "AUS":
      return "bg-[#F5B700]/16 text-[#F5B700]";
    default:
      return "bg-white/10 text-[#F4F5F7]";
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
