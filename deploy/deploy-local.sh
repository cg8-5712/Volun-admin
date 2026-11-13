#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# All GitHub payload values remain data; jq handles JSON and URI encoding.
identity() {
    local event="${GITHUB_EVENT_NAME:?required}" number head kind name slug digest slot host
    if [[ "$event" == pull_request || "$event" == pull_request_target ]]; then
        number="$(jq -er '.number | tostring' "$GITHUB_EVENT_PATH")"
        head="$(jq -er '.pull_request.head.sha' "$GITHUB_EVENT_PATH")"
        [[ "$number" =~ ^[0-9]+$ && "$head" =~ ^[a-f0-9]{40,64}$ ]]
        slot="pr-$number"
        host="$slot-${head:0:12}.volun-data.cg8.tech"
    else
        if [[ "$event" == delete ]]; then
            kind="$(jq -er '.ref_type' "$GITHUB_EVENT_PATH")"
            name="$(jq -er '.ref' "$GITHUB_EVENT_PATH")"
        elif [[ "${GITHUB_REF:-}" == refs/tags/* ]]; then
            kind=tag; name="${GITHUB_REF#refs/tags/}"
        elif [[ "${GITHUB_REF:-}" == refs/heads/* ]]; then
            kind=branch; name="${GITHUB_REF#refs/heads/}"
        else
            echo 'Unsupported Git ref' >&2; return 1
        fi
        [[ "$kind" == branch || "$kind" == tag ]]
        if [[ "$kind" == branch && "$name" == "$(jq -er '.repository.default_branch' "$GITHUB_EVENT_PATH")" ]]; then
            slot=production; host=volun-data.cg8.tech
        else
            slug="$(printf '%s' "$name" | LC_ALL=C tr '[:upper:]' '[:lower:]' | LC_ALL=C sed -E 's/[^a-z0-9-]+/-/g; s/^-+|-+$//g')"
            if [[ -z "$slug" || "$slug" != "$name" || ${#slug} -gt 48 ]]; then
                digest="$(printf '%s' "$name" | sha256sum)"
                slug="${slug:0:39}"
                slug="$(printf '%s' "$slug" | sed -E 's/-+$//')"
                slug="${slug:-ref}-${digest:0:8}"
            fi
            slot="$kind-$slug"; host="$slot.volun-data.cg8.tech"
        fi
    fi
    printf 'id=%s\nhost=%s\norigin=https://%s\n' "$slot" "$host" "$host"
}

check_current() {
    local endpoint response expected number encoded
    if [[ "$GITHUB_EVENT_NAME" == pull_request ]]; then
        number="$(jq -er '.number' "$GITHUB_EVENT_PATH")" || return 1
        [[ "$number" =~ ^[0-9]+$ ]] || return 1
        expected="$(jq -er '.pull_request.head.sha' "$GITHUB_EVENT_PATH")" || return 1
        endpoint="repos/$GITHUB_REPOSITORY/pulls/$number"
    else
        expected="$GITHUB_SHA"
        encoded="$(printf '%s' "$GITHUB_REF" | jq -sRr @uri)" || return 1
        endpoint="repos/$GITHUB_REPOSITORY/commits/$encoded"
    fi
    response="$(mktemp)" || return 1
    if ! gh api "$endpoint" > "$response" 2> "$response.error"; then
        if grep -q 'HTTP 404' "$response.error"; then
            rm -f "$response" "$response.error"; return 78
        fi
        cat "$response.error" >&2
        rm -f "$response" "$response.error"; return 1
    fi
    if [[ "$GITHUB_EVENT_NAME" == pull_request ]]; then
        if ! jq -e --arg sha "$expected" '.state == "open" and (.draft | not) and .head.sha == $sha' "$response" > /dev/null; then
            rm -f "$response" "$response.error"; return 78
        fi
    elif [[ "$(jq -er '.sha' "$response")" != "$expected" ]]; then
        rm -f "$response" "$response.error"; return 78
    fi
    rm -f "$response" "$response.error"
}

action="${1:?usage: deploy-local.sh identity|deploy|cleanup}"
if [[ "$action" == identity ]]; then identity; exit 0; fi
[[ "$action" == deploy || "$action" == cleanup ]]
: "${DEPLOY_ID:?required}"
[[ "$DEPLOY_ID" =~ ^(production|pr-[0-9]+|branch-[a-z0-9][a-z0-9-]{0,55}|tag-[a-z0-9][a-z0-9-]{0,58})$ ]]
root="${DEPLOY_ROOT:-/var/lib/volun-data}"
[[ "$root" =~ ^/[a-zA-Z0-9_/-]+$ && "$root" != / && "$root" != *..* ]]
mkdir -p "$root/environments"
root="$(realpath "$root")"
# Deployments and cleanup share this lock, including across workflow runs.
exec 9>"$root/deploy.lock"
flock -w 900 9
# Recheck after acquiring the host lock: a queued run must not resurrect a
# closed PR/deleted ref, or replace a newer commit with an older build.
if [[ "$action" == deploy && -n "${GITHUB_EVENT_PATH:-}" ]]; then
    check_status=0
    check_current || check_status=$?
    if [[ "$check_status" == 78 ]]; then
        echo 'Skipped obsolete deployment.'
        exit 0
    fi
    [[ "$check_status" == 0 ]]
fi
state="$root/environments/$DEPLOY_ID"
project="volun-data-$DEPLOY_ID"
compose() { docker compose --project-name "$project" --env-file "$state/.env" -f "$state/compose.yml" "$@"; }

if [[ "$action" == cleanup ]]; then
    # Production must be removed explicitly by an operator, never a Git event.
    [[ "$DEPLOY_ID" != production ]]
    if [[ -f "$state/compose.yml" && -f "$state/.env" ]]; then
        # Keep volumes: deleting a Git ref must not silently erase its database.
        compose down --remove-orphans
    fi
    echo "Stopped $DEPLOY_ID; database retained in Docker volume."
    exit 0
fi

: "${DEPLOY_HOST:?required}" "${DEPLOY_REVISION:?required}" "${RUNTIME_ENV_FILE:?required}"
proxy_network="${PROXY_NETWORK:-volun-data-proxy}"
proxy_port="${PROXY_PORT:-80}"
[[ "$proxy_network" =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$ ]]
[[ "$proxy_port" =~ ^[0-9]{1,5}$ && "$proxy_port" -ge 1 && "$proxy_port" -le 65535 ]]
# Same lifecycle as Angui: keep a code-free proxy stack in durable host state.
# The proxy owns its named network; application stacks only join it.
infra="$root/infra"
mkdir -p "$infra"
cp deploy/compose.proxy.yml "$infra/compose.yml"
cat > "$infra/.env" <<EOF
PROXY_NETWORK=$proxy_network
PROXY_PORT=$proxy_port
PROXY_BIND_ADDR=${PROXY_BIND_ADDR:-0.0.0.0}
EOF
docker compose --project-name volun-data-proxy --env-file "$infra/.env" \
    -f "$infra/compose.yml" up -d --wait --wait-timeout 120 --remove-orphans
[[ "$DEPLOY_REVISION" =~ ^[a-f0-9]{40,64}$ ]]
[[ "$DEPLOY_HOST" == volun-data.cg8.tech || "$DEPLOY_HOST" =~ ^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.volun-data\.cg8\.tech$ ]]
[[ "$RUNTIME_ENV_FILE" =~ ^/[a-zA-Z0-9_./-]+$ && -f "$RUNTIME_ENV_FILE" ]]
test -f .build/api
test -f .build/web/index.html
mkdir -p "$state"
chmod 700 "$state"
api_image="volun-data-api:$DEPLOY_REVISION"
web_image="volun-data-web:$DEPLOY_REVISION"
chmod 555 .build/api
docker build --pull -f deploy/Dockerfile.api -t "$api_image" .build
cp deploy/nginx.conf .build/nginx.conf
docker build --pull -f deploy/Dockerfile.web -t "$web_image" .build

if [[ -f "$state/.env" ]]; then
    db_password="$(sed -n 's/^DB_PASSWORD=//p' "$state/.env")"
    [[ "$db_password" =~ ^[a-f0-9]{48}$ ]]
    cp "$state/.env" "$state/.env.previous"
    cp "$state/compose.yml" "$state/compose.previous.yml"
else
    db_password="$(openssl rand -hex 24)"
fi
cp deploy/compose.yml "$state/compose.yml"
cat > "$state/.env" <<EOF
DB_PASSWORD=$db_password
API_IMAGE=$api_image
WEB_IMAGE=$web_image
DEPLOY_HOST=$DEPLOY_HOST
RUNTIME_ENV_FILE=$RUNTIME_ENV_FILE
PROXY_NETWORK=$proxy_network
ROUTER_ID=$project
EOF

rollback() {
    local status=$?
    trap - ERR
    echo 'Deployment failed; restoring previous application configuration.' >&2
    if [[ -f "$state/.env.previous" ]]; then
        cp "$state/.env.previous" "$state/.env"
        cp "$state/compose.previous.yml" "$state/compose.yml"
        compose up -d --wait --wait-timeout 180 || true
    else
        compose down --remove-orphans || true
    fi
    # Schema migrations are not reversed: restore a DB backup for incompatible changes.
    exit "$status"
}
trap rollback ERR
compose up -d --wait --wait-timeout 240 --remove-orphans
endpoint="127.0.0.1:$proxy_port"
# Docker events and Traefik health checks propagate asynchronously.
curl --fail --silent --show-error --retry 20 --retry-all-errors --retry-delay 1 --max-time 5 \
    -H "Host: $DEPLOY_HOST" "http://$endpoint/readyz" > /dev/null
curl --fail --silent --show-error --max-time 15 -H "Host: $DEPLOY_HOST" "http://$endpoint/" > /dev/null
# Parent Nginx can be on another machine: verify via public DNS, not VM loopback.
curl --fail --silent --show-error --retry 10 --retry-all-errors --retry-delay 1 --max-time 5 \
    "https://$DEPLOY_HOST/readyz" > /dev/null
curl --fail --silent --show-error --max-time 15 \
    "https://$DEPLOY_HOST/" > /dev/null
trap - ERR
echo "Ready: https://$DEPLOY_HOST"
