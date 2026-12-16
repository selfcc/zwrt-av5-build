#!/bin/sh
set -u
cd "$(dirname "$0")/.." || exit 1
HOOK=files/lib/preinit/86_av5_pon_project
boot_hook_add() { :; }
. "$HOOK"
T=$(mktemp -d)
fail=0
run_case() { # name marker cfg_content expected
  name=$1; marker=$2; cfg=$3; want=$4
  rm -rf "$T"; mkdir -p "$T/modules.d"
  printf 'npu-pon disable_tx=0\n' > "$T/modules.d/32-zte-npu-pon"
  [ "$marker" = yes ] && touch "$T/marker"
  printf '%s\n' "$cfg" > "$T/pon"
  AV5_PON_CFG="$T/pon" AV5_PON_MARKER="$T/marker" \
  AV5_PON_MOD_FILE="$T/modules.d/32-zte-npu-pon" av5_pon_project
  got=$(cat "$T/modules.d/32-zte-npu-pon")
  if [ "$got" = "$want" ]; then echo "PASS $name"; else echo "FAIL $name got=[$got] want=[$want]"; fail=1; fi
}
# factory: rom defaults must not leak
run_case factory no "config pon 'main'
	option mode 'xgpon'
	option enabled '0'" "npu-pon initial_mode=6 disable_tx=0"
# retained gpon enabled
run_case gpon yes "config pon 'main'
	option enabled '1'
	option mode 'gpon'" "npu-pon initial_mode=6 disable_tx=0"
# manual xgpon wins
run_case manual-xgpon yes "config pon 'main'
	option mode 'xgpon'
	option enabled '1'" "npu-pon initial_mode=7 disable_tx=0"
# polling lock epon
run_case lock-epon yes "config pon 'main'
	option mode 'epon'
	option enabled '1'" "npu-pon initial_mode=0 disable_tx=0"
# disabled dark, mode kept
run_case disabled yes "config pon 'main'
	option mode 'gpon'
	option enabled '0'" "npu-pon initial_mode=6 disable_tx=1"
# missing enabled dark
run_case no-enabled yes "config pon 'main'
	option mode 'xgspon'" "npu-pon initial_mode=8 disable_tx=1"
# cross-section bleed: other section mode/enabled must not leak
run_case bleed yes "config pon 'other'
	option mode 'xgpon'
	option enabled '1'
config pon 'main'
	option mode 'gpon'
	option enabled '0'" "npu-pon initial_mode=6 disable_tx=1"
# corrupt mode fallback gpon, enabled respected
run_case corrupt yes "config pon 'main'
	option mode 'banana'
	option enabled '1'" "npu-pon initial_mode=6 disable_tx=0"
# aliases + bare values + double quotes
run_case alias yes 'config pon main
	option mode "10gepon-asym"
	option enabled yes' "npu-pon initial_mode=1 disable_tx=0"
# empty config with marker: gpon dark
run_case empty yes "" "npu-pon initial_mode=6 disable_tx=1"
# enabled case-insensitive
run_case enabled-TRUE yes "config pon 'main'
	option mode 'gpon'
	option enabled 'TRUE'" "npu-pon initial_mode=6 disable_tx=0"
# CRLF config (restored backup edited on Windows)
run_case crlf yes "$(printf "config pon 'main'\r\n\toption mode 'gpon'\r\n\toption enabled '1'\r")" "npu-pon initial_mode=6 disable_tx=0"
# injection attempt in mode value never reaches modules.d
run_case injection yes "config pon 'main'
	option mode '6;evil=1'
	option enabled '1'" "npu-pon initial_mode=6 disable_tx=0"
# idempotent: second run no rewrite (mtime stable)
rm -rf "$T"; mkdir -p "$T/modules.d"; touch "$T/marker"
printf "config pon 'main'\n\toption mode 'gpon'\n\toption enabled '1'\n" > "$T/pon"
printf 'npu-pon initial_mode=6 disable_tx=0\n' > "$T/modules.d/32-zte-npu-pon"
touch -d '2020-01-01' "$T/modules.d/32-zte-npu-pon"
AV5_PON_CFG="$T/pon" AV5_PON_MARKER="$T/marker" AV5_PON_MOD_FILE="$T/modules.d/32-zte-npu-pon" av5_pon_project
if [ "$(date -r "$T/modules.d/32-zte-npu-pon" +%Y)" = 2020 ]; then echo "PASS idempotent-no-rewrite"; else echo "FAIL idempotent"; fail=1; fi
rm -rf "$T"
[ $fail -eq 0 ] && echo ALL-PASS || echo SOME-FAIL
exit $fail
