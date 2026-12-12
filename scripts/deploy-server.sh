#!/usr/bin/env bash
# Managed by Foundation (kit/deploy) — do not edit in the project.
# Runs on the server, sent over SSH by scripts/deploy-remote.sh.
# Usage: deploy-server.sh check|deploy|rollback SITE PHP SSO(yes|no) [RELEASE MARKER COMMIT NUMBER RUN_ID [FPM_SERVICE]]
#
# The site is one folder, SITE, with its .env in it and SITE/public as the web root. A deploy replaces the code there
# and nothing else: .env, storage/, public/uploads and files the package does not have are never moved.
# Replaced code and database dumps go to ~/.deploy/<site>/ of the site's owner, outside every web root.
# An existing database is never changed: db:install runs only when the database has no tables.
set -euo pipefail

KEEP_BACKUPS=5
CODE=(app bin database private templates vendor src/i18n release.json composer.json composer.lock .env.example README.md LICENSE)

# "::" lines become annotations on the GitHub run. Never put a value from .env in one.
ok() { echo "✓ $*"; }
fact() { echo "::notice title=Server::$*"; }
warn() { echo "::warning title=Server::$*"; }
problem() { echo "::error title=Server::$*"; problems=$((problems + 1)); }
fail() { echo "::error title=Server::$*"; exit 1; }

# Same reading rules as app/Core/Env.php; the last line of a key wins.
env_value() {
    sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" "$site/.env" | tail -n 1 | tr -d '\r' \
        | sed -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

# As root, PHP runs as the owner of the site, so it never leaves files the site cannot write.
run_php() {
    if [ "$(id -u)" = 0 ] && [ "$owner" != root ]; then runuser -u "$owner" -- "$php" "$@" </dev/null; else "$php" "$@" </dev/null; fi
}

site_url() {
    local url
    url="$(env_value APP_URL)"; url="${url%/}$(env_value APP_BASE_PATH)"
    printf '%s' "${url%/}"
}

# A file of the site folder must not be readable from the web.
check_exposed() {
    local file url tmp code
    url="$(site_url)"
    tmp="$(mktemp)"
    for file in .env composer.json README.md public/index.php app/bootstrap.php; do
        [ -s "$site/$file" ] || continue
        code="$(curl -s --max-time 20 -o "$tmp" -w '%{http_code}' "$url/$file" </dev/null)" || continue
        if [ "$code" = 200 ] && cmp -s "$tmp" "$site/$file"; then
            problem "$file can be downloaded from the web: the web root must be the public folder of the site"
        fi
    done
    rm -f "$tmp"
}

# Sign-in through MS: every value is there, and MS itself accepts them.
check_sso() {
    local name missing="" back code answer base
    for name in MS_URL MS_CLIENT_ID MS_CLIENT_SECRET MS_REDIRECT_URI; do
        [ -n "$(env_value "$name")" ] || missing="$missing $name"
    done
    if [ -n "$missing" ]; then problem ".env: sign-in through MS needs$missing"; return; fi
    case "$(env_value MS_URL)" in https://*) ;; *) problem ".env: MS_URL must be the public https address of MS"; return ;; esac
    case "$(env_value MS_INTERNAL_URL)" in *host.docker.internal*|*localhost*) problem ".env: MS_INTERNAL_URL is the Docker address; leave it empty"; return ;; esac
    back="$(site_url)/auth/callback"
    [ "$(env_value MS_REDIRECT_URI)" = "$back" ] || { problem ".env: MS_REDIRECT_URI must be APP_URL followed by /auth/callback"; return; }

    base="$(env_value MS_URL)"
    code="$(curl -s --max-time 20 -o /dev/null -w '%{http_code}' -G "${base%/}/sso/authorize" --data-urlencode "client_id=$(env_value MS_CLIENT_ID)" \
        --data-urlencode "redirect_uri=$back" --data-urlencode "state=deploy-check" </dev/null)" || true
    case "$code" in
        200) ;;
        400) problem "MS does not know this MS_CLIENT_ID with this MS_REDIRECT_URI: register the project there (sso:app)"; return ;;
        *) problem "MS sign-in page answered $code"; return ;;
    esac
    base="$(env_value MS_INTERNAL_URL)"; [ -n "$base" ] || base="$(env_value MS_URL)"
    # The secret goes through stdin, not the command line. The token is not a real one: only the client is tested.
    # shellcheck disable=SC2016 # PHP variables
    answer="$(DEPLOY_ID="$(env_value MS_CLIENT_ID)" DEPLOY_SECRET="$(env_value MS_CLIENT_SECRET)" "$php" -r '
        echo http_build_query(["client_id" => getenv("DEPLOY_ID"), "client_secret" => getenv("DEPLOY_SECRET"), "refresh_token" => "deploy-check"]);' </dev/null \
        | curl -s --max-time 20 -H 'Accept: application/json' --data-binary @- "${base%/}/sso/verify")" || true
    case "$answer" in
        *invalid_client*) problem "MS refuses MS_CLIENT_SECRET: issue a new one (sso:app P-00N --rotate) and put it in .env" ;;
        *'"active":false'*) fact "sign-in through MS is ready" ;;
        *) problem "MS gave no usable answer to /sso/verify" ;;
    esac
}

check_server() {
    local bin ext tables code
    problems=0

    for bin in tar gzip curl flock cmp "$php"; do command -v "$bin" >/dev/null || problem "command not found: $bin"; done
    if command -v "$php" >/dev/null; then
        fact "PHP $("$php" -r 'echo PHP_VERSION;' </dev/null)"
        "$php" -r 'exit(PHP_VERSION_ID >= 80200 ? 0 : 1);' </dev/null || problem "PHP 8.2 or newer is needed (variable VPS_PHP_BIN picks another binary)"
        for ext in pdo_mysql mbstring gd fileinfo; do
            "$php" -r 'exit(extension_loaded($argv[1]) ? 0 : 1);' "$ext" </dev/null || problem "PHP extension missing: $ext"
        done
    fi
    command -v mysqldump >/dev/null || warn "mysqldump not found: no database backup before a deploy"

    [ -d "$site" ] || fail "DEPLOY_PATH does not exist on the server"
    [ -w "$site" ] || problem "DEPLOY_PATH is not writable for the SSH user"
    [ -d "$home" ] && [ -w "$home" ] || problem "the home folder of the site's owner is not writable (backups go there)"
    case "$home/" in "$site"/*) problem "the home folder is inside DEPLOY_PATH: backups would be in the site" ;; esac
    if [ ! -f "$site/.env" ]; then fail "no .env in DEPLOY_PATH: it must be the folder that holds .env, app/ and public/"; fi
    [ -r "$site/.env" ] || fail ".env cannot be read by the SSH user"
    for bin in "${CODE[@]}" public; do
        if [ -e "$site/$bin" ] && [ ! -O "$site/$bin" ] && [ "$(id -u)" != 0 ]; then
            problem "$bin belongs to another user: VPS_USER must be the owner of the site"; break
        fi
    done

    [ "$(env_value APP_ENV)" = production ] || problem ".env: APP_ENV must be production"
    [ "$(env_value APP_DEBUG)" != true ] || problem ".env: APP_DEBUG must be false"
    case "$(env_value APP_KEY)" in ""|change-me*) problem ".env: APP_KEY must be a long random string" ;; esac
    case "$(env_value REDIS_HOST)" in redis-[0-9]*) problem ".env: REDIS_HOST is the Docker name; leave it empty without Redis" ;; esac
    if [ "$(env_value DB_DRIVER)" != sqlite ]; then
        case "$(env_value DB_HOST)" in ""|mysql-[0-9]*) problem ".env: DB_HOST is the Docker name; use 127.0.0.1 or the database server" ;; esac
        # shellcheck disable=SC2016 # PHP variables
        if tables="$(DEPLOY_DB="$(env_value DB_NAME)" DEPLOY_HOST="$(env_value DB_HOST)" DEPLOY_PORT="$(env_value DB_PORT)" \
            DEPLOY_USER="$(env_value DB_USER)" DEPLOY_PASS="$(env_value DB_PASSWORD)" "$php" -r '
            try {
                $p = new PDO("mysql:host=" . getenv("DEPLOY_HOST") . ";port=" . (getenv("DEPLOY_PORT") ?: 3306) . ";dbname=" . getenv("DEPLOY_DB"), getenv("DEPLOY_USER"), getenv("DEPLOY_PASS"), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 10]);
                echo count($p->query("SHOW TABLES")->fetchAll());
            } catch (Throwable $e) { echo "error " . $e->getCode(); exit(1); }' </dev/null 2>/dev/null)"; then
            fact "database: $tables table(s)"
        else
            problem "the database in .env cannot be opened ($tables)"
        fi
    fi
    case "$(env_value APP_URL)" in
        https://example.com*|"") problem ".env: APP_URL must be the address of the site" ;;
        https://*)
            code="$(curl -sL --max-redirs 5 --max-time 20 -o /dev/null -w '%{http_code}' "$(site_url)/" </dev/null)" || true
            fact "the site answers $code now"
            check_exposed
            if [ "$sso" = yes ]; then check_sso; fi ;;
        *) problem ".env: APP_URL must start with https://" ;;
    esac
    if [ -f "$site/public/assets/version.json" ]; then fact "an installed site was found; a deploy updates it in place"
    else fact "no installed site in DEPLOY_PATH yet"; fi
    [ "$problems" -eq 0 ] || fail "$problems problem(s) on the server; nothing was changed"
    ok "server is ready"
}

backup_database() {
    [ "$(env_value DB_DRIVER)" != sqlite ] || { warn "SQLite: no database backup"; return; }
    command -v mysqldump >/dev/null || { warn "no mysqldump: no database backup"; return; }
    local cnf="$stage/.client.cnf" port password
    port="$(env_value DB_PORT)"
    password="$(env_value DB_PASSWORD | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"
    # Credentials in a private file, not on the command line where every user of the server sees them.
    (umask 077; printf '[client]\nhost="%s"\nport=%s\nuser="%s"\npassword="%s"\n' \
        "$(env_value DB_HOST)" "${port:-3306}" "$(env_value DB_USER)" "$password" > "$cnf")
    (umask 077; mysqldump --defaults-extra-file="$cnf" --single-transaction --no-tablespaces "$(env_value DB_NAME)" </dev/null | gzip > "$backup/database.sql.gz") \
        || fail "database backup failed; the site was not changed"
    rm -f "$cnf"
    ok "database backup made"
}

# Every column of database/schema.sql exists in the database (db:status compares table names only).
check_columns() {
    cat > "$stage/.columns.php" <<'PHP'
<?php
require __DIR__ . '/app/bootstrap.php';
$sql = preg_replace('/^\s*--.*$/m', '', (string) file_get_contents(App\Core\Schema::file()));
$missing = [];
foreach (explode(';', $sql) as $statement) {
    if (!preg_match('/^\s*CREATE TABLE\s+(?:IF NOT EXISTS\s+)?[`"]?(\w+)[`"]?\s*\((.*)\)/is', $statement, $m)) {
        continue;
    }
    $have = App\Core\Database::isSqlite()
        ? array_column(array_map(fn ($r) => (array) $r, App\Core\Database::select("SELECT name FROM pragma_table_info('{$m[1]}')")), 'name')
        : array_column(array_map(fn ($r) => (array) $r, App\Core\Database::select("SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{$m[1]}'")), 'name');
    $have = array_map('strtolower', $have);
    // Commas inside (10,2) or quotes do not separate columns.
    foreach (preg_split('/,(?![^()]*\))/', $m[2]) as $part) {
        if (preg_match('/^\s*[`"]?(\w+)/', $part, $c)
            && !in_array(strtoupper($c[1]), ['FOREIGN', 'PRIMARY', 'UNIQUE', 'KEY', 'INDEX', 'CONSTRAINT', 'CHECK', 'FULLTEXT'], true)
            && !in_array(strtolower($c[1]), $have, true)) {
            $missing[] = $m[1] . '.' . $c[1];
        }
    }
}
echo implode(', ', $missing);
exit($missing ? 1 : 0);
PHP
    local out
    out="$(run_php "$stage/.columns.php")" || fail "the database does not have every column the new version needs: ${out:-the check itself failed}. The site was not changed. Add them by hand; never run db:install --fresh here, it deletes all data"
    rm -f "$stage/.columns.php"
}

prepare_database() {
    if run_php "$stage/bin/console" db:status; then
        check_columns
        backup_database
    elif run_php "$stage/bin/console" db:install; then
        ok "empty database: tables created"
    else
        fail "the database cannot be reached, or it has other tables than database/schema.sql. The site was not changed. Never run db:install --fresh here, it deletes all data"
    fi
}

# Items replaced by a deploy: the code, and what the package has in public/ except uploads.
items() {
    local item
    for item in "${CODE[@]}"; do if [ -e "$1/$item" ]; then echo "$item"; fi; done
    find "$1/public" -mindepth 1 -maxdepth 1 ! -name uploads -printf 'public/%f\n'
}

swap_in() {
    local item
    items "$stage" > "$backup/items"
    swapping=1
    while IFS= read -r item; do
        mkdir -p "$(dirname "$site/$item")" "$(dirname "$backup/code/$item")"
        if [ -e "$site/$item" ]; then mv -T "$site/$item" "$backup/code/$item"; fi
        mv -T "$stage/$item" "$site/$item"
    done < "$backup/items"
    refresh
    swapping=0
}

# Puts the code of a backup back. Safe at any point of an unfinished swap.
restore() {
    local from="$1" item trash
    trash="$(mktemp -d "$state/undo.XXXXXX")"
    while IFS= read -r item; do
        if [ -e "$from/code/$item" ]; then
            mkdir -p "$(dirname "$trash/$item")"
            if [ -e "$site/$item" ]; then mv -T "$site/$item" "$trash/$item"; fi
            mv -T "$from/code/$item" "$site/$item"
        elif [ ! -e "$stage/$item" ] && [ -e "$site/$item" ]; then
            # New in that deploy: it was not there before.
            mkdir -p "$(dirname "$trash/$item")"
            mv -T "$site/$item" "$trash/$item"
        fi
    done < "$from/items"
    rm -rf "$trash"
    refresh
}

# Compiled templates and cached data never outlive the code that wrote them.
refresh() {
    find "$site/templates" -type f -exec touch {} +
    find "$site/storage/cache" -mindepth 1 ! -name .gitkeep -delete 2>/dev/null || warn "some cache files belong to another user and were left"
    if [ -n "$service" ]; then sudo -n systemctl reload "$service" </dev/null || warn "could not reload $service (sudo without a password is needed)"; fi
}

release_of() { sed -n 's/.*"release": *"\([A-Za-z0-9-]*\)".*/\1/p' | head -n 1; }

# The site answers through its public address, from the code that was just put in place.
site_works() {
    local url try want got expected="" actual
    url="$(site_url)"
    want="$(cat "$site/public/assets/version.json" 2>/dev/null || true)"
    # Code from before release.json has no release to compare.
    if [ -f "$site/release.json" ]; then expected="$(release_of < "$site/release.json")"; fi
    for try in 1 2 3 4 5; do
        [ "$try" = 1 ] || sleep 3
        got="$(curl -fsS --max-time 20 "$url/assets/version.json?t=$release-$try" </dev/null)" || continue
        [ "$got" = "$want" ] || { echo "the web server serves other files than DEPLOY_PATH/public"; continue; }
        if [ -n "$expected" ]; then
            actual="$(curl -fsS --max-time 20 -H 'Cache-Control: no-cache' "$url/api/health?t=$release-$try" </dev/null | release_of)" || actual=""
            if [ "$actual" != "$expected" ]; then echo "/api/health: expected release $expected, got ${actual:-none}"; continue; fi
        fi
        curl -fsSL --max-redirs 5 --max-time 20 -o /dev/null "$url/" </dev/null || continue
        ok "the site answers${expected:+ with release $expected}"
        return 0
    done
    return 1
}

backups() { find "$state/backups" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' 2>/dev/null | LC_ALL=C sort -r; }

finish() {
    local code=$?
    trap - EXIT HUP INT TERM
    set +e
    if [ "${swapping:-0}" = 1 ]; then
        echo "::error title=Server::stopped while files were being replaced; putting the old code back"
        swapping=0
        restore "$backup"
        keep=0
    fi
    rm -f "$package"
    rm -rf "$stage"
    if [ "${keep:-0}" != 1 ]; then rm -rf "$backup"; fi
    exit "$code"
}

deploy() {
    local dir old
    package="$HOME/.deploy-incoming/$release.tar.gz"
    stage="$state/new-$release" backup="$state/backups/$release"
    trap finish EXIT
    trap 'exit 1' HUP INT TERM
    check_server
    [ -s "$package" ] || fail "the package was not uploaded"

    (umask 077; mkdir -p "$state/backups")
    mkdir -p "$stage" "$backup/code"
    tar -xzf "$package" -C "$stage" --no-same-owner
    [ -f "$stage/public/index.php" ] && [ -f "$stage/vendor/autoload.php" ] && [ -f "$stage/public/assets/version.json" ] || fail "the package is incomplete"
    [ "$sso" = no ] || [ -f "$stage/private/ms-connect/src/MsClient.php" ] || fail "the package has no MS-Connect"
    # The new code is tried with the real .env and storage before it replaces anything.
    for dir in cache logs db uploads; do mkdir -p "$site/storage/$dir"; done
    mkdir -p "$site/public/uploads"
    for dir in storage/.htaccess public/uploads/.htaccess; do
        if [ -f "$stage/$dir" ] && [ ! -e "$site/$dir" ]; then cp "$stage/$dir" "$site/$dir"; fi
    done
    rm -rf "$stage/storage"
    ln -s "$site/storage" "$stage/storage"
    ln -s "$site/.env" "$stage/.env"
    if [ "$(id -u)" = 0 ]; then
        chown -Rh "$owner:" "$state"
        chown "$owner:" "$site/storage" "$site"/storage/{cache,logs,db,uploads} "$site/public" "$site/public/uploads"
    fi
    prepare_database
    printf '{"release":"%s","number":"%s","commit":"%s","run_id":"%s","deployed_at":"%s"}\n' \
        "$marker" "$number" "$commit" "$run_id" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$stage/release.json"

    keep=1
    swap_in
    if ! site_works; then
        if [ -s "$backup/code/public/index.php" ]; then
            restore "$backup"
            keep=0
            if site_works; then fail "the site did not answer with the new version; the old version is back and answers"; fi
            fail "the site did not answer with the new version; the old code is back but the site still does not answer"
        fi
        fail "first install is in place but the site does not answer: check DNS, HTTPS and that the web root is DEPLOY_PATH/public, then deploy again"
    fi
    backups | tail -n +$((KEEP_BACKUPS + 1)) | while IFS= read -r old; do rm -rf "${state:?}/backups/$old"; done
    fact "deployed: release $marker, number $number"
}

rollback() {
    local last
    last="$(backups | head -n 1)"
    [ -n "$last" ] || fail "there is no earlier version"
    package="" stage="$state/none" backup="$state/backups/$last" keep=1
    [ -s "$backup/code/public/index.php" ] || fail "the last deploy was the first install: there is nothing to go back to"
    restore "$backup"
    # Its database dump stays; the code has moved back into the site.
    if [ -f "$backup/database.sql.gz" ]; then mv "$backup/database.sql.gz" "$state/database-$last.sql.gz"; fi
    rm -rf "$backup"
    site_works || fail "the earlier version is back but the site does not answer"
    fact "back on the version before $last (the database was not changed)"
}

# Everything is in functions and starts on the last line: bash has read the whole script from SSH before it runs anything.
main() {
    action="$1" site="$2" php="$3" sso="${4:-no}" release="${5:-}" marker="${6:-}" commit="${7:-}" number="${8:-}" run_id="${9:-}" service="${10:-}"
    umask 022
    owner="$(id -un)"
    if [ "$(id -u)" = 0 ] && [ -e "$site" ]; then owner="$(stat -c %U "$site")"; fi
    home="$(getent passwd "$owner" | cut -d: -f6)"
    state="$home/.deploy/$(basename "$site")"
    case "$action" in
        check) check_server ;;
        deploy|rollback)
            (umask 077; mkdir -p "$state")
            exec 9> "$state/lock"
            flock -n 9 || fail "another deploy is running"
            "$action" ;;
        *) fail "unknown action: $action" ;;
    esac
}
main "$@"
