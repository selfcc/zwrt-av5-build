#!/bin/sh
set -u
cd "$(dirname "$0")/.." || exit 1
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cat > "$TMP/uci" <<'M'
#!/bin/sh
[ "$1" = "-q" ] && shift
case "$2" in av5.woe.enabled) echo 0;; *flow_offloading_hw) echo 1;; *) exit 1;; esac
M
cat > "$TMP/nft" <<'M'
#!/bin/sh
echo 'table inet fw4 { flowtable ft { flags offload; } }'
M
chmod +x "$TMP/uci" "$TMP/nft"; echo N > "$TMP/woe"; echo Y > "$TMP/d15"
out=$(UCI="$TMP/uci" NFT="$TMP/nft" AV5_WOE_SYSFS="$TMP/woe" AV5_D15_SYSFS="$TMP/d15" sh files/usr/bin/av5-woe get)
[ "$out" = "set=0 run=0 hw_set=1 hw_run=1 d15=1" ] || { echo "FAIL $out"; exit 1; }
echo N > "$TMP/d15"
out=$(UCI="$TMP/uci" NFT="$TMP/nft" AV5_WOE_SYSFS="$TMP/woe" AV5_D15_SYSFS="$TMP/d15" sh files/usr/bin/av5-woe get)
[ "$out" = "set=0 run=0 hw_set=1 hw_run=1 d15=0" ] || { echo "FAIL d15=0: $out"; exit 1; }
out=$(UCI="$TMP/uci" NFT="$TMP/nft" AV5_WOE_SYSFS="$TMP/woe" AV5_D15_SYSFS="$TMP/missing" sh files/usr/bin/av5-woe get)
case "$out" in *d15=unknown) ;; *) echo "FAIL d15 unknown: $out"; exit 1;; esac
echo "woe-status test: OK"
