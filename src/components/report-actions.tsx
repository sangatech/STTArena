"use client";

import { Download, Link2, Printer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type ReportActionsProps = {
  markdown: string;
  filename: string;
};

export function ReportActions({ markdown, filename }: Readonly<ReportActionsProps>) {
  const [copied, setCopied] = useState(false);

  const downloadMarkdown = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="no-print flex flex-wrap gap-2">
      <Button size="sm" onClick={() => window.print()}>
        <Printer className="h-4 w-4" />
        Print / Save PDF
      </Button>
      <Button variant="secondary" size="sm" onClick={downloadMarkdown}>
        <Download className="h-4 w-4" />
        Download markdown
      </Button>
      <Button variant="secondary" size="sm" onClick={() => void copyLink()}>
        <Link2 className="h-4 w-4" />
        {copied ? "Link copied" : "Copy link"}
      </Button>
    </div>
  );
}
