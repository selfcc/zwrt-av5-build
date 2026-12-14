#!/bin/sh
# AV5 PON watchdog. Default: GPON + manual switching (poll OFF).
# av5.pon.poll_enabled=1 enables mode polling; av5.pon.manual=1 (set when
# the user picks a mode manually) always wins over polling.
# Polling criteria (vendor-style sync-first): O5 lock+persist, O2+ mode
# correct (reregister only), O1+light switch after window, LOS wait.
# Order gpon -> xgpon -> epon; all fail -> restore gpon and stop.
LOCK=/tmp/pon-auto.lock
STATE=/tmp/pon-auto.state
mkdir "$LOCK" 2>/dev/null || exit 0
trap 'rmdir "$LOCK" 2>/dev/null' EXIT INT TERM
state() { echo "$1" > "$STATE"; logger -t pon-auto "$1"; }
status() { zte-ponctl status 2>/dev/null; }
pon_o() { status | grep -o 'O[0-9]' | head -1 | tr -d O; }
pon_los() { status | grep -o 'LOS=[01]' | head -1 | cut -d= -f2; }
pon_rx() { status | grep -oE 'RX=-?[0-9]+\.[0-9]+' | head -1; }
lock_mode() { # $1=mode: persist match lock
	uci -q set av5.pon=pon
	uci -q set av5.pon.locked_mode="$1"
	uci -q commit av5
	state "locked mode=$1 state=O5 rx=$(pon_rx)"
}
# reregister-only loop (manual / poll-off): never switches mode
reregister_loop() {
	cur=$(uci -q get pon.main.mode)
	state "mode=$cur manual/poll-off, reregister only"
	i=0
	while [ $i -lt 10 ]; do
		[ "$(pon_o)" = "5" ] && { lock_mode "$cur"; exit 0; }
		[ "$(pon_los)" = "1" ] || zte-ponctl reregister >/dev/null 2>&1
		sleep 60; i=$((i + 1))
	done
	[ "$(pon_o)" = "5" ] && { lock_mode "$cur"; exit 0; }
	state "mode=$cur no O5: check LOID/auth or enable polling in wizard"
	exit 1
}
sleep 45
[ "$(pon_o)" = "5" ] && { lock_mode "$(uci -q get pon.main.mode)"; exit 0; }
# manual priority + poll default off
if [ "$(uci -q get av5.pon.manual)" = "1" ] || \
   [ "$(uci -q get av5.pon.poll_enabled)" != "1" ]; then
	reregister_loop
fi
for mode in gpon xgpon epon; do
	cur=$(uci -q get pon.main.mode)
	if [ "$cur" != "$mode" ]; then
		state "polling switch $cur -> $mode"
		uci set pon.main.mode="$mode" && uci commit pon
		zte-ponctl apply --reinit >/dev/null 2>&1
		sleep 15
	fi
	t=0
	while [ $t -lt 60 ]; do
		o=$(pon_o); los=$(pon_los)
		[ "$o" = "5" ] && { lock_mode "$mode"; exit 0; }
		if [ -n "$o" ] && [ "$o" -ge 2 ]; then
			state "mode=$mode correct state=O$o, stop polling"
			reregister_loop
		fi
		if [ "$los" = "1" ]; then
			state "no light (LOS), not polling"
			for i in $(seq 1 20); do sleep 30; [ "$(pon_los)" = "0" ] && break; done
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
