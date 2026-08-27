import { normalizeNumberTokens, prepareTextForWer } from "./wer-normalize";

export type WerBreakdown = {
  substitutions: number;
  deletions: number;
  insertions: number;
  refWordCount: number;
  errorCount: number;
  wer: number;
  werPercent: number;
};

export function tokenizeForWer(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s']/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function getWerTokens(text: string): string[] {
  return normalizeNumberTokens(tokenizeForWer(prepareTextForWer(text)));
}

export type WerAlignOp = {
  kind: "match" | "substitution" | "deletion" | "insertion";
  refWord: string | null;
  hypWord: string | null;
};

function buildWerOps(ref: string[], hyp: string[]): Array<"=" | "S" | "D" | "I"> {
  const rows = ref.length + 1;
  const cols = hyp.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  const ops: ("=" | "S" | "D" | "I")[][] = Array.from({ length: rows }, () =>
    Array(cols).fill("=" as const),
  );

  for (let i = 1; i < rows; i++) {
    dp[i]![0] = i;
    ops[i]![0] = "D";
  }
  for (let j = 1; j < cols; j++) {
    dp[0]![j] = j;
    ops[0]![j] = "I";
  }

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      if (ref[i - 1] === hyp[j - 1]) {
        dp[i]![j] = dp[i - 1]![j - 1]!;
        ops[i]![j] = "=";
      } else {
        const sub = dp[i - 1]![j - 1]! + 1;
        const del = dp[i - 1]![j]! + 1;
        const ins = dp[i]![j - 1]! + 1;
        const min = Math.min(sub, del, ins);
        dp[i]![j] = min;
        if (min === sub) ops[i]![j] = "S";
        else if (min === del) ops[i]![j] = "D";
        else ops[i]![j] = "I";
      }
    }
  }

  const path: Array<"=" | "S" | "D" | "I"> = [];
  let i = ref.length;
  let j = hyp.length;
  while (i > 0 || j > 0) {
    const op = ops[i]![j]!;
    path.push(op);
    if (op === "=" || op === "S") {
      i--;
      j--;
    } else if (op === "D") {
      i--;
    } else {
      j--;
    }
  }
  path.reverse();
  return path;
}

export function alignWerWords(reference: string, hypothesis: string): WerAlignOp[] {
  const ref = getWerTokens(reference);
  const hyp = getWerTokens(hypothesis);
  const path = buildWerOps(ref, hyp);
  const aligned: WerAlignOp[] = [];
  let i = 0;
  let j = 0;
  for (const op of path) {
    if (op === "=") {
      aligned.push({ kind: "match", refWord: ref[i]!, hypWord: hyp[j]! });
      i++;
      j++;
    } else if (op === "S") {
      aligned.push({ kind: "substitution", refWord: ref[i]!, hypWord: hyp[j]! });
      i++;
      j++;
    } else if (op === "D") {
      aligned.push({ kind: "deletion", refWord: ref[i]!, hypWord: null });
      i++;
    } else {
      aligned.push({ kind: "insertion", refWord: null, hypWord: hyp[j]! });
      j++;
    }
  }
  return aligned;
}

export function computeWordErrorRate(reference: string, hypothesis: string): WerBreakdown {
  const aligned = alignWerWords(reference, hypothesis);
  const refWordCount = aligned.filter((op) => op.refWord != null).length;
  const substitutions = aligned.filter((op) => op.kind === "substitution").length;
  const deletions = aligned.filter((op) => op.kind === "deletion").length;
  const insertions = aligned.filter((op) => op.kind === "insertion").length;
  const errorCount = substitutions + deletions + insertions;
  const wer = refWordCount === 0 ? (errorCount > 0 ? 1 : 0) : errorCount / refWordCount;

  return {
    substitutions,
    deletions,
    insertions,
    refWordCount,
    errorCount,
    wer,
    werPercent: Math.round(wer * 1000) / 10,
  };
}
