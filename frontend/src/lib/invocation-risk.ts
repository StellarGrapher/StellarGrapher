import type { StellarNetwork } from "@/lib/config";
import type { SimulationResult } from "@/lib/soroban";
import { stroopsToXlm } from "@/lib/format";

/**
 * What a user should know before submitting a contract call on mainnet.
 *
 * Prism itself only simulates: nothing is signed or submitted. But a
 * simulation is usually the last step before someone signs the same call in a
 * wallet or the CLI, and on mainnet that call spends real XLM and changes real
 * state. Testnet and futurenet are reset and funded by friendbot, so they get
 * no warning.
 *
 * Pass the simulation result, when there is one, to add what this particular
 * call would cost and change.
 */
export function mainnetInvocationRisks(
  network: StellarNetwork,
  result?: SimulationResult | null
): string[] | null {
  if (network !== "mainnet") return null;

  const risks = [
    "Submitting a call on mainnet is final: it spends real XLM on fees and any change it makes to contract state can't be undone.",
    "A simulation reflects ledger state right now. Other transactions can change that state before yours is included, so the real result may differ.",
    "Simulation doesn't check signatures. Make sure you trust this contract and understand every authorization your wallet asks you to sign.",
  ];

  if (result?.success) {
    const fee = totalFeeStroops(result);
    if (fee !== null) {
      risks.push(
        `This call would cost at least ${stroopsToXlm(fee)} in fees, more when the network is busy.`
      );
    }
    const writes = result.resources?.writeEntries ?? 0;
    if (writes > 0) {
      risks.push(
        `This call would write ${writes} ledger ${writes === 1 ? "entry" : "entries"}, so it changes on-chain state.`
      );
    }
  }

  return risks;
}

/** Inclusion plus resource fee, or null when the simulation didn't report a valid fee. */
function totalFeeStroops(result: SimulationResult): number | null {
  const resource = Number(result.feeBreakdown?.resourceFee ?? result.resourceFeeStroops);
  if (!Number.isFinite(resource)) return null;
  const inclusion = Number(result.feeBreakdown?.inclusionFee ?? 0);
  return resource + (Number.isFinite(inclusion) ? inclusion : 0);
}
