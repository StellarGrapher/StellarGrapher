"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { simulateInvocationAction } from "@/lib/actions";
import type { ContractFunctionSpec, ContractTypeDef } from "@/types";
import { describeContractError } from "@/lib/contract-error";
import type { SimulationResult } from "@/lib/soroban";
import { formatNumber } from "@/lib/format";
import { isOptionalType, validateArg } from "@/lib/arg-validation";
import type { StellarNetwork } from "@/lib/config";
import { mainnetInvocationRisks } from "@/lib/invocation-risk";
import { setUnsavedInput } from "@/lib/unsaved-input";

interface Props {
  contractId: string;
  functions: ContractFunctionSpec[];
  types?: ContractTypeDef[];
  network?: StellarNetwork;
}

export default function InvokeTool({ contractId, functions, types = [], network = "testnet" }: Props) {
  const [selected, setSelected] = useState(functions[0]?.name ?? "");
  const fn = functions.find((f) => f.name === selected);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [pending, startTransition] = useTransition();
  const ownerId = useId();
  const hasInput = Object.values(values).some((v) => v !== "");

  // Lets the network selector warn before typed arguments are discarded.
  useEffect(() => {
    setUnsavedInput(ownerId, hasInput);
    return () => setUnsavedInput(ownerId, false);
  }, [ownerId, hasInput]);

  function handleSelect(name: string) {
    setSelected(name);
    setValues({});
    setSubmitted(false);
    setResult(null);
  }

  function handleArgChange(name: string, value: string) {
    setValues((v) => ({ ...v, [name]: value }));
    setResult(null);
  }

  // Type errors show as soon as a value is typed; "required" waits for a submit.
  const errors: Record<string, string> = {};
  for (const input of fn?.inputs ?? []) {
    const error = validateArg(values[input.name] ?? "", input.type, types);
    if (error) errors[input.name] = error;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fn) return;
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      setResult(null);
      return;
    }
    const args = fn.inputs.map((input) => ({ value: values[input.name] ?? "", type: input.type }));
    startTransition(async () => {
      // A transport failure (dropped connection, server restart) rejects the
      // action instead of returning an error. Letting that throw would reach
      // the error boundary and unmount this form, losing the typed inputs.
      // Report it inline so the user can retry with their values intact.
      try {
        const res = await simulateInvocationAction(contractId, fn.name, args, types);
        setResult(res);
      } catch (err) {
        setResult({
          success: false,
          error: err instanceof Error ? err.message : "Simulation request failed. Your inputs are kept — try again.",
        });
      }
    });
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
  }

  function formatReturnValue(value: string): { formatted: string; raw: string } {
    try {
      const parsed = JSON.parse(value);
      return { formatted: JSON.stringify(parsed, null, 2), raw: value };
    } catch {
      return { formatted: value, raw: value };
    }
  }

  return (
    <div className="rounded-xl border border-prism-border bg-prism-surface p-4 space-y-3">
      <p className="text-xs text-prism-muted">
        Simulates the call against current ledger state — read-only, nothing is signed or submitted, no
        funds at risk.
      </p>
      <MainnetRiskNotice network={network} result={result} />
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <select
          aria-label="Contract function"
          value={selected}
          onChange={(e) => handleSelect(e.target.value)}
          className="w-full bg-prism-bg border border-prism-border rounded-lg px-3 py-2 text-sm font-mono outline-none focus:border-prism-accent"
        >
          {functions.map((f) => (
            <option key={f.name} value={f.name}>
              {f.name}
            </option>
          ))}
        </select>

        {fn && fn.inputs.length > 0 && (
          <div className="space-y-2">
            {fn.inputs.map((input) => {
              const inputId = `${fn.name}-${input.name}`;
              const error =
                submitted || (values[input.name] ?? "") !== "" ? errors[input.name] : undefined;
              return (
                <div key={input.name} className="flex flex-col gap-1">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                    <label htmlFor={inputId} className="text-xs font-mono text-prism-muted break-all sm:w-32 sm:shrink-0 sm:truncate">
                      {input.name}: {input.type}
                      {!isOptionalType(input.type) && <span aria-hidden="true"> *</span>}
                    </label>
                    <input
                      id={inputId}
                      value={values[input.name] ?? ""}
                      onChange={(e) => handleArgChange(input.name, e.target.value)}
                      required={!isOptionalType(input.type)}
                      aria-invalid={!!error}
                      aria-describedby={error ? `${inputId}-error` : undefined}
                      className={`min-w-0 sm:flex-1 bg-prism-bg border rounded-lg px-3 py-2 text-xs font-mono outline-none ${
                        error ? "border-prism-red" : "border-prism-border focus:border-prism-accent"
                      }`}
                      placeholder={placeholderFor(input.type, types)}
                    />
                  </div>
                  {error && (
                    <p id={`${inputId}-error`} role="alert" className="text-xs text-prism-red break-words sm:ml-32 sm:pl-2">
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <button
          type="submit"
          disabled={pending || !fn}
          className="bg-prism-accent text-white px-4 py-2 rounded-lg text-xs font-medium hover:opacity-90 transition disabled:opacity-50"
        >
          {pending ? "Simulating…" : "Simulate call"}
        </button>
      </form>

      {result && (
        <div className="text-xs font-mono border-t border-prism-border pt-3">
          {result.success ? (
            <div className="space-y-1">
              <p className="text-prism-green">Simulation succeeded</p>
              {result.returnValue !== undefined && (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-prism-muted">Return:</span>
                    <button
                      onClick={() => copyToClipboard(formatReturnValue(result.returnValue!).raw)}
                      className="text-prism-accent hover:underline text-xs"
                      type="button"
                    >
                      Copy
                    </button>
                  </div>
                  <pre className="break-all whitespace-pre-wrap bg-prism-bg border border-prism-border rounded p-2 text-xs">
                    {formatReturnValue(result.returnValue).formatted}
                  </pre>
                </div>
              )}
              {result.instructions !== undefined && (
                <p>
                  <span className="text-prism-muted">Instructions:</span> {formatNumber(result.instructions)}
                </p>
              )}
              {result.resourceFeeStroops && (
                <p>
                  <span className="text-prism-muted">Est. resource fee:</span> {result.resourceFeeStroops}{" "}
                  stroops
                </p>
              )}
            </div>
          ) : (
            <ErrorReport message={result.error ?? "Simulation failed."} types={types} />
          )}
        </div>
      )}
    </div>
  );
}

function MainnetRiskNotice({ network, result }: { network: StellarNetwork; result: SimulationResult | null }) {
  const risks = mainnetInvocationRisks(network, result);
  if (!risks) return null;

  return (
    <div role="note" className="rounded-lg border border-prism-red/30 bg-prism-red/10 p-3 text-xs text-prism-red space-y-1">
      <p className="font-bold">Before you submit this call on mainnet</p>
      <ul className="list-disc pl-4 space-y-1">
        {risks.map((risk) => (
          <li key={risk}>{risk}</li>
        ))}
      </ul>
    </div>
  );
}

function ErrorReport({ message, types }: { message: string; types: ContractTypeDef[] }) {
  const named = describeContractError(message, types);

  return (
    <div className="space-y-1">
      {named && (
        <p className="text-prism-red font-medium">
          {named.name} <span className="opacity-70">(#{named.code})</span>
        </p>
      )}
      <p className="text-prism-red break-all opacity-80">{message}</p>
    </div>
  );
}

function placeholderFor(type: string, types: ContractTypeDef[]): string {
  const generic = /^(Vec|Map|Option)<(.+)>$/.exec(type.trim());
  if (generic) {
    if (generic[1] === "Vec") return `["…"] — JSON array of ${generic[2]}`;
    if (generic[1] === "Map") return `{"key": "value"} — JSON object`;
    return `${generic[2]} — or leave empty for none`;
  }

  const def = types.find((d) => d.name === type.trim());
  if (!def) return type;

  if (def.kind === "struct") {
    return def.fields.every((f) => /^\d+$/.test(f.name))
      ? `[${def.fields.map((f) => f.type).join(", ")}] — JSON array`
      : `{${def.fields.map((f) => `"${f.name}": …`).join(", ")}}`;
  }
  if (def.kind === "union") {
    const withPayload = def.cases.find((c) => c.types.length > 0);
    const bare = def.cases.find((c) => c.types.length === 0);
    return withPayload
      ? `${bare ? `${bare.name} or ` : ""}{"${withPayload.name}": [...]}`
      : def.cases.map((c) => c.name).join(" | ");
  }
  if (def.kind === "enum") return def.cases.map((c) => c.name).join(" | ");
  return type;
}
