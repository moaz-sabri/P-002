#!/usr/bin/env bash
# Managed by Foundation (kit/deploy) — do not edit in the project.
# Runs on the GitHub runner (.github/workflows/deploy.yml): checks the settings, then runs scripts/deploy-server.sh over SSH.
# Usage: deploy-remote.sh check|deploy|rollback [release.tar.gz]
set -euo pipefail

action="$1"
archive="${2:-}"
fail() { echo "::error::$*"; exit 1; }
warn() { echo "::warning::$*"; }
commit="${DEPLOY_SHA:-$GITHUB_SHA}"
# Unique for every run and re-run; /api/health shows it.
marker="${commit:0:7}-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"

missing=()
needed=(VPS_HOST VPS_USER VPS_SSH_KEY VPS_KNOWN_HOSTS DEPLOY_PATH)
# Set by the workflow in projects that sign in through MS.
sso=no
if [ -n "${MS_CONNECT_REF:-}" ]; then sso=yes; fi
for name in "${needed[@]}"; do
    [ -n "${!name:-}" ] || missing+=("$name")
done
[ ${#missing[@]} -eq 0 ] || fail "missing repository secret(s): ${missing[*]} — see docs/DEPLOYMENT.md"

port="${VPS_PORT:-22}"
php="${PHP_BIN:-php}"
service="${FPM_SERVICE:-}"
path="${DEPLOY_PATH%/}"
# These end up in a remote command line: only plain characters.
[[ "$VPS_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.:-]*$ ]] || fail "VPS_HOST must be a host name or an IP address, without user or port"
[[ "$VPS_USER" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]*$ ]] || fail "VPS_USER is not a valid user name"
[[ "$port" =~ ^[0-9]+$ ]] || fail "VPS_PORT must be a number"
[[ "$path" =~ ^(/[A-Za-z0-9_][A-Za-z0-9._-]*){2,}$ ]] || fail "DEPLOY_PATH must be an absolute path with at least two folders, e.g. /home/user/htdocs/example.com"
[[ "$php" =~ ^[A-Za-z0-9._/-]+$ ]] || fail "VPS_PHP_BIN is not a valid path"
[[ "$service" =~ ^[A-Za-z0-9.@_-]*$ ]] || fail "VPS_PHP_FPM_SERVICE is not a valid service name"

work="$(mktemp -d)"
finish() {
    local code=$?
    {
        if [ "$code" = 0 ]; then echo "### ✓ $action"; else echo "### ✗ $action failed"; fi
        [ "$action" != deploy ] || printf '\nRelease `%s` · deploy number %s\n' "$marker" "$GITHUB_RUN_NUMBER"
        echo
        # Notices, warnings and errors of the server, without the annotation syntax.
        if [ -f "$work/log" ]; then sed -n -E 's/^::(notice|warning|error)[^:]*::(.*)/- **\1:** \2/p' "$work/log"; fi
    } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
    rm -rf "$work"
}
trap finish EXIT
umask 077
printf '%s\n' "$VPS_SSH_KEY" | tr -d '\r' > "$work/key"
printf '%s\n' "$VPS_KNOWN_HOSTS" | tr -d '\r' > "$work/known_hosts"
ssh-keygen -y -P '' -f "$work/key" >/dev/null 2>&1 \
    || fail "VPS_SSH_KEY is not a usable private key (paste the whole file, BEGIN and END lines included, without a passphrase)"
name="$VPS_HOST"
[ "$port" = 22 ] || name="[$VPS_HOST]:$port"
ssh-keygen -F "$name" -f "$work/known_hosts" >/dev/null \
    || fail "VPS_KNOWN_HOSTS has no key for this host and port (ssh-keyscan -p PORT HOST, then compare the fingerprint)"

opts=(-i "$work/key" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes
    -o UserKnownHostsFile="$work/known_hosts" -o ConnectTimeout=20 -o ServerAliveInterval=15 -o LogLevel=ERROR)
remote() { ssh "${opts[@]}" -p "$port" "$VPS_USER@$VPS_HOST" "$@"; }

# The private MS-Connect client, at the pinned commit, added to the package as private/ms-connect/src.
# Without it everything but the sign-in through MS works, so a problem here is a warning.
add_ms_connect() {
    [ -n "${MS_CONNECT_KEY:-}" ] || { warn "secret MS_CONNECT_KEY is missing: deployed without sign-in through MS"; return 0; }
    printf '%s\n' "$MS_CONNECT_KEY" | tr -d '\r' > "$work/ms-connect-key"
    # GitHub's own host key, from https://api.github.com/meta
    echo "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" > "$work/github_hosts"
    local format=sha1
    [ ${#MS_CONNECT_REF} -ne 64 ] || format=sha256
    git init -q --object-format="$format" "$work/ms-connect"
    if ! GIT_SSH_COMMAND="ssh -i $work/ms-connect-key -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$work/github_hosts" \
        git -C "$work/ms-connect" fetch -q --depth 1 "${MS_CONNECT_REPO:-git@github.com:moaz-sabri/MS-Connect.git}" "$MS_CONNECT_REF" 2> "$work/git" \
        || ! git -C "$work/ms-connect" checkout -q FETCH_HEAD; then
        warn "MS-Connect could not be fetched: check the secret MS_CONNECT_KEY. Deployed without its newest version"
        return 0
    fi
    if [ "$action" = deploy ]; then
        mkdir -p "$work/add/private/ms-connect"
        cp -r "$work/ms-connect/src" "$work/add/private/ms-connect/src"
        # Readable for PHP-FPM on the server.
        chmod -R u=rwX,go=rX "$work/add"
        gzip -dc "$archive" > "$work/release.tar"
        tar -rf "$work/release.tar" -C "$work/add" ./private
        gzip -c "$work/release.tar" > "$work/release.tar.gz"
        archive="$work/release.tar.gz"
    fi
    echo "✓ MS-Connect ${MS_CONNECT_REF:0:7}"
}
if [ "$action" = deploy ] && [ ! -s "$archive" ]; then fail "release archive not found"; fi
if [ "$sso" = yes ] && [ "$action" != rollback ]; then add_ms_connect; fi

# Why the server refused the login. The fingerprint belongs to the public key, so it is no secret.
login_failed() {
    cat "$work/ssh"
    if grep -qi 'host key verification failed' "$work/ssh"; then fail "VPS_KNOWN_HOSTS does not match the key this server shows"; fi
    grep -qi 'permission denied' "$work/ssh" || fail "SSH login failed"
    local print other
    print="$(ssh-keygen -lf "$work/key" | cut -d' ' -f2)"
    if [ -f "$work/ms-connect-key" ]; then
        other="$(ssh-keygen -lf "$work/ms-connect-key" 2>/dev/null | cut -d' ' -f2)" || true
        [ "$other" != "$print" ] || fail "VPS_SSH_KEY holds the same key as MS_CONNECT_KEY: it must be the key of the server"
    fi
    fail "the server was reached but refuses this key for VPS_USER. Key in VPS_SSH_KEY: $print. It must be listed on the server by: ssh-keygen -lf ~VPS_USER/.ssh/authorized_keys"
}

# A connection that times out now and then must not fail a deploy; a refused key or host key does at once.
for try in 1 2 3 4 5; do
    if remote true < /dev/null 2> "$work/ssh"; then break; fi
    grep -qiE 'timed out|refused|reset|unreachable|closed by' "$work/ssh" || login_failed
    [ "$try" -lt 5 ] || fail "the server does not answer on VPS_HOST and VPS_PORT: its firewall must let GitHub in, and VPS_HOST must be the server itself, not a Cloudflare address"
    echo "no connection (attempt $try of 5), trying again"
    sleep 15
done

release="$(date -u +%Y%m%d%H%M%S)-${commit:0:7}"
if [ "$action" = deploy ]; then
    remote "umask 077 && mkdir -p ~/.deploy-incoming && cat > ~/.deploy-incoming/$release.tar.gz" < "$archive"
fi
remote bash -s -- "$action" "$path" "$php" "$sso" "$release" "$marker" "$commit" "$GITHUB_RUN_NUMBER" "$GITHUB_RUN_ID" "$service" \
    < scripts/deploy-server.sh | tee -a "$work/log"
