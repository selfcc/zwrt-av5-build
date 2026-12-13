# Changelog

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
