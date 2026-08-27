"use client";

export function ReportExpandControls() {
  const setAllOpen = (open: boolean) => {
    const root = document.querySelector("[data-report-calls]");
    if (!root) return;
    for (const node of root.querySelectorAll("details")) {
      node.open = open;
    }
  };

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-zinc-500">Expand a call to see reference and predicted words.</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setAllOpen(true)}
          className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
        >
          Expand all
        </button>
        <button
          type="button"
          onClick={() => setAllOpen(false)}
          className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
        >
          Collapse all
        </button>
      </div>
    </div>
  );
}
