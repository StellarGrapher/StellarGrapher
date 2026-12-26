"use client";

import EmptyState from "./EmptyState";
import ExpandableValue from "./ExpandableValue";
import StorageLookup from "./StorageLookup";
import Term from "./Term";
import type { StorageEntry } from "@/types";

interface Props { contractId: string; instanceStorage: StorageEntry[]; fullStorage?: StorageEntry[] }

export default function ContractStorageView({ contractId, instanceStorage, fullStorage }: Props) {
  const hasFullStorage = fullStorage !== undefined && fullStorage.length > 0;

  return (
    <div>
      <p className="text-xs text-prism-muted mb-3">
        Contracts keep data in <Term term="instanceStorage">instance storage</Term>,{" "}
        <Term term="persistentStorage">persistent storage</Term> and{" "}
        <Term term="temporaryStorage">temporary storage</Term>.
      </p>
      {hasFullStorage ? (
        <div>
          <p className="text-xs text-prism-muted mb-2">
            Full storage indexed since the indexer started — {fullStorage!.length} keys observed
            (persistent/temporary/instance). Not full chain history, just everything touched since launch.
          </p>
          <div className="rounded-xl border border-prism-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-prism-surface border-b border-prism-border">
                <tr>
                  <th className="text-left px-2 sm:px-4 py-3 text-prism-muted font-medium">Durability</th>
                  <th className="text-left px-2 sm:px-4 py-3 text-prism-muted font-medium">Key</th>
                  <th className="text-left px-2 sm:px-4 py-3 text-prism-muted font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {fullStorage!.map((e, i) => (
                  <tr key={i} className="border-b border-prism-border last:border-0">
                    <td className="px-2 sm:px-4 py-3 align-top font-mono text-xs text-prism-accent whitespace-nowrap">{e.durability}</td>
                    <td className="px-2 sm:px-4 py-3 align-top font-mono text-xs break-all">{e.key}</td>
                    <td className="w-1/2 px-2 sm:px-4 py-3 align-top font-mono text-xs text-prism-muted"><ExpandableValue value={e.value} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : instanceStorage.length === 0 ? (
        <EmptyState
          icon="storage"
          title="No storage entries"
          action={{
            label: "Learn about contract storage",
            href: "https://developers.stellar.org/docs/build/guides/storage",
          }}
        >
          No instance storage entries found for this contract.
        </EmptyState>
      ) : (
        <div className="rounded-xl border border-prism-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-prism-surface border-b border-prism-border">
              <tr>
                <th className="text-left px-2 sm:px-4 py-3 text-prism-muted font-medium">Key</th>
                <th className="text-left px-2 sm:px-4 py-3 text-prism-muted font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {instanceStorage.map((e, i) => (
                <tr key={i} className="border-b border-prism-border last:border-0">
                  <td className="px-2 sm:px-4 py-3 align-top font-mono text-xs break-all">{e.key}</td>
                  <td className="w-1/2 px-2 sm:px-4 py-3 align-top font-mono text-xs text-prism-muted"><ExpandableValue value={e.value} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <StorageLookup contractId={contractId} />
    </div>
  );
}
