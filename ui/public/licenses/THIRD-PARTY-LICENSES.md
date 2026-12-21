# 第三方组件与版权声明

本客户端使用 GPL-3.0。各组件保留原作者版权及独立许可；本文件不将其他组件改为 GPL。

| 组件 | 版权归属 | 许可证 | 官方源码 / 来源 |
|---|---|---|---|
| Mihomo (Clash.Meta v1.19.33) | MetaCubeX / Mihomo contributors | GPL-3.0 | https://github.com/MetaCubeX/mihomo/tree/v1.19.33 |
| hev-socks5-tunnel | hev / Heiher | MIT | https://github.com/heiher/hev-socks5-tunnel |
| Wintun | WireGuard LLC / Jason A. Donenfeld | GPL-2.0 源码；官方 Prebuilt 单独许可 | https://www.wintun.net/ · https://git.zx2c4.com/wintun |
| Tauri v2 与 Rust 生态 | 各依赖作者（下表逐项列出） | MIT / Apache-2.0 为主，具体以各包许可为准 | https://github.com/tauri-apps/tauri |
| GeoIP / GeoSite / Country.mmdb | MetaCubeX / Loyalsoldier / MaxMind 及上游数据作者 | CC-BY-SA-4.0 / GPL-3.0 等，具体按对应数据来源，不适用统一许可 | https://github.com/MetaCubeX/meta-rules-dat · https://github.com/Loyalsoldier/v2ray-rules-dat · https://dev.maxmind.com/geoip/geolite2-free-geolocation-data/ |

Mihomo 使用未修改官方二进制，以独立进程运行；发布校验表列出内核摘要。GPL 全文见 LICENSE。对应源码须随二进制发布提供，不得只提供安装包而遗漏客户端和内核源码。

Wintun 官方预编译 DLL 适用其 ZIP 附带的单独分发许可，完整文本见 third-party-licenses/Wintun.txt，不将 GPL-2.0-only 驱动源码静态链接到本客户端。

## Geo 数据来源与本地 SHA256

项目仓库：https://github.com/liteheng/hengxiyun-client
版本发布：https://github.com/liteheng/hengxiyun-client/releases/tag/v1.0.0

按发布者提供的来源信息，上游为 [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)，基于 MaxMind GeoLite2 / [Loyalsoldier 规则集](https://github.com/Loyalsoldier/v2ray-rules-dat) 及其引用的社区数据。下载入口为 https://github.com/MetaCubeX/meta-rules-dat/releases/tag/latest ，资产名分别为 `country.mmdb`、`geoip.dat`、`geosite.dat`（本地 `Country.mmdb` 保留首字母大写）。上游 README 列出具体 GeoIP/GeoSite 派生规则与致谢。

以下摘要直接计算自本机现有文件，未替换数据；来源依据为发布者声明，而非对历史下载日志或固定上游快照的独立验证。滚动 latest 不证明与本地文件逐字节一致。

| 本地文件 | 字节数 | SHA256 |
|---|---:|---|
| `src-tauri/binaries/Country.mmdb` | 7650367 | `f604d54eb3d5a6fdab9747c0c62f0b489134b6d94df9e9eb20f1c5e2a537dbfa` |
| `src-tauri/binaries/geoip.dat` | 16546071 | `06c1d50d0013af57ffe78c5af93f0dc6aa998890f3ee231393816f9117810c4a` |
| `src-tauri/binaries/geosite.dat` | 4356022 | `3fee9b84efce1ef142974a18b48b9b12d2cf8ccb8017dd4ec16e3906bcb7da69` |

Geo 数据不因放入本项目而变更许可。MaxMind GeoLite2 数据由 MaxMind 提供（https://www.maxmind.com/），使用和再分发须遵守其 GeoLite2 条款（https://dev.maxmind.com/geoip/geolite2-free-geolocation-data/）及适用的署名/共享要求；Loyalsoldier 规则集按其 GPL-3.0 与各原始来源条款处理。不能用单一 CC-BY-SA-4.0 或 GPL-3.0 覆盖全部数据，也不将来源记录等同于 MaxMind 授权证明。Geo 二进制及 Android 副本不随 Git 源码提交；再次打包数据时须核对对应快照与完整条款。


## Rust 依赖锁定清单

由 Cargo.lock 对应 cargo metadata 生成（包括目标特定及构建依赖）；版权文本按可取得的包原文保存在 third-party-licenses/rust/。未知许可不推定 MIT。

| 包与版本 | 许可证表达式 | 作者 / 源码 |
|---|---|---|
| adler2 2.0.1 | 0BSD OR MIT OR Apache-2.0 | Jonas Schievink <jonasschievink@gmail.com>, oyvindln <oyvindln@users.noreply.github.com> https://github.com/oyvindln/adler2 |
| aho-corasick 1.1.5 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/aho-corasick |
| alloc-no-stdlib 3.0.0 | BSD-3-Clause | Daniel Reiter Horn <danielrh@dropbox.com> https://github.com/dropbox/rust-alloc-no-stdlib |
| alloc-stdlib 0.3.0 | BSD-3-Clause | Daniel Reiter Horn <danielrh@dropbox.com> https://github.com/dropbox/rust-alloc-no-stdlib |
| android_system_properties 0.1.7 | MIT OR Apache-2.0 | Nicolas Silva <nical@fastmail.com> https://github.com/nical/android_system_properties |
| anyhow 1.0.105 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/anyhow |
| atomic-waker 1.1.2 | Apache-2.0 OR MIT | Stjepan Glavina <stjepang@gmail.com>, Contributors to futures-rs https://github.com/smol-rs/atomic-waker |
| autocfg 1.5.1 | Apache-2.0 OR MIT | Josh Stone <cuviper@gmail.com> https://github.com/cuviper/autocfg |
| base64 0.21.7 | MIT OR Apache-2.0 | Alice Maz <alice@alicemaz.com>, Marshall Pierce <marshall@mpierce.org> https://github.com/marshallpierce/rust-base64 |
| base64 0.22.1 | MIT OR Apache-2.0 | Marshall Pierce <marshall@mpierce.org> https://github.com/marshallpierce/rust-base64 |
| base64 0.23.1 | MIT OR Apache-2.0 | Marshall Pierce <marshall@mpierce.org> https://github.com/marshallpierce/rust-base64 |
| bit-set 0.11.1 | Apache-2.0 OR MIT | Alexis Beingessner <a.beingessner@gmail.com> https://github.com/contain-rs/bit-vec |
| bit-vec 0.10.2 | Apache-2.0 OR MIT | Alexis Beingessner <a.beingessner@gmail.com> https://github.com/contain-rs/bit-vec |
| bitflags 2.13.2 | MIT OR Apache-2.0 | The Rust Project Developers https://github.com/bitflags/bitflags |
| block-buffer 0.12.1 | MIT OR Apache-2.0 | RustCrypto Developers https://github.com/RustCrypto/utils |
| block2 0.6.2 | MIT | Mads Marquart <mads@marquart.dk> https://github.com/madsmtm/objc2 |
| brotli 9.1.5 | BSD-3-Clause AND MIT | Daniel Reiter Horn <danielrh@dropbox.com>, The Brotli Authors https://github.com/dropbox/rust-brotli |
| brotli-decompressor 6.4.2 | BSD-3-Clause/MIT | Daniel Reiter Horn <danielrh@dropbox.com>, The Brotli Authors https://github.com/dropbox/rust-brotli-decompressor |
| bs58 0.5.1 | MIT/Apache-2.0 |  https://github.com/Nullus157/bs58-rs |
| byteorder 1.5.1 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/byteorder |
| bytes 1.12.2 | MIT | Carl Lerche <me@carllerche.com>, Sean McArthur <sean@seanmonstar.com> https://github.com/tokio-rs/bytes |
| camino 1.2.6 | MIT OR Apache-2.0 | Without Boats <saoirse@without.boats>, Ashley Williams <ashley666ashley@gmail.com>, Steve Klabnik <steve@steveklabnik.com>, Rain <rain@sunshowers.io> https://github.com/camino-rs/camino |
| cargo-platform 0.3.3 | MIT OR Apache-2.0 |  https://github.com/rust-lang/cargo |
| cargo_metadata 0.23.1 | MIT | Oliver Schneider <git-spam-no-reply9815368754983@oli-obk.de> https://github.com/oli-obk/cargo_metadata |
| cargo_toml 1.0.1 | Apache-2.0 OR MIT | Kornel <kornel@geekhood.net> https://gitlab.com/lib.rs/cargo_toml |
| cc 1.13.0 | MIT OR Apache-2.0 |  https://github.com/rust-lang/cc-rs |
| cesu8 1.1.0 | Apache-2.0/MIT | Eric Kidd <git@randomhacks.net> https://github.com/emk/cesu8-rs |
| cfb 0.14.0 | MIT | Matthew D. Steele <mdsteele@alum.mit.edu> https://github.com/mdsteele/rust-cfb |
| cfg-if 1.0.5 | MIT OR Apache-2.0 | Alex Crichton <alex@alexcrichton.com> https://github.com/rust-lang/cfg-if |
| cfg_aliases 0.2.2 | MIT | Zicklag <zicklag@katharostech.com> https://github.com/katharostech/cfg_aliases |
| chacha20 0.10.2 | MIT OR Apache-2.0 | RustCrypto Developers https://github.com/RustCrypto/stream-ciphers |
| chrono 0.4.45 | MIT OR Apache-2.0 |  https://github.com/chronotope/chrono |
| combine 4.6.9 | MIT | Markus Westerlind <marwes91@gmail.com> https://github.com/Marwes/combine |
| const-oid 0.10.3 | Apache-2.0 OR MIT | RustCrypto Developers https://github.com/RustCrypto/formats |
| cookie 0.18.3 | MIT OR Apache-2.0 | Sergio Benitez <sb@sergio.bz>, Alex Crichton <alex@alexcrichton.com> https://github.com/SergioBenitez/cookie-rs |
| cookie_store 0.22.1 | MIT OR Apache-2.0 | Patrick Fernie <patrick.fernie@gmail.com> https://github.com/pfernie/cookie_store |
| core-foundation 0.10.1 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/servo/core-foundation-rs |
| core-foundation-sys 0.8.7 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/servo/core-foundation-rs |
| core-graphics 0.25.0 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/servo/core-foundation-rs |
| core-graphics-types 0.2.0 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/servo/core-foundation-rs |
| cpufeatures 0.3.1 | MIT OR Apache-2.0 | RustCrypto Developers https://github.com/RustCrypto/utils |
| crc32fast 1.5.6 | MIT OR Apache-2.0 | Sam Rijs <srijs@airpost.net>, Alex Crichton <alex@alexcrichton.com> https://github.com/srijs/rust-crc32fast |
| crossbeam-channel 0.5.17 | MIT OR Apache-2.0 |  https://github.com/crossbeam-rs/crossbeam |
| crossbeam-utils 0.8.23 | MIT OR Apache-2.0 |  https://github.com/crossbeam-rs/crossbeam |
| crypto-common 0.2.2 | MIT OR Apache-2.0 | RustCrypto Developers https://github.com/RustCrypto/traits |
| cssparser 0.38.0 | MPL-2.0 | Simon Sapin <simon.sapin@exyr.org> https://github.com/servo/rust-cssparser |
| cssparser-macros 0.7.1 | MPL-2.0 | Simon Sapin <simon.sapin@exyr.org> https://github.com/servo/rust-cssparser |
| ctor 1.0.14 | Apache-2.0 OR MIT | Matt Mastracci <matthew@mastracci.com> https://github.com/mmastrac/linktime |
| darling 0.24.1 | MIT | Ted Driggs <ted.driggs@outlook.com> https://github.com/TedDriggs/darling |
| darling_core 0.24.1 | MIT | Ted Driggs <ted.driggs@outlook.com> https://github.com/TedDriggs/darling |
| darling_macro 0.24.1 | MIT | Ted Driggs <ted.driggs@outlook.com> https://github.com/TedDriggs/darling |
| deranged 0.5.9 | MIT OR Apache-2.0 | Jacob Pratt <jacob@jhpratt.dev> https://github.com/jhpratt/deranged |
| derive_more 2.1.1 | MIT | Jelte Fennema <github-tech@jeltef.nl> https://github.com/JelteF/derive_more |
| derive_more-impl 2.1.1 | MIT | Jelte Fennema <github-tech@jeltef.nl> https://github.com/JelteF/derive_more |
| digest 0.11.3 | MIT OR Apache-2.0 | RustCrypto Developers https://github.com/RustCrypto/traits |
| dirs 6.0.0 | MIT OR Apache-2.0 | Simon Ochsenreither <simon@ochsenreither.de> https://github.com/soc/dirs-rs |
| dirs 7.0.0 | MIT OR Apache-2.0 | Simon Ochsenreither <simon@ochsenreither.de> https://codeberg.org/dirs/dirs-rs |
| dirs-sys 0.5.0 | MIT OR Apache-2.0 | Simon Ochsenreither <simon@ochsenreither.de> https://github.com/dirs-dev/dirs-sys-rs |
| dispatch2 0.3.1 | Zlib OR Apache-2.0 OR MIT | Mads Marquart <mads@marquart.dk>, Mary <mary@mary.zone> https://github.com/madsmtm/objc2 |
| displaydoc 0.2.7 | MIT OR Apache-2.0 | Jane Lusby <jlusby@yaah.dev> https://github.com/yaahc/displaydoc |
| document-features 0.2.12 | MIT OR Apache-2.0 | Slint Developers <info@slint.dev> https://github.com/slint-ui/document-features |
| dom_query 0.30.0 | MIT | niklak <morgenpurple@gmail.com>, importcjj <importcjj@gmail.com> https://github.com/niklak/dom_query |
| dpi 0.1.2 | Apache-2.0 AND MIT |  https://github.com/rust-windowing/winit |
| dtoa 1.0.11 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/dtoa |
| dtoa-short 0.3.5 | MPL-2.0 | Xidorn Quan <me@upsuper.org> https://github.com/upsuper/dtoa-short |
| dunce 1.0.5 | CC0-1.0 OR MIT-0 OR Apache-2.0 | Kornel <kornel@geekhood.net> https://gitlab.com/kornelski/dunce |
| dyn-clone 1.0.20 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/dyn-clone |
| embed-resource 3.0.12 | MIT | наб <nabijaczleweli@nabijaczleweli.xyz>, Cat Plus Plus <piotrlegnica@piotrl.pl>, Liigo <liigo@qq.com>, azyobuzin <azyobuzin@users.sourceforge.jp>, Peter Atashian <retep998@gmail.com>, pravic <ehysta@gmail.com>, Gabriel Majeri <gabriel.majeri6@gmail.com>, SonnyX, Johan Andersson <repi@repi.se>, Jordan Poles <jpdev.noreply@gmail.com>, MSxDOS <melcodos@gmail.com>, Jim McGrath <jimmc2@gmail.com>, roblabla <unfiltered@roblab.la>, Jasper Bekkers <jasper@traverseresearch.nl>, Richard Markiewicz <rmarkiewicz@devolutions.net>, Emerson de Freitas Barcelos <emersonfxbx@gmail.com>, Li Keqing <me@kaze.ai>, Alexis Bourget <alexis.bourget@gmail.com>, Michael Farrell <micolous+git@gmail.com>, Jacob Okamoto <oko@oko.io>, Marijn Suijten <marijn@traverseresearch.nl>, Lucas Nogueira <lucas@tauri.app>, CharlesChen0823 <yongchen0823@gmail.com>, Daniel Schaefer <dhs@frame.work>, Rene Leonhardt, ssrlive, Kan-Ru Chen <kanru@kanru.info>, Tony <legendmastertony@gmail.com>, Berrysoft <Strawberry_Str@hotmail.com>, Marcus Ahlberg <marcus.ahlberg@kvaser.com>, Thomas Eizinger <thomas@eizinger.io> https://github.com/nabijaczleweli/rust-embed-resource |
| embed_plist 1.2.2 | MIT OR Apache-2.0 | Nikolai Vazquez <hello@nikolaivazquez.com> https://github.com/nvzqz/embed-plist-rs |
| equivalent 1.0.3 | Apache-2.0 OR MIT |  https://github.com/indexmap-rs/equivalent |
| erased-serde 0.4.11 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/erased-serde |
| errno 0.3.15 | MIT OR Apache-2.0 | Chris Wong <lambda.fairy@gmail.com>, Dan Gohman <dev@sunfishcode.online> https://github.com/lambda-fairy/rust-errno |
| fastrand 2.5.0 | Apache-2.0 OR MIT | Stjepan Glavina <stjepang@gmail.com> https://github.com/smol-rs/fastrand |
| fdeflate 0.3.7 | MIT OR Apache-2.0 | The image-rs Developers https://github.com/image-rs/fdeflate |
| find-msvc-tools 0.1.17 | MIT OR Apache-2.0 |  https://github.com/rust-lang/cc-rs |
| flate2 1.1.11 | MIT OR Apache-2.0 | Alex Crichton <alex@alexcrichton.com>, Josh Triplett <josh@joshtriplett.org> https://github.com/rust-lang/flate2-rs |
| fnv 1.0.7 | Apache-2.0 / MIT | Alex Crichton <alex@alexcrichton.com> https://github.com/servo/rust-fnv |
| foldhash 0.2.0 | Zlib | Orson Peters <orsonpeters@gmail.com> https://github.com/orlp/foldhash |
| foreign-types 0.5.0 | MIT/Apache-2.0 | Steven Fackler <sfackler@gmail.com> https://github.com/sfackler/foreign-types |
| foreign-types-macros 0.2.4 | MIT/Apache-2.0 | Steven Fackler <sfackler@gmail.com> https://github.com/sfackler/foreign-types |
| foreign-types-shared 0.3.1 | MIT/Apache-2.0 | Steven Fackler <sfackler@gmail.com> https://github.com/sfackler/foreign-types |
| form_urlencoded 1.2.3 | MIT OR Apache-2.0 | The rust-url developers https://github.com/servo/rust-url |
| futures-channel 0.3.34 | MIT OR Apache-2.0 |  https://github.com/rust-lang/futures-rs |
| futures-core 0.3.34 | MIT OR Apache-2.0 |  https://github.com/rust-lang/futures-rs |
| futures-io 0.3.34 | MIT OR Apache-2.0 |  https://github.com/rust-lang/futures-rs |
| futures-macro 0.3.34 | MIT OR Apache-2.0 |  https://github.com/rust-lang/futures-rs |
| futures-sink 0.3.34 | MIT OR Apache-2.0 |  https://github.com/rust-lang/futures-rs |
| futures-task 0.3.34 | MIT OR Apache-2.0 |  https://github.com/rust-lang/futures-rs |
| futures-util 0.3.34 | MIT OR Apache-2.0 |  https://github.com/rust-lang/futures-rs |
| getrandom 0.2.17 | MIT OR Apache-2.0 | The Rand Project Developers https://github.com/rust-random/getrandom |
| getrandom 0.3.4 | MIT OR Apache-2.0 | The Rand Project Developers https://github.com/rust-random/getrandom |
| getrandom 0.4.4 | MIT OR Apache-2.0 | The Rand Project Developers https://github.com/rust-random/getrandom |
| glob 0.3.4 | MIT OR Apache-2.0 | The Rust Project Developers https://github.com/rust-lang/glob |
| hashbrown 0.12.3 | MIT OR Apache-2.0 | Amanieu d'Antras <amanieu@gmail.com> https://github.com/rust-lang/hashbrown |
| hashbrown 0.17.2 | MIT OR Apache-2.0 |  https://github.com/rust-lang/hashbrown |
| heck 0.5.0 | MIT OR Apache-2.0 |  https://github.com/withoutboats/heck |
| hex 0.4.3 | MIT OR Apache-2.0 | KokaKiwi <kokakiwi@kokakiwi.net> https://github.com/KokaKiwi/rust-hex |
| html5ever 0.40.1 | MIT OR Apache-2.0 | The html5ever Project Developers https://github.com/servo/html5ever |
| http 1.6.0 | MIT OR Apache-2.0 | Alex Crichton <alex@alexcrichton.com>, Carl Lerche <me@carllerche.com>, Sean McArthur <sean@seanmonstar.com> https://github.com/hyperium/http |
| http-body 1.1.0 | MIT | Carl Lerche <me@carllerche.com>, Lucio Franco <luciofranco14@gmail.com>, Sean McArthur <sean@seanmonstar.com> https://github.com/hyperium/http-body |
| http-body-util 0.1.5 | MIT | Carl Lerche <me@carllerche.com>, Lucio Franco <luciofranco14@gmail.com>, Sean McArthur <sean@seanmonstar.com> https://github.com/hyperium/http-body |
| httparse 1.10.1 | MIT OR Apache-2.0 | Sean McArthur <sean@seanmonstar.com> https://github.com/seanmonstar/httparse |
| hybrid-array 0.4.15 | MIT OR Apache-2.0 | RustCrypto Developers https://github.com/RustCrypto/hybrid-array |
| hyper 1.13.0 | MIT | Sean McArthur <sean@seanmonstar.com> https://github.com/hyperium/hyper |
| hyper-rustls 0.27.10 | Apache-2.0 OR ISC OR MIT |  https://github.com/rustls/hyper-rustls |
| hyper-util 0.1.21 | MIT | Sean McArthur <sean@seanmonstar.com> https://github.com/hyperium/hyper-util |
| iana-time-zone 0.1.65 | MIT OR Apache-2.0 | Andrew Straw <strawman@astraw.com>, René Kijewski <rene.kijewski@fu-berlin.de>, Ryan Lopopolo <rjl@hyperbo.la> https://github.com/strawlab/iana-time-zone |
| ico 0.6.0 | MIT | Matthew D. Steele <mdsteele@alum.mit.edu> https://github.com/mdsteele/rust-ico |
| icu_collections 2.4.0 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| icu_locale_core 2.4.0 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| icu_normalizer 2.4.0 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| icu_normalizer_data 2.4.0 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| icu_properties 2.4.0 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| icu_properties_data 2.4.0 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| icu_provider 2.4.0 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| ident_case 1.0.1 | MIT/Apache-2.0 | Ted Driggs <ted.driggs@outlook.com> https://github.com/TedDriggs/ident_case |
| idna 1.1.0 | MIT OR Apache-2.0 | The rust-url developers https://github.com/servo/rust-url/ |
| idna_adapter 1.2.2 | Apache-2.0 OR MIT | The rust-url developers https://github.com/hsivonen/idna_adapter |
| indexmap 1.9.3 | Apache-2.0 OR MIT |  https://github.com/bluss/indexmap |
| indexmap 2.14.2 | Apache-2.0 OR MIT |  https://github.com/indexmap-rs/indexmap |
| infer 0.22.0 | MIT | Bojan <dbojan@gmail.com> https://github.com/bojand/infer |
| ipnet 2.12.3 | MIT OR Apache-2.0 | Kris Price <kris@krisprice.nz> https://github.com/krisprice/ipnet |
| is-docker 0.2.0 | MIT | Sean Larkin <TheLarkInn@users.noreply.github.com> https://github.com/TheLarkInn/is-docker |
| is-wsl 0.4.0 | MIT | Sean Larkin <TheLarkInn@users.noreply.github.com> https://github.com/TheLarkInn/is-wsl |
| itoa 1.0.19 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/itoa |
| jiff 0.2.46 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jiff 1.1.0 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jiff-core 0.1.8 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jiff-core 1.1.0 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jiff-tzdb 0.1.10 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jiff-tzdb 1.0.0 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jiff-tzdb-platform 0.1.3 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jiff-tzdb-platform 1.0.0 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/jiff |
| jni 0.21.1 | MIT/Apache-2.0 | Josh Chase <josh@prevoty.com> https://github.com/jni-rs/jni-rs |
| jni-sys 0.3.1 | MIT OR Apache-2.0 | Steven Fackler <sfackler@gmail.com> https://github.com/jni-rs/jni-sys |
| jni-sys 0.4.1 | MIT OR Apache-2.0 | Steven Fackler <sfackler@gmail.com>, Robert Bragg <robert@sixbynine.org> https://github.com/jni-rs/jni-sys |
| jni-sys-macros 0.4.1 | MIT OR Apache-2.0 | Robert Bragg <robert@sixbynine.org> https://github.com/jni-rs/jni-sys |
| json-patch 5.0.0 | MIT/Apache-2.0 | Ivan Dubrov <dubrov.ivan@gmail.com> https://github.com/idubrov/json-patch |
| jsonptr 0.8.2 | MIT OR Apache-2.0 | chance dinkins, André Sá de Mello <codasm@pm.me>, Oliver Wangler <oliver@wngr.de> https://github.com/chanced/jsonptr |
| keyboard-types 0.8.3 | MIT OR Apache-2.0 | Pyfisch <pyfisch@posteo.org> https://github.com/rust-windowing/keyboard-types |
| libc 0.2.191 | MIT OR Apache-2.0 |  https://github.com/rust-lang/libc |
| litemap 0.8.3 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| litrs 1.1.0 | MIT OR Apache-2.0 | Lukas Kalbertodt <lukas.kalbertodt@gmail.com> https://github.com/LukasKalbertodt/litrs |
| lock_api 0.4.14 | MIT OR Apache-2.0 | Amanieu d'Antras <amanieu@gmail.com> https://github.com/Amanieu/parking_lot |
| log 0.4.35 | MIT OR Apache-2.0 | The Rust Project Developers https://github.com/rust-lang/log |
| lru-slab 0.1.3 | MIT OR Apache-2.0 OR Zlib | Benjamin Saunders <ben.e.saunders@gmail.com> https://github.com/Ralith/lru-slab |
| markup5ever 0.40.0 | MIT OR Apache-2.0 | The html5ever Project Developers https://github.com/servo/html5ever |
| memchr 2.8.4 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com>, bluss https://github.com/BurntSushi/memchr |
| mime 0.3.18 | MIT OR Apache-2.0 | Sean McArthur <sean@seanmonstar.com> https://github.com/hyperium/mime |
| miniz_oxide 0.8.9 | MIT OR Zlib OR Apache-2.0 | Frommi <daniil.liferenko@gmail.com>, oyvindln <oyvindln@users.noreply.github.com>, Rich Geldreich richgel99@gmail.com https://github.com/Frommi/miniz_oxide/tree/master/miniz_oxide |
| miniz_oxide 0.9.1 | MIT OR Zlib OR Apache-2.0 | Frommi <daniil.liferenko@gmail.com>, oyvindln <oyvindln@users.noreply.github.com>, Rich Geldreich richgel99@gmail.com https://github.com/Frommi/miniz_oxide/tree/master/miniz_oxide |
| mio 1.2.5 | MIT | Carl Lerche <me@carllerche.com>, Thomas de Zeeuw <thomasdezeeuw@gmail.com>, Tokio Contributors <team@tokio.rs> https://github.com/tokio-rs/mio |
| muda 0.22.2 | Apache-2.0 OR MIT |  https://github.com/tauri-apps/muda |
| ndk 0.9.0 | MIT OR Apache-2.0 | The Rust Mobile contributors https://github.com/rust-mobile/ndk |
| ndk-context 0.1.1 | MIT OR Apache-2.0 | The Rust Windowing contributors https://github.com/rust-windowing/android-ndk-rs |
| ndk-sys 0.6.0+11769913 | MIT OR Apache-2.0 | The Rust Windowing contributors https://github.com/rust-mobile/ndk |
| new_debug_unreachable 1.0.6 | MIT | Matt Brubeck <mbrubeck@limpet.net>, Jonathan Reem <jonathan.reem@gmail.com> https://github.com/mbrubeck/rust-debug-unreachable |
| num-conv 0.2.2 | MIT OR Apache-2.0 | Jacob Pratt <jacob@jhpratt.dev> https://github.com/jhpratt/num-conv |
| num-traits 0.2.19 | MIT OR Apache-2.0 | The Rust Project Developers https://github.com/rust-num/num-traits |
| num_enum 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | Daniel Wagner-Hall <dawagner@gmail.com>, Daniel Henry-Mantilla <daniel.henry.mantilla@gmail.com>, Vincent Esche <regexident@gmail.com> https://github.com/illicitonion/num_enum |
| num_enum_derive 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | Daniel Wagner-Hall <dawagner@gmail.com>, Daniel Henry-Mantilla <daniel.henry.mantilla@gmail.com>, Vincent Esche <regexident@gmail.com> https://github.com/illicitonion/num_enum |
| objc2 0.6.5 | MIT | Mads Marquart <mads@marquart.dk> https://github.com/madsmtm/objc2 |
| objc2-app-kit 0.3.2 | Zlib OR Apache-2.0 OR MIT |  https://github.com/madsmtm/objc2 |
| objc2-core-foundation 0.3.2 | Zlib OR Apache-2.0 OR MIT |  https://github.com/madsmtm/objc2 |
| objc2-core-graphics 0.3.2 | Zlib OR Apache-2.0 OR MIT |  https://github.com/madsmtm/objc2 |
| objc2-encode 4.1.0 | MIT | Mads Marquart <mads@marquart.dk> https://github.com/madsmtm/objc2 |
| objc2-exception-helper 0.1.1 | Zlib OR Apache-2.0 OR MIT | Mads Marquart <mads@marquart.dk> https://github.com/madsmtm/objc2 |
| objc2-foundation 0.3.2 | MIT |  https://github.com/madsmtm/objc2 |
| objc2-io-surface 0.3.2 | Zlib OR Apache-2.0 OR MIT |  https://github.com/madsmtm/objc2 |
| objc2-quartz-core 0.3.2 | Zlib OR Apache-2.0 OR MIT |  https://github.com/madsmtm/objc2 |
| objc2-web-kit 0.3.2 | Zlib OR Apache-2.0 OR MIT |  https://github.com/madsmtm/objc2 |
| once_cell 1.21.4 | MIT OR Apache-2.0 | Aleksey Kladov <aleksey.kladov@gmail.com> https://github.com/matklad/once_cell |
| open 5.4.5 | MIT | Sebastian Thiel <byronimo@gmail.com> https://github.com/Byron/open-rs |
| option-ext 0.2.0 | MPL-2.0 | Simon Ochsenreither <simon@ochsenreither.de> https://github.com/soc/option-ext.git |
| parking_lot 0.12.5 | MIT OR Apache-2.0 | Amanieu d'Antras <amanieu@gmail.com> https://github.com/Amanieu/parking_lot |
| parking_lot_core 0.9.12 | MIT OR Apache-2.0 | Amanieu d'Antras <amanieu@gmail.com> https://github.com/Amanieu/parking_lot |
| percent-encoding 2.3.2 | MIT OR Apache-2.0 | The rust-url developers https://github.com/servo/rust-url/ |
| phf 0.14.0 | MIT | Steven Fackler <sfackler@gmail.com> https://github.com/rust-phf/rust-phf |
| phf_codegen 0.14.0 | MIT | Steven Fackler <sfackler@gmail.com> https://github.com/rust-phf/rust-phf |
| phf_generator 0.14.0 | MIT | Steven Fackler <sfackler@gmail.com> https://github.com/rust-phf/rust-phf |
| phf_macros 0.14.0 | MIT | Steven Fackler <sfackler@gmail.com> https://github.com/rust-phf/rust-phf |
| phf_shared 0.14.0 | MIT | Steven Fackler <sfackler@gmail.com> https://github.com/rust-phf/rust-phf |
| pin-project-lite 0.2.19 | Apache-2.0 OR MIT |  https://github.com/taiki-e/pin-project-lite |
| plist 1.10.5 | MIT | Ed Barnard <eabarnard@gmail.com> https://github.com/ebarnard/rust-plist/ |
| png 0.18.1 | MIT OR Apache-2.0 | The image-rs Developers https://github.com/image-rs/image-png |
| potential_utf 0.1.6 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| powerfmt 0.2.1 | MIT OR Apache-2.0 | Jacob Pratt <jacob@jhpratt.dev> https://github.com/jhpratt/powerfmt |
| precomputed-hash 0.1.1 | MIT | Emilio Cobos Álvarez <emilio@crisal.io> https://github.com/emilio/precomputed-hash |
| proc-macro-crate 3.5.0 | MIT OR Apache-2.0 | Bastian Köcher <git@kchr.de> https://github.com/bkchr/proc-macro-crate |
| proc-macro2 1.0.107 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com>, Alex Crichton <alex@alexcrichton.com> https://github.com/dtolnay/proc-macro2 |
| psl-types 2.0.11 | MIT/Apache-2.0 | rushmorem <rushmore@webenchanter.com> https://github.com/addr-rs/psl-types |
| publicsuffix 2.3.0 | MIT/Apache-2.0 | rushmorem <rushmore@webenchanter.com> https://github.com/rushmorem/publicsuffix |
| quick-xml 0.42.0 | MIT |  https://github.com/tafia/quick-xml |
| quinn 0.11.12 | MIT OR Apache-2.0 |  https://github.com/quinn-rs/quinn |
| quinn-proto 0.11.19 | MIT OR Apache-2.0 |  https://github.com/quinn-rs/quinn |
| quinn-udp 0.5.16 | MIT OR Apache-2.0 |  https://github.com/quinn-rs/quinn |
| quote 1.0.47 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/quote |
| rand 0.10.4 | MIT OR Apache-2.0 | The Rand Project Developers, The Rust Project Developers https://github.com/rust-random/rand |
| rand_core 0.10.1 | MIT OR Apache-2.0 | The Rand Project Developers https://github.com/rust-random/rand_core |
| rand_pcg 0.10.3 | MIT OR Apache-2.0 | The Rand Project Developers https://github.com/rust-random/rngs |
| raw-window-handle 0.6.2 | MIT OR Apache-2.0 OR Zlib | Osspial <osspial@gmail.com> https://github.com/rust-windowing/raw-window-handle |
| ref-cast 1.0.27 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/ref-cast |
| ref-cast-impl 1.0.27 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/ref-cast |
| regex 1.13.2 | MIT OR Apache-2.0 | The Rust Project Developers, Andrew Gallant <jamslam@gmail.com> https://github.com/rust-lang/regex |
| regex-automata 0.4.19 | MIT OR Apache-2.0 | The Rust Project Developers, Andrew Gallant <jamslam@gmail.com> https://github.com/rust-lang/regex |
| regex-syntax 0.8.12 | MIT OR Apache-2.0 | The Rust Project Developers, Andrew Gallant <jamslam@gmail.com> https://github.com/rust-lang/regex |
| reqwest 0.12.28 | MIT OR Apache-2.0 | Sean McArthur <sean@seanmonstar.com> https://github.com/seanmonstar/reqwest |
| reqwest 0.13.5 | MIT OR Apache-2.0 | Sean McArthur <sean@seanmonstar.com> https://github.com/seanmonstar/reqwest |
| ring 0.17.14 | Apache-2.0 AND ISC |  https://github.com/briansmith/ring |
| rustc-hash 2.1.4 | Apache-2.0 OR MIT | The Rust Project Developers https://github.com/rust-lang/rustc-hash |
| rustc_version 0.4.1 | MIT OR Apache-2.0 |  https://github.com/djc/rustc-version-rs |
| rustls 0.23.48 | Apache-2.0 OR ISC OR MIT |  https://github.com/rustls/rustls |
| rustls-pki-types 1.16.0 | MIT OR Apache-2.0 |  https://github.com/rustls/pki-types |
| rustls-webpki 0.103.17 | ISC |  https://github.com/rustls/webpki |
| rustversion 1.0.23 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/rustversion |
| ryu 1.0.23 | Apache-2.0 OR BSL-1.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/ryu |
| same-file 1.0.6 | Unlicense/MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/same-file |
| schemars 0.8.22 | MIT | Graham Esau <gesau@hotmail.co.uk> https://github.com/GREsau/schemars |
| schemars 0.9.0 | MIT | Graham Esau <gesau@hotmail.co.uk> https://github.com/GREsau/schemars |
| schemars 1.2.3 | MIT | Graham Esau <gesau@hotmail.co.uk> https://github.com/GREsau/schemars |
| schemars_derive 0.8.22 | MIT | Graham Esau <gesau@hotmail.co.uk> https://github.com/GREsau/schemars |
| scopeguard 1.2.0 | MIT OR Apache-2.0 | bluss https://github.com/bluss/scopeguard |
| selectors 0.41.0 | MPL-2.0 | The Servo Project Developers https://github.com/servo/stylo |
| semver 1.0.28 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/semver |
| serde 1.0.229 | MIT OR Apache-2.0 | Erick Tryzelaar <erick.tryzelaar@gmail.com>, David Tolnay <dtolnay@gmail.com> https://github.com/serde-rs/serde |
| serde-untagged 0.1.9 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/serde-untagged |
| serde_core 1.0.229 | MIT OR Apache-2.0 | Erick Tryzelaar <erick.tryzelaar@gmail.com>, David Tolnay <dtolnay@gmail.com> https://github.com/serde-rs/serde |
| serde_derive 1.0.229 | MIT OR Apache-2.0 | Erick Tryzelaar <erick.tryzelaar@gmail.com>, David Tolnay <dtolnay@gmail.com> https://github.com/serde-rs/serde |
| serde_derive_internals 0.29.1 | MIT OR Apache-2.0 | Erick Tryzelaar <erick.tryzelaar@gmail.com>, David Tolnay <dtolnay@gmail.com> https://github.com/serde-rs/serde |
| serde_json 1.0.157 | MIT OR Apache-2.0 |  https://github.com/serde-rs/json |
| serde_repr 0.1.21 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/serde-repr |
| serde_spanned 1.1.3 | MIT OR Apache-2.0 |  https://github.com/toml-rs/toml |
| serde_urlencoded 0.7.1 | MIT/Apache-2.0 | Anthony Ramine <n.oxyde@gmail.com> https://github.com/nox/serde_urlencoded |
| serde_with 3.25.0 | MIT OR Apache-2.0 | Jonas Bushart, Marcin Kaźmierczak https://github.com/jonasbb/serde_with/ |
| serde_with_macros 3.25.0 | MIT OR Apache-2.0 | Jonas Bushart https://github.com/jonasbb/serde_with/ |
| serde_yaml 0.9.34+deprecated | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/serde-yaml |
| serialize-to-javascript 0.1.2 | MIT OR Apache-2.0 | Chip Reed <chip@chip.sh> https://github.com/chippers/serialize-to-javascript |
| serialize-to-javascript-impl 0.1.2 | MIT OR Apache-2.0 | Chip Reed <chip@chip.sh> https://github.com/chippers/serialize-to-javascript |
| servo_arc 0.5.0 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/servo/stylo |
| sha2 0.11.3 | MIT OR Apache-2.0 | RustCrypto Developers https://github.com/RustCrypto/hashes |
| shlex 2.0.1 | MIT OR Apache-2.0 | comex <comexk@gmail.com>, Fenhl <fenhl@fenhl.net>, Adrian Taylor <adetaylor@chromium.org>, Alex Touchet <alextouchet@outlook.com>, Daniel Parks <dp+git@oxidized.org>, Garrett Berg <googberg@gmail.com> https://github.com/comex/rust-shlex |
| signal-hook-registry 1.4.9 | MIT OR Apache-2.0 | Michal 'vorner' Vaner <vorner@vorner.cz>, Masaki Hara <ackie.h.gmai@gmail.com> https://github.com/vorner/signal-hook |
| simd-adler32 0.3.10 | MIT | Marvin Countryman <me@maar.vin> https://github.com/mcountryman/simd-adler32 |
| siphasher 1.0.4 | MIT OR Apache-2.0 | Frank Denis <github@pureftpd.org> https://github.com/jedisct1/rust-siphash |
| slab 0.4.12 | MIT | Carl Lerche <me@carllerche.com> https://github.com/tokio-rs/slab |
| smallvec 1.16.6 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/smallvec/smallvec |
| socket2 0.6.5 | MIT OR Apache-2.0 | Alex Crichton <alex@alexcrichton.com>, Thomas de Zeeuw <thomasdezeeuw@gmail.com> https://github.com/rust-lang/socket2 |
| softbuffer 0.4.8 | MIT OR Apache-2.0 |  https://github.com/rust-windowing/softbuffer |
| stable_deref_trait 1.2.1 | MIT OR Apache-2.0 | Robert Grosse <n210241048576@gmail.com> https://github.com/storyyeller/stable_deref_trait |
| static_vcruntime 3.0.0 | MIT OR Apache-2.0 OR Zlib |  https://github.com/ChrisDenton/static_vcruntime |
| string_cache 0.11.0 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/servo/string-cache |
| string_cache_codegen 0.11.2 | MIT OR Apache-2.0 | The Servo Project Developers https://github.com/servo/string-cache |
| strsim 0.11.1 | MIT | Danny Guo <danny@dannyguo.com>, maxbachmann <oss@maxbachmann.de> https://github.com/rapidfuzz/strsim-rs |
| subtle 2.6.1 | BSD-3-Clause | Isis Lovecruft <isis@patternsinthevoid.net>, Henry de Valence <hdevalence@hdevalence.ca> https://github.com/dalek-cryptography/subtle |
| swift-rs 1.0.9 | MIT OR Apache-2.0 | The swift-rs contributors https://github.com/Brendonovich/swift-rs |
| syn 2.0.119 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/syn |
| syn 3.0.10 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/syn |
| sync_wrapper 1.0.3 | Apache-2.0 | Actyx AG <developer@actyx.io> https://github.com/Actyx/sync_wrapper |
| synstructure 0.14.0 | MIT | Nika Layzell <nika@thelayzells.com> https://github.com/mystor/synstructure |
| tao 0.38.0 | Apache-2.0 | Tauri Programme within The Commons Conservancy, The winit contributors https://github.com/tauri-apps/tao |
| tao-macros 0.1.4 | MIT OR Apache-2.0 | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tao |
| tauri 2.13.0 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri |
| tauri-build 2.8.0 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri |
| tauri-codegen 2.8.0 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri |
| tauri-macros 2.8.0 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri |
| tauri-runtime 2.13.0 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri |
| tauri-runtime-wry 2.13.0 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri |
| tauri-utils 2.11.0 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri |
| tauri-winres 0.3.7 | MIT | Tauri Programme within The Commons Conservancy, Max Resch <resch.max@gmail.com> https://github.com/tauri-apps/winres |
| tendril 0.5.1 | MIT OR Apache-2.0 | Keegan McAllister <mcallister.keegan@gmail.com>, Simon Sapin <simon.sapin@exyr.org>, Chris Morgan <me@chrismorgan.info> https://github.com/servo/html5ever |
| thiserror 2.0.21 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/thiserror |
| thiserror 1.0.69 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/thiserror |
| thiserror-impl 2.0.21 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/thiserror |
| thiserror-impl 1.0.69 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/thiserror |
| time 0.3.55 | MIT OR Apache-2.0 | Jacob Pratt <open-source@jhpratt.dev>, Time contributors https://github.com/time-rs/time |
| time-core 0.1.9 | MIT OR Apache-2.0 | Jacob Pratt <open-source@jhpratt.dev>, Time contributors https://github.com/time-rs/time |
| time-macros 0.2.32 | MIT OR Apache-2.0 | Jacob Pratt <open-source@jhpratt.dev>, Time contributors https://github.com/time-rs/time |
| tinystr 0.8.5 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| tinyvec 1.13.3 | Zlib OR Apache-2.0 OR MIT | Lokathor <zefria@gmail.com> https://github.com/Lokathor/tinyvec |
| tokio 1.54.1 | MIT | Tokio Contributors <team@tokio.rs> https://github.com/tokio-rs/tokio |
| tokio-macros 2.7.2 | MIT | Tokio Contributors <team@tokio.rs> https://github.com/tokio-rs/tokio |
| tokio-rustls 0.26.6 | MIT OR Apache-2.0 |  https://github.com/rustls/tokio-rustls |
| tokio-util 0.7.20 | MIT | Tokio Contributors <team@tokio.rs> https://github.com/tokio-rs/tokio |
| toml 1.2.3+spec-1.1.0 | MIT OR Apache-2.0 |  https://github.com/toml-rs/toml |
| toml_datetime 1.1.3+spec-1.1.0 | MIT OR Apache-2.0 |  https://github.com/toml-rs/toml |
| toml_edit 0.25.21+spec-1.1.0 | MIT OR Apache-2.0 |  https://github.com/toml-rs/toml |
| toml_parser 1.1.7+spec-1.1.0 | MIT OR Apache-2.0 |  https://github.com/toml-rs/toml |
| toml_writer 1.2.0+spec-1.1.0 | MIT OR Apache-2.0 |  https://github.com/toml-rs/toml |
| tower 0.5.3 | MIT | Tower Maintainers <team@tower-rs.com> https://github.com/tower-rs/tower |
| tower-http 0.6.11 | MIT | Tower Maintainers <team@tower-rs.com> https://github.com/tower-rs/tower-http |
| tower-layer 0.3.3 | MIT | Tower Maintainers <team@tower-rs.com> https://github.com/tower-rs/tower |
| tower-service 0.3.3 | MIT | Tower Maintainers <team@tower-rs.com> https://github.com/tower-rs/tower |
| tracing 0.1.44 | MIT | Eliza Weisman <eliza@buoyant.io>, Tokio Contributors <team@tokio.rs> https://github.com/tokio-rs/tracing |
| tracing-core 0.1.36 | MIT | Tokio Contributors <team@tokio.rs> https://github.com/tokio-rs/tracing |
| tray-icon 0.27.0 | MIT OR Apache-2.0 |  https://github.com/tauri-apps/tray-icon |
| try-lock 0.2.5 | MIT | Sean McArthur <sean@seanmonstar.com> https://github.com/seanmonstar/try-lock |
| typeid 1.0.3 | MIT OR Apache-2.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/typeid |
| typenum 1.20.1 | MIT OR Apache-2.0 |  https://github.com/paholg/typenum |
| unicode-ident 1.0.27 | (MIT OR Apache-2.0) AND Unicode-3.0 | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/unicode-ident |
| unicode-segmentation 1.13.3 | MIT OR Apache-2.0 | kwantam <kwantam@gmail.com>, Manish Goregaokar <manishsmail@gmail.com> https://github.com/unicode-rs/unicode-segmentation |
| unsafe-libyaml 0.2.11 | MIT | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/unsafe-libyaml |
| untrusted 0.9.0 | ISC | Brian Smith <brian@briansmith.org> https://github.com/briansmith/untrusted |
| url 2.5.9 | MIT OR Apache-2.0 | The rust-url developers https://github.com/servo/rust-url |
| urlpattern 0.6.0 | MIT | the Deno authors, crowlKats <crowlkats@toaxl.com> https://github.com/denoland/rust-urlpattern |
| utf8_iter 1.1.0 | Apache-2.0 OR MIT | Henri Sivonen <hsivonen@hsivonen.fi> https://github.com/hsivonen/utf8_iter |
| utf_types 1.0.0 | Apache-2.0 OR MIT | Henri Sivonen <hsivonen@hsivonen.fi> https://github.com/hsivonen/utf_types |
| uuid 1.29.3 | Apache-2.0 OR MIT |  https://github.com/uuid-rs/uuid |
| version_check 0.9.5 | MIT/Apache-2.0 | Sergio Benitez <sb@sergio.bz> https://github.com/SergioBenitez/version_check |
| vswhom 0.1.0 | MIT | nabijaczleweli <nabijaczleweli@gmail.com> https://github.com/nabijaczleweli/vswhom.rs |
| vswhom-sys 0.1.3 | MIT | наб <nabijaczleweli@nabijaczleweli.xyz>, forrestsmithfb <forrest.smith@fb.com> https://github.com/nabijaczleweli/vswhom-sys.rs |
| walkdir 2.5.1 | Unlicense/MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/walkdir |
| want 0.3.2 | MIT | Sean McArthur <sean@seanmonstar.com> https://github.com/seanmonstar/want |
| web-time 1.1.0 | MIT OR Apache-2.0 |  https://github.com/daxpedda/web-time |
| web_atoms 0.3.0 | MIT OR Apache-2.0 | The html5ever Project Developers https://github.com/servo/html5ever |
| webpki-roots 1.0.12 | CDLA-Permissive-2.0 |  https://github.com/rustls/webpki-roots |
| webview2-com 0.39.1 | MIT |  https://github.com/wravery/webview2-rs |
| webview2-com-macros 0.8.1 | MIT |  https://github.com/wravery/webview2-rs |
| webview2-com-sys 0.39.1 | MIT |  https://github.com/wravery/webview2-rs |
| winapi-util 0.1.11 | Unlicense OR MIT | Andrew Gallant <jamslam@gmail.com> https://github.com/BurntSushi/winapi-util |
| window-vibrancy 0.8.1 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/tauri-plugin-vibrancy |
| windows 0.62.2 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-collections 0.3.2 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-core 0.62.2 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-future 0.3.2 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-implement 0.60.2 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-interface 0.59.3 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-link 0.2.1 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-link 0.101.0 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-numerics 0.3.1 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-result 0.4.1 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-strings 0.5.1 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-sys 0.61.2 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-sys 0.101.0 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-threading 0.2.1 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| windows-version 0.1.7 | MIT OR Apache-2.0 |  https://github.com/microsoft/windows-rs |
| winnow 1.0.5 | MIT |  https://github.com/winnow-rs/winnow |
| winreg 0.56.0 | MIT | Igor Shaula <gentoo90@gmail.com> https://github.com/gentoo90/winreg-rs |
| writeable 0.6.4 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| wry 0.58.2 | Apache-2.0 OR MIT | Tauri Programme within The Commons Conservancy https://github.com/tauri-apps/wry |
| yoke 0.8.4 | Unicode-3.0 | Manish Goregaokar <manishsmail@gmail.com> https://github.com/unicode-org/icu4x |
| yoke-derive 0.8.4 | Unicode-3.0 | Manish Goregaokar <manishsmail@gmail.com> https://github.com/unicode-org/icu4x |
| zerofrom 0.1.8 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| zerofrom-derive 0.1.8 | Unicode-3.0 | Manish Goregaokar <manishsmail@gmail.com> https://github.com/unicode-org/icu4x |
| zeroize 1.9.2 | Apache-2.0 OR MIT | The RustCrypto Project Developers https://github.com/RustCrypto/utils |
| zerotrie 0.2.5 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| zerovec 0.11.9 | Unicode-3.0 | The ICU4X Project Developers https://github.com/unicode-org/icu4x |
| zerovec-derive 0.11.7 | Unicode-3.0 | Manish Goregaokar <manishsmail@gmail.com> https://github.com/unicode-org/icu4x |
| zlib-rs 0.6.9 | Zlib |  https://github.com/trifectatechfoundation/zlib-rs |
| zmij 1.0.23 | MIT | David Tolnay <dtolnay@gmail.com> https://github.com/dtolnay/zmij |

## 前端 / 构建 npm 依赖

| 包 | 许可证 | 官方源码 |
|---|---|---|
| @esbuild/darwin-arm64 0.25.12 | MIT | git+https://github.com/evanw/esbuild.git |
| @playwright/test 1.65.2 | Apache-2.0 | git+https://github.com/microsoft/playwright.git |
| @rollup/rollup-darwin-arm64 4.70.0 | MIT | git+https://github.com/rollup/rollup.git |
| @tauri-apps/cli 2.13.0 | Apache-2.0 OR MIT | git+https://github.com/tauri-apps/tauri.git |
| @tauri-apps/cli-darwin-arm64 2.13.0 | Apache-2.0 OR MIT | git+https://github.com/tauri-apps/tauri.git |
| @types/estree 1.0.11 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped.git |
| esbuild 0.25.12 | MIT | git+https://github.com/evanw/esbuild.git |
| fdir 6.5.0 | MIT | git+https://github.com/thecodrr/fdir.git |
| fsevents 2.3.3 | MIT | https://github.com/fsevents/fsevents.git |
| nanoid 3.3.20 | MIT | ai/nanoid |
| picocolors 1.1.1 | ISC | alexeyraspopov/picocolors |
| picomatch 4.0.7 | MIT | micromatch/picomatch |
| playwright 1.65.2 | Apache-2.0 | git+https://github.com/microsoft/playwright.git |
| playwright-core 1.65.2 | Apache-2.0 | git+https://github.com/microsoft/playwright.git |
| postcss 8.5.34 | MIT | postcss/postcss |
| rollup 4.70.0 | MIT | git+https://github.com/rollup/rollup.git |
| source-map-js 1.3.0 | BSD-3-Clause | 7rulnik/source-map-js |
| tinyglobby 0.2.17 | MIT | git+https://github.com/SuperchupuDev/tinyglobby.git |
| vite 6.4.6 | MIT | git+https://github.com/vitejs/vite.git |

## Android Gradle universalReleaseRuntimeClasspath

按实际发布变体解析，保留上游 POM 许可证与项目/源码地址。POM 原文存于 third-party-licenses/android-pom/。

| 组件 | 许可证 / 原文 | 项目 / 源码 |
|---|---|---|
| androidx.activity:activity:1.9.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.activity:activity:1.9.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.activity:activity:1.9.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.activity:activity:1.9.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.activity:activity-ktx:1.9.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation-experimental:1.4.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation-experimental:1.4.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.annotation:annotation-jvm:1.8.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.appcompat:appcompat:1.7.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.appcompat:appcompat:1.7.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.appcompat:appcompat:1.7.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.appcompat:appcompat:1.7.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.appcompat:appcompat-resources:1.7.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.arch.core:core-common:2.2.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.arch.core:core-common:2.2.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.arch.core:core-runtime:2.2.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.cardview:cardview:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.collection:collection:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.collection:collection:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.concurrent:concurrent-futures:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.concurrent:concurrent-futures:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.constraintlayout:constraintlayout:2.0.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://android.googlesource.com/platform/tools/sherpa |
| androidx.constraintlayout:constraintlayout-solver:2.0.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://android.googlesource.com/platform/tools/sherpa |
| androidx.coordinatorlayout:coordinatorlayout:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core-ktx:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core-ktx:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core-ktx:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.core:core-ktx:1.13.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.cursoradapter:cursoradapter:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.customview:customview:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.customview:customview:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.documentfile:documentfile:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.drawerlayout:drawerlayout:1.1.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.drawerlayout:drawerlayout:1.1.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.dynamicanimation:dynamicanimation:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.emoji2:emoji2:1.3.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.emoji2:emoji2-views-helper:1.3.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.emoji2:emoji2-views-helper:1.3.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.fragment:fragment:1.5.4 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.fragment:fragment:1.5.4 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.fragment:fragment:1.5.4 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.interpolator:interpolator:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.legacy:legacy-support-core-utils:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.lifecycle:lifecycle-common:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-common:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-common-jvm:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-livedata:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-livedata:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-livedata-core:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-livedata-core:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-livedata-core-ktx:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-process:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-process:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-process:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime-android:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime-ktx:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime-ktx:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-runtime-ktx-android:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel-android:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel-ktx:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel-ktx:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel-savedstate:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel-savedstate:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.lifecycle:lifecycle-viewmodel-savedstate:2.8.7 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.loader:loader:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.localbroadcastmanager:localbroadcastmanager:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.print:print:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.profileinstaller:profileinstaller:1.3.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.recyclerview:recyclerview:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.recyclerview:recyclerview:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.resourceinspection:resourceinspection-annotation:1.0.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.savedstate:savedstate:1.2.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.savedstate:savedstate:1.2.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.savedstate:savedstate-ktx:1.2.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.startup:startup-runtime:1.1.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.startup:startup-runtime:1.1.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.tracing:tracing:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.transition:transition:1.5.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| androidx.vectordrawable:vectordrawable:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.vectordrawable:vectordrawable-animated:1.1.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.versionedparcelable:versionedparcelable:1.1.1 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.viewpager:viewpager:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.viewpager2:viewpager2:1.0.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | http://source.android.com |
| androidx.webkit:webkit:1.11.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://cs.android.com/androidx/platform/frameworks/support |
| com.fasterxml.jackson:jackson-bom:2.15.3 | Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/FasterXML/jackson-bom |
| com.fasterxml.jackson.core:jackson-annotations:2.15.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/FasterXML/jackson-annotations |
| com.fasterxml.jackson.core:jackson-core:2.15.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/FasterXML/jackson-core |
| com.fasterxml.jackson.core:jackson-databind:2.15.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/FasterXML/jackson-databind |
| com.fasterxml.jackson.datatype:jackson-datatype-json-org:2.15.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/FasterXML/jackson-datatypes-misc |
| com.google.android.material:material:1.12.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/material-components/material-components-android |
| com.google.android.material:material:1.12.0 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/material-components/material-components-android |
| com.google.errorprone:error_prone_annotations:2.15.0 | Apache 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt |  |
| com.google.guava:listenablefuture:1.0 | 参见上游 POM 与继承父 POM |  |
| org.jetbrains:annotations:23.0.0 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/java-annotations |
| org.jetbrains:annotations:23.0.0 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/java-annotations |
| org.jetbrains.kotlin:kotlin-bom:1.8.22 | The Apache Software License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-common:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-common:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-common:2.0.21 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-jdk7:1.8.22 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-jdk7:1.8.22 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.8.22 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.8.22 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.8.22 | The Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/JetBrains/kotlin |
| org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/Kotlin/kotlinx.coroutines |
| org.jetbrains.kotlinx:kotlinx-coroutines-bom:1.7.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/Kotlin/kotlinx.coroutines |
| org.jetbrains.kotlinx:kotlinx-coroutines-core:1.7.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/Kotlin/kotlinx.coroutines |
| org.jetbrains.kotlinx:kotlinx-coroutines-core-jvm:1.7.3 | The Apache Software License, Version 2.0 https://www.apache.org/licenses/LICENSE-2.0.txt | https://github.com/Kotlin/kotlinx.coroutines |


## Client V2 UI additions (v2.0.0)

The approved Liquid Glass controls by bilalgursen / onemorethink retain their MIT notices verbatim in `ui/src/components/liquid-glass/`. React and React DOM are MIT; Lucide React is ISC; `@ui-sdk/core` and `@ui-sdk/react` are Apache-2.0 (not MIT). Exact installed notices are distributed under `ui/public/licenses/` and readable in the in-app Open Source Licenses modal. Build-only dependencies retain their upstream licenses in their installed packages and lockfile metadata. No upstream component source was rewritten.
