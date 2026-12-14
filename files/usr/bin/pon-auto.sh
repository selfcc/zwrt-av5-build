#!/bin/sh
# AV5 PON auto-register + mode polling.
# Design (Rui): default GPON; if GPON cannot reach O5 after ample time,
# poll xgpon then epon; lock the mode that reaches O5 (persisted in UCI).
# Already O5: never disturb. State in /tmp/pon-auto.state + syslog.
LOCK=/tmp/pon-auto.lock
STATE=/tmp/pon-auto.state
mkdir "$LOCK" 2>/dev/null || exit 0
trap 'rmdir "$LOCK" 2>/dev/null' EXIT INT TERM

state() { echo "$1" > "$STATE"; logger -t pon-auto "$1"; }
pon_state() { zte-ponctl status 2>/dev/null | grep -o 'O[0-9]' | head -1; }

sleep 45
[ "$(pon_state)" = "O5" ] && { state "locked mode=$(uci -q get pon.main.mode) state=O5"; exit 0; }

for mode in gpon xgpon epon; do
	cur=$(uci -q get pon.main.mode)
	if [ "$cur" != "$mode" ]; then
		state "switching mode $cur -> $mode"
		uci set pon.main.mode="$mode" && uci commit pon
		zte-ponctl apply --reinit >/dev/null 2>&1
		sleep 20
	fi
	# per-mode registration window: 6 stable checks (~2 min) with reregister
	for i in 1 2 3 4 5 6; do
		S=$(pon_state)
		[ "$S" = "O5" ] && { state "locked mode=$mode state=O5"; exit 0; }
		sleep 10
		S2=$(pon_state)
		[ "$S2" = "O5" ] && { state "locked mode=$mode state=O5"; exit 0; }
		[ "$S" = "$S2" ] || continue
		state "mode=$mode state=$S2 try=$i reregister"
		zte-ponctl reregister >/dev/null 2>&1
		sleep 10
	done
	state "mode=$mode failed to reach O5, next mode"
done

# all modes failed: restore GPON default for next boot/manual check
uci set pon.main.mode=gpon && uci commit pon
zte-ponctl apply --reinit >/dev/null 2>&1
state "all modes failed, restored mode=gpon"
exit 1
