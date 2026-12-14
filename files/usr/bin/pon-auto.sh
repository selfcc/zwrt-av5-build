#!/bin/sh
# AV5 PON auto-register + mode polling, layered criteria (vendor-style
# sync-first detection):
#   O5          -> lock mode (persisted in UCI), never disturb
#   O2 or above -> mode correct (downstream synced); stop polling,
#                  rate-limited reregister only (auth/provisioning issue)
#   O1/no sync + light -> mode likely wrong; switch after 60s window
#   LOS (no light)     -> do not poll; wait for fiber
# Order gpon -> xgpon -> epon; all fail -> restore gpon and stop.
# State: /tmp/pon-auto.state + syslog.
LOCK=/tmp/pon-auto.lock
STATE=/tmp/pon-auto.state
mkdir "$LOCK" 2>/dev/null || exit 0
trap 'rmdir "$LOCK" 2>/dev/null' EXIT INT TERM

state() { echo "$1" > "$STATE"; logger -t pon-auto "$1"; }
status() { zte-ponctl status 2>/dev/null; }
pon_o() { status | grep -o 'O[0-9]' | head -1 | tr -d O; }
pon_los() { status | grep -o 'LOS=[01]' | head -1 | cut -d= -f2; }
pon_rx() { status | grep -oE 'RX=-?[0-9]+\.[0-9]+' | head -1; }

sleep 45

for mode in gpon xgpon epon; do
	cur=$(uci -q get pon.main.mode)
	# first pass: if already O5 in current mode, lock without touching
	if [ "$mode" = "gpon" ] && [ "$(pon_o)" = "5" ]; then
		state "locked mode=$cur state=O5 rx=$(pon_rx)"
		exit 0
	fi
	if [ "$cur" != "$mode" ]; then
		state "switching mode $cur -> $mode"
		uci set pon.main.mode="$mode" && uci commit pon
		zte-ponctl apply --reinit >/dev/null 2>&1
		sleep 15
		state "mode=$mode after reinit rx=$(pon_rx) los=$(pon_los)"
	fi

	# 60s sync window for this mode
	t=0
	while [ $t -lt 60 ]; do
		o=$(pon_o); los=$(pon_los)
		if [ "$o" = "5" ]; then
			state "locked mode=$mode state=O5 rx=$(pon_rx)"
			exit 0
		fi
		if [ -n "$o" ] && [ "$o" -ge 2 ]; then
			state "mode=$mode correct state=O$o, stop polling, reregister only"
			for i in 1 2 3 4 5 6 7 8 9 10; do
				sleep 60
				[ "$(pon_o)" = "5" ] && {
					state "locked mode=$mode state=O5 rx=$(pon_rx)"
					exit 0
				}
				zte-ponctl reregister >/dev/null 2>&1
			done
			state "mode=$mode correct but no O5: auth/provisioning issue, not switching"
			exit 1
		fi
		if [ "$los" = "1" ]; then
			state "no light (LOS), not polling"
			for i in $(seq 1 20); do
				sleep 30
				[ "$(pon_los)" = "0" ] && break
			done
			[ "$(pon_los)" = "1" ] && exit 1
			continue
		fi
		sleep 10; t=$((t + 10))
	done
	state "mode=$mode no sync in 60s, next mode"
done

uci set pon.main.mode=gpon && uci commit pon
zte-ponctl apply --reinit >/dev/null 2>&1
state "all modes no sync, restored mode=gpon and stopped"
exit 1
