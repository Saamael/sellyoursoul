#!/usr/bin/env bash
# Run right after deploying the door per host (OAUTH-PER-HOST.md). No key, read-only: GETs and one keyless POST /mcp.
# sellyoursoul.dev must answer exactly as on 1 Dec 2026 before the deploy (hashes recorded from the live site then).
# mcp.kotsulab.org must answer with its own door. Prints one line per check and exits 1 if any check fails.
set -u
SYS=https://sellyoursoul.dev
KOTSU=https://mcp.kotsulab.org
fail=0
h() { sha256sum | cut -c1-16; }
check() { # name, got, want
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: got $2, want $3"; fail=1; fi
}
header() { curl -s -D - -o /dev/null "$@" | grep -i "^$H:" | tr -d '\r'; }
post_mcp() { curl -s -X POST "$1/mcp" -H 'content-type: application/json' -d '{}' "${@:2}"; }

# sellyoursoul.dev: today's answers (recorded 1 Dec 2026 from production 07c2f382)
check "sellyoursoul.dev / body"                   "$(curl -s $SYS/ | h)" d2ecf953a81a88cf
H=content-security-policy; check "sellyoursoul.dev / CSP (static headers)" "$(header $SYS/ | h)" e5a4f2e3c528e888
check "sellyoursoul.dev protected-resource"       "$(curl -s $SYS/.well-known/oauth-protected-resource | h)" 7320a1f16a693ad9
check "sellyoursoul.dev protected-resource/mcp"   "$(curl -s $SYS/.well-known/oauth-protected-resource/mcp | h)" 7320a1f16a693ad9
check "sellyoursoul.dev authorization-server"     "$(curl -s $SYS/.well-known/oauth-authorization-server | h)" 2bb20625e69bcaef
check "sellyoursoul.dev /mcp 401 status"          "$(curl -s -o /dev/null -w '%{http_code}' -X POST $SYS/mcp -H 'content-type: application/json' -d '{}')" 401
check "sellyoursoul.dev /mcp 401 body"            "$(post_mcp $SYS | h)" bd9f75eb8f50e6aa
H=www-authenticate; check "sellyoursoul.dev /mcp 401 challenge" "$(header -X POST $SYS/mcp -H 'content-type: application/json' -d '{}' | h)" 56bf4fe60955fb82

# mcp.kotsulab.org: its own door (these fail before the deploy, by design)
check "mcp.kotsulab.org / is Kotsu Lab's page"    "$(curl -s $KOTSU/ | h)" ef0db9cf3b5942cd
check "mcp.kotsulab.org protected-resource/mcp"   "$(curl -s $KOTSU/.well-known/oauth-protected-resource/mcp)" \
  '{"resource":"https://mcp.kotsulab.org/mcp","authorization_servers":["https://mcp.kotsulab.org"],"bearer_methods_supported":["header"],"resource_name":"Kotsu Lab"}'
check "mcp.kotsulab.org authorization-server issuer" "$(curl -s $KOTSU/.well-known/oauth-authorization-server | grep -o '"issuer":"[^"]*"')" '"issuer":"https://mcp.kotsulab.org"'
reg=$(curl -s -o /dev/null -w '%{http_code}' -X POST $KOTSU/oauth/register -H 'content-type: application/json' -d '{}')
check "mcp.kotsulab.org /oauth/register is there (not 404)" "$([ "$reg" != 404 ] && echo yes || echo "no, $reg")" yes
check "mcp.kotsulab.org /mcp 401 status"          "$(curl -s -o /dev/null -w '%{http_code}' -X POST $KOTSU/mcp -H 'content-type: application/json' -d '{}')" 401
H=www-authenticate; check "mcp.kotsulab.org /mcp 401 challenge" "$(header -X POST $KOTSU/mcp -H 'content-type: application/json' -d '{}')" \
  'www-authenticate: Bearer realm="kotsu-lab", resource_metadata="https://mcp.kotsulab.org/.well-known/oauth-protected-resource/mcp"'

[ $fail = 0 ] && echo "all checks pass" || echo "some checks failed: if a sellyoursoul.dev line failed, roll back (OAUTH-PER-HOST.md)"
exit $fail
