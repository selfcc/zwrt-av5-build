#!/bin/sh
# mock-uci tests for av5-lab-apply: empty+enabled -> lab set,
# lab -> zero change, production disabled -> zero change,
# retained labwan without flag -> flag migrated + invariants.
set -u
cd "$(dirname "$0")/.." || exit 1
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fail=0
note() { echo "lab-apply test: $1"; }
bad() { echo "FAIL $1"; fail=1; }

cat > "$TMP/uci" <<'MOCK'
#!/bin/sh
# state file: key=value lines; lists space-separated; sections key=@type
DB=$MOCK_UCI_DB
[ "$1" = "-q" ] && shift
cmd=$1; shift
case "$cmd" in
get)
  v=$(awk -v k="$1=" 'index($0,k)==1{sub(/^[^=]*=/,"");print;exit}' "$DB")
  [ -n "$v" ] || exit 1
  echo "$v" ;;
set)
  k=${1%%=*}; v=${1#*=}
  awk -v k="$k=" 'index($0,k)!=1' "$DB" > "$DB.tmp" 2>/dev/null || true
  mv "$DB.tmp" "$DB"; echo "$k=$v" >> "$DB" ;;
delete)
  grep -q "^$1=" "$DB" || exit 1
  awk -v k="$1=" 'index($0,k)!=1' "$DB" > "$DB.tmp"; mv "$DB.tmp" "$DB" ;;
add_list)
  k=${1%%=*}; v=${1#*=}
  cur=$(awk -v k="$k=" 'index($0,k)==1{sub(/^[^=]*=/,"");print;exit}' "$DB")
  case " $cur " in *" $v "*) exit 0 ;; esac
  awk -v k="$k=" 'index($0,k)!=1' "$DB" > "$DB.tmp" 2>/dev/null || true
  mv "$DB.tmp" "$DB"; echo "$k=${cur:+$cur }$v" >> "$DB" ;;
del_list)
  k=${1%%=*}; v=${1#*=}
  cur=$(awk -v k="$k=" 'index($0,k)==1{sub(/^[^=]*=/,"");print;exit}' "$DB")
  new=""
  for x in $cur; do [ "$x" = "$v" ] || new="${new:+$new }$x"; done
  awk -v k="$k=" 'index($0,k)!=1' "$DB" > "$DB.tmp" 2>/dev/null || true
  mv "$DB.tmp" "$DB"; [ -n "$new" ] && echo "$k=$new" >> "$DB" ;;
add)
  # add <config> <type>: allocate @type[n]
  n=0
  while grep -q "^$1\.@$2\[$n\]=" "$DB"; do n=$((n+1)); done
  echo "$1.@$2[$n]=$2" >> "$DB"
  echo "@$2[$n]" ;;
show)
  # show <config>: emit config.key='value' for section lines the
  # script parses (device/zone), plain for the rest
  awk -v c="$1." 'index($0,c)==1 { eq=index($0,"="); k=substr($0,1,eq-1); v=substr($0,eq+1); rest=substr(k,length(c)+1); if (rest !~ /\./) print k "=" v; else print k "=\047" v "\047" }' "$DB" ;;
commit) : ;;
*) exit 1 ;;
esac
MOCK
chmod +x "$TMP/uci"
export UCI="$TMP/uci"

run_case() { # name, seed-file; echoes sorted db after apply
	export MOCK_UCI_DB="$TMP/$1.db"
	cp "$2" "$MOCK_UCI_DB"
	sh files/usr/bin/av5-lab-apply || bad "$1 apply exit"
	sort "$MOCK_UCI_DB"
}

# case 1: empty config, lab enabled -> full invariant set + check ok
cat > "$TMP/seed1" <<'EOF'
av5.lab=lab
av5.lab.enabled=1
network.wan=interface
network.wan.auto=1
firewall.@zone[0]=zone
firewall.@zone[0].name=wan
firewall.@zone[0].network=wan wan6
EOF
out=$(run_case case1 "$TMP/seed1")
echo "$out" | grep -qx 'network.labwan.ipaddr=192.168.0.251' || bad "case1 labwan ip"
echo "$out" | grep -qx 'network.lan.ipaddr=192.168.10.1' || bad "case1 lan ip"
echo "$out" | grep -qx 'network.wan.auto=0' || bad "case1 wan auto"
echo "$out" | grep -q 'ports=lan1 lan2 lan3' || bad "case1 br ports"
MOCK_UCI_DB="$TMP/case1.db" sh files/usr/bin/av5-lab-apply --check >/dev/null \
	|| bad "case1 --check"

# case 2: applying again is a zero change (idempotent)
cp "$TMP/case1.db" "$TMP/seed2"
out2=$(run_case case2 "$TMP/seed2")
[ "$out" = "$out2" ] || bad "case2 not idempotent"

# case 3: production, lab disabled -> zero change
cat > "$TMP/seed3" <<'EOF'
av5.lab=lab
av5.lab.enabled=0
network.lan=interface
network.lan.ipaddr=192.168.0.1
network.wan=interface
network.wan.auto=1
EOF
out3=$(run_case case3 "$TMP/seed3")
[ "$out3" = "$(sort "$TMP/seed3")" ] || bad "case3 production touched"

# case 4: retained labwan, flag missing -> migrated + invariants
cat > "$TMP/seed4" <<'EOF'
network.labwan=interface
network.labwan.device=lan4
network.labwan.ipaddr=192.168.0.251
network.lan=interface
network.lan.ipaddr=192.168.10.1
network.wan=interface
network.wan.auto=0
firewall.@zone[0]=zone
firewall.@zone[0].name=wan
EOF
out4=$(run_case case4 "$TMP/seed4")
echo "$out4" | grep -qx 'av5.lab.enabled=1' || bad "case4 flag migration"
echo "$out4" | grep -qx 'network.labwan.gateway=192.168.0.1' || bad "case4 gateway"
MOCK_UCI_DB="$TMP/case4.db" sh files/usr/bin/av5-lab-apply --check >/dev/null \
	|| bad "case4 --check"

# case 5: exit refused while lan4 carrier up
cp "$TMP/case1.db" "$TMP/case5.db"
AV5_LAB_CARRIER=1 MOCK_UCI_DB="$TMP/case5.db" sh files/usr/bin/av5-lab-apply exit 2>/dev/null && bad "case5 exit should refuse"
grep -qx 'av5.lab.state=lab' "$TMP/case5.db" || bad "case5 state changed on refuse"

# case 6: exit with carrier down restores production
cp "$TMP/case1.db" "$TMP/case6.db"
AV5_LAB_CARRIER=0 MOCK_UCI_DB="$TMP/case6.db" sh files/usr/bin/av5-lab-apply exit >/dev/null || bad "case6 exit"
grep -qx 'av5.lab.state=production' "$TMP/case6.db" || bad "case6 state"
grep -qx 'av5.lab.enabled=0' "$TMP/case6.db" || bad "case6 enabled"
grep -qx 'network.lan.ipaddr=192.168.0.1' "$TMP/case6.db" || bad "case6 lan"
grep -qx 'network.wan.auto=1' "$TMP/case6.db" || bad "case6 wan auto"
grep -q 'network.labwan' "$TMP/case6.db" && bad "case6 labwan residue"
grep -q 'ports=.*lan4' "$TMP/case6.db" || bad "case6 br lan4"
MOCK_UCI_DB="$TMP/case6.db" sh files/usr/bin/av5-lab-apply --check | grep -q 'verdict=production' || bad "case6 check verdict"

# case 7: explicit enabled=0 + residual labwan never revives
cp "$TMP/case1.db" "$TMP/seed7"
sed -i 's/av5.lab.enabled=1/av5.lab.enabled=0/; s/av5.lab.state=lab/av5.lab.state=production/' "$TMP/seed7"
out7=$(run_case case7 "$TMP/seed7")
[ "$out7" = "$(sort "$TMP/seed7")" ] || bad "case7 probe revived lab"

# case 8: enter from production snapshots + invariants
cp "$TMP/seed3" "$TMP/case8.db"
printf 'network.guest=interface\nnetwork.guest.ipaddr=192.168.2.1\nfirewall.@zone[0]=zone\nfirewall.@zone[0].name=wan\n' >> "$TMP/case8.db"
AV5_CONFLICT_CHECK=/bin/true MOCK_UCI_DB="$TMP/case8.db" sh files/usr/bin/av5-lab-apply enter >/dev/null || bad "case8 enter"
grep -qx 'av5.lab.state=lab' "$TMP/case8.db" || bad "case8 state"
grep -qx 'av5.lab_snapshot.lan_ipaddr=192.168.0.1' "$TMP/case8.db" || bad "case8 snapshot"
grep -qx 'network.labwan.ipaddr=192.168.0.251' "$TMP/case8.db" || bad "case8 labwan"
[ "$fail" = 0 ] && note "all 8 cases OK" || note "FAILURES"
exit $fail
