#!/bin/bash
# codex-gate.sh - operator-invoked Codex CLI bridge.
# Phase 5 Task #2 candidate. Codex remains binding planner/reviewer/blocker;
# the wrapper invokes; it does not interpret. Verdict text lives in the
# transcript directory's last-message.txt - read it manually.
#
# See ~/AI-Brain/Obsidian-Vault/AI Setup/Helper Validation Harness.md for M1
# (failure-path stdout=0) and M2 (runtime-fragment self-lint, N/A here).

set -u

WRAPPER_NAME="codex-gate"
TIMEOUT_SECONDS=600
TRANSCRIPT_ROOT="${HOME}/AI-Brain/codex-gate-transcripts"
DOGFOOD_LINT="${HOME}/AI-Agent-Setup/scripts/codex-prompt-lint.sh"
CODEX_CMD="codex"

usage() {
    cat >&2 <<EOF
Usage: ${WRAPPER_NAME}.sh -f <packet-file> -t <task-slug> [-h]

Operator-invoked Codex CLI bridge. Submits a file-referenced packet to
\`codex exec\` with read-only sandbox, never approval mode, ephemeral session.
Captures transcript to ${TRANSCRIPT_ROOT}/<ISO8601>-<slug>/.

Wrapper rc=0 on successful codex-cli completion; verdict text lives in
last-message.txt inside the transcript directory - read it manually.

Options:
  -f <file>   Required. Path to .md packet file (regular file, non-empty).
  -t <slug>   Required. Kebab-case slug, matches ^[a-z0-9-]{3,40}\$.
  -h          Print this help and exit 0.

Exit codes:
   0  codex-cli ran to completion; transcript artifacts written.
   1  codex-cli errored (non-zero rc from codex exec).
   2  precondition failure (usage, missing packet, dogfood-lint failed, etc.).
   3  timeout (${TIMEOUT_SECONDS}s hard cap fired).
EOF
}

die() {
    # All wrapper-emitted error messages go to stderr; stdout stays 0 bytes
    # on every documented failure-path rc (M1 compliance).
    printf '%s\n' "${WRAPPER_NAME}: $*" >&2
}

json_escape() {
    # Escape backslash and double-quote for safe inclusion in JSON string context.
    printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'
}

# ---------- Argument parsing ----------
PACKET_FILE=""
TASK_SLUG=""

while getopts ":f:t:h" opt; do
    case "$opt" in
        f) PACKET_FILE="$OPTARG" ;;
        t) TASK_SLUG="$OPTARG" ;;
        h) usage; exit 0 ;;
        :)
            die "option -${OPTARG} requires an argument"
            usage
            exit 2
            ;;
        \?)
            die "unknown option -${OPTARG}"
            usage
            exit 2
            ;;
    esac
done
shift $((OPTIND - 1))

if [ "$#" -gt 0 ]; then
    die "unexpected positional argument: $1"
    usage
    exit 2
fi

# ---------- Precondition checks (all rc=2 failure paths) ----------
if [ -z "$PACKET_FILE" ]; then
    die "missing required option -f <packet-file>"
    usage
    exit 2
fi

if [ -z "$TASK_SLUG" ]; then
    die "missing required option -t <task-slug>"
    usage
    exit 2
fi

# Strict kebab-case slug, 3-40 chars
if ! printf '%s' "$TASK_SLUG" | grep -qE '^[a-z0-9-]{3,40}$'; then
    die "task slug must match ^[a-z0-9-]{3,40}\$ (kebab-case): got '$TASK_SLUG'"
    exit 2
fi

# Packet file checks
if [ ! -e "$PACKET_FILE" ]; then
    die "packet file does not exist: $PACKET_FILE"
    exit 2
fi

if [ -L "$PACKET_FILE" ]; then
    die "packet file is a symlink (not allowed): $PACKET_FILE"
    exit 2
fi

if [ ! -f "$PACKET_FILE" ]; then
    die "packet file is not a regular file: $PACKET_FILE"
    exit 2
fi

if [ ! -r "$PACKET_FILE" ]; then
    die "packet file is not readable: $PACKET_FILE"
    exit 2
fi

if [ ! -s "$PACKET_FILE" ]; then
    die "packet file is empty: $PACKET_FILE"
    exit 2
fi

case "$PACKET_FILE" in
    *.md) ;;
    *)
        die "packet file must end in .md: $PACKET_FILE"
        exit 2
        ;;
esac

# Codex binary
if ! command -v "$CODEX_CMD" >/dev/null 2>&1; then
    die "codex binary not found on PATH"
    exit 2
fi

# Timeout mechanism: coreutils 'timeout' (or 'gtimeout') if present, else
# bash-builtin background+watchdog+sentinel fallback. Both enforce the
# TIMEOUT_SECONDS hard cap; the fallback works on stock macOS where the
# coreutils 'timeout' binary is not installed by default.
if command -v timeout >/dev/null 2>&1; then
    TIMEOUT_KIND="coreutils"
    TIMEOUT_CMD="timeout"
elif command -v gtimeout >/dev/null 2>&1; then
    TIMEOUT_KIND="coreutils"
    TIMEOUT_CMD="gtimeout"
else
    TIMEOUT_KIND="builtin"
    TIMEOUT_CMD=""
fi

# Dogfood-lint helper
if [ ! -x "$DOGFOOD_LINT" ]; then
    die "dogfood lint helper missing or not executable: $DOGFOOD_LINT"
    exit 2
fi

# Dogfood-lint preflight on the packet itself
LINT_OUTPUT=$("$DOGFOOD_LINT" -f "$PACKET_FILE" 2>&1)
LINT_RC=$?
if [ "$LINT_RC" -ne 0 ]; then
    die "packet failed dogfood-lint (rc=${LINT_RC}); refusing submission"
    printf '%s\n' "$LINT_OUTPUT" >&2
    exit 2
fi

# Transcript root
if ! mkdir -p "$TRANSCRIPT_ROOT" 2>/dev/null; then
    die "cannot create transcript root: $TRANSCRIPT_ROOT"
    exit 2
fi

if [ ! -w "$TRANSCRIPT_ROOT" ]; then
    die "transcript root not writable: $TRANSCRIPT_ROOT"
    exit 2
fi

# ---------- Per-gate transcript directory ----------
# ISO8601 UTC, filesystem-safe: YYYY-MM-DDTHHMMSSZ
TIMESTAMP=$(date -u '+%Y-%m-%dT%H%M%SZ')
GATE_DIR="${TRANSCRIPT_ROOT}/${TIMESTAMP}-${TASK_SLUG}"

if ! mkdir -p "$GATE_DIR" 2>/dev/null; then
    die "cannot create gate directory: $GATE_DIR"
    exit 2
fi

# Packet SHA-256
if command -v shasum >/dev/null 2>&1; then
    PACKET_SHA=$(shasum -a 256 "$PACKET_FILE" | awk '{print $1}')
elif command -v sha256sum >/dev/null 2>&1; then
    PACKET_SHA=$(sha256sum "$PACKET_FILE" | awk '{print $1}')
else
    PACKET_SHA="unavailable"
fi

# Codex version
CODEX_VERSION=$("$CODEX_CMD" --version 2>/dev/null | head -n1)
if [ -z "$CODEX_VERSION" ]; then
    CODEX_VERSION="unknown"
fi

# Output file paths
LAST_MESSAGE="${GATE_DIR}/last-message.txt"
EVENTS_FILE="${GATE_DIR}/events.jsonl"
STDERR_FILE="${GATE_DIR}/stderr.log"
META_FILE="${GATE_DIR}/meta.json"

# ---------- Codex command (file-referenced via stdin redirection) ----------
# Canonical safe invocation confirmed in Phase 5 Task #2 read-only discovery:
# read-only sandbox, never approval, ephemeral session, no git repo check,
# color stripped, JSONL events, last-message captured to a separate file.
# Prompt is '-' (stdin); packet is fed via < $PACKET_FILE on the invocation.
CODEX_ARGS=(
    "-a" "never"
    "exec"
    "--skip-git-repo-check"
    "--ephemeral"
    "-s" "read-only"
    "--color" "never"
    "--json"
    "-o" "$LAST_MESSAGE"
    "-"
)

# Operator-visible: echo the command and transcript path to stderr.
printf '%s\n' "${WRAPPER_NAME}: invoking ${CODEX_CMD} (timeout ${TIMEOUT_SECONDS}s via ${TIMEOUT_KIND}):" >&2
printf '%s\n' "  ${CODEX_CMD} ${CODEX_ARGS[*]} < ${PACKET_FILE}" >&2
printf '%s\n' "${WRAPPER_NAME}: transcript directory: ${GATE_DIR}" >&2

# ---------- Invoke codex exec ----------
START_EPOCH=$(date '+%s')

case "$TIMEOUT_KIND" in
    coreutils)
        "$TIMEOUT_CMD" "$TIMEOUT_SECONDS" "$CODEX_CMD" "${CODEX_ARGS[@]}" \
            < "$PACKET_FILE" \
            > "${EVENTS_FILE}.tmp" \
            2> "${STDERR_FILE}.tmp"
        CODEX_RC=$?
        ;;
    builtin)
        # Bash-builtin timeout via background + watchdog + sentinel.
        # The watchdog only touches the sentinel if its kill succeeds (i.e.,
        # codex was still alive); sentinel presence after wait indicates the
        # timeout fired (more robust than guessing from rc=143/137).
        TIMEOUT_SENTINEL="${GATE_DIR}/.timeout-fired"
        "$CODEX_CMD" "${CODEX_ARGS[@]}" \
            < "$PACKET_FILE" \
            > "${EVENTS_FILE}.tmp" \
            2> "${STDERR_FILE}.tmp" &
        CMD_PID=$!
        (
            # Detach inherited stdout/stderr/stdin so the watchdog (and any
            # orphaned `sleep` child it leaves behind on early codex completion)
            # does not hold the parent's pipe FDs open. Without this, callers
            # using command-substitution `$(codex-gate.sh ...)` hang until the
            # orphan sleep eventually exits, even after the wrapper has finished.
            exec >/dev/null 2>/dev/null </dev/null
            sleep "$TIMEOUT_SECONDS"
            if kill -TERM "$CMD_PID" 2>/dev/null; then
                : > "$TIMEOUT_SENTINEL"
                sleep 1
                kill -KILL "$CMD_PID" 2>/dev/null
            fi
        ) &
        WATCHDOG_PID=$!
        wait "$CMD_PID" 2>/dev/null
        CODEX_RAW_RC=$?
        kill "$WATCHDOG_PID" 2>/dev/null
        wait "$WATCHDOG_PID" 2>/dev/null
        if [ -f "$TIMEOUT_SENTINEL" ]; then
            CODEX_RC=124
            rm -f "$TIMEOUT_SENTINEL"
        else
            CODEX_RC=$CODEX_RAW_RC
        fi
        ;;
esac

END_EPOCH=$(date '+%s')
DURATION=$((END_EPOCH - START_EPOCH))

# Translate codex-cli rc to wrapper rc; verdict text is NEVER derived from rc.
TIMEOUT_FIRED="false"
if [ "$CODEX_RC" -eq 124 ]; then
    WRAPPER_RC=3
    TIMEOUT_FIRED="true"
elif [ "$CODEX_RC" -ne 0 ]; then
    WRAPPER_RC=1
else
    WRAPPER_RC=0
fi

# ---------- Atomic rename of output files ----------
if [ -f "${EVENTS_FILE}.tmp" ]; then
    mv -f "${EVENTS_FILE}.tmp" "$EVENTS_FILE" 2>/dev/null || true
fi
if [ -f "${STDERR_FILE}.tmp" ]; then
    mv -f "${STDERR_FILE}.tmp" "$STDERR_FILE" 2>/dev/null || true
fi

# ---------- Write meta.json last (completeness signal) ----------
META_TMP="${META_FILE}.tmp"
{
    printf '{\n'
    printf '  "timestamp_utc": "%s",\n'    "$(json_escape "$TIMESTAMP")"
    printf '  "task_slug": "%s",\n'        "$(json_escape "$TASK_SLUG")"
    printf '  "packet_path": "%s",\n'      "$(json_escape "$PACKET_FILE")"
    printf '  "packet_sha256": "%s",\n'    "$(json_escape "$PACKET_SHA")"
    printf '  "codex_version": "%s",\n'    "$(json_escape "$CODEX_VERSION")"
    printf '  "codex_command": "%s",\n'    "$(json_escape "${CODEX_CMD} ${CODEX_ARGS[*]}")"
    printf '  "wrapper_rc": %d,\n'         "$WRAPPER_RC"
    printf '  "codex_cli_rc": %d,\n'       "$CODEX_RC"
    printf '  "duration_seconds": %d,\n'   "$DURATION"
    printf '  "timeout_fired": %s,\n'      "$TIMEOUT_FIRED"
    printf '  "timeout_mechanism": "%s"\n' "$(json_escape "$TIMEOUT_KIND")"
    printf '}\n'
} > "$META_TMP"
mv -f "$META_TMP" "$META_FILE" 2>/dev/null || true

# ---------- Emit result block (rc=0 only; failure paths keep stdout=0) ----------
case "$WRAPPER_RC" in
    0)
        printf 'transcript directory: %s\n' "$GATE_DIR"
        printf 'verdict file: %s\n'         "$LAST_MESSAGE"
        printf 'codex-cli rc: %d\n'         "$CODEX_RC"
        printf 'duration: %ds\n'            "$DURATION"
        ;;
    1)
        die "codex-cli returned non-zero rc=${CODEX_RC}; partial transcript at: $GATE_DIR"
        ;;
    3)
        die "timeout fired after ${TIMEOUT_SECONDS}s; partial transcript at: $GATE_DIR"
        ;;
esac

exit "$WRAPPER_RC"
