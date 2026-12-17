#!/bin/sh
# Sandbox tests for av5-backup / av5-autobackup: mock sysupgrade,
# date and uci via PATH, point AV5_BACKUP_DIR at a temp dir.
# Covers lock contention/stale-steal, verified create (empty,
# garbage and entry-less tar rejected), clock-repeat naming,
# hold recovery, prune, and restore-latest pre-backup ordering.
set -u
cd "$(dirname "$0")/.." || exit 1
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fail=0
note() { echo "backup test: $1"; }
bad() { echo "FAIL $1"; fail=1; }

export MOCK_LOG="$TMP/sysupgrade.log"
export MOCK_MODE="$TMP/mode"
export MOCK_CONTENT="$TMP/content"
export MOCK_DATE_FILE="$TMP/date"
export MOCK_RESTORED="$TMP/restored"
export MOCK_STAGE="$TMP/stage"
export MOCK_BIN_RC="$TMP/bin-rc"
export MOCK_BIN_LOG="$TMP/bin.log"
export REAL_DATE=$(command -v date)
mkdir -p "$TMP/bin" "$MOCK_STAGE"

cat > "$TMP/bin/sysupgrade" <<'MOCK'
#!/bin/sh
echo "sysupgrade $*" >> "$MOCK_LOG"
mode=$(cat "$MOCK_MODE" 2>/dev/null || echo ok)
case "$1" in
-b)
	case "$mode" in
	fail-b) echo partial > "$2"; exit 1 ;;
	empty) : > "$2"; exit 0 ;;
	garbage) echo not-a-tar > "$2"; exit 0 ;;
	emptytar) tar -czf "$2" -T /dev/null; exit 0 ;;
	slow-b) sleep 2 ;;
	esac
	mkdir -p "$MOCK_STAGE/etc/config"
	cp "$MOCK_CONTENT" "$MOCK_STAGE/etc/config/mock"
	tar -czf "$2" -C "$MOCK_STAGE" etc
	;;
-r)
	[ "$mode" = fail-r ] && exit 1
	tar -xzOf "$2" etc/config/mock > "$MOCK_RESTORED" 2>/dev/null
	;;
*) exit 1 ;;
esac
MOCK

cat > "$TMP/bin/date" <<'MOCK'
#!/bin/sh
if [ -f "$MOCK_DATE_FILE" ]; then cat "$MOCK_DATE_FILE"; else "$REAL_DATE" "$@"; fi
MOCK

cat > "$TMP/bin/uci" <<'MOCK'
#!/bin/sh
echo "${MOCK_UCI_ENABLED:-1}"
MOCK

cat > "$TMP/bin/fake-backup" <<'MOCK'
#!/bin/sh
echo "fake-backup $*" >> "$MOCK_BIN_LOG"
exit "$(cat "$MOCK_BIN_RC" 2>/dev/null || echo 0)"
MOCK
chmod +x "$TMP/bin/"*

DIR=
new_case() {
	DIR="$TMP/$1/backups"
	mkdir -p "$TMP/$1"
	echo ok > "$MOCK_MODE"
	echo 20260101000000 > "$MOCK_DATE_FILE"
	echo v1 > "$MOCK_CONTENT"
	: > "$MOCK_LOG"
	rm -f "$MOCK_RESTORED"
}
run() { # av5-backup args...; sets OUT and RC
	OUT=$(AV5_BACKUP_DIR="$DIR" PATH="$TMP/bin:$PATH" \
		sh files/usr/bin/av5-backup "$@" 2>&1)
	RC=$?
}
count() { ls "$DIR"/config-*.tar.gz 2>/dev/null | wc -l | tr -d ' '; }
content_of() { tar -xzOf "$1" etc/config/mock 2>/dev/null; }
make_backup() { # path content
	mkdir -p "$MOCK_STAGE/etc/config"
	echo "$2" > "$MOCK_STAGE/etc/config/mock"
	tar -czf "$1" -C "$MOCK_STAGE" etc
}
expect_rc() { [ "$RC" = "$2" ] || bad "$1 rc=$RC want $2 ($OUT)"; }
expect_count() { [ "$(count)" = "$2" ] || bad "$1 count=$(count) want $2"; }
expect_clean() { # no hold, lock or .part left behind
	[ ! -e "$DIR.hold" ] || bad "$1 hold left behind"
	[ ! -e "$DIR.lock" ] || bad "$1 lock left behind"
	ls "$DIR"/.config-*.part >/dev/null 2>&1 && bad "$1 .part left behind"
}

# case 0: production defaults unchanged, syntax ok
sh -n files/usr/bin/av5-backup || bad "case0 av5-backup syntax"
sh -n files/usr/bin/av5-autobackup || bad "case0 av5-autobackup syntax"
grep -qF 'DIR=/overlay/av5-backups' files/usr/bin/av5-backup \
	|| bad "case0 default DIR changed"
grep -qF '/overlay/av5-backups.hold' files/usr/bin/av5-backup \
	|| bad "case0 default HOLD changed"
grep -qF '/usr/bin/av5-backup create' files/usr/bin/av5-autobackup \
	|| bad "case0 autobackup delegation changed"

# case 1: create ok, verified, 600, list
new_case c1
run create; expect_rc c1 0; expect_count c1 1; expect_clean c1
f="$DIR/config-20260101000000.tar.gz"
[ -f "$f" ] || bad "c1 expected file missing"
[ "$(content_of "$f")" = v1 ] || bad "c1 content"
[ "$(stat -c %a "$f" 2>/dev/null)" = 600 ] || bad "c1 mode not 600"
run list; expect_rc c1-list 0
echo "$OUT" | grep -qF "$f" || bad "c1 list missing file"
echo "$OUT" | grep -qF '(end of list)' || bad "c1 list end marker"

# case 2: clock repeats: same timestamp never overwrites
new_case c2
run create; expect_rc c2a 0
echo v2 > "$MOCK_CONTENT"; run create; expect_rc c2b 0
echo v3 > "$MOCK_CONTENT"; run create; expect_rc c2c 0
expect_count c2 3; expect_clean c2
[ "$(content_of "$DIR/config-20260101000000.tar.gz")" = v1 ] || bad "c2 first overwritten"
[ "$(content_of "$DIR/config-20260101000000-1.tar.gz")" = v2 ] || bad "c2 second content"
[ "$(content_of "$DIR/config-20260101000000-2.tar.gz")" = v3 ] || bad "c2 third content"

# case 3: sysupgrade -b fails: nonzero, existing backup untouched
new_case c3
run create; expect_rc c3-seed 0
echo fail-b > "$MOCK_MODE"
run create; [ "$RC" != 0 ] || bad "c3 rc=0 on sysupgrade failure"
expect_count c3 1; expect_clean c3
[ "$(content_of "$DIR/config-20260101000000.tar.gz")" = v1 ] || bad "c3 existing damaged"

# case 4: empty / garbage / entry-less tar all rejected, existing kept
for mode in empty garbage emptytar; do
	new_case "c4-$mode"
	run create; expect_rc "c4-$mode-seed" 0
	echo "$mode" > "$MOCK_MODE"
	echo 20260102000000 > "$MOCK_DATE_FILE"
	run create; [ "$RC" != 0 ] || bad "c4-$mode rc=0 on bad tar"
	expect_count "c4-$mode" 1; expect_clean "c4-$mode"
	[ "$(content_of "$DIR/config-20260101000000.tar.gz")" = v1 ] \
		|| bad "c4-$mode existing damaged"
done

# case 5: live lock: create/restore exit 2, list still works
new_case c5
run create; expect_rc c5-seed 0
mkdir -p "$DIR.lock"
echo $$ > "$DIR.lock/pid"
cat /proc/sys/kernel/random/boot_id > "$DIR.lock/boot_id"
run create; expect_rc c5-create-locked 2; expect_count c5 1
run restore-latest; expect_rc c5-restore-locked 2
grep -q 'sysupgrade -r' "$MOCK_LOG" && bad "c5 restore ran under lock"
run list; expect_rc c5-list 0
rm -rf "$DIR.lock"

# case 6: stale lock, dead pid: stolen, create succeeds
new_case c6
dead=999999
while [ -d "/proc/$dead" ]; do dead=$((dead - 1)); done
mkdir -p "$DIR" "$DIR.lock"
echo "$dead" > "$DIR.lock/pid"
cat /proc/sys/kernel/random/boot_id > "$DIR.lock/boot_id"
run create; expect_rc c6 0; expect_count c6 1; expect_clean c6

# case 7: stale lock, live pid but foreign boot id (reboot reuse)
new_case c7
mkdir -p "$DIR" "$DIR.lock"
echo $$ > "$DIR.lock/pid"
echo 00000000-0000-0000-0000-000000000000 > "$DIR.lock/boot_id"
run create; expect_rc c7 0; expect_count c7 1; expect_clean c7

# case 8: real concurrency: second create gets rc 2, first wins
new_case c8
echo slow-b > "$MOCK_MODE"
( AV5_BACKUP_DIR="$DIR" PATH="$TMP/bin:$PATH" \
	sh files/usr/bin/av5-backup create > "$TMP/c8.out" 2>&1
  echo $? > "$TMP/c8.rc" ) &
bg=$!
i=0
while [ ! -d "$DIR.lock" ] && [ "$i" -lt 50 ]; do sleep 0.1; i=$((i + 1)); done
[ -d "$DIR.lock" ] || bad "c8 lock never appeared"
run create; expect_rc c8-second 2
wait "$bg"
[ "$(cat "$TMP/c8.rc")" = 0 ] || bad "c8 first rc=$(cat "$TMP/c8.rc")"
expect_count c8 1; expect_clean c8

# case 9: prune keeps newest 4 by mtime
new_case c9
i=1
while [ "$i" -le 5 ]; do
	echo "2026010${i}000000" > "$MOCK_DATE_FILE"
	echo "v$i" > "$MOCK_CONTENT"
	run create; expect_rc "c9-$i" 0
	touch -d "@$((1700000000 + i * 60))" "$DIR/config-2026010${i}000000.tar.gz"
	i=$((i + 1))
done
expect_count c9 4; expect_clean c9
[ ! -e "$DIR/config-20260101000000.tar.gz" ] || bad "c9 oldest not pruned"
[ -e "$DIR/config-20260105000000.tar.gz" ] || bad "c9 newest pruned"

# case 10: clock stepped back: just-created survives prune (5 kept),
# next create prunes the previous extra back to 5
new_case c10
mkdir -p "$DIR"
i=1
while [ "$i" -le 4 ]; do
	make_backup "$DIR/config-2100010${i}000000.tar.gz" "future$i"
	touch -d "@$((4102444800 + i * 60))" "$DIR/config-2100010${i}000000.tar.gz"
	i=$((i + 1))
done
echo 20260101000000 > "$MOCK_DATE_FILE"; echo now1 > "$MOCK_CONTENT"
run create; expect_rc c10a 0; expect_count c10 5
[ -e "$DIR/config-20260101000000.tar.gz" ] || bad "c10 just-created pruned"
echo 20260102000000 > "$MOCK_DATE_FILE"; echo now2 > "$MOCK_CONTENT"
run create; expect_rc c10b 0; expect_count c10 5
[ -e "$DIR/config-20260102000000.tar.gz" ] || bad "c10 second just-created pruned"
[ ! -e "$DIR/config-20260101000000.tar.gz" ] || bad "c10 previous extra not pruned"

# case 11: restore-latest: verify, pre-backup, then restore target
new_case c11
echo old-config > "$MOCK_CONTENT"
run create; expect_rc c11-seed 0
touch -d @1700000000 "$DIR/config-20260101000000.tar.gz"
: > "$MOCK_LOG"
echo current-config > "$MOCK_CONTENT"
echo 20260202000000 > "$MOCK_DATE_FILE"
run restore-latest; expect_rc c11 0; expect_clean c11
expect_count c11 2
[ "$(cat "$MOCK_RESTORED" 2>/dev/null)" = old-config ] || bad "c11 restored wrong file"
[ "$(content_of "$DIR/config-20260202000000.tar.gz")" = current-config ] \
	|| bad "c11 pre-restore backup content"
b_line=$(grep -n 'sysupgrade -b' "$MOCK_LOG" | head -1 | cut -d: -f1)
r_line=$(grep -n 'sysupgrade -r' "$MOCK_LOG" | head -1 | cut -d: -f1)
[ -n "$b_line" ] && [ -n "$r_line" ] && [ "$b_line" -lt "$r_line" ] \
	|| bad "c11 pre-backup not before restore"

# case 12: corrupt or empty latest: no pre-backup, no restore
for kind in garbage empty; do
	new_case "c12-$kind"
	run create; expect_rc "c12-$kind-seed" 0
	touch -d @1700000000 "$DIR/config-20260101000000.tar.gz"
	if [ "$kind" = garbage ]; then
		echo junk > "$DIR/config-20990101000000.tar.gz"
	else
		: > "$DIR/config-20990101000000.tar.gz"
	fi
	touch -d @1800000000 "$DIR/config-20990101000000.tar.gz"
	: > "$MOCK_LOG"
	run restore-latest; [ "$RC" != 0 ] || bad "c12-$kind rc=0"
	[ -s "$MOCK_LOG" ] && bad "c12-$kind sysupgrade called"
	expect_count "c12-$kind" 2; expect_clean "c12-$kind"
done

# case 13: restore with no backup / bad usage
new_case c13
run restore-latest; [ "$RC" != 0 ] || bad "c13 rc=0 with no backup"
[ -s "$MOCK_LOG" ] && bad "c13 sysupgrade called"
run bogus; [ "$RC" != 0 ] || bad "c13 usage rc=0"
run list; expect_rc c13-list 0

# case 14: pre-restore backup fails: restore aborted, target intact
new_case c14
echo old-config > "$MOCK_CONTENT"
run create; expect_rc c14-seed 0
: > "$MOCK_LOG"
echo fail-b > "$MOCK_MODE"
run restore-latest; [ "$RC" != 0 ] || bad "c14 rc=0"
grep -q 'sysupgrade -r' "$MOCK_LOG" && bad "c14 restore ran after failed pre-backup"
expect_count c14 1; expect_clean c14
[ "$(content_of "$DIR/config-20260101000000.tar.gz")" = old-config ] \
	|| bad "c14 target damaged"

# case 15: sysupgrade -r fails: nonzero, pre-backup + target kept
new_case c15
echo old-config > "$MOCK_CONTENT"
run create; expect_rc c15-seed 0
touch -d @1700000000 "$DIR/config-20260101000000.tar.gz"
echo current-config > "$MOCK_CONTENT"
echo 20260202000000 > "$MOCK_DATE_FILE"
echo fail-r > "$MOCK_MODE"
run restore-latest; [ "$RC" != 0 ] || bad "c15 rc=0"
expect_count c15 2; expect_clean c15
[ "$(content_of "$DIR/config-20260202000000.tar.gz")" = current-config ] \
	|| bad "c15 pre-restore backup lost"

# case 16: interrupted create recovery (hold + stale .part) on create
new_case c16
mkdir -p "$DIR" "$DIR.hold"
make_backup "$DIR.hold/config-20200101000000.tar.gz" held
echo stale > "$DIR/.config-4242.part"
run create; expect_rc c16 0; expect_count c16 2; expect_clean c16
[ "$(content_of "$DIR/config-20200101000000.tar.gz")" = held ] \
	|| bad "c16 held backup not recovered"

# case 17: hold recovery on restore-latest (target only in HOLD)
new_case c17
mkdir -p "$DIR" "$DIR.hold"
make_backup "$DIR.hold/config-20200101000000.tar.gz" held-target
echo current-config > "$MOCK_CONTENT"
run restore-latest; expect_rc c17 0; expect_clean c17
expect_count c17 2
[ "$(cat "$MOCK_RESTORED" 2>/dev/null)" = held-target ] \
	|| bad "c17 restored wrong file"

# case 18: hold/DIR name clash: both copies survive recovery
new_case c18
mkdir -p "$DIR" "$DIR.hold"
make_backup "$DIR/config-20200101000000.tar.gz" dir-version
make_backup "$DIR.hold/config-20200101000000.tar.gz" hold-version
run create; expect_rc c18 0; expect_clean c18
[ "$(content_of "$DIR/config-20200101000000.tar.gz")" = dir-version ] \
	|| bad "c18 DIR copy overwritten"
[ "$(content_of "$DIR/config-20200101000000-recovered1.tar.gz")" = hold-version ] \
	|| bad "c18 HOLD copy lost"

# case 19: restore with future-mtime backups: pre-backup not pruned
new_case c19
mkdir -p "$DIR"
i=1
while [ "$i" -le 4 ]; do
	make_backup "$DIR/config-2100010${i}000000.tar.gz" "future$i"
	touch -d "@$((4102444800 + i * 60))" "$DIR/config-2100010${i}000000.tar.gz"
	i=$((i + 1))
done
echo current-config > "$MOCK_CONTENT"
run restore-latest; expect_rc c19 0; expect_clean c19
expect_count c19 5
[ "$(cat "$MOCK_RESTORED" 2>/dev/null)" = future4 ] || bad "c19 restored wrong file"
[ "$(content_of "$DIR/config-20260101000000.tar.gz")" = current-config ] \
	|| bad "c19 pre-restore backup pruned or wrong"

# case 20: av5-autobackup gating and rc mapping
new_case c20
: > "$MOCK_BIN_LOG"; echo 0 > "$MOCK_BIN_RC"
OUT=$(MOCK_UCI_ENABLED=0 AV5_BACKUP_BIN="$TMP/bin/fake-backup" \
	PATH="$TMP/bin:$PATH" sh files/usr/bin/av5-autobackup 2>&1); RC=$?
expect_rc c20-disabled 0
[ -s "$MOCK_BIN_LOG" ] && bad "c20 backup ran while disabled"
OUT=$(MOCK_UCI_ENABLED=1 AV5_BACKUP_BIN="$TMP/bin/fake-backup" \
	PATH="$TMP/bin:$PATH" sh files/usr/bin/av5-autobackup 2>&1); RC=$?
expect_rc c20-ok 0
grep -q 'fake-backup create' "$MOCK_BIN_LOG" || bad "c20 create not delegated"
echo 2 > "$MOCK_BIN_RC"
OUT=$(MOCK_UCI_ENABLED=1 AV5_BACKUP_BIN="$TMP/bin/fake-backup" \
	PATH="$TMP/bin:$PATH" sh files/usr/bin/av5-autobackup 2>&1); RC=$?
expect_rc c20-locked-skip 0
echo 1 > "$MOCK_BIN_RC"
OUT=$(MOCK_UCI_ENABLED=1 AV5_BACKUP_BIN="$TMP/bin/fake-backup" \
	PATH="$TMP/bin:$PATH" sh files/usr/bin/av5-autobackup 2>&1); RC=$?
expect_rc c20-real-failure 1

[ "$fail" = 0 ] && note "all cases OK" || note "FAILURES"
exit $fail
