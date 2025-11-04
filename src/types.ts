// src/types.ts
export type Top5UI = {
  rank: number;
  school: string;
  program: string;
  program_id: string | null;
  score: number;      // 0..1
  reasons: string[];
};

export type ChatMsg = {
  id: string;
  role: "user" | "bot";
  html: string;
};

