#!/bin/sh
# Mock tests for av5-flowproxy-remove: fake root + fake uci.
set -u
cd "$(dirname "$0")/.." || exit 1
HELPER="files/usr/bin/av5-flowproxy-remove"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fail=0
bad() { echo "FAIL $1"; fail=1; }

# fake uci: key=value db file in $MOCK_DB; get/set/delete/add_list/commit
cat > "$TMP/uci" <<'EOF'
#!/bin/sh
[ "$1" = "-q" ] && shift
cmd=$1; shift
case "$cmd" in
get)
  v=$(grep -F "$1=" "$MOCK_DB" 2>/dev/null | head -n 1 | cut -d= -f2-)
  [ -n "$v" ] || grep -qF "$1=" "$MOCK_DB" 2>/dev/null || exit 1
  echo "$v" ;;
set)
  k=${1%%=*}; grep -vF "$k=" "$MOCK_DB" > "$MOCK_DB.t" 2>/dev/null; mv "$MOCK_DB.t" "$MOCK_DB"
  echo "$1" >> "$MOCK_DB" ;;
delete)
  grep -vF "$1=" "$MOCK_DB" > "$MOCK_DB.t" 2>/dev/null; mv "$MOCK_DB.t" "$MOCK_DB" ;;
add_list)
  echo "$1" >> "$MOCK_DB" ;;
commit) : ;;
*) exit 1 ;;
esac
EOF
chmod +x "$TMP/uci" "$HELPER"
printf '#!/bin/sh\nexit 0\n' > "$TMP/logger"; chmod +x "$TMP/logger"
printf '#!/bin/sh\necho restarted >> "%s/dnsmasq.log"\n' "$TMP" > "$TMP/dnsmasq"; chmod +x "$TMP/dnsmasq"

run() { # $1=root $2=db ; returns helper exit
	MOCK_DB="$2" AV5_FP_ROOT="$1" UCI_BIN="$TMP/uci" LOGGER_BIN="$TMP/logger" \
		DNSMASQ_INIT="$TMP/dnsmasq" sh "$HELPER"
}
mkroot() { mkdir -p "$1/etc/config" "$1/etc/rc.d" "$1/usr/share/flowproxy"; }

# case1: no residue -> exit 0, no dnsmasq restart
R=$TMP/c1; mkroot "$R"; : > "$TMP/c1.db"; : > "$TMP/dnsmasq.log"
run "$R" "$TMP/c1.db" || bad "case1 exit"
[ -s "$TMP/dnsmasq.log" ] && bad "case1 dnsmasq restarted without backup"

# case2: current device shape (enabled=0, assist=1, config+chnroute)
R=$TMP/c2; mkroot "$R"
echo "config flowproxy 'global'" > "$R/etc/config/flowproxy"
touch "$R/usr/share/flowproxy/chnroute.txt" "$R/etc/rc.d/S99flowproxy"
printf 'flowproxy.global.enabled=0\nflowproxy.global.npu_offload_assist=1\ndhcp.@dnsmasq[0].noresolv=\n' > "$TMP/c2.db"
run "$R" "$TMP/c2.db" || bad "case2 exit"
[ -e "$R/etc/config/flowproxy" ] && bad "case2 config remains"
[ -e "$R/usr/share/flowproxy" ] && bad "case2 share remains"
[ -e "$R/etc/rc.d/S99flowproxy" ] && bad "case2 rc.d remains"
run "$R" "$TMP/c2.db" || bad "case2 idempotent rerun"

# case3: dns_backup.state restore, proxy+5533 servers dropped
R=$TMP/c3; mkroot "$R"; mkdir -p "$R/etc/flowproxy"
printf 'noresolv=0\ndns_redirect=1\nservers=223.5.5.5,127.0.0.1#5533,192.168.0.250#53\n' > "$R/etc/flowproxy/dns_backup.state"
echo x > "$R/etc/config/flowproxy"
printf 'flowproxy.global.proxy_server_ip_addr=192.168.0.250\ndhcp.@dnsmasq[0].noresolv=1\ndhcp.@dnsmasq[0].server=127.0.0.1#5533\n' > "$TMP/c3.db"
run "$R" "$TMP/c3.db" || bad "case3 exit"
grep -qFx 'dhcp.@dnsmasq[0].noresolv=0' "$TMP/c3.db" || bad "case3 noresolv"
grep -qFx 'dhcp.@dnsmasq[0].dns_redirect=1' "$TMP/c3.db" || bad "case3 redirect"
grep -qFx 'dhcp.@dnsmasq[0].server=223.5.5.5' "$TMP/c3.db" || bad "case3 server kept"
grep -q '5533' "$TMP/c3.db" && bad "case3 5533 not dropped"
grep -qF 'server=192.168.0.250' "$TMP/c3.db" && bad "case3 proxy server not dropped"
[ -e "$R/etc/flowproxy" ] && bad "case3 state remains"

# case4: poisoned backup (noresolv=1, only dead server) -> WAN defaults
R=$TMP/c4; mkroot "$R"; mkdir -p "$R/etc/flowproxy"
printf 'noresolv=1\ndns_redirect=0\nservers=127.0.0.1#5533\n' > "$R/etc/flowproxy/dns_backup.state"
printf 'dhcp.@dnsmasq[0].noresolv=1\n' > "$TMP/c4.db"
run "$R" "$TMP/c4.db" || bad "case4 exit"
grep -q 'noresolv=1' "$TMP/c4.db" && bad "case4 noresolv not cleaned"
grep -qFx 'dhcp.@dnsmasq[0].dns_redirect=1' "$TMP/c4.db" || bad "case4 redirect default"

# case5: legacy UCI dns_backup section
R=$TMP/c5; mkroot "$R"; echo x > "$R/etc/config/flowproxy"
printf 'flowproxy.dns_backup=dns_backup\nflowproxy.dns_backup.noresolv=0\nflowproxy.dns_backup.dns_redirect=1\nflowproxy.dns_backup.servers=119.29.29.29\n' > "$TMP/c5.db"
run "$R" "$TMP/c5.db" || bad "case5 exit"
grep -qFx 'dhcp.@dnsmasq[0].server=119.29.29.29' "$TMP/c5.db" || bad "case5 server"

# case6: malformed state -> fail, residue preserved
R=$TMP/c6; mkroot "$R"; mkdir -p "$R/etc/flowproxy"
printf 'noresolv=9\ndns_redirect=1\nservers=\n' > "$R/etc/flowproxy/dns_backup.state"
echo x > "$R/etc/config/flowproxy"; : > "$TMP/c6.db"
run "$R" "$TMP/c6.db" && bad "case6 must fail"
[ -e "$R/etc/config/flowproxy" ] || bad "case6 residue not preserved"

# case7: package init still present -> refuse
R=$TMP/c7; mkroot "$R"; mkdir -p "$R/etc/init.d"; touch "$R/etc/init.d/flowproxy"
echo x > "$R/etc/config/flowproxy"; : > "$TMP/c7.db"
run "$R" "$TMP/c7.db" && bad "case7 must refuse"
[ -e "$R/etc/config/flowproxy" ] || bad "case7 residue touched"

[ "$fail" = 0 ] && echo "flowproxy-removal mock: all 7 cases OK" || exit 1
