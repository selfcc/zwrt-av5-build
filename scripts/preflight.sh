#!/bin/sh
# Local preflight: replicate the file-based CI gates in
# .github/workflows/build-zwrt-av5.yml (Configure step) against the repo
# tree, so gate mistakes fail locally in seconds instead of in CI.
# zwrt/files in CI is a verbatim copy of files/; zwrt/.config checks that
# only need seed selections are checked against seed.config here.
# Run before every push / workflow_dispatch:  sh scripts/preflight.sh
set -u
cd "$(dirname "$0")/.." || exit 1
fail=0
err() { echo "ERROR $1"; fail=1; }

# ET/ZT fully removed
for pkg in zerotier luci-app-zerotier easytier luci-app-easytier; do
  grep -qE "^CONFIG_PACKAGE_$pkg=[ym]" seed.config && err "$pkg baked"
done
grep -rqiE 'easytier|zerotier' files packages seed.config \
  --exclude=99-av5-defaults && err "ET/ZT residue outside one-time migration"

# WOE off invariant, wifi_d15_en untouched
[ "$(cat files/etc/modules.d/mt7915e 2>/dev/null)" = "mt7915e zte_woe_en=0" ] \
  || err "WOE-off line mismatch"
test -f files/lib/preinit/85_av5_woe_off || err "preinit WOE hook missing"
grep -rq 'wifi_d15_en=0' files && err "wifi_d15_en must be kept"

# Mesh not retained, spares present (seed selections)
for pkg in zte-meshd luci-app-zte-mesh; do
  grep -qE "^CONFIG_PACKAGE_$pkg=[ym]" seed.config && err "$pkg baked (Mesh not retained)"
done
for pkg in zte-fttrd luci-app-zte-fttr luci-app-flowproxy; do
  grep -qE "^CONFIG_PACKAGE_$pkg=y" seed.config || err "spare $pkg missing"
done

# PON / FTTR guards, WOE backend + default
grep -q "pon.main.enabled='1'" files/etc/uci-defaults/99-av5-defaults \
  || err "PON enabled migration missing"
grep -q "zte_fttr.global.auto_bridge='0'" files/etc/uci-defaults/99-av5-defaults \
  || err "FTTR auto_bridge guard missing"
test -x files/usr/bin/av5-woe || err "av5-woe backend missing"
grep -q "av5_woe_project" files/lib/preinit/85_av5_woe_off \
  || err "preinit respect-S missing"
grep -q "option enabled '0'" files/etc/config/av5 || err "WOE default 0 missing"
grep -rqi 'alone' files packages seed.config && err "personal SSID in seed"

# hosts remark page fully removed: zero residue
test ! -e files/usr/bin/av5-hosts || err "av5-hosts residue"
test ! -e packages/luci-app-av5-ota/htdocs/luci-static/resources/view/av5/hosts.js \
  || err "hosts.js residue"

# conflict guard (page banner + backend log guard)
test -x files/usr/bin/av5-conflict-check || err "conflict-check missing"
test -f files/etc/init.d/av5-conflict-guard || err "conflict-guard missing"

# hotfix solidification markers (fixed strings, no regex surprises)
grep -qF '#cbi-wireless .cbi-tabmenu{overflow-x:auto!important' \
  files/www/luci-static/av5-top.js || err "tab overflow fix missing"
grep -qF '88888888' files/etc/uci-defaults/99-av5-defaults \
  || err "guest default key missing"
grep -qF 'enabled_migrated_v2' files/etc/uci-defaults/99-av5-defaults \
  || err "PON v2 migration missing"

# syntax: shell scripts + workflow YAML
for f in files/etc/uci-defaults/* files/etc/init.d/* files/usr/bin/* \
         files/lib/preinit/* scripts/preflight.sh; do
  [ -f "$f" ] && { sh -n "$f" 2>/dev/null || err "sh syntax: $f"; }
done
python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/build-zwrt-av5.yml'))" \
  2>/dev/null || err "workflow YAML invalid"

if [ "$fail" -ne 0 ]; then echo "PREFLIGHT FAILED"; exit 1; fi
echo "PREFLIGHT OK"
