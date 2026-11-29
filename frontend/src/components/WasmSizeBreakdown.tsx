import { formatNumber } from "@/lib/format";
import type { WasmSection } from "@/types";

interface Props {
  /** Total module size in bytes. */
  size: number;
  /** Null or absent when the module's sections couldn't be parsed. */
  sections?: WasmSection[] | null;
}

// Fixed colour per category, checked for colour-vision separation in both themes.
const CATEGORIES: { kind: WasmSection["kind"]; label: string; color: string }[] = [
  { kind: "code", label: "Code", color: "bg-[#257de0] dark:bg-[#338ced]" },
  { kind: "data", label: "Data", color: "bg-[#f47230] dark:bg-[#e76624]" },
  { kind: "custom", label: "Custom sections", color: "bg-[#00b894] dark:bg-[#00a888]" },
  { kind: "other", label: "Other", color: "bg-prism-muted" },
];

function describe(section: WasmSection, total: number): string {
  const name = section.kind === "custom" ? `custom "${section.name}"` : section.name;
  return `${name}: ${formatNumber(section.size)} bytes (${((section.size / total) * 100).toFixed(1)}%)`;
}

/** Stacked bar of what takes up a contract's WASM, with exact byte counts. */
export default function WasmSizeBreakdown({ size, sections }: Props) {
  if (!sections || sections.length === 0 || size <= 0) {
    return (
      <div className="rounded-xl border border-prism-border bg-prism-surface p-4 text-sm">
        <p>
          Total size: <span className="font-mono">{formatNumber(size)} bytes</span>
        </p>
        <p className="text-xs text-prism-muted mt-1">A section breakdown isn&apos;t available for this module.</p>
      </div>
    );
  }

  const groups = CATEGORIES.map((category) => ({
    ...category,
    sections: sections.filter((s) => s.kind === category.kind),
  })).filter((group) => group.sections.length > 0);

  return (
    <div className="rounded-xl border border-prism-border bg-prism-surface p-4 space-y-3">
      <p className="text-sm">
        Total size: <span className="font-mono">{formatNumber(size)} bytes</span>
      </p>
      {/* No overflow-hidden: the tooltips sit outside the bar. */}
      <div className="flex h-6 w-full gap-0.5" role="group" aria-label="WASM size by section">
        {groups.flatMap((group) =>
          group.sections.map((section, i) => (
            <div
              key={`${group.kind}-${i}`}
              tabIndex={0}
              role="img"
              aria-label={describe(section, size)}
              title={describe(section, size)}
              className={`h-full min-w-px rounded-sm hover:opacity-80 focus:outline focus:outline-2 focus:outline-prism-strong ${group.color}`}
              style={{ flexGrow: section.size, flexBasis: 0 }}
            />
          ))
        )}
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
        {groups.map((group) => (
          <li key={group.kind} className="min-w-0">
            <p className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${group.color}`} aria-hidden="true" />
              <span className="font-medium">{group.label}</span>
              <span className="ml-auto font-mono">
                {formatNumber(group.sections.reduce((sum, s) => sum + s.size, 0))} bytes
              </span>
            </p>
            {(group.kind === "custom" || group.kind === "other") && (
              <ul className="mt-1 pl-[18px] space-y-0.5 text-prism-muted">
                {group.sections.map((s, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="break-all">{s.name}</span>
                    <span className="shrink-0 font-mono">{formatNumber(s.size)} bytes</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
