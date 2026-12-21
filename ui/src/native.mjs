/* Only IPC is used for business APIs. No browser HTTP fallback or fabricated data. */
export const PROXY_WARNING = '检测到本机已开启其他代理，为避免路由冲突或断流，建议先关闭其他代理后再连接';
async function withTimeout(promise, ms) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('请求超时')), ms); })]); }
  finally { clearTimeout(timer); }
}
function belowVersion(current, minimum) {
  if (typeof minimum !== 'string' || !/^\d+\.\d+\.\d+$/.test(minimum)) return false;
  const a = current.split('.').map(Number), b = minimum.split('.').map(Number);
  for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] < b[i]; }
  return false;
}
export const VERSION = '2.0.0';
export const WEBSITE = 'https://account.litehengrui.top';
export const TELEGRAM = 'https://t.me/hengxiyun';
export const dataOf = v => v?.data ?? v;
export const messageOf = e => String(e?.message || e);
export async function invoke(command, args = {}) {
  const native = window.__TAURI__?.core?.invoke;
  if (!native) throw Error('请在恒汐云原生客户端中使用真实服务');
  const bridge = window.HengXiAndroid;
  if (!bridge) return native(command, args);
  if (command === 'core_disconnect') { bridge.stopVpn(); return native(command, args); }
  if (command !== 'core_connect') return native(command, args);
  const prepared = await native(command, args);
  try {
    await new Promise((resolve, reject) => {
      let timer;
      const cleanup = () => { clearTimeout(timer); window.removeEventListener('hengxi-vpn', listener); };
      const listener = e => {
        if (e.detail?.state === 'started') { cleanup(); resolve(); }
        else if (['error', 'denied', 'stopped'].includes(e.detail?.state)) {
          cleanup(); reject(Error(e.detail.error || 'VPN 已停止'));
        }
      };
      window.addEventListener('hengxi-vpn', listener);
      timer = setTimeout(() => { cleanup(); reject(Error('VPN 授权或启动超时')); }, 120000);
      try {
        const result = JSON.parse(bridge.prepareAndStartVpn(prepared.configPath));
        if (result.error) { cleanup(); reject(Error(result.error)); }
      } catch (e) { cleanup(); reject(e); }
    });
    const connected = await native('android_core_ready', { group: args.selectedGroup || null, name: args.selectedNode || null });
    if (!bridge.isVpnRunning()) throw Error('VPN 已被系统停止');
    if (!connected.connected || connected.verified !== true) throw Error('VPN 出口尚未验证');
    return connected;
  } catch (e) { bridge.stopVpn(); throw e; }
}
export function safeExternal(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !['account.litehengrui.top', 't.me'].includes(u.hostname)) throw Error('外部链接不受信任');
  const bridge = window.HengXiAndroid;
  if (typeof bridge?.openExternal === 'function') {
    return new Promise((resolve, reject) => {
      const error = () => Error('无法打开浏览器，请安装或启用浏览器后重试');
      const cleanup = () => { clearTimeout(timer); window.removeEventListener('hengxi-external', finished); };
      const finished = e => {
        if (e.detail?.url !== u.href) return;
        cleanup();
        if (e.detail.ok === true) resolve(); else reject(error());
      };
      const timer = setTimeout(() => { cleanup(); reject(error()); }, 8000);
      window.addEventListener('hengxi-external', finished);
      try {
        if (bridge.openExternal(u.href) !== true) { cleanup(); reject(error()); }
      } catch (_) { cleanup(); reject(error()); }
    });
  }
  return invoke('open_external', { url: u.href });
}
export function normalizedSettings(v = {}) {
  return { ...v, rememberMe: v.rememberMe === true, startup: !!v.startup, tun: v.tun ?? v.tunMode ?? true, restore: v.restore ?? true,
    lan: v.lan ?? v.allowLan ?? false, ipv6: v.ipv6 ?? true, systemProxy: v.systemProxy ?? true,
    autoUpdateInterval: Number(v.autoUpdateInterval ?? 6), mode: v.mode === 'global' ? 'global' : 'rule', custom: v.custom || {} };
}
export const routingApps = [
  ['ChatGPT','AI',['chatgpt.com','openai.com']],['Claude','AI',['claude.ai','anthropic.com']],
  ['Gemini','AI',['gemini.google.com','aistudio.google.com']],['Cursor','AI',['cursor.com','cursor.sh','copilot.microsoft.com']],
  ['Perplexity','AI',['perplexity.ai']],['Grok','AI',['grok.com','x.ai']],['YouTube','流媒体',['youtube.com','googlevideo.com','ytimg.com']],
  ['Netflix','流媒体',['netflix.com','nflxvideo.net']],['Disney+','流媒体',['disneyplus.com','dssott.com']],['TikTok','流媒体',['tiktok.com','tiktokv.com']],
  ['Spotify','流媒体',['spotify.com','scdn.co']],['Telegram','社交',['telegram.org','t.me']],['X','社交',['x.com','twitter.com','twimg.com']],
  ['Instagram','社交',['instagram.com','threads.net']],['Discord','社交',['discord.com','discord.gg','discordapp.com']],['GitHub','开发',['github.com','githubusercontent.com']],
  ['Google','开发',['google.com','gmail.com']],['Notion','开发',['notion.so']],['Figma','开发',['figma.com']],['Apple','国内',['apple.com','icloud.com']],['微信','国内',['qq.com','weixin.qq.com']]
];
export function customRules(custom) {
  return routingApps.flatMap(([app,,domains]) => custom[app] ? domains.map(d => `DOMAIN-SUFFIX,${d},${custom[app]}`) : []);
}
export function usageGB(value) {
  if (value == null) return null;
  const n = parseFloat(value); if (!Number.isFinite(n)) return null;
  const unit = String(value).match(/(TB|GB|MB|KB|B)\s*$/i)?.[1]?.toUpperCase();
  return n * ({TB:1024,GB:1,MB:1/1024,KB:1/1048576,B:1/1073741824}[unit] ?? 1);
}
export function historyPoints(history = []) {
  return history.slice(-7).map(d => ({day: d.label || d.date, gb: d.missing ? null : d.totalGb ?? (d.uploadGb != null && d.downloadGb != null ? d.uploadGb + d.downloadGb : null)}));
}
export class ClientController {
  constructor(call = invoke) {
    this.call = call; this.listeners = new Set(); this.epoch = 0; this.connectionBusy = false; this.redeemBusy = false;
    this.s = {booting:true, authenticated:false, user:{}, portal:{}, plans:[], nodes:[], groups:[], rules:[],
      settings:normalizedSettings(), phase:'off', selected:'', delays:{}, traffic:null, notice:'', checkin:null,
      release:null, versionChecked:false, updateMessage:'', diagnostics:[], activationMessage:'', syncing:false, testing:false};
  }
  subscribe = fn => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  snapshot = () => this.s;
  set(patch) { this.s = {...this.s,...patch}; this.listeners.forEach(fn => fn()); }
  notify(e) { this.set({notice:messageOf(e)}); }
  async checkVersion() {
    // Deduplicate startup/manual/background checks without delaying login or connect.
    if (this.versionRequest) return this.versionRequest;
    this.versionRequest = this.fetchVersion();
    try { return await this.versionRequest; } finally { this.versionRequest = null; }
  }
  async fetchVersion() {
    const platform = window.HengXiAndroid ? 'android' : /Windows/i.test(navigator.userAgent) ? 'windows' : 'macos';
    try {
      const response = await withTimeout(this.call('portal_client_version', {platform,current:VERSION}), 8000);
      const data = dataOf(response);
      if (response?.ok !== true || !data || typeof data !== 'object') throw Error('更新服务响应异常');
      const required = data.forceUpdate === true || belowVersion(VERSION, data.minVersion);
      if (typeof data.forceUpdate !== 'boolean' && !required) throw Error('更新服务响应异常');
      const release = {...data, hasUpdate:data.hasUpdate === true, forceUpdate:required};
      // A failed subsequent check must never dismiss an already-required update.
      this.set({release,versionChecked:true,updateMessage:release.hasUpdate || release.forceUpdate ? '发现新版本' : '当前已是最新版本 v'+VERSION});
      if (release.forceUpdate && this.s.phase !== 'off') await this.disconnect();
      return release;
    } catch(e) { this.set({updateMessage:'更新检查失败：'+messageOf(e)}); throw e; }
  }
  async boot() {
    try {
      const settings = normalizedSettings(await this.call('settings_load'));
      if(window.HengXiAndroid){settings.tun=true;settings.startup=false;}
      this.set({settings,selected:settings.selectedNode || ''});
      void this.checkVersion().catch(() => {});
      if (!settings.rememberMe) {
        await this.call('portal_logout', {localOnly:true});
        return;
      }
      const session = dataOf(await this.call('portal_session'));
      if (session.authenticated) {
        this.set({authenticated:true,user:session.user || {}});
        await this.loadAccount();
      } else if (window.HengXiAndroid?.isVpnRunning()) await this.disconnect();
    } catch(e) { this.notify(e); }
    finally { this.set({booting:false}); }
  }
  async login(email,password,rememberMe = false) {
    if (this.authBusy) return; this.authBusy = true;
    try {
      await this.saveSettings({rememberMe});
      await this.call('portal_login',{email:email.trim(),password});
      const session = dataOf(await this.call('portal_session'));
      if (!session.authenticated) throw Error('登录会话未建立');
      this.epoch++;
      this.set({authenticated:true,user:session.user || {}});
      await this.loadAccount();
    } finally { this.authBusy = false; }
  }
  async disconnect() {
    // Keep the previous state if native restoration fails: never claim a successful stop.
    await this.call('core_disconnect');
    this.set({phase:'off',traffic:null});
  }
  async logout() {
    if (this.connectionBusy || this.redeemBusy || this.accountBusy) throw Error('请等待当前操作完成');
    this.connectionBusy = true;
    let failure;
    try {
      try { await this.disconnect(); } catch(e) { failure = e; }
      try { await this.call('portal_logout'); } catch(e) { failure ||= e; }
      try { await this.saveSettings({rememberMe:false,subUrl:'',selectedNode:'',entitlementId:''}); } catch(e) { failure ||= e; }
    } finally {
      this.epoch++; this.redeemAttempt = null;
      this.set({authenticated:false,user:{},portal:{},plans:[],nodes:[],groups:[],rules:[],selected:'',delays:{},checkin:null,activationMessage:'',settings:{...this.s.settings,rememberMe:false,subUrl:'',selectedNode:'',entitlementId:''}});
      this.connectionBusy = false;
    }
    if (failure) this.notify('本地已退出；远端退出或网络恢复失败：'+messageOf(failure));
  }

  groupFor(name) {
    return this.s.groups.find(g => g.name === '恒汐云' && g.proxies?.includes(name)) || this.s.groups.find(g => g.type === 'select' && g.name !== 'GLOBAL' && g.proxies?.includes(name));
  }
  async saveSettings(patch) {
    const settings = normalizedSettings({...this.s.settings,...patch});
    await this.call('settings_save',{config:{...settings,tunMode:settings.tun,allowLan:settings.lan}});
    this.set({settings});
  }
  async changeSetting(key,value) {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy) throw Error('请等待当前操作完成');
    if (window.HengXiAndroid && key === 'tun' && !value) throw Error('Android 使用系统 VPN，TUN 不能关闭');
    this.settingsBusy = true;
    try {
      if (['tun','lan','ipv6','systemProxy'].includes(key) && this.s.phase === 'on') await this.disconnect();
      await this.saveSettings({[key]:value});
      this.notify('设置已保存'+(['tun','lan','ipv6'].includes(key)?'，下次连接生效':''));
    } finally { this.settingsBusy = false; }
  }
  async mode(mode) {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy) throw Error('请等待当前操作完成');
    this.settingsBusy = true;
    try {
      await this.call('core_mode',{mode,selectedNode:this.s.selected || null});
      await this.saveSettings({mode});
    } finally { this.settingsBusy = false; }
  }
  async sync(data = this.s.portal) {
    const subUrl = data.subscription?.url;
    if (!subUrl) { this.set({nodes:[],groups:[],rules:[],selected:''}); return; }
    const r = await this.call('sub_sync',{subUrl,customRules:customRules(this.s.settings.custom)});
    if (!Array.isArray(r.nodes)) throw Error('订阅节点响应异常');
    const selected = r.nodes.some(n => n.name === this.s.selected) ? this.s.selected : r.nodes[0]?.name || '';
    this.set({nodes:r.nodes,groups:r.groups || [],rules:r.rules || [],selected,delays:{}});
    await this.call('core_mode',{mode:this.s.settings.mode,selectedNode:selected || null});
  }
  async fetchPortal(id) {
    let data = dataOf(await this.call('portal_data',{entitlementId:id || null}));
    if (!data.subscription) throw Error('账户数据响应异常');
    this.set({portal:data,user:data.user || this.s.user});
    return data;
  }
  async loadAccount() {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy) throw Error('请等待当前操作完成');
    this.accountBusy=true;
    try {
    if (this.s.phase === 'on') await this.disconnect();
    const data = await this.fetchPortal();
    const saved = this.s.settings.entitlementId;
    const picked = saved && data.packages?.some(p => p.id === saved && p.status === 'active') ? await this.fetchPortal(saved) : data;
    await Promise.all([
      this.call('portal_plans').then(v => {const r=dataOf(v);this.set({plans:Array.isArray(r.plans)?r.plans:[]});}).catch(e=>this.notify(e)),
      this.checkinStatus().catch(e=>this.notify(e)),
      this.sync(picked).catch(e=>this.notify(e))
    ]);
    // Activity recreation may leave the VPN running. Revalidate before showing protection.
    if (window.HengXiAndroid?.isVpnRunning()) {
      try {
        const r = await this.call('android_core_ready',{group:this.groupFor(this.s.selected)?.name || null,name:this.s.selected || null});
        if (r.connected && r.verified === true) this.set({phase:'on'}); else await this.disconnect();
      } catch(e) { await this.disconnect(); this.notify(e); }
    }
    } finally { this.accountBusy=false; }
  }
  async refresh(id = this.s.portal.subscription?.id) {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy) throw Error('请等待当前操作完成');
    const live=this.s.phase==='on';
    this.accountBusy = true; this.set({syncing:true});
    try {
      if (live) this.set({phase:'verifying',traffic:null});
      const data = await this.fetchPortal(id);
      await this.sync(data);
      if (live) { if (data.subscription.url) await this.activate(); else await this.disconnect(); }
    } catch(e) { if(live)await this.disconnect();throw e; }
    finally { this.accountBusy = false; this.set({syncing:false}); }
  }
  async selectPlan(id) {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy || this.redeemBusy) throw Error('请等待当前操作完成');
    this.accountBusy = true; this.set({syncing:true});
    try {
      await this.disconnect();
      this.set({nodes:[],groups:[],rules:[],selected:''});
      const data = await this.fetchPortal(id);
      await this.saveSettings({entitlementId:id,selectedNode:''});
      await this.sync(data);
    } finally { this.accountBusy = false; this.set({syncing:false}); }
  }
  async selectNode(name) {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy) throw Error('请等待当前操作完成');
    this.connectionBusy = true; const live = this.s.phase === 'on';
    try {
      const group = this.groupFor(name);if (!group) throw Error('订阅缺少节点选择策略组');
      if (live) {
        this.set({phase:'verifying',traffic:null});
        await this.call('core_select_node',{group:group.name,name});
        const v=this.s.settings;
        const r=await this.call('core_connect',{systemProxy:v.systemProxy,tunMode:v.tun,allowLan:v.lan,ipv6:v.ipv6,selectedGroup:group.name,selectedNode:name});
        if (!r.connected || r.verified !== true) throw Error('切换后的节点出口验证未通过');
        if(r.tunFallback)await this.saveSettings({tun:false,systemProxy:true});
      }
      await this.saveSettings({selectedNode:name}); this.set({selected:name,phase:live?'on':'off'});
      this.notify(live?'已切换并验证节点':'节点已选择，连接时验证出口');
    } catch(e) { if(live)await this.disconnect();throw e; }
    finally { this.connectionBusy = false; }
  }
  async connect() {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy || this.redeemBusy || this.s.booting) return;
    if (!this.s.authenticated) throw Error('请先登录');
    if (this.s.phase !== 'on' && this.s.release?.forceUpdate === true) throw Error('需要先更新才能连接');
    this.connectionBusy = true;
    try {
      if (this.s.phase === 'on') { await this.disconnect(); return; }
      this.set({phase:'verifying'});
      await this.activate();
      // A policy arriving during the native connection must still take effect.
      if (this.s.release?.forceUpdate === true) { await this.disconnect(); throw Error('需要先更新才能连接'); }
      if (!this.s.versionChecked) void this.checkVersion().catch(() => {});
    } catch(e) {
      if (this.s.phase === 'verifying') {
        try { await this.disconnect(); } catch(stopError) { this.notify('连接失败且恢复未完成：'+messageOf(stopError)); }
      }
      throw e;
    } finally { this.connectionBusy = false; }
  }
  async activate() {
      if (!this.s.nodes.length) throw Error('请先刷新订阅或开通套餐');
      const group = this.groupFor(this.s.selected);
      if (!group) throw Error('订阅缺少可用的节点选择策略组');
      const v = this.s.settings;
      if (!window.HengXiAndroid) {
        try {
          const platform = await withTimeout(this.call('platform_info'), 1500);
          if (platform.externalProxy) this.notify(PROXY_WARNING);
        } catch { /* Proxy inspection is advisory, never a connection gate. */ }
      }
      if (this.s.release?.forceUpdate === true) throw Error('需要先更新才能连接');
      const r = await this.call('core_connect',{systemProxy:v.systemProxy,tunMode:v.tun,allowLan:v.lan,ipv6:v.ipv6,selectedGroup:group.name,selectedNode:this.s.selected || null});
      if (this.s.release?.forceUpdate === true) { await this.disconnect(); throw Error('需要先更新才能连接'); }
      if (!r.connected || r.verified !== true) throw Error(r.warning || '出口验证尚未通过');
      if (r.tunFallback) { await this.saveSettings({tun:false,systemProxy:true}); this.notify('TUN 未启动，已使用系统代理'); }
      if (r.switchedTo) { await this.saveSettings({selectedNode:r.switchedTo});this.set({selected:r.switchedTo}); }
      this.set({phase:'on'});
      if (r.externalProxy) this.notify(PROXY_WARNING);
  }
  async speedtest() {
    if (this.s.testing) return;
    if (!this.s.nodes.length) throw Error('请先刷新订阅');
    this.set({testing:true});
    try {
      const out = await this.call('core_speedtest',{nodes:this.s.nodes});
      this.set({delays:Object.fromEntries(out.map(n=>[n.name,n]))});
    } finally { this.set({testing:false}); }
  }
  async poll() {
    if (this.s.phase !== 'on' || this.polling) return;
    this.polling = true;
    try { const traffic=await this.call('core_traffic');if(this.s.phase==='on')this.set({traffic}); }
    catch(e) { this.set({phase:'verifying',traffic:null}); this.notify('核心连接中断：'+messageOf(e)); await this.disconnect().catch(err=>this.notify(err)); }
    finally { this.polling = false; }
  }
  async checkinStatus() { const checkin=dataOf(await this.call('portal_checkin_status'));this.set({checkin});return checkin; }
  async claim() {
    if (this.claimBusy) return; this.claimBusy = true;
    try {
      const r=dataOf(await this.call('portal_checkin_claim'));
      this.notify(r.message || (r.bonusGb===0?'签到成功，当前奖励已达上限':'签到成功'));
    } catch(e) { this.notify(e); }
    finally { await this.checkinStatus().catch(e=>this.notify(e)); await this.refresh().catch(e=>this.notify(e)); this.claimBusy=false; }
  }
  async redeem(code) {
    if (this.redeemBusy) return;
    if (this.connectionBusy || this.accountBusy || this.settingsBusy) throw Error('请等待当前操作完成');
    code=code.trim().toUpperCase();if(!/^[A-Z0-9]{16}$/.test(code))throw Error('请输入 16 位字母或数字卡密');
    if (!this.redeemAttempt || this.redeemAttempt.code !== code) this.redeemAttempt={code,key:crypto.randomUUID()};
    this.redeemBusy=true;const epoch=this.epoch;
    try {
      const r=dataOf(await this.call('portal_redeem',{code,idempotencyKey:this.redeemAttempt.key}));
      this.set({activationMessage:'兑换已受理，正在同步权益与订阅'});
      const id=r.activation?.entitlementId;
      // Real provisioning is asynchronous. Poll the real status; never invent successful activation.
      for(let i=0;i<30&&epoch===this.epoch;i++) {
        const status=dataOf(await this.call('portal_activation_status'));
        const a=status.activations?.find(a=>a.entitlementId===id) || status.activation;
        if (a?.subscription?.url && a.entitlementStatus === 'active') {
          await this.refresh(a.entitlementId);
          await this.saveSettings({entitlementId:a.entitlementId});
          this.set({activationMessage:'权益已开通，订阅已刷新'});return;
        }
        if (['provision_failed','revoked'].includes(a?.entitlementStatus)) throw Error(a.job?.errorCode || '开通暂时失败，请到官网查看记录');
        if(i<29)await new Promise(resolve=>setTimeout(resolve,2000));
      }
      await this.refresh(id);
      this.set({activationMessage:'兑换已受理，开通仍在处理中，请稍后刷新订阅'});
    } finally { this.redeemBusy=false; }
  }
  async setRule(app,target) {
    if (this.connectionBusy || this.accountBusy || this.settingsBusy) throw Error('请等待当前操作完成');
    const custom={...this.s.settings.custom};if(target==='DEFAULT')delete custom[app];else custom[app]=target;
    await this.saveSettings({custom});await this.refresh();
  }
  async diagnostics() { this.set({diagnostics:await this.call('core_diagnostics')}); }
}

export function discountLabel(price, original) {
  return original > price && price >= 0 ? `${Number((price / original * 10).toFixed(1))} 折` : '';
}
export function formatPrice(cents) {
  const amount = Number(cents);
  return cents == null || !Number.isFinite(amount) ? '—' : (amount / 100).toFixed(2).replace(/\.?0+$/, '');
}
export function permanentPlan(p) { return Number(p.duration_days) >= 3650 || /不限时|永久|微光/.test(p.name || ''); }
export function planPeriod(p) {
  if (permanentPlan(p)) return '一次买断';
  const days = Number(p.duration_days);
  return days === 180 ? '/ 半年' : days === 90 ? '/ 季' : days === 360 || days === 365 ? '/ 年' : days > 30 ? `/ ${days} 天` : '/ 月';
}
export function planSpecs(p) {
  const days = Number(p.duration_days), traffic = Number(p.traffic_gb);
  const devices = Number(p.device_limit ?? p.deviceLimit);
  const quota = Number.isFinite(traffic) ? traffic : '—';
  const deviceText = devices > 0 ? `${devices} 台设备` : '设备数以套餐说明为准';
  if (permanentPlan(p)) return [`${quota} GB 永久有效 · ${deviceText}`];
  if (days >= 60) return [`${Number.isFinite(traffic) ? Math.round(traffic / Math.max(1, Math.round(days / 30))) : '—'} GB / 月（每 30 天自动重置）· ${deviceText}`];
  return [`${quota} GB 三网高速流量 · ${deviceText}${devices > 0 ? '在线' : ''}`];
}
export function planPresentation(p) {
  const name = p.name || '高速套餐', permanent = permanentPlan(p);
  const high = /极光/.test(name), mid = /星澜|星河/.test(name);
  const featured = !permanent && (mid || p.featured === true);
  const subtitle = permanent ? '低频备用 · 流量永久有效用完为止'
    : high ? '重度 4K 影音 / 多设备协同 / 家庭团队旗舰'
    : mid ? '主流首选 · 4K 追剧 / AI / 开发丝滑全开'
    : /潮汐/.test(name) ? '轻盈起航 · 学生党与日常办公高速首选'
    : p.description || '全网高速节点 · 灵活稳定连接';
  const benefits = high ? ['全网优质精品专线，4K 蓝光原画秒缓冲','全地区高速节点 + AI 专属通道超高并发','持续同步未来高端新线路升级']
    : mid ? ['三网优质优化线路，4K 60fps 秒开不卡顿','ChatGPT / Claude / Gemini / Disney+ 原生解锁','解锁美国 CN2 GIA / 新加坡双栈高速专线']
    : ['三网高速直连，真不限速','优质优化线路，网页与高清视频秒开','原生解锁主流流媒体与 AI 工具'];
  return {name, featured, subtitle, badge:permanent?'永久有效':high?'旗舰超大流':featured?'最受欢迎':'高性价比', benefits};
}
