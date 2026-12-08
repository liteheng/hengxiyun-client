# 恒汐云客户端 v1.0.0

简体中文跨平台代理客户端，采用 Tauri v2、Rust 与 Apple Liquid Glass 风格界面。

## 三端特性
- macOS Apple Silicon：系统代理、TUN、实时上下行差分网速。
- Windows x64：Mihomo 独立进程与 Wintun TUN，NSIS 安装。
- Android arm64：VPNService、Mihomo 与 hev-socks5-tunnel，适配移动端。
- 保留 14 幕连接剧场、线路与订阅同步、诊断和深浅色界面。

源码仓库：https://github.com/liteheng/hengxiyun-client

## 下载
正式文件见 [GitHub Releases](https://github.com/liteheng/hengxiyun-client/releases/tag/v1.0.0)与 Cloudflare R2 国内高速直链（待配置）。两通道应提供相同文件和 SHA256SUMS.txt；未提供链接前请勿信任第三方镜像。

## 本地源码构建
需要 Node.js、Rust stable 和各平台 Tauri v2 工具链；先运行 `npm ci`。

将官方 Mihomo **v1.19.33** 对应平台文件放入 `src-tauri/binaries/`：macOS `mihomo`、Windows `mihomo.exe`；同时放入 `Country.mmdb`、`geoip.dat`、`geosite.dat`。Windows 还需官方签名 `wintun.dll`。下载后对照官方发布资产摘要验证，禁止替换未知内核。`scripts/fetch-mihomo.sh` 默认获取 latest，复现本版本请固定 v1.19.33 下载，不使用 latest。

```sh
# macOS arm64（Xcode Command Line Tools）
arch -arm64 npm run tauri -- build --target aarch64-apple-darwin --bundles app
# Windows x64，macOS 交叉构建需 cargo-xwin、LLVM、NSIS
export XWIN_ARCH=x86_64
export PATH="/opt/homebrew/opt/llvm/bin:$PATH"
npm run tauri -- build --runner cargo-xwin --target x86_64-pc-windows-msvc --config src-tauri/tauri.windows.conf.json --bundles nsis
# Android：安装 SDK 34、NDK 26.3、JDK 17，按实际机器修改 android-env.sh
source scripts/android-env.sh
# 首次构建需初始化 hev 子模块，并准备 JNI libmihomo.so（官方 android-arm64 内核）与 Geo assets
npm run tauri -- android build --target aarch64 --apk --config src-tauri/tauri.android.conf.json
```

Android 工程源码位于 `src-tauri/gen/android/`，必须保留 VPNService、JNI 桥接与图标定制。签名材料只允许存于仓库外；`scripts/android-sign.sh` 从用户主目录读取，不提交任何凭证。

## 下载依赖与仓库体积
仓库只保存源码，不提交 `release-v1.0.0/`、`target/`、`node_modules/`、安装包、DLL/SO 或下载的内核及 Geo 数据。当前 Mihomo 三端内核均超过 20 MB，GeoIP 数据超过 10 MB，均被忽略，避免推送大文件及仓库膨胀。

桌面 CI 的 `scripts/fetch-mihomo.sh` 会自动下载内核（默认 latest，不保证复现 v1.0.0）；本地复现请按前述要求手动下载固定 v1.19.33。Geo 数据须在构建前手动从 [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat/releases/tag/latest) 下载 `country.mmdb`（保存为 `Country.mmdb`）、`geoip.dat`、`geosite.dat` 到 `src-tauri/binaries/`，校验 SHA256；已记录的本地摘要见第三方声明。上游滚动更新可能导致新下载文件摘要不同，复现需要保存原始快照，不能将 latest 视为固定版本。Windows 另从 https://www.wintun.net/ 下载官方预编译包，并保留其许可。Android 构建需手动把同一组 Geo 数据复制到 `src-tauri/gen/android/app/src/main/assets/mihomo/`，准备 `app/src/main/jniLibs/arm64-v8a/libmihomo.so` 并执行 `scripts/android-hev-build.sh`；这些下载数据和生成二进制不入库。现有 CI 不自动准备上述全部资源，首次构建前须补齐。

## 安全与隐私自证
内核以独立进程运行，发布校验表分别列出安装包及三个 Mihomo 二进制的 SHA256。安装包解出内核后可用 `shasum -a 256` 比对；还应对照 MetaCubeX 官方 v1.19.33 资产，不将本地校验表等同于第三方审计。
登录会话与订阅由服务端返回，客户端需在本机保存会话信息；本项目不承诺服务器“无日志”，请独立审阅 `src-tauri/src/portal.rs` 与 Android VPNService。不要提交真实账号、Cookie、订阅、卡密、运行日志或签名文件。
macOS 使用 ad-hoc 签名，非 Apple 公证；Windows 未使用商业代码签名，下载后请核验摘要。

## 协议
客户端按 [GPL-3.0](LICENSE) 发布，无任何担保。再分发二进制必须按 GPL 提供对应完整源码、构建脚本、许可证及修改说明。第三方组件各自保留其许可证和版权，见 [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md)。
