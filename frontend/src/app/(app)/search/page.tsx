import { redirect } from "next/navigation";
import SearchBar from "@/components/SearchBar";
import EventLog from "@/components/EventLog";
import ContractCard from "@/components/ContractCard";
import EmptyState from "@/components/EmptyState";
import { resolveSearchRoute } from "@/lib/search";
import { withNetwork } from "@/lib/network-param";
import { searchEvents, getContractTtls } from "@/lib/soroban";
import { isIndexerConfigured } from "@/lib/indexed-db";
import { getNetworkContext } from "@/lib/network";

interface Props { searchParams: { q?: string; network?: string | string[] } }

export default async function SearchPage({ searchParams }: Props) {
  const query = (searchParams.q ?? "").trim();

  if (query) {
    const route = resolveSearchRoute(query);
    // Only redirect if the route is not /search itself (avoid infinite loop)
    if (route && !route.startsWith("/search")) {
      redirect(withNetwork(route, searchParams.network));
    }
  }

  const tooLong = query.length > MAX_SEARCH_QUERY_LENGTH;
  const events = query && !tooLong ? await searchEvents(query) : [];
  const contractIds = Array.from(new Set(events.map((e) => e.contractId)));
  const ttls = await getContractTtls(contractIds);
  const network = await getNetworkContext();
  const networkLabel = network?.name?.trim() || null;
  const indexed = isIndexerConfigured();

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Search</h1>
      <SearchBar initialValue={query} />
      {tooLong && (
        <div className="mt-8">
          <EmptyState icon="search" title="Search term too long">
            Search terms are at most {MAX_SEARCH_QUERY_LENGTH} characters.
          </EmptyState>
        </div>
      )}
      {contractIds.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold mb-3">Matching contracts</h2>
          <div className="space-y-2">
            {contractIds.map((id) => (
              <ContractCard key={id} contractId={id} ttl={ttls[id]} />
            ))}
          </div>
        </section>
      )}
      {query && events.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold mb-3">Matching events</h2>
          <EventLog events={events} />
        </section>
      )}
      {query && !tooLong && events.length === 0 && (
        <div className="mt-8">
          <EmptyState
            icon="search"
            title={`No match for "${query}"`}
            action={{ label: "Browse the explorer", href: "/explorer" }}
          >
            <p className="break-words">
              {networkLabel
                ? `No results on ${networkLabel}.`
                : "No results on the currently selected network."}{" "}
              Try a ledger sequence number, a transaction hash, a contract ID (starts with C), or an
              account address (starts with G)
              {indexed ? ", or a word from an event topic or value." : "."}
            </p>
          </EmptyState>
        </div>
      )}
    </div>
  );
}
