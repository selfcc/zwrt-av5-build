# Changelog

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
