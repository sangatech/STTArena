import type { Metadata } from "next";
import { WerReport } from "@/components/wer-report";
import { getReviewReport } from "@/lib/review-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "STT WER Report",
  description: "Read-only word error rate report from finalized reviews",
};

export default async function ReportPage() {
  const report = await getReviewReport();
  return <WerReport report={report} />;
}
