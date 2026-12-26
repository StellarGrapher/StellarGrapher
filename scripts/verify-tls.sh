#!/usr/bin/env bash
# Checks the TLS setup of the HTTPS endpoints a Prism deployment depends on.
#
# For each URL, the script requires:
#   - an https:// scheme,
#   - a certificate that chains to a trusted CA,
#   - a certificate whose names match the hostname,
#   - a certificate that does not expire within TLS_WARN_DAYS (default 14).
#
# Usage:
#   bash scripts/verify-tls.sh [URL ...]
#
# With no arguments it checks, in order, NEXT_PUBLIC_SITE_URL (only when it is
# https://; the http://localhost default is skipped), NEXT_PUBLIC_HORIZON_URL and
# NEXT_PUBLIC_SOROBAN_RPC_URL. Both the standalone and the indexed deployment
# modes read the RPC URL, so it is always checked.
#
# Exits 0 when every URL passes and 1 when any fails. Exits 2 when there is
# nothing to check.
#
# Not covered: DATABASE_URL (Postgres TLS is negotiated with STARTTLS and is
# configured by DATABASE_SSL), IPv6 literals, and the RPC's response time.
set -uo pipefail

WARN_SECONDS=$(( ${TLS_WARN_DAYS:-14} * 86400 ))
failures=0

fail() {
  echo "FAIL  $1: $2"
  failures=$((failures + 1))
}

check_url() {
  local url="$1" hostport host port output leaf hostcheck enddate

  if [[ "$url" != https://* ]]; then
    fail "$url" "not an https:// URL"
    return
  fi

  hostport="${url#https://}"
  hostport="${hostport%%/*}"
  if [[ "$hostport" == \[* ]]; then
    fail "$url" "IPv6 literals are not supported by this script"
    return
  fi
  host="${hostport%%:*}"
  port="443"
  if [[ "$hostport" == *:* ]]; then
    port="${hostport##*:}"
  fi
  if [[ -z "$host" ]]; then
    fail "$url" "no hostname in URL"
    return
  fi

  output="$(openssl s_client -connect "$host:$port" -servername "$host" </dev/null 2>&1)"

  if ! grep -q "Verify return code: 0 (ok)" <<<"$output"; then
    local reason
    reason="$(grep -o "Verify return code: .*" <<<"$output" | tail -n 1)"
    fail "$url" "certificate not trusted or connection failed${reason:+ (${reason})}"
    return
  fi

  leaf="$(sed -n '/-----BEGIN CERTIFICATE-----/,/-----END CERTIFICATE-----/{p;/-----END CERTIFICATE-----/q;}' <<<"$output")"
  if [[ -z "$leaf" ]]; then
    fail "$url" "server presented no certificate"
    return
  fi

  hostcheck="$(openssl x509 -noout -checkhost "$host" <<<"$leaf" 2>&1)"
  if ! grep -q "does match certificate" <<<"$hostcheck"; then
    fail "$url" "certificate does not match hostname $host"
    return
  fi

  enddate="$(openssl x509 -noout -enddate <<<"$leaf" | cut -d= -f2-)"
  if ! openssl x509 -noout -checkend "$WARN_SECONDS" <<<"$leaf" >/dev/null; then
    fail "$url" "certificate expires within ${TLS_WARN_DAYS:-14} days (not after $enddate)"
    return
  fi

  echo "PASS  $url (certificate expires $enddate)"
}

if [[ $# -eq 0 ]]; then
  targets=()
  if [[ "${NEXT_PUBLIC_SITE_URL:-}" == https://* ]]; then
    targets+=("$NEXT_PUBLIC_SITE_URL")
  else
    echo "SKIP  NEXT_PUBLIC_SITE_URL is unset or not https://"
  fi
  for var in NEXT_PUBLIC_HORIZON_URL NEXT_PUBLIC_SOROBAN_RPC_URL; do
    if [[ -n "${!var:-}" ]]; then
      targets+=("${!var}")
    else
      echo "SKIP  $var is unset"
    fi
  done
  set -- "${targets[@]+"${targets[@]}"}"
  if [[ $# -eq 0 ]]; then
    echo "Nothing to check. Pass URLs as arguments or set NEXT_PUBLIC_HORIZON_URL / NEXT_PUBLIC_SOROBAN_RPC_URL." >&2
    exit 2
  fi
fi

for url in "$@"; do
  check_url "$url"
done

if [[ $failures -gt 0 ]]; then
  echo "$failures endpoint(s) failed the TLS check."
  exit 1
fi
echo "All endpoints passed the TLS check."
