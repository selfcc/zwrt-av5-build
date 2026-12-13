# zwrt-av5-build

ZTE G7615AV5 自编译 ZWRT 固件（GitHub Actions 在线编译）。

- 上游：fxfall/ZWRT，锁定 commit 见 workflow `UPSTREAM_SHA`
- 机型 profile：`zte_g7615av5`
- 版本号：日期+序号（如 `v20261214.1`），固件内 `/etc/av5-version`
- 种子：`seed.config`（包清单）；`files/` 默认配置覆盖；`packages/` 自写 LuCI 包
- 发布：每版 GitHub Release 附固件、sha256、种子、缺包清单、溯源说明
- OTA：固件后台「系统 → AV5 OTA 更新」拉 Release 的 `version.json`，
  验 sha256、升级前自动备份配置、保留配置刷入、手动确认
- 种子不含任何个人信息（账号/密码/LOID/WiFi 密码只在设备 overlay）

## 默认固化
dropbear 全接口监听、LAN DHCP 开、Argon 双端主题、LuCI 刷新 1 秒、
时区 Asia/Shanghai、Tailscale 本体+自启+防火墙区+LuCI 入口、BBR、
usteer、右下角半透明回顶部按钮。

## 功能开关（默认关为主）
流量监控、定时重启/WiFi、LED（系统页）、DDNS、UPnP、WoL、访客 WiFi
（无线页添加）、去广告、日志持久化、温度/光功率状态与曲线（内存采样）、
OTA、多拨 mwan3、SQM、加密 DNS、IPv6 防火墙、设备限速、USB SMB、
4G 备份 WAN、网速测试、自动备份、EasyTier、ZeroTier、WireGuard。

不精简：主题/语言包/FTTR/VoIP/调试工具全保留。
