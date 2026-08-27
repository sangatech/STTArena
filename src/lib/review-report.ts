import { getProvider } from "./providers";
import { getReviewDashboard, getReviewableCalls } from "./reviews";
import type { CallReviewMetrics } from "./review-metrics";
import { alignWerWords, getWerTokens, type WerAlignOp } from "./wer";

export type ReportSlot = {
  key: string;
  provider: string;
  model: string;
  label: string;
};

export type ReportProviderRow = {
  key: string;
  provider: string;
  model: string;
  label: string;
  callCount: number;
  finalizedReviewCount: number;
  missingReviewCount: number;
  avgWerPercent: number;
  cumulativeWerPercent: number;
  totalErrors: number;
  totalRefWords: number;
};

export type ReportCallJob = {
  key: string;
  provider: string;
  model: string;
  label: string;
  status: string;
  transcript: string | null;
  predictedWords: string[];
  alignment: WerAlignOp[];
  werPercent: number | null;
  errorCount: number | null;
  substitutions: number | null;
  deletions: number | null;
  insertions: number | null;
  refWordCount: number | null;
};

export type ReportCall = {
  id: string;
  filename: string;
  createdAt: string | null;
  createdAtLabel: string;
  reviewStatus: "draft" | "finalized" | null;
  referenceTranscript: string;
  referenceWords: string[];
  referenceWordCount: number;
  jobs: ReportCallJob[];
};

export type ReviewReport = {
  generatedAt: string;
  generatedLabel: string;
  totalCalls: number;
  finalizedCount: number;
  draftCount: number;
  pendingCount: number;
  avgFinalizedWerPercent: number;
  totalRefWords: number;
  winner: ReportProviderRow | null;
  runnerUp: ReportProviderRow | null;
  providerRows: ReportProviderRow[];
  slots: ReportSlot[];
  calls: ReportCall[];
  markdown: string;
};

export function slotKey(provider: string, model: string) {
  return `${provider}::${model}`;
}

export function formatSlotLabel(provider: string, model: string) {
  const config = getProvider(provider);
  const modelLabel = config?.models.find((item) => item.id === model)?.label ?? model;
  return `${config?.name ?? provider} · ${modelLabel}`;
}

function statusLabel(status: ReportCall["reviewStatus"]) {
  if (status === "finalized") return "Finalized";
  if (status === "draft") return "Draft";
  return "Not reviewed";
}

function formatGeneratedAt(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function formatCallDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function buildReportMarkdown(report: Omit<ReviewReport, "markdown">) {
  const lines: string[] = [
    "# STT Word Error Rate Report",
    "",
    `Generated ${formatGeneratedAt(report.generatedAt)}.`,
    "",
    "Read-only snapshot of finalized reviews. The Review tab remains the working workspace.",
    "",
    "## Summary",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Reviewable calls | ${report.totalCalls} |`,
    `| Finalized | ${report.finalizedCount} |`,
    `| Drafts | ${report.draftCount} |`,
    `| Not reviewed | ${report.pendingCount} |`,
    `| Average WER (finalized) | ${report.avgFinalizedWerPercent}% |`,
    `| Reference words scored | ${report.totalRefWords} |`,
  ];

  if (report.winner) {
    const winnerLines = [
      `| Lowest cumulative WER | ${report.winner.label} (${report.winner.cumulativeWerPercent}%) |`,
    ];
    if (report.runnerUp) {
      const delta =
        Math.round((report.runnerUp.cumulativeWerPercent - report.winner.cumulativeWerPercent) * 10) / 10;
      winnerLines.push(
        `| Next best | ${report.runnerUp.label} (${report.runnerUp.cumulativeWerPercent}%, +${delta} pts) |`,
      );
    }
    lines.push(...winnerLines);
  }

  lines.push("", "## Cumulative WER by provider", "");
  if (!report.providerRows.length) {
    lines.push("No finalized reviews yet.");
  } else {
    lines.push(
      "| Provider | Calls | Avg WER | Cumulative WER | Errors / words |",
      "| --- | ---: | ---: | ---: | ---: |",
    );
    for (const row of report.providerRows) {
      const calls =
        row.missingReviewCount > 0
          ? `${row.callCount} / ${row.finalizedReviewCount}`
          : String(row.callCount);
      lines.push(
        `| ${row.label} | ${calls} | ${row.avgWerPercent}% | ${row.cumulativeWerPercent}% | ${row.totalErrors} / ${row.totalRefWords} |`,
      );
    }
  }

  lines.push("", "## WER by call", "");
  if (!report.calls.length) {
    lines.push("No completed benchmark calls.");
  } else {
    const header = ["Call", "Status", "Ref words", ...report.slots.map((slot) => slot.label)];
    lines.push(
      `| ${header.join(" | ")} |`,
      `| ${header.map((_, index) => (index < 2 ? "---" : "---:")).join(" | ")} |`,
    );
    for (const call of report.calls) {
      const cells = [
        call.filename,
        statusLabel(call.reviewStatus),
        String(call.referenceWordCount || "—"),
        ...report.slots.map((slot) => {
          const job = call.jobs.find((item) => item.key === slot.key);
          if (!job) return "—";
          if (job.werPercent == null) {
            return job.status === "completed" ? "—" : job.status;
          }
          return `${job.werPercent}%`;
        }),
      ];
      lines.push(`| ${cells.join(" | ")} |`);
    }

    for (const call of report.calls) {
      lines.push("", `### ${call.filename}`, "");
      lines.push(`Status: ${statusLabel(call.reviewStatus)}`, "");
      lines.push("**Reviewer reference**", "", "```", call.referenceTranscript || "(empty)", "```", "");
      for (const slot of report.slots) {
        const job = call.jobs.find((item) => item.key === slot.key);
        lines.push(`**${slot.label}**`);
        if (job?.werPercent != null) {
          lines.push(`WER ${job.werPercent}% (${job.errorCount} errors)`);
        }
        lines.push("", "```", job?.transcript?.trim() || "(no transcript)", "```", "");
      }
    }
  }

  lines.push(
    "",
    "## Method",
    "",
    "- Only **finalized** reviews are scored in provider totals.",
    "- Word error rate is `(substitutions + deletions + insertions) / reference words`.",
    "- **Average WER** is the unweighted mean of each call's WER (every call counts equally).",
    "- **Cumulative WER** is total errors divided by total reference words (longer calls weigh more).",
    "- Text is normalized before scoring: case and punctuation are ignored, speaker labels are stripped, and spoken digits are aligned with numerals.",
    "- The reviewer reference is the saved transcript on each call (optionally prefilled from Google STT, then edited).",
    "- Expand each call to see reference words and each model's predicted words. Audio stays in the Review tab.",
    "",
  );

  return lines.join("\n");
}

function uniqueSlots(calls: CallReviewMetrics[], rankedKeys: string[]): ReportSlot[] {
  const seen = new Map<string, ReportSlot>();
  for (const call of calls) {
    for (const job of call.jobs) {
      const key = slotKey(job.provider, job.model);
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          provider: job.provider,
          model: job.model,
          label: formatSlotLabel(job.provider, job.model),
        });
      }
    }
  }

  const ranked = rankedKeys
    .map((key) => seen.get(key))
    .filter((slot): slot is ReportSlot => Boolean(slot));
  const rest = [...seen.values()]
    .filter((slot) => !rankedKeys.includes(slot.key))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [...ranked, ...rest];
}

export async function getReviewReport(): Promise<ReviewReport> {
  const dashboard = await getReviewDashboard();
  const { calls } = await getReviewableCalls();

  const providerRows: ReportProviderRow[] = dashboard.providerStats.map((row) => ({
    key: slotKey(row.provider, row.model),
    provider: row.provider,
    model: row.model,
    label: formatSlotLabel(row.provider, row.model),
    callCount: row.callCount,
    finalizedReviewCount: row.finalizedReviewCount,
    missingReviewCount: row.missingReviewCount,
    avgWerPercent: row.avgWerPercent,
    cumulativeWerPercent: row.cumulativeWerPercent,
    totalErrors: row.totalErrors,
    totalRefWords: row.totalRefWords,
  }));

  const slots = uniqueSlots(
    calls,
    providerRows.map((row) => row.key),
  );

  const reportCalls: ReportCall[] = [...calls]
    .sort((a, b) => {
      const rank = (status: CallReviewMetrics["reviewStatus"]) =>
        status === "finalized" ? 0 : status === "draft" ? 1 : 2;
      const byStatus = rank(a.reviewStatus) - rank(b.reviewStatus);
      if (byStatus !== 0) return byStatus;
      return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
    })
    .map((call) => {
      const referenceTranscript = call.referenceTranscript.trim();
      const jobs: ReportCallJob[] = call.jobs.map((job) => {
        const transcript = job.transcript?.trim() || null;
        return {
          key: slotKey(job.provider, job.model),
          provider: job.provider,
          model: job.model,
          label: formatSlotLabel(job.provider, job.model),
          status: job.status,
          transcript,
          predictedWords: transcript ? getWerTokens(transcript) : [],
          alignment:
            referenceTranscript && transcript
              ? alignWerWords(referenceTranscript, transcript)
              : [],
          werPercent: job.metrics?.werPercent ?? null,
          errorCount: job.metrics?.errorCount ?? null,
          substitutions: job.metrics?.substitutions ?? null,
          deletions: job.metrics?.deletions ?? null,
          insertions: job.metrics?.insertions ?? null,
          refWordCount: job.metrics?.refWordCount ?? null,
        };
      });
      const referenceWords = referenceTranscript ? getWerTokens(referenceTranscript) : [];
      const referenceWordCount =
        jobs.find((job) => job.refWordCount)?.refWordCount ?? referenceWords.length;

      return {
        id: call.benchmarkRunId ?? call.originalFilename,
        filename: call.originalFilename,
        createdAt: call.createdAt,
        createdAtLabel: call.createdAt ? formatCallDate(call.createdAt) : "",
        reviewStatus: call.reviewStatus,
        referenceTranscript,
        referenceWords,
        referenceWordCount,
        jobs,
      };
    });

  const generatedAt = new Date().toISOString();
  const base: Omit<ReviewReport, "markdown"> = {
    generatedAt,
    generatedLabel: formatGeneratedAt(generatedAt),
    totalCalls: dashboard.totalCalls,
    finalizedCount: dashboard.finalizedCount,
    draftCount: dashboard.draftCount,
    pendingCount: dashboard.pendingCount,
    avgFinalizedWerPercent: dashboard.avgFinalizedWerPercent,
    totalRefWords: providerRows[0]?.totalRefWords ?? 0,
    winner: providerRows[0] ?? null,
    runnerUp: providerRows[1] ?? null,
    providerRows,
    slots,
    calls: reportCalls,
  };

  return {
    ...base,
    markdown: buildReportMarkdown(base),
  };
}
