include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-av5-ota
PKG_VERSION:=1.0
PKG_RELEASE:=1
PKG_LICENSE:=MIT

LUCI_TITLE:=AV5 OTA update and status page
LUCI_DEPENDS:=+curl +ca-bundle
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
$(eval $(call BuildPackage,luci-app-av5-ota))
