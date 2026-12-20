# Changelog

## v20261221.1 (2026-12-21) - upstream whole-tree bump to ed28ecbba3
- Upstream fxfall/ZWRT locked f3f64be1659 -> ed28ecbba3f1 (36
  commits): WOE control-plane hardening e8e63f4f56, HW BA reorder
  alignment 37e81ef7ff, zx279133_reorder telemetry ed28ecbba3
  (fxfall #255 new retest floor next>=ed28), mt76 package update,
  lan1 gigabit PHY fix, NPU FAST_STAT/QoS. Ancestor chain verified
  to contain all prior layers (UAF, D15 default off, microcode NOPs).
  Locked exact SHA, not floating next head.
- Mesh renamed zmesh/prplmesh upstream; AV5 mk DEVICE_PACKAGES now
  carries zmesh-agent. Pull-back gates extended: workflow sed drops
  zmesh/prplmesh lines (FTTR spare line asserted intact), seed
  explicit not-set for zmesh family, .config family pattern gate,
  rootfs manifest product-level gate in collect step.
- Local 742 wifi flow gate retained as defence in depth
  (trial-applies at offset 113, no fuzz, against ed28 patch stack;
  upstream now also has a 742-prefixed Motorcomm PHY patch, distinct
  filename, no overlap). D15 upstream default still off
  (static bool wifi_d15_en, no initializer), no local override.
  WOE off by default; flash only after overnight clean, separate
  approval, WOE closed before flash for clean baseline.

## v20261219.1 (2026-12-19) - upstream whole-tree bump to f3f64be1659
- Upstream fxfall/ZWRT locked 7ed52d736133 -> f3f64be1659b6 (51
  first-parent commits): MT7916 WOE microcode SPR->KEY RAW hazard
  NOP fixes 9ffac10c581 (RX TID, PR #321) + f3f64be1659 (TX
  multicast sibling), roam offload preservation, NPU scale-up,
  cci_aclk boost, companion pacing, wlan caldata preinit extract,
  GPON L2 bridge offload, cpufreq default restored with boot-loop
  guard. Locked at fxfall's suggested minimum for WOE retest, not
  floating next head (10 further NPU commits excluded as variables).
- WOE stays off by default; this build exists to retest WOE under
  identical five-device conditions vs the v20261218.1 baseline
  (504 Mbps median, WOE off). Local 742 wifi flow gate retained as
  defence in depth (trial-applies at offset 105, no fuzz, against
  candidate patch stack). D15 upstream default off, no local override.
- Pull-back gates unchanged: FlowProxy/Prism/iStore/Mesh scans,
  Mesh sed delete assertion, sysupgrade.conf keep list, 38MiB budget.

## v20261218.1 (2026-12-18) - upstream whole-tree bump to 7ed52d7361
- Upstream fxfall/ZWRT locked 85b130b -> 7ed52d736133 (58 first-parent
  commits): WOE double-eval UAF fix 050376d (#255 candidate root
  cause), wifi_d15_en default off + TUN gate 1c72222 (#247), 737
  alignment 61cfdbb, kernel 7.3.9, ImmortalWrt merge, traffic
  counting, fullcone GC, PON/IPTV, se-ddr retirement (+32MiB).
- D15 adopts upstream default off; no local explicit override either
  way until on-device A/B decides. Local 742 wifi flow gate retained
  as defence in depth (trial-applies at offset 80, no fuzz, against
  candidate patch stack). WOE stays off by default; enabling needs
  five-device concentrated re-association pressure test first.
- Gates: D15 semantics flipped (explicit override forbidden),
  Prism/iStore pull-back scan, Mesh sed delete assertion,
  sysupgrade.conf full keep list in CI, 38MiB image budget.
  Design theme is pre-existing upstream common package, unchanged.
- Service page D15/HW/WOE wording updated to post-fix state;
  woe-status tests cover d15=0 and d15=unknown.

## v20261217.2 (2026-12-17) - FlowProxy removal, lab state machine, service-page batch
- Lab state machine with explicit production/lab state, exit carrier
  hard gate, check verdicts; system-services page gains lab enter/exit
  (danger confirmation, reboot to apply), PON polling switch, service
  state readback and read-only HW/D15/PON/mode status. HW stays on the
  upstream firewall page only (B scheme); D15/HW actual values come
  from the av5-woe aggregate backend, no new write ACL.
- Wizard encryption fix (password always writes sae-mixed, empty
  blocked), OTA scheme C completed (online check/download backend,
  ACL and pending marker removed; manual image pick + backup kept),
  backup lock/tar-verify/restore pre-backup, conflict --strict wired
  into WOE enable and lab enter/exit dangerous actions.
- FlowProxy fully removed (Rui 2026-12-17: no router-level proxy
  split needed). Package, i18n and its unique iputils-arping dep are
  explicitly deselected with reverse defconfig gates; conflict-check
  FlowProxy rules deleted. One-time migration (config version 7)
  restores dnsmasq from any FlowProxy dns backup, then deletes
  overlay residue (config, /etc/flowproxy, chnroute, rc.d links,
  menu/acl/cache); malformed backup state is preserved and retried,
  never blind-deleted. Eliminates the npu_offload_assist third
  writer that silently re-enabled flow_offloading_hw. FTTR, mwan3,
  SQM, IPTV, guest, N1 side-router and exit selection unchanged.

## v20261217.1 (2026-12-17) - wifi flow gate, lab entry, accumulated batch
- WiFi flow gate (local kernel patch 742, not submitted upstream):
  `zx279133_flow_dev_vlan_port()` refuses WiFi flow admission while
  WOE is inactive (`ZX279133_FLOW_PORT_NONE`), so fnoffload returns
  -EOPNOTSUPP and WiFi flows stay on the software flowtable in both
  directions; wired LAN/PON keep hardware offload. Fixes the
  WOE-off + D15-on + HW-on WiFi downlink blackhole without giving
  up wired hardware offload. Workflow injects patches/ into the
  upstream patch stack and fails fast on marker drift.
- Hardware offload first-boot default OFF (`flow_offloading_hw=0`,
  software offload on; upstream 98-sr1010 sets HW=1 earlier in
  uci-defaults order, the marker block wins on first boot) until
  the 742 gate is proven on-device; retained upgrades keep the
  user's choice. FlowProxy `npu_offload_assist` first-boot default
  OFF (upstream 1 silently re-enables HW on FlowProxy start);
  conflict-check warns while assist is on.
- Lab entry invariants (`av5-lab-apply`, `av5.lab.enabled`):
  idempotent, no-op in production; pins lan4=192.168.0.251/24 lab
  uplink, experiment LAN 192.168.10.1/24, guest 192.168.12.1/24
  disabled, optical WAN kept auto=0, no RA/DHCP leak upstream.
  A retained labwan interface migrates the flag on, so a
  retained-config flash self-heals the entry. Configured SSID/key
  and experiment variables (HW/WOE/D15) are never touched;
  factory/open WLAN is disabled. mock-uci tests in preflight+CI.
- Baked `/etc/sysupgrade.conf` keep list (tailscale state, defaults
  marker, backups, health/log, nlbwmon) so retention no longer
  depends on overlay-appended lines surviving.
- System menu respects upstream order (Rui 2026-12-16): AV5 items
  91/92/93 after upstream reboot(90); order<90 gates replaced.
- Accumulated since v20261216.1, first compiled in this version:
- P2-12 log layering (local part): persistent log ~3 days by native
  size rotation only, `log_size` 4096 -> 1024 (1MB + 1MB .old);
  daily `av5-log-rotate` whole-file rewrite removed (script deleted,
  cron line migrated out on upgrade); health sample trims only when
  over the 336-line cap instead of rewriting every 30min. NAND log
  writes drop from ~1.4GB/yr to ~0.3GB/yr. Longer history: N1 disk
  (own log 10MB+10MB landed 2026-12-16; AV5 remote syslog pending
  receiver choice, native logd cannot separate remote streams).
- PON initial-mode projection: baked `32-zte-npu-pon` starts GPON
  direct (`initial_mode=6 disable_tx=0`); preinit hook
  `86_av5_pon_project` re-projects UCI `pon.main.mode`/`enabled`
  before kmodloader on every boot (upstream S45 strips
  initial_mode on dual-BoB after bring-up, so write-back alone
  survives one boot). Manual picks and polling locks persist via
  pon.main.mode and are followed automatically; factory default
  GPON, polling still opt-in default off. Early GPON probe on
  dual-BoB optics needs controlled cold-boot A/B acceptance
  (direct mode=6, no mode=7 segment, O5, RX/TX, calibration,
  PPPoE ready time) before release.

- Health chart XY axes (temperature degC / RX dBm dual axis, time
  labels, NaN breaks), backup retention anti-nesting with hold-aside
  and 4-copy cap, management aligned with N1 (forced HTTPS,
  key-only SSH; root password stays for LuCI/TTL).
- LAN factory default 192.168.0.1/24 (scheme A, marker-gated first
  boot only; retained-config upgrades never rewrite a chosen LAN).

## v20261216.1 (2026-12-16) - first-boot autostart, menu/WOE regressions fixed
- Baked rc.d links (tailscale/sysntpd/nlbwmon/fixups/pon-auto/conflict-guard):
  enable-only in uci-defaults missed first boot after sysupgrade.
- System menu reboot back to bottom (AV5 items 85/86/87), WOE switch
  entry + ACL restored, marker preserved across sysupgrade, BBR removed
  (cubic), guest empty password defaults 88888888 sae-mixed, conflict
  coverage expanded, version/RES_VER/ACL gates in preflight+CI.

## v20261215.1 (2026-12-15) - WOE off, ET/ZT removed, log 7d, rc.d dedupe
- WOE off: files/etc/modules.d/mt7915e = `mt7915e zte_woe_en=0`
  (upstream fxfall/ZWRT#224 mt76 tx-complete use-after-free on mass
  re-association); wifi_d15_en deliberately kept; uci-defaults rewrites
  the overlay copy so retained config cannot shadow it. Re-enable only
  after upstream fix is proven on this unit (mass re-association test)
- EasyTier/ZeroTier fully removed: seed drops luci-app-easytier,
  workflow no longer clones it, download pages/menu/acl/helpers deleted,
  av5-netfix no longer recreates the zerotier zone/fw4 placeholders;
  one-time migration (config v5) clears overlay residue (configs, init,
  rc.d links, downloaded cores, LuCI residue, firewall zone/forwardings/
  includes) on retained-config sysupgrade
- online hosts: per-host "restore default" button clears the remark and
  the synced DHCP name (static lease sections keep everything but name)
- guest WiFi distinction: orange card + tag on the guest page; stock
  wireless page guest rows get orange background + tag via av5-top.js
- log retention: last 7 days (av5-log-rotate daily, in-place filter of
  av5-system.log + .old, seamless append); log_size 256 -> 4096KB so
  size rotation does not drop the week first; legacy tail-trim cron gone
- rc.d double links cleaned (S30+S80 tailscale, S30+S98 sysntpd):
  av5-rcd-dedupe keeps the START-matching link, runs in uci-defaults
  and every boot via av5-fixups

## v20261214.5 (2026-12-14) - next batch: 23 items + Tailscale page
- WiFi factory SSIDs av5-2.4g/av5-5g/av5-guest only when unconfigured;
  retained config never overwritten; stale setup pending self-clears
- EasyTier/ZeroTier entry-only: cores downloaded on demand (ET core+cli
  no web, sha256 pinned + mirrors; ZT core + upstream LuCI page via apk
  signed repo), default-off; self-written ZeroTier page removed
- WireGuard status menu entry removed, VPN page is the single entry
- PON default GPON manual; polling opt-in switch (default off), matched
  mode lock persisted, manual choice wins
- guest WiFi dual-band template completed (isolated, default off) + QR page
- online hosts page: per-MAC remarks synced to DHCP host name, brand guess
- health page: flowtable hw/sw offload counters, 30min history curve (7d)
- OTA: pre-flash image test, pending marker + rollback hint, backup
  create/list/one-click restore; HTTPS+sha256 (no true signature)
- board.json self-heal (port status), back-to-top inner-scroll fix,
  mobile sticky header, tailscale/sysntpd start earlier (S30),
  nlbwmon default off, easytier/zerotier init default-off enforced
- Tailscale page: IPv4+IPv6, small 3-col buttons, logged-in greys
  start/login, two-line device cards, detail modal below online status
- workflow: manual dispatch only

## v20261214.4 (2026-12-14) - easytier init exec bit + release empty-asset fix

## v20261214.3 (2026-12-14) - defect-fix release, not yet flashed
- tailscale: restore feed init/config (workflow sed deleted them in .2);
  self-written LuCI page VPN -> Tailscale (status/start/stop/login state)
- network invariants every boot (av5-fixups START=12 + uci-defaults):
  wan=pon.41 PPPoE no legacy bridge type, wan6 disabled on pon.41,
  pon.41 VLAN device ensured, stale br-wan/br-wan6 shells removed,
  tailscale iface + firewall zone (ACCEPT/masq/device) corrected,
  zerotier fw4 include placeholders
- pon-auto formal init service with lock; rc.local line stripped
- back-to-top button injected into theme footer.ut (was header, never hit)
- LuCI refresh 1s via luci.main.pollinterval (was dead sed on luci.js)
- default-off enforced each sysupgrade: ddns/sqm/easytier/adblock/upnp/
  https-dns-proxy/zerotier/mwan3/ksmbd (nlbwmon stays on)
- seed cleanup: drop non-feed luci-app-argon-config (bundled in theme),
  luci-app-nft-qos (eqos+npu-qos instead), luci-app-netspeedtest/
  speedtest-cli (cdnspeedtest CLI instead)
- pon default mode=gpon (rom xgpon fails on GPON line)
- av5-ota mirror fallback (gh-proxy/ghproxy) + longer timeout, device-tested
- EasyTier core/web/cli v2.6.4 aarch64 baked in (sha256 pinned), LuCI page
  under VPN menu; ZeroTier verified complete, default-off; WireGuard
  disabled template interface wg0 with on-device generated key
- optical sample parses zte-ponctl RX; mwan3 hotplug silent when disabled
- SQM queue rebound eth1->pppoe-wan; DDNS examples removed; guest WiFi
  template (disabled, isolated 192.168.2.0/24); ksmbd USB share template;
  stale fstab mount removed; nlbwmon DB on overlay; dnsmasq lan+guest only;
  HTTPS LuCI via luci-ssl (self-signed, HTTP kept)
- default-off expanded (autoreboot/eqos/wifi_schedule/zte-iptv*/radius/
  wsdd2/etherwake/client-limits/sqm-npu); cpufreq kept as system base
- workflow: external clone pinned to commit, failures fatal, missing
  seed packages now fail the build

## v20261214.1 (2026-12-14)
- 上游 fxfall/ZWRT @ 272deb42d7e4c98a90f74d7a5976c7e136acebef，profile zte_g7615av5
- 固化默认：dropbear 全接口、LAN DHCP、Argon 双端、刷新 1 秒、时区、
  Tailscale 全套直连、BBR、usteer、回顶部悬浮按钮
- 功能包带开关：nlbwmon、定时重启/WiFi、DDNS、UPnP、WoL、adblock、
  日志持久化、温度/光功率+曲线、OTA 更新页、mwan3、SQM、加密 DNS、
  设备限速、USB SMB(ksmbd)、4G 备份 WAN 驱动、网速测试、自动备份、
  EasyTier、ZeroTier、WireGuard、luci-app-tailscale
- 不精简；种子无个人信息
- 发布流程：Release + version.json + sha256 + 种子/缺包清单溯源

## v20261213 (2026-12-13)
- 首版自编译：initramfs + sysupgrade，LuCI 中文、zte-iptv、mtd 工具
