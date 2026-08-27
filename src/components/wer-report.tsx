import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ReportActions } from "@/components/report-actions";
import { ReportCallList } from "@/components/report-call-list";
import type { ReviewReport } from "@/lib/review-report";

function markdownFilename(generatedAt: string) {
  return `stt-wer-report-${generatedAt.slice(0, 10)}.md`;
}

export function WerReport({ report }: Readonly<{ report: ReviewReport }>) {
  const delta =
    report.winner && report.runnerUp
      ? Math.round((report.runnerUp.cumulativeWerPercent - report.winner.cumulativeWerPercent) * 10) /
        10
      : null;

  return (
    <div className="wer-report min-h-screen px-4 py-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <div className="no-print flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to app
          </Link>
          <ReportActions markdown={report.markdown} filename={markdownFilename(report.generatedAt)} />
        </div>

        <article className="report-paper rounded-2xl bg-white p-8 text-zinc-900 shadow-2xl shadow-black/40 sm:p-10">
          <header className="border-b border-zinc-200 pb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">
              STT Arena
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Word Error Rate Report</h1>
            <p className="mt-2 text-sm text-zinc-500">
              Generated {report.generatedLabel}. Scored from {report.finalizedCount} finalized{" "}
              {report.finalizedCount === 1 ? "review" : "reviews"}
              {report.totalRefWords > 0 ? ` · ${report.totalRefWords} reference words` : ""}.
            </p>
          </header>

          {report.winner && (
            <section className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                Lowest cumulative WER
              </p>
              <p className="mt-1 text-xl font-semibold text-emerald-950">
                {report.winner.label}
                <span className="ml-2 tabular-nums">{report.winner.cumulativeWerPercent}%</span>
              </p>
              {report.runnerUp && delta != null && (
                <p className="mt-1 text-sm text-emerald-900/80">
                  {delta} points better than {report.runnerUp.label} (
                  {report.runnerUp.cumulativeWerPercent}%).
                </p>
              )}
            </section>
          )}

          <section className="mt-8">
            <h2 className="text-lg font-semibold">Summary</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <SummaryStat label="Calls" value={report.totalCalls} />
              <SummaryStat label="Finalized" value={report.finalizedCount} />
              <SummaryStat label="Drafts" value={report.draftCount} />
              <SummaryStat label="Not reviewed" value={report.pendingCount} />
              <SummaryStat label="Avg WER" value={`${report.avgFinalizedWerPercent}%`} />
            </div>
          </section>

          <section className="mt-8">
            <h2 className="text-lg font-semibold">Cumulative WER by provider</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Cumulative WER weights longer calls more. Average WER treats every finalized call
              equally.
            </p>
            {report.providerRows.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">
                Finalize at least one review to score models.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="py-2 pr-3 font-medium">Provider</th>
                      <th className="py-2 pr-3 font-medium">Calls</th>
                      <th className="py-2 pr-3 font-medium">Avg WER</th>
                      <th className="py-2 pr-3 font-medium">Cumulative WER</th>
                      <th className="py-2 font-medium">Errors / words</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.providerRows.map((row, index) => (
                      <tr key={row.key} className="border-b border-zinc-100">
                        <td className="py-2.5 pr-3">
                          <div className="font-medium">{row.label}</div>
                          {index === 0 && <div className="text-xs text-emerald-700">Lowest WER</div>}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">
                          {row.callCount}
                          {row.missingReviewCount > 0 ? ` / ${row.finalizedReviewCount}` : ""}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">{row.avgWerPercent}%</td>
                        <td className="py-2.5 pr-3 font-semibold tabular-nums">
                          {row.cumulativeWerPercent}%
                        </td>
                        <td className="py-2.5 tabular-nums text-zinc-500">
                          {row.totalErrors} / {row.totalRefWords}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mt-8">
            <h2 className="text-lg font-semibold">WER by call</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Expand a call to compare reviewer reference words with each model&apos;s prediction.
              Substitutions show the reference word struck through above the predicted word.
            </p>
            <ReportCallList calls={report.calls} slots={report.slots} />
          </section>

          <section className="mt-8 border-t border-zinc-200 pt-6">
            <h2 className="text-lg font-semibold">Method</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-600">
              <li>Only finalized reviews are included in provider totals.</li>
              <li>
                WER = (substitutions + deletions + insertions) / reference words after normalization.
              </li>
              <li>
                Average WER is the unweighted mean of each call. Cumulative WER weights longer calls
                more.
              </li>
              <li>
                Normalization ignores case and punctuation, strips speaker labels, and aligns spoken
                digits with numerals.
              </li>
              <li>
                Expand a call to see the reviewer reference words and each model&apos;s predicted
                words, aligned the same way WER is scored. Audio stays in the Review tab.
              </li>
            </ul>
          </section>
        </article>
      </div>
    </div>
  );
}

function SummaryStat({ label, value }: Readonly<{ label: string; value: string | number }>) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3">
      <div className="text-xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-zinc-500">{label}</div>
    </div>
  );
}
