import { ChevronDown } from "lucide-react";
import { ReportExpandControls } from "@/components/report-expand-controls";
import type { ReportCall, ReportCallJob, ReportSlot } from "@/lib/review-report";
import type { WerAlignOp } from "@/lib/wer";

function statusLabel(status: ReportCall["reviewStatus"]) {
  if (status === "finalized") return "Finalized";
  if (status === "draft") return "Draft";
  return "Not reviewed";
}

function wordClass(kind: WerAlignOp["kind"]) {
  switch (kind) {
    case "match":
      return "border-zinc-200 bg-zinc-50 text-zinc-800";
    case "substitution":
      return "border-rose-200 bg-rose-50 text-rose-900";
    case "deletion":
      return "border-amber-200 bg-amber-50 text-amber-900 line-through decoration-amber-700/70";
    case "insertion":
      return "border-sky-200 bg-sky-50 text-sky-900";
    default:
      return "border-zinc-200 bg-zinc-50 text-zinc-800";
  }
}

function WordChip({
  word,
  kind,
  hint,
}: Readonly<{ word: string; kind?: WerAlignOp["kind"]; hint?: string }>) {
  return (
    <span
      title={hint}
      className={`inline-flex flex-col rounded-md border px-1.5 py-0.5 font-mono text-xs leading-tight ${
        kind ? wordClass(kind) : "border-zinc-200 bg-zinc-50 text-zinc-800"
      }`}
    >
      {word}
    </span>
  );
}

function AlignmentChips({ ops }: Readonly<{ ops: WerAlignOp[] }>) {
  return (
    <div className="flex flex-wrap gap-1">
      {ops.map((op, index) => {
        const key = `${op.kind}-${op.refWord ?? ""}-${op.hypWord ?? ""}-${index}`;
        if (op.kind === "deletion") {
          return (
            <WordChip
              key={key}
              word={op.refWord ?? ""}
              kind="deletion"
              hint={`Missing from model (reference: ${op.refWord})`}
            />
          );
        }
        if (op.kind === "insertion") {
          return (
            <WordChip
              key={key}
              word={op.hypWord ?? ""}
              kind="insertion"
              hint="Inserted by model (not in reference)"
            />
          );
        }
        if (op.kind === "substitution") {
          return (
            <span
              key={key}
              title={`Reference: ${op.refWord}`}
              className={`inline-flex flex-col rounded-md border px-1.5 py-0.5 font-mono text-xs leading-tight ${wordClass("substitution")}`}
            >
              <span className="text-[10px] leading-none text-rose-700/80 line-through">
                {op.refWord}
              </span>
              <span>{op.hypWord}</span>
            </span>
          );
        }
        return <WordChip key={key} word={op.hypWord ?? ""} kind="match" />;
      })}
    </div>
  );
}

function ReferenceBlock({ words, transcript }: Readonly<{ words: string[]; transcript: string }>) {
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold text-zinc-900">Reviewer reference</h4>
      {words.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {words.map((word, index) => (
            <WordChip key={`${word}-${index}`} word={word} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">No reference transcript yet.</p>
      )}
      {transcript ? (
        <p className="whitespace-pre-wrap rounded-lg bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600">
          {transcript}
        </p>
      ) : null}
    </div>
  );
}

function PredictedBlock({ job }: Readonly<{ job: ReportCallJob }>) {
  const ops: WerAlignOp[] =
    job.alignment.length > 0
      ? job.alignment
      : job.predictedWords.map((word) => ({
          kind: "match" as const,
          refWord: word,
          hypWord: word,
        }));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-zinc-900">{job.label}</h4>
        <p className="text-xs text-zinc-500">
          {job.werPercent != null
            ? `WER ${job.werPercent}% · ${job.errorCount ?? 0} errors · ${job.predictedWords.length} words`
            : job.status === "completed"
              ? `${job.predictedWords.length} words · not scored`
              : job.status}
        </p>
      </div>
      {ops.length > 0 ? (
        <AlignmentChips ops={ops} />
      ) : (
        <p className="text-sm text-zinc-500">No predicted transcript.</p>
      )}
      {job.transcript ? (
        <p className="whitespace-pre-wrap rounded-lg bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600">
          {job.transcript}
        </p>
      ) : null}
    </div>
  );
}

export function ReportCallList({
  calls,
  slots,
}: Readonly<{ calls: ReportCall[]; slots: ReportSlot[] }>) {
  if (calls.length === 0) {
    return <p className="mt-4 text-sm text-zinc-500">No completed benchmark calls yet.</p>;
  }

  return (
    <div className="mt-3 space-y-3" data-report-calls>
      <ReportExpandControls />

      <div className="flex flex-wrap gap-3 text-[11px] text-zinc-500">
        <span className="inline-flex items-center gap-1">
          <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono">word</span>
          <span>match</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-mono text-rose-900">
            sub
          </span>
          <span>substitution</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-amber-900 line-through">
            del
          </span>
          <span>missing in model</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-sky-900">
            ins
          </span>
          <span>extra in model</span>
        </span>
      </div>

      {calls.map((call) => (
        <details
          key={call.id}
          className="report-call group overflow-hidden rounded-xl border border-zinc-200 bg-white"
        >
          <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 marker:hidden [&::-webkit-details-marker]:hidden">
            <ChevronDown className="-rotate-90 mt-0.5 h-4 w-4 shrink-0 text-zinc-400 transition-transform group-open:rotate-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="truncate font-medium text-zinc-900" title={call.filename}>
                  {call.filename}
                </span>
                <span className="text-xs text-zinc-500">{statusLabel(call.reviewStatus)}</span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-500">
                {call.createdAtLabel}
                {call.referenceWordCount ? ` · ${call.referenceWordCount} reference words` : ""}
              </p>
            </div>
            <div className="hidden shrink-0 items-center gap-3 text-right text-xs sm:flex">
              {slots.map((slot) => {
                const job = call.jobs.find((item) => item.key === slot.key);
                return (
                  <span key={slot.key} className="min-w-[7rem]">
                    <span className="block text-zinc-400">{slot.label}</span>
                    <span className="font-medium tabular-nums text-zinc-800">
                      {job?.werPercent != null
                        ? `${job.werPercent}%`
                        : job && job.status !== "completed"
                          ? job.status
                          : "—"}
                    </span>
                  </span>
                );
              })}
            </div>
          </summary>
          <div className="space-y-5 border-t border-zinc-100 px-4 py-4">
            <ReferenceBlock words={call.referenceWords} transcript={call.referenceTranscript} />
            {slots.map((slot) => {
              const job = call.jobs.find((item) => item.key === slot.key);
              if (!job) {
                return (
                  <p key={slot.key} className="text-sm text-zinc-500">
                    {slot.label}: not run on this call.
                  </p>
                );
              }
              return <PredictedBlock key={slot.key} job={job} />;
            })}
          </div>
        </details>
      ))}
    </div>
  );
}
