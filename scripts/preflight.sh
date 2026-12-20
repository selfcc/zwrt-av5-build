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

# WOE off invariant; D15 adopts upstream default (off since
# 1c72222), no local explicit override either way until A/B decides
[ "$(cat files/etc/modules.d/mt7915e 2>/dev/null)" = "mt7915e zte_woe_en=0" ] \
  || err "WOE-off line mismatch"
test -f files/lib/preinit/85_av5_woe_off || err "preinit WOE hook missing"
grep -rqE 'wifi_d15_en=[01]' files && err "wifi_d15_en explicit override (adopt upstream default, A/B pending)"

# Pull-back guard: Prism explicitly deselected (Design theme is
# pre-existing upstream common package, not a pull-back; keep)
grep -qx '# CONFIG_PACKAGE_luci-app-prism is not set' seed.config || err "prism not explicitly deselected"
grep -qE '^CONFIG_PACKAGE_luci-app-prism=[ym]' seed.config && err "prism baked"
grep -qiE '^CONFIG_PACKAGE_[A-Za-z0-9_-]*istore[A-Za-z0-9_-]*=[ym]' seed.config && err "istore baked"
# Mesh not retained, spares present (seed selections)
for pkg in zte-meshd luci-app-zte-mesh zmesh-agent zmeshd zmeshd-ir zmesh-ctl luci-app-zmesh prplmesh prplmesh-helper; do
  grep -qx "# CONFIG_PACKAGE_$pkg is not set" seed.config || err "$pkg not explicitly deselected in seed"
  grep -qE "^CONFIG_PACKAGE_$pkg=[ym]" seed.config && err "$pkg baked (Mesh not retained)"
done
grep -qE '^CONFIG_PACKAGE_(zmesh|zmeshd|prplmesh)[A-Za-z0-9_-]*=[ym]' seed.config && err "zmesh family baked (Mesh not retained)"
grep -qF '/zmesh/d; /prplmesh/d' .github/workflows/build-zwrt-av5.yml || err "workflow zmesh sed delete missing"
grep -qF "CONFIG_PACKAGE_(zmesh|zmeshd|prplmesh)" .github/workflows/build-zwrt-av5.yml || err "workflow zmesh family gate missing"
grep -qF 'rootfs manifest' .github/workflows/build-zwrt-av5.yml || err "workflow manifest gate missing"
for pkg in zte-fttrd luci-app-zte-fttr; do
  grep -qE "^CONFIG_PACKAGE_$pkg=y" seed.config || err "spare $pkg missing"
done

# PON / FTTR guards, WOE backend + default
grep -q "pon.main.enabled='1'" files/etc/uci-defaults/99-av5-defaults \
  || err "PON enabled migration missing"
# PON initial-mode projection: baked factory line is GPON direct, and
# the preinit hook re-projects UCI pon.main.mode/enabled every boot
# (upstream S45 strips initial_mode on dual-BoB after bring-up, so a
# one-time write-back would survive exactly one boot)
[ "$(cat files/etc/modules.d/32-zte-npu-pon 2>/dev/null)" = "npu-pon initial_mode=6 disable_tx=0" ] \
  || err "PON baked initial_mode line mismatch (factory must start GPON)"
test -f files/lib/preinit/86_av5_pon_project || err "preinit PON projection hook missing"
grep -q "av5_pon_project" files/lib/preinit/86_av5_pon_project \
  || err "preinit PON projection function missing"
grep -qF "initial_mode=\$mode_id" files/lib/preinit/86_av5_pon_project \
  || err "preinit PON projection must map selected mode, not hard-code GPON"
grep -qF "boot_hook_add preinit_main av5_pon_project" files/lib/preinit/86_av5_pon_project \
  || err "preinit PON projection hook registration missing"
sh scripts/test-pon-project.sh >/dev/null || err "PON projection unit tests failed"
grep -q "zte_fttr.global.auto_bridge='0'" files/etc/uci-defaults/99-av5-defaults \
  || err "FTTR auto_bridge guard missing"
# LAN factory default 192.168.0.1 (scheme A, marker-gated first boot):
# the set line must live inside the marker block, never run every boot
grep -qF "network.lan.ipaddr='192.168.0.1'" files/etc/uci-defaults/99-av5-defaults \
  || err "LAN default 192.168.0.1 missing from uci-defaults"
awk '/first-boot defaults only/{f=1} f&&/network.lan.ipaddr/{found=1} END{exit !found}' \
  files/etc/uci-defaults/99-av5-defaults \
  || err "LAN default set outside marker gate (would override user LAN)"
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

# first-boot autostart links baked into image (rcS glob expands before
# uci-defaults; enable-only links miss the first boot after sysupgrade)
for l in S30tailscale S30sysntpd S12av5-fixups S60nlbwmon S90pon-auto S99av5-conflict-guard; do
  [ -L "files/etc/rc.d/$l" ] || err "baked rc.d link missing: $l"
done
[ "$(readlink files/etc/rc.d/S30tailscale)" = "../init.d/tailscale" ] \
  || err "S30tailscale target wrong"

# system menu respects upstream order (Rui 2026-12-16, cancels
# reboot-always-bottom): AV5 items after upstream reboot(90)
python3 - <<'PYEOF' || err "AV5 system menu order not 91/92/93"
import json,sys
d=json.load(open('packages/luci-app-av5-ota/root/usr/share/luci/menu.d/luci-app-av5-ota.json'))
want={'admin/system/av5-wizard':91,'admin/system/av5-ota':92,
      'admin/system/av5-services':93}
sys.exit(0 if all(d[k]['order']==v for k,v in want.items()) else 1)
PYEOF
# 742 wifi flow gate patch + workflow injection
test -f patches/742-net-zx279133-wifi-flow-gate.patch \
  || err "742 patch missing"
grep -qF 'READ_ONCE(eth->wifi_woe_hw_active)' \
  patches/742-net-zx279133-wifi-flow-gate.patch || err "742 gate condition"
grep -qF 'return ZX279133_FLOW_PORT_NONE;' \
  patches/742-net-zx279133-wifi-flow-gate.patch || err "742 gate refusal"
grep -qF 'cp -v patches/*.patch zwrt/target/linux/zte/patches-7.3/' \
  .github/workflows/build-zwrt-av5.yml || err "workflow patch injection missing"
# hardware offload + FlowProxy assist first-boot defaults off,
# inside the marker gate (retained upgrades keep user choice)
grep -qF "flow_offloading_hw='0'" files/etc/uci-defaults/99-av5-defaults \
  || err "flow_offloading_hw first-boot 0 missing"
awk '/first-boot defaults only/{f=1} f&&/flow_offloading_hw/{found=1} END{exit !found}' \
  files/etc/uci-defaults/99-av5-defaults \
  || err "flow_offloading_hw default outside marker gate"
# FlowProxy fully removed (2026-12-17): explicit not-set in seed,
# zero residue outside the one-time removal migration + gates/tests
for pkg in luci-app-flowproxy luci-i18n-flowproxy-zh-cn iputils-arping; do
  grep -qx "# CONFIG_PACKAGE_$pkg is not set" seed.config \
    || err "$pkg not explicitly deselected in seed"
  grep -qE "^CONFIG_PACKAGE_$pkg=[ym]" seed.config && err "$pkg baked"
done
grep -rqiE 'flowproxy|npu_offload_assist' files packages \
  --exclude=99-av5-defaults --exclude=av5-flowproxy-remove \
  && err "FlowProxy residue outside removal migration"
test -x files/usr/bin/av5-flowproxy-remove || err "flowproxy removal helper missing"
sh scripts/test-flowproxy-removal.sh >/dev/null || err "flowproxy removal mock tests failed"
# lab entry invariants: script, uci-defaults hook, mock tests,
# no experiment-variable writes, no section-index assumptions
test -x files/usr/bin/av5-lab-apply || err "av5-lab-apply missing"
test -f files/etc/uci-defaults/99-av5-lab || err "99-av5-lab missing"
grep -qF '192.168.0.251' files/usr/bin/av5-lab-apply \
  || err "lab lan4 address missing"
grep -qE 'flow_offloading|zte_woe_en|wifi_d15_en' files/usr/bin/av5-lab-apply \
  && err "lab-apply touches experiment variables"
grep -qE '@(device|zone)\[[0-9]' files/usr/bin/av5-lab-apply \
  && err "lab-apply section index assumption"
grep -q "option enabled '0'" files/etc/config/av5 \
  || err "av5 lab/woe default 0 missing"
grep -A1 "config lab" files/etc/config/av5 | grep -q "enabled '0'" \
  || err "av5.lab default 0 missing"
sh scripts/test-lab-apply.sh >/dev/null || err "lab-apply mock tests failed"
sh scripts/test-backup.sh >/dev/null || err "backup mock tests failed"
sh scripts/test-woe-status.sh >/dev/null || err "woe status mock tests failed"
# baked sysupgrade keep list (tailscale/marker/backups chain fix)
for p in /etc/tailscale/ /etc/av5-defaults-applied /overlay/av5-backups/ \
         /overlay/av5-health-history.log /overlay/av5-system.log \
         /overlay/nlbwmon/; do
  grep -qx "$p" files/etc/sysupgrade.conf \
    || err "baked sysupgrade.conf missing: $p"
done
grep -qF "echo '/etc/av5-defaults-applied' >> /etc/sysupgrade.conf" files/etc/uci-defaults/99-av5-defaults \
  || err "marker sysupgrade preserve line missing"
# backups/health/log survive sysupgrade; create holds old backups aside
for p in /overlay/av5-backups/ /overlay/av5-health-history.log /overlay/av5-system.log; do
  grep -qF "$p" files/etc/uci-defaults/99-av5-defaults \
    || err "sysupgrade preserve missing: $p"
done
grep -qF 'av5-backups.hold' files/usr/bin/av5-backup \
  || err "av5-backup hold-aside anti-nesting missing"
test ! -e files/usr/bin/av5-ota || err "av5-ota backend residue (scheme C)"
grep -rq 'av5-ota-pending' files packages && err "ota-pending residue (scheme C)"
grep -qF '/usr/bin/av5-backup create' files/usr/bin/av5-autobackup \
  || err "av5-autobackup must delegate to av5-backup create"

grep -qF '/usr/bin/av5-woe' packages/luci-app-av5-ota/htdocs/luci-static/resources/view/av5/services.js \
  || err "WOE switch entry missing in services page"
grep -qF 'HW 硬件卸载（只读）' packages/luci-app-av5-ota/htdocs/luci-static/resources/view/av5/services.js \
  || err "HW read-only row missing (B scheme)"
grep -qF 'labAction' packages/luci-app-av5-ota/htdocs/luci-static/resources/view/av5/services.js \
  || err "lab enter/exit entry missing"

# health history chart must keep axis units + time labels (2026-12-16)
for m in '°C' 'dBm' 'fmtTime'; do
  grep -qF "$m" packages/luci-app-av5-ota/htdocs/luci-static/resources/view/av5/health.js \
    || err "health chart axis marker missing: $m"
done

# P2-12 log layering: local ~3d native rotation 1MB+1MB, no daily
# whole-file rewrite, health trim only when over cap (2026-12-16)
[ "$(grep -c "log_size='1024'" files/etc/uci-defaults/99-av5-defaults)" = "2" ] \
  || err "log_size 1024 must be set in both first-boot and upgrade paths"
grep -q "log_size='4096'" files/etc/uci-defaults/99-av5-defaults \
  && err "log_size 4096 residue (P2-12)"
test ! -e files/usr/bin/av5-log-rotate || err "av5-log-rotate must stay removed (P2-12)"
grep -qF "sed -i '/av5-log-rotate/d' /etc/crontabs/root" files/etc/uci-defaults/99-av5-defaults \
  || err "av5-log-rotate cron migration missing"
grep -qF -- '-gt 336' files/usr/bin/av5-health-sample \
  || err "health-sample must trim only when over cap"

test ! -e files/etc/sysctl.d/99-av5-bbr.conf || err "BBR baked (定版 cubic)"

# hotfix solidification markers (fixed strings, no regex surprises)
grep -qF '#cbi-wireless .cbi-tabmenu{overflow-x:auto!important' \
  files/www/luci-static/av5-top.js || err "tab overflow fix missing"
grep -qF '88888888' files/etc/uci-defaults/99-av5-defaults \
  || err "guest default key missing"
grep -qF 'enabled_migrated_v2' files/etc/uci-defaults/99-av5-defaults \
  || err "PON v2 migration missing"

# ACL must cover WOE switch exec paths
for x in '/usr/bin/av5-woe' '/usr/bin/av5-lab-apply' '/sbin/reboot'; do
  grep -qF "\"$x\"" packages/luci-app-av5-ota/root/usr/share/rpcd/acl.d/luci-app-av5-ota.json \
    || err "ACL exec missing: $x"
done
# version three places consistent
V1=$(sed -n 's/.*VERSION: //p' .github/workflows/build-zwrt-av5.yml | head -1)
V2=$(cat files/etc/av5-version)
V3=$(sed -n 's/CONFIG_VERSION_NUMBER="\(.*\)"/\1/p' seed.config)
[ "$V1" = "$V2" ] && [ "$V2" = "$V3" ] || err "version mismatch: $V1 $V2 $V3"
# RES_VER two places same value
R1=$(sed -n 's/^AV5_RES_VER=//p' files/etc/uci-defaults/99-av5-defaults)
R2=$(sed -n 's/.*av5-top.js?v=\([0-9.]*\).*/\1/p' files/etc/uci-defaults/99-av5-defaults | head -1)
[ -n "$R1" ] && [ "$R1" = "$R2" ] || err "RES_VER mismatch: $R1 $R2"
# rc.d link targets exact
for pair in S30tailscale:tailscale S30sysntpd:sysntpd S12av5-fixups:av5-fixups S60nlbwmon:nlbwmon S90pon-auto:pon-auto S99av5-conflict-guard:av5-conflict-guard; do
  l=${pair%%:*}; n=${pair#*:}
  [ "$(readlink files/etc/rc.d/$l 2>/dev/null)" = "../init.d/$n" ] || err "rc.d target wrong: $l"
done
# guest never open network
grep -q "encryption', 'none'" packages/luci-app-av5-ota/htdocs/luci-static/resources/view/av5/guest.js \
  && err "guest open-network path present"
# conflict coverage markers
for k in zte_fttr usteer tailscale; do
  grep -q "$k" files/usr/bin/av5-conflict-check || err "conflict coverage missing: $k"
done
# view JS syntax (local node)
if command -v node >/dev/null; then
  for f in packages/luci-app-av5-ota/htdocs/luci-static/resources/view/av5/*.js files/www/luci-static/av5-top.js; do
    node --check "$f" 2>/dev/null || err "js syntax: $f"
  done
fi

# syntax: shell scripts + workflow YAML
for f in files/etc/uci-defaults/* files/etc/init.d/* files/usr/bin/* \
         files/lib/preinit/* scripts/preflight.sh; do
  [ -f "$f" ] && { sh -n "$f" 2>/dev/null || err "sh syntax: $f"; }
done
python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/build-zwrt-av5.yml'))" \
  2>/dev/null || err "workflow YAML invalid"

if [ "$fail" -ne 0 ]; then echo "PREFLIGHT FAILED"; exit 1; fi
echo "PREFLIGHT OK"
