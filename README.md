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

## 回滚预案
- OTA/保留配置刷入前自动备份配置到 /overlay/av5-backups（留 4 份），
  刷坏或配置异常时在后台「备份与更新」恢复，或 SSH sysupgrade -r。
- 固件刷坏无法启动：TTL/U-Boot 恢复（env 备份与原厂备份见私有备忘录），
  禁用 fw_setenv（本包已移除 uboot-envtools）。
- 线路回滚：光纤拔回旧华为光猫+水星拨号，旧猫不重置。
- 软件包源为上游快照源，勿自行安装 kmod 类内核包。

## 功耗估算模型（健康自检页，标注估算 ±25%）
模型：P = 基线 4.0W + CPU 系数 2.0×load1 + WiFi 系数 1.5×(双频 txpower 和/54)
+ PON 1.0W + USB 0.5W/设备。参数在 UCI `av5.power.*` 可调，预留米家插座校准。
依据：CPE 参数模型按接口分项、空闲占绝大部分；WiFi6 路由空闲 6–10W、忙 10–18W；
ONU 2.5–5.8W、家庭网关 3–11W；适配器 12V/2A=24W 上限、空闲约 30–70%。
中兴官网无 G7615AV5 整机功耗参数，仅电源规格 12V DC、适配器 12V/2A=24W 上限；同门实测 F7015TV3 待机 3.7W、G7615 关 WiFi 降约 1.5W。据此 AV5 估算空闲约 6.5W、忙约 8.5–10.5W。非实测，待米家插座校准后改参数。
