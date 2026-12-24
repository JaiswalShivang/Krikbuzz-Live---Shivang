export interface SquadPlayer {
  readonly name: string;
  readonly role: "Batter" | "Wicketkeeper" | "All-Rounder" | "Bowler";
  readonly number: string;
  readonly initials: string;
}

export interface TeamVisualMeta {
  readonly code: string;
  readonly fullName: string;
  readonly barColor: string;
  readonly textClass: string;
  readonly medallionClass: string;
  readonly numberClass: string;
  readonly ringClass: string;
  readonly kit: {
    readonly jersey: string;
    readonly trim: string;
    readonly collar: string;
    readonly pants: string;
    readonly helmet: string;
    readonly flag: string;
  };
  readonly squad: readonly SquadPlayer[];
}

export const TEAM_META: Record<string, TeamVisualMeta> = {
  IND: {
    code: "IND",
    fullName: "India",
    barColor: "#2563EB",
    textClass: "text-[#22D3EE]",
    medallionClass:
      "border-[#FF9933] bg-gradient-to-br from-[#1D7AFC] via-[#1D4ED8] to-[#0B2A63] text-[#F4F5F7]",
    numberClass: "border-[#22D3EE]/60 bg-[#07080B] text-[#22D3EE]",
    ringClass: "border-[#3B82F6]/70 bg-[#0B234A]",
    kit: {
      jersey: "#1D7AFC",
      trim: "#F97316",
      collar: "#FFFFFF",
      pants: "#15499F",
      helmet: "#0F3D8A",
      flag: "#2563EB",
    },
    squad: [
      { name: "R. Sharma", role: "Batter", number: "45", initials: "RS" },
      { name: "Y. Jaiswal", role: "Batter", number: "64", initials: "YJ" },
      { name: "V. Kohli", role: "Batter", number: "18", initials: "VK" },
      { name: "S. Yadav", role: "Batter", number: "63", initials: "SY" },
      { name: "R. Pant", role: "Wicketkeeper", number: "17", initials: "RP" },
      { name: "H. Pandya", role: "All-Rounder", number: "33", initials: "HP" },
      { name: "R. Jadeja", role: "All-Rounder", number: "8", initials: "RJ" },
      { name: "A. Patel", role: "All-Rounder", number: "20", initials: "AP" },
      { name: "K. Yadav", role: "Bowler", number: "23", initials: "KY" },
      { name: "J. Bumrah", role: "Bowler", number: "93", initials: "JB" },
      { name: "M. Siraj", role: "Bowler", number: "73", initials: "MS" },
    ],
  },
  AUS: {
    code: "AUS",
    fullName: "Australia",
    barColor: "#F5B700",
    textClass: "text-[#F5B700]",
    medallionClass:
      "border-[#0A4D2B] bg-gradient-to-br from-[#F5B700] via-[#D99B00] to-[#9A6E00] text-[#07080B]",
    numberClass: "border-[#F5B700]/60 bg-[#07080B] text-[#F5B700]",
    ringClass: "border-[#F5B700]/70 bg-[#0B2A1A]",
    kit: {
      jersey: "#FACC15",
      trim: "#0A4D2B",
      collar: "#0A4D2B",
      pants: "#14532D",
      helmet: "#0A4D2B",
      flag: "#FACC15",
    },
    squad: [
      { name: "T. Head", role: "Batter", number: "62", initials: "TH" },
      { name: "M. Marsh", role: "All-Rounder", number: "8", initials: "MM" },
      { name: "S. Smith", role: "Batter", number: "49", initials: "SS" },
      { name: "G. Maxwell", role: "All-Rounder", number: "32", initials: "GM" },
      { name: "J. Inglis", role: "Wicketkeeper", number: "48", initials: "JI" },
      { name: "M. Stoinis", role: "All-Rounder", number: "17", initials: "MS" },
      { name: "T. David", role: "Batter", number: "15", initials: "TD" },
      { name: "P. Cummins", role: "Bowler", number: "30", initials: "PC" },
      { name: "M. Starc", role: "Bowler", number: "56", initials: "MS" },
      { name: "A. Zampa", role: "Bowler", number: "88", initials: "AZ" },
      { name: "J. Hazlewood", role: "Bowler", number: "38", initials: "JH" },
    ],
  },
  ENG: {
    code: "ENG",
    fullName: "England",
    barColor: "#22D3EE",
    textClass: "text-[#22D3EE]",
    medallionClass:
      "border-[#D91636] bg-gradient-to-br from-[#0EA5E9] via-[#1E3A8A] to-[#0F172A] text-[#F4F5F7]",
    numberClass: "border-[#D91636]/60 bg-[#07080B] text-[#FCA5A5]",
    ringClass: "border-[#22D3EE]/70 bg-[#102542]",
    kit: {
      jersey: "#EF4444",
      trim: "#1D4ED8",
      collar: "#FFFFFF",
      pants: "#1E3A8A",
      helmet: "#172554",
      flag: "#38BDF8",
    },
    squad: [
      { name: "J. Buttler", role: "Wicketkeeper", number: "63", initials: "JB" },
      { name: "P. Salt", role: "Batter", number: "61", initials: "PS" },
      { name: "W. Jacks", role: "All-Rounder", number: "85", initials: "WJ" },
      { name: "H. Brook", role: "Batter", number: "88", initials: "HB" },
      { name: "L. Livingstone", role: "All-Rounder", number: "23", initials: "LL" },
      { name: "S. Curran", role: "All-Rounder", number: "58", initials: "SC" },
      { name: "M. Ali", role: "All-Rounder", number: "18", initials: "MA" },
      { name: "C. Jordan", role: "Bowler", number: "34", initials: "CJ" },
      { name: "J. Archer", role: "Bowler", number: "22", initials: "JA" },
      { name: "A. Rashid", role: "Bowler", number: "95", initials: "AR" },
      { name: "M. Wood", role: "Bowler", number: "33", initials: "MW" },
    ],
  },
  SA: {
    code: "SA",
    fullName: "South Africa",
    barColor: "#F5B700",
    textClass: "text-[#F5B700]",
    medallionClass:
      "border-[#F5B700] bg-gradient-to-br from-[#16A34A] via-[#0F6E32] to-[#08351A] text-[#F4F5F7]",
    numberClass: "border-[#F5B700]/60 bg-[#07080B] text-[#F5B700]",
    ringClass: "border-[#F5B700]/65 bg-[#0A2E1A]",
    kit: {
      jersey: "#16A34A",
      trim: "#FACC15",
      collar: "#FACC15",
      pants: "#14532D",
      helmet: "#064E3B",
      flag: "#22C55E",
    },
    squad: [
      { name: "Q. de Kock", role: "Wicketkeeper", number: "12", initials: "QD" },
      { name: "R. Hendricks", role: "Batter", number: "17", initials: "RH" },
      { name: "A. Markram", role: "All-Rounder", number: "4", initials: "AM" },
      { name: "H. Klaasen", role: "Batter", number: "45", initials: "HK" },
      { name: "D. Miller", role: "Batter", number: "10", initials: "DM" },
      { name: "T. Stubbs", role: "Batter", number: "30", initials: "TS" },
      { name: "M. Jansen", role: "All-Rounder", number: "70", initials: "MJ" },
      { name: "K. Maharaj", role: "Bowler", number: "16", initials: "KM" },
      { name: "K. Rabada", role: "Bowler", number: "25", initials: "KR" },
      { name: "A. Nortje", role: "Bowler", number: "20", initials: "AN" },
      { name: "T. Shamsi", role: "Bowler", number: "26", initials: "TS" },
    ],
  },
  NZ: {
    code: "NZ",
    fullName: "New Zealand",
    barColor: "#94A3B8",
    textClass: "text-[#E2E8F0]",
    medallionClass:
      "border-[#94A3B8] bg-gradient-to-br from-[#334155] via-[#1E293B] to-[#07080B] text-[#F4F5F7]",
    numberClass: "border-white/30 bg-[#07080B] text-[#F4F5F7]",
    ringClass: "border-white/40 bg-[#111827]",
    kit: {
      jersey: "#1E293B",
      trim: "#E2E8F0",
      collar: "#FFFFFF",
      pants: "#0F172A",
      helmet: "#0F172A",
      flag: "#94A3B8",
    },
    squad: [
      { name: "F. Allen", role: "Batter", number: "16", initials: "FA" },
      { name: "D. Conway", role: "Wicketkeeper", number: "88", initials: "DC" },
      { name: "K. Williamson", role: "Batter", number: "22", initials: "KW" },
      { name: "D. Mitchell", role: "All-Rounder", number: "75", initials: "DM" },
      { name: "G. Phillips", role: "All-Rounder", number: "23", initials: "GP" },
      { name: "J. Neesham", role: "All-Rounder", number: "50", initials: "JN" },
      { name: "M. Santner", role: "All-Rounder", number: "74", initials: "MS" },
      { name: "T. Southee", role: "Bowler", number: "38", initials: "TS" },
      { name: "T. Boult", role: "Bowler", number: "18", initials: "TB" },
      { name: "M. Henry", role: "Bowler", number: "21", initials: "MH" },
      { name: "L. Ferguson", role: "Bowler", number: "69", initials: "LF" },
    ],
  },
  PAK: {
    code: "PAK",
    fullName: "Pakistan",
    barColor: "#10B981",
    textClass: "text-[#6EE7B7]",
    medallionClass:
      "border-[#34D399] bg-gradient-to-br from-[#059669] via-[#047857] to-[#064E3B] text-[#F4F5F7]",
    numberClass: "border-[#34D399]/60 bg-[#07080B] text-[#6EE7B7]",
    ringClass: "border-[#10B981]/70 bg-[#063A2A]",
    kit: {
      jersey: "#059669",
      trim: "#34D399",
      collar: "#FFFFFF",
      pants: "#065F46",
      helmet: "#064E3B",
      flag: "#10B981",
    },
    squad: [
      { name: "B. Azam", role: "Batter", number: "56", initials: "BA" },
      { name: "M. Rizwan", role: "Wicketkeeper", number: "16", initials: "MR" },
      { name: "F. Zaman", role: "Batter", number: "39", initials: "FZ" },
      { name: "S. Ayub", role: "Batter", number: "63", initials: "SA" },
      { name: "I. Ahmed", role: "All-Rounder", number: "95", initials: "IA" },
      { name: "S. Khan", role: "All-Rounder", number: "7", initials: "SK" },
      { name: "I. Wasim", role: "All-Rounder", number: "9", initials: "IW" },
      { name: "S. Afridi", role: "Bowler", number: "10", initials: "SA" },
      { name: "N. Shah", role: "Bowler", number: "71", initials: "NS" },
      { name: "H. Rauf", role: "Bowler", number: "97", initials: "HR" },
      { name: "M. Amir", role: "Bowler", number: "5", initials: "MA" },
    ],
  },
};

export function getTeamMeta(code: string): TeamVisualMeta {
  const upper = code.toUpperCase();
  return (
    TEAM_META[upper] ?? {
      code: upper,
      fullName: upper,
      barColor: "#22D3EE",
      textClass: "text-[#22D3EE]",
      medallionClass:
        "border-white/30 bg-gradient-to-br from-[#334155] to-[#0F172A] text-[#F4F5F7]",
      numberClass: "border-white/25 bg-[#07080B] text-[#F4F5F7]",
      ringClass: "border-white/25 bg-[#171B24]",
      kit: {
        jersey: "#38BDF8",
        trim: "#F8FAFC",
        collar: "#FFFFFF",
        pants: "#1E293B",
        helmet: "#0F172A",
        flag: "#38BDF8",
      },
      squad: [],
    }
  );
}
