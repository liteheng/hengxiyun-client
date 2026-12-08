/* Native adapter: never manufacture successful network, payment, or core results. */
FLAGS.OTHER='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18"/></svg>';
let platform={windows:/Windows/i.test(navigator.userAgent),admin:false};
let settings={mode:'rule',systemProxy:true,tunMode:!platform.windows,allowLan:false,ipv6:true,autoSync:true,subUrl:'',custom:{}};
let portalState={}, invitations={}, plans=[], groups=[], authReg=false, busy=false;
async function invoke(command,args={}) {
  if(!window.__TAURI__?.core?.invoke)throw new Error('浏览器预览：请启动桌面客户端以使用真实服务');
  const nativeInvoke=window.__TAURI__.core.invoke;
  const bridge=window.HengXiAndroid;
  if(!bridge)return nativeInvoke(command,args); // Desktop path remains unchanged.
  if(command==='core_disconnect'){bridge.stopVpn();return nativeInvoke(command,args);}
  if(command!=='core_connect')return nativeInvoke(command,args);
  const prepared=await nativeInvoke(command,args);
  try{
    await new Promise((resolve,reject)=>{
      let timer;
      const cleanup=()=>{clearTimeout(timer);window.removeEventListener('hengxi-vpn',listener);};
      const listener=e=>{
        if(e.detail?.state==='started'){cleanup();resolve();}
        else if(['error','denied','stopped'].includes(e.detail?.state)){
          cleanup();reject(Error(e.detail.error||'VPN 已停止'));
        }
      };
      window.addEventListener('hengxi-vpn',listener);
      timer=setTimeout(()=>{cleanup();reject(Error('VPN 授权或启动超时'));},120000);
      try{
        const result=JSON.parse(bridge.prepareAndStartVpn(prepared.configPath));
        if(result.error){cleanup();reject(Error(result.error));}
      }catch(e){cleanup();reject(e);}
    });
    let connected;
    try {
      connected=await nativeInvoke('android_core_ready',{group:args.selectedGroup||null,name:args.selectedNode||null});
    } catch(e) {
      const warning=String(e?.message||e);
      // Only a failed external probe is recoverable. Keep the service alive so
      // manual node selection works; controller/native failures still tear down.
      if(!warning.startsWith('VPN 已启动，但节点外网验证失败:'))throw e;
      connected={connected:true,verified:false,tunActive:true,warning};
    }
    if(!bridge.isVpnRunning())throw Error('VPN 已被系统停止');
    return connected;
  }catch(e){bridge.stopVpn();throw e;}
}
window.addEventListener('hengxi-vpn',e=>{
  if(window.HengXiAndroid&&['stopped','error','denied'].includes(e.detail?.state)){
    forceOff();
    if(e.detail.error)fail(e.detail.error);
  }
});
showIsland=function(message){let el=document.getElementById('native-toast');el.textContent=String(message);el.style.display='block';clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>el.style.display='none',4500);};
const fail=e=>showIsland(String(e?.message||e));
function dataOf(v){return v?.data??v;}
function field(v,names){for(const n of names){if(v?.[n]!=null)return v[n];}return null;}
function subUrl(v){return field(v,['subscription_url','subscriptionUrl','subscribe_url','sub_url'])||field(v?.subscription,['url'])||'';}
function authenticated(v){v=dataOf(v);return !!(v?.user||v?.authenticated===true||v?.email);}
function setAuth(show){try{if(show)localStorage.removeItem('hx_authed');else localStorage.setItem('hx_authed','1');}catch(_){}document.documentElement.classList.toggle('hx-authed',!show);document.documentElement.classList.add('hx-ready');document.querySelectorAll('.auth-overlay').forEach(e=>e.classList.toggle('show',show));}
function setAuthErr(card,msg){const el=card?.querySelector('[data-auth-err]');if(!el)return;el.textContent=msg||'';el.classList.toggle('show',Boolean(msg));}
async function openPortalRegister(){try{await invoke('open_external',{url:'https://account.litehengrui.top/'});showIsland('已在浏览器打开官网注册页');}catch(e){window.open('https://account.litehengrui.top/','_blank');}}
async function submitAuth(btn){if(busy)return;const card=btn.closest('.auth-card');setAuthErr(card,'');const email=(card.querySelector('[data-email]')?.value||'').trim(),password=card.querySelector('[data-pass]')?.value||'';if(!email||!password){setAuthErr(card,'请输入邮箱账号和密码');return;}busy=true;btn.disabled=true;const oldTxt=btn.textContent;btn.textContent='登录中…';try{await invoke('portal_login',{email,password});card.querySelector('[data-pass]').value='';window.__hxBootLoader?.startLoginSync();setAuth(false);await loadPortal();}catch(e){const msg=String(e?.message||e);setAuthErr(card,msg);setAuth(true);window.__hxBootLoader?.done('',true);fail(msg);}finally{busy=false;btn.disabled=false;btn.textContent=oldTxt;}}
async function logoutApp(){try{await invoke('portal_logout');await invoke('core_disconnect');forceOff();settings.subUrl='';renderPortal({});NODES.length=0;renderNodes();setAuth(true);}catch(e){fail(e);}}
setScenario=function(sc){if(sc==='auth')logoutApp();};
function renderPortal(v){
  portalState=dataOf(v)||{};
  const u=portalState.user||{};
  const sub=portalState.subscription||{};
  const usage=portalState.usage||{};
  const hasSub=Boolean(sub.hasSubscription&&sub.url);
  const display=u.displayName||u.maskedEmail||u.email||'已登录用户';
  document.querySelectorAll('.avatar').forEach(e=>e.textContent=display?display[0].toUpperCase():'H');
  document.querySelectorAll('.acct-name, .acct-head strong').forEach(e=>{e.textContent=display;});
  document.querySelectorAll('[data-mob-plan]').forEach(e=>{e.textContent=sub.plan||'未开通套餐';});
  document.querySelectorAll('.pro-badge').forEach(e=>{e.textContent=hasSub?`● ${sub.plan||'已开通'}`:'● 未开通套餐';});
  const expEl=document.querySelector('#dp-acct .acct-head div[style*="ink-3"]');
  if(expEl)expEl.textContent=hasSub?`UID ${u.id||'—'} · ${sub.expiresAt||'—'} 到期 · ${sub.status||'生效中'}`:`UID ${u.id||'—'} · 尚未开通套餐`;
  const url=subUrl(portalState);
  settings.subUrl=url;
  if(url){invoke('settings_save',{config:{...settings,custom:S.custom}}).catch(()=>{});}

  const qPill=document.querySelector('[data-q-pill]');
  const qBar=document.querySelector('[data-q-bar]');
  const qTxt=document.querySelector('[data-q-txt]');
  const ringNum=document.getElementById('ring-num');
  const mUsed=document.getElementById('m-used');
  const mobRem=document.getElementById('mob-rem');
  const totalLabel=document.querySelector('#dp-acct .mini-metrics .mm:last-child strong');

  if(!hasSub){
    if(qPill){qPill.style.display='inline-flex';qPill.classList.remove('low','bad');}
    if(qBar?.parentElement)qBar.parentElement.style.display='none';
    if(qTxt)qTxt.textContent='未开通套餐 · 去购买';
    if(ringNum)ringNum.textContent='—';
    if(mUsed)mUsed.textContent='—';
    if(mobRem)mobRem.textContent='0';
    if(totalLabel)totalLabel.textContent='—';
    const arc=document.getElementById('ring-arc');if(arc)arc.setAttribute('stroke-dashoffset','251');
  }else{
    if(qPill){qPill.style.display='inline-flex';qPill.classList.remove('low','bad');}
    if(qBar?.parentElement)qBar.parentElement.style.display='block';
    const rem=usage.remaining??'—';
    const tot=usage.total??'—';
    const used=usage.used??'—';
    const usedPct=Number(usage.percent||0);
    const remPct=rem==='不限量'?100:Math.max(0,Math.min(100,100-usedPct));
    if(qTxt)qTxt.textContent=rem==='不限量'?'不限量':`${rem} / ${tot}`;
    if(qBar)qBar.style.width=`${remPct}%`;
    if(qPill&&rem!=='不限量'&&remPct<=12)qPill.classList.add(remPct<=1?'bad':'low');
    if(ringNum)ringNum.textContent=String(rem);
    if(mUsed)mUsed.textContent=String(used);
    if(mobRem)mobRem.textContent=String(rem).replace(/\s*GB$/i,'');
    if(totalLabel)totalLabel.textContent=String(tot);
    const arc=document.getElementById('ring-arc');if(arc)arc.setAttribute('stroke-dashoffset',String(Math.round(251*(1-remPct/100))));
  }

  // Mobile consumes the same authoritative account result (including empty/low quota states).
  const mobilePill=document.querySelector('[data-q-pill-mob]');
  const mobileTxt=document.querySelector('[data-q-txt-mob]');
  if(mobileTxt&&qTxt)mobileTxt.textContent=qTxt.textContent;
  if(mobilePill){
    mobilePill.classList.toggle('low',Boolean(qPill?.classList.contains('low')));
    mobilePill.classList.toggle('bad',Boolean(qPill?.classList.contains('bad')));
    const pct=hasSub?Math.max(0,Math.min(100,Number.parseFloat(qBar?.style.width)||0)):0;
    mobilePill.querySelector('.quota-ring-arc')?.setAttribute('stroke-dashoffset',String(100-pct));
  }

  const orders=Array.isArray(portalState.orders)?portalState.orders:[];
  const oBox=document.querySelector('#dp-acct .orders-box');
  if(oBox){
    oBox.innerHTML=orders.length?orders.slice(0,3).map(o=>`<div class="mini-list-row"><span><strong>${esc(o.planName||o.plan_name||o.title||'套餐订单')}</strong> <small style="color:var(--ink-3);margin-left:5px;">${esc((o.createdAt||o.created_at||'').slice(0,10))}</small></span><span style="color:var(--green);font-weight:650;">${esc(o.amountDisplay||o.amount||'')} · ${esc(o.status||'')}</span></div>`).join(''):'<div class="mini-list-row" style="color:var(--ink-3);">暂无订单记录</div>';
  }
}
async function fetchActivePortal(){
  let res=await invoke('portal_data');
  let d=dataOf(res)||{};
  const sub=d.subscription||{};
  if(!sub.hasSubscription||!sub.url){
    const pkgs=Array.isArray(d.packages)?d.packages:[];
    const active=pkgs.find(p=>p.status==='active'&&p.subscriptionStatus==='active')
      ||pkgs.find(p=>p.status==='active')
      ||pkgs.find(p=>p.subscriptionStatus==='active');
    if(active&&active.id&&active.id!==sub.id){
      res=await invoke('portal_data',{entitlementId:active.id});
    }
  }
  return res;
}
async function loadPortal(){
  window.__hxBootLoader?.set(52,'正在同步账户与套餐余量…');
  const data=await fetchActivePortal();
  renderPortal(data);
  // Load invites & store plans in background so they NEVER block home screen startup!
  Promise.allSettled([loadInvites(),loadPlans()]);
  if(settings.subUrl){
    window.__hxBootLoader?.set(78,'正在拉取最新高速线路…');
    await refreshSub(null,true);
  }else{
    document.querySelectorAll('[data-st-sub],[data-cur-node]').forEach(e=>e.textContent='尚未开通套餐，请先购买或兑卡密');
  }
  window.__hxBootLoader?.done('全部就绪，欢迎使用恒汐云');
}
async function loadInvites(){
  invitations=dataOf(await invoke('portal_invitations'))||{};
  const firstCode=(Array.isArray(invitations.codes)&&invitations.codes[0]?.code)||field(invitations,['invite_code','code','inviteCode'])||'暂无邀请码';
  document.querySelectorAll('.code-val').forEach(e=>e.textContent=firstCode);
  const invited=invitations.registeredInvitees??field(invitations,['invited_count','inviteCount','count'])??0;
  const rewarded=invitations.rewardedInvitees??field(invitations,['reward_gb','rewardGb'])??0;
  const paid=invitations.paidInvitees??field(invitations,['balance','commission_balance'])??0;
  const values=[`${invited} 人`,`${rewarded} 笔`,`${paid} 单`];
  document.querySelectorAll('.inv-stats').forEach(box=>box.querySelectorAll('strong').forEach((e,i)=>e.textContent=values[i]??'—'));
}
async function loadPlans(){
  let v=dataOf(await invoke('portal_plans'));
  plans=Array.isArray(v)?v:(v?.plans||[]);
  let el=document.querySelector('#dp-store .store-grid')||document.querySelector('.store-grid');
  if(!el)return;
  if(!plans.length){el.innerHTML='<p style="color:var(--ink-3);">暂无可用套餐，请前往官网查看。</p>';return;}
  el.innerHTML=plans.map((p,i)=>{
    const price=p.price_cents!=null?`¥${(Number(p.price_cents)/100).toFixed(2)}`:String(p.price??p.amount??'官网查看');
    const gb=p.traffic_gb!=null?`${p.traffic_gb} GB 高速共享流量`:'全节点高速流量';
    const days=p.duration_days!=null?`${p.duration_days} 天有效期`:'按期生效';
    const devs=p.device_limit!=null?`支持 ${p.device_limit} 台设备同时在线`:'多端同步';
    const badge=p.promotionLabel?`<span class="pro-badge" style="align-self:flex-start;">${esc(p.promotionLabel)}</span>`:'';
    return `<div class="plan-card rec" onclick="checkoutPlan(${i})">${badge}<div><strong style="font-size:16px;">${esc(p.name||p.title)}</strong><div style="font-size:12px;color:var(--ink-3);margin-top:4px;line-height:1.5;">${esc(p.description||'')}</div></div><div class="plan-price">${esc(price)} <small>/ ${esc(days)}</small></div><ul class="plan-feats"><li>✓ ${esc(gb)}</li><li>✓ ${esc(devs)}</li><li>✓ 全平台客户端自动同步</li></ul><button type="button" class="primary-btn" style="width:100%;">前往官网下单</button></div>`;
  }).join('');
}
function checkoutPlan(i){let p=plans[i];const price=p.price_cents!=null?`¥${(Number(p.price_cents)/100).toFixed(2)}`:String(p.price??p.amount??'官网查看');openPay(p.name||p.title,price);}
completePay=async function(){try{await invoke('open_external',{url:'https://account.litehengrui.top/plans'});showIsland('已打开官网套餐支付页，支付后点击刷新即可同步');}catch(e){fail(e);}};
const oldOpenPay=openPay;openPay=function(desc,amt){oldOpenPay(desc,amt);let modal=document.getElementById('pay-desk');document.body.appendChild(modal);modal.style.position='fixed';modal.style.zIndex='9000';modal.classList.toggle('native-mobile',innerWidth<=680);};
const oldClose=closeModals;closeModals=function(){oldClose();document.querySelectorAll('.native-mobile').forEach(e=>e.classList.remove('native-mobile'));};
submitRedeem=async function(id){try{let code=document.getElementById(id).value.trim();if(!code)throw Error('请输入卡密');await invoke('portal_redeem',{code});document.getElementById(id).value='';await loadPortal();closeModals();showIsland('兑换成功，账户已刷新');}catch(e){fail(e);}};
runDiag=async function(){closeModals();let m=document.getElementById('diag-desk');document.body.appendChild(m);m.style.position='fixed';m.style.zIndex='9000';m.classList.add('show');m.classList.toggle('native-mobile',innerWidth<=680);for(let i=0;i<4;i++){let e=document.getElementById('dg-'+i);e.classList.remove('ok');e.lastElementChild.textContent='检测中…';}try{let r=await invoke('core_diagnostics');r.forEach((s,i)=>{let e=document.getElementById('dg-'+i);e.classList.toggle('ok',s.ok);e.lastElementChild.textContent=`${s.ok?'✓':'✕'} ${s.message} · ${s.ms} ms`;});}catch(e){for(let i=0;i<4;i++)document.getElementById('dg-'+i).lastElementChild.textContent='未执行';fail(e);}};
function customRules(){const domains=[['chatgpt.com','openai.com'],['claude.ai','anthropic.com'],['gemini.google.com','aistudio.google.com'],['cursor.com','copilot.microsoft.com'],['perplexity.ai'],['grok.com','x.ai'],['youtube.com','googlevideo.com','ytimg.com'],['netflix.com','nflxvideo.net'],['gamer.com.tw'],['disneyplus.com','dssott.com'],['tiktok.com','tiktokv.com'],['spotify.com','scdn.co'],['telegram.org','t.me'],['x.com','twitter.com','twimg.com'],['instagram.com','threads.net'],['discord.com','discord.gg','discordapp.com'],['github.com','githubusercontent.com'],['google.com','gmail.com'],['notion.so','figma.com'],['apple.com','icloud.com'],['qq.com','weixin.qq.com']];return Object.entries(S.custom).flatMap(([i,v])=>domains[i].map(d=>`DOMAIN-SUFFIX,${d},${v==='国内直连'?'DIRECT':v==='拦截'?'REJECT':v}`));}
const APP_RULE_KEYS=[
  ['chatgpt.com','openai.com'],['claude.ai','anthropic.com'],['gemini.google.com','aistudio.google.com'],
  ['cursor.com','cursor.sh','copilot.microsoft.com'],['perplexity.ai'],['grok.com','x.ai'],
  ['youtube','googlevideo.com'],['netflix','nflxvideo.net'],['gamer.com.tw','bahamut.com.tw'],
  ['disneyplus.com','disney'],['tiktok.com','tiktok'],['spotify.com','spotify'],
  ['telegram.org','t.me','telegram'],['twitter.com','x.com','twitter'],['instagram.com','instagram'],
  ['discord.com','discord'],['github.com','github'],['google','gmail.com'],
  ['notion.so','figma.com'],['apple.com','icloud.com'],['qq.com','wechat.com','weixin.com','cn']
];
function resolveDefaultRoutes(rawRules,grps){
  const list=Array.isArray(rawRules)?rawRules.map(String):[];
  const parsed=list.map(r=>{const p=r.split(',');return p.length>=3?{type:p[0].trim().toUpperCase(),val:p[1].trim().toLowerCase(),target:p[2].trim()}:null;}).filter(Boolean);
  const fallbackProxy=(parsed.find(r=>r.type==='GEOSITE'&&r.val==='geolocation-!cn')?.target)||(parsed.find(r=>r.type==='MATCH')?.target)||(grps.find(g=>g.type==='select')?.name)||'恒汐云';
  RULES.forEach((rule,i)=>{
    const keys=APP_RULE_KEYS[i]||[];
    let hit=null;
    for(const k of keys){
      hit=parsed.find(r=>r.val===k||r.val.endsWith('.'+k)||k.endsWith('.'+r.val));
      if(hit)break;
    }
    const target=hit?hit.target:(rule.cat==='CN'?'DIRECT':fallbackProxy);
    rule.def=target==='DIRECT'?'默认 · 国内直连':target==='REJECT'?'默认 · 拦截':`默认 · ${target}`;
  });
}
function findSelectGroup(nodeName){
  return groups.find(g=>g.name==='恒汐云'&&g.proxies?.includes(nodeName))
    ||groups.find(g=>g.type==='select'&&g.name!=='GLOBAL'&&g.proxies?.includes(nodeName))
    ||groups.find(g=>g.type==='select'&&g.proxies?.includes(nodeName));
}
async function syncNodesFromUrl(url){
  let r=await invoke('sub_sync',{subUrl:url,customRules:customRules()});
  NODES.splice(0,NODES.length,...r.nodes.map(n=>({...n,r:/香港|HK|Hong/i.test(n.name)?'HK':/日本|JP|Japan/i.test(n.name)?'JP':/新加坡|SG|Singapore/i.test(n.name)?'SG':/台湾|TW|Taiwan/i.test(n.name)?'TW':/美国|US|United States/i.test(n.name)?'US':'OTHER',ms:'—',tag:n.kind||'Proxy'})));
  groups=r.groups||[];
  resolveDefaultRoutes(r.rules||[],groups);
  const grpNames=groups.filter(g=>g.name&&g.name!=='GLOBAL').map(g=>g.name);
  OPTS.splice(1,OPTS.length,...new Set([...grpNames,...NODES.map(n=>n.name),'国内直连','拦截']));
  const savedIdx=settings.selectedNode?NODES.findIndex(n=>n.name===settings.selectedNode):-1;
  S.idx=savedIdx>=0?savedIdx:0;
  renderNodes();
  renderRules();
  if(NODES[S.idx]){document.querySelectorAll('[data-cur-node],[data-st-sub]').forEach(e=>e.textContent=NODES[S.idx].name);}
  document.getElementById('sync-ts').textContent=`${NODES.length} 条线路 · ${new Date().toLocaleTimeString()}`;
  showIsland(`已自动同步 ${NODES.length} 条线路`);
  setTimeout(()=>speedTest(true).catch(()=>{}),300);
}
refreshSub=async function(btn,skipPortal){
  btn?.classList.add('spinning');
  try{
    if(!skipPortal||!settings.subUrl){
      const d=await fetchActivePortal().catch(()=>null);
      if(d)renderPortal(d);
    }
    if(!settings.subUrl)throw Error('当前账号暂无生效套餐，请先购买套餐或兑换卡密');
    try{
      await syncNodesFromUrl(settings.subUrl);
    }catch(firstErr){
      const pkgs=Array.isArray(portalState.packages)?portalState.packages:[];
      const curId=portalState.subscription?.id;
      const others=pkgs.filter(p=>p.id&&p.id!==curId&&(p.status==='active'||p.subscriptionStatus==='active'));
      let ok=false;
      for(const p of others){
        try{
          const alt=await invoke('portal_data',{entitlementId:p.id});
          const altUrl=subUrl(dataOf(alt));
          if(altUrl){
            await syncNodesFromUrl(altUrl);
            renderPortal(alt);
            ok=true;
            break;
          }
        }catch(_){}
      }
      if(!ok)throw firstErr;
    }
  }catch(e){if(skipPortal)throw e;fail(e);}finally{btn?.classList.remove('spinning');}
};
toggleConnect=async function(){if(busy)return;busy=true;try{if(S.phase==='on'){if(window.HengXiAndroid)window.HengXiAndroid.stopVpn();forceOff();document.querySelectorAll('[data-st-main]').forEach(e=>e.textContent='已断开');await invoke('core_disconnect');}else{S.phase='conn';[deskWin,mobRoot].forEach(r=>r.classList.add('is-conn'));document.querySelectorAll('[data-st-main]').forEach(e=>e.textContent='连接验证中…');const cur=NODES[S.idx];const g=cur?findSelectGroup(cur.name):null;const res=await invoke('core_connect',{systemProxy:settings.systemProxy,tunMode:settings.tunMode,allowLan:settings.allowLan,ipv6:settings.ipv6,selectedGroup:g?.name||'恒汐云',selectedNode:cur?.name||null});if(platform.windows&&res?.tunFallback){settings.tunMode=false;settings.systemProxy=true;document.querySelectorAll('[data-key]').forEach(e=>e.classList.toggle('on',!!settings[e.dataset.key]));invoke('settings_save',{config:{...settings,custom:S.custom}}).catch(fail);showIsland('TUN 启动失败或权限不足，已切换系统代理');}if(res?.switchedTo){const ni=NODES.findIndex(n=>n.name===res.switchedTo);if(ni>=0){S.idx=ni;settings.selectedNode=res.switchedTo;renderNodes();document.querySelectorAll('[data-cur-node],[data-st-sub]').forEach(e=>e.textContent=res.switchedTo);}}if(res?.switchedTo)showIsland('已自动切换至 ' + res.switchedTo);document.querySelectorAll('[data-st-sub]').forEach(e=>{e.textContent=(res?.switchedTo||cur?.name||'')+(res?.tunActive?' · TUN':'');});S.phase='on';[deskWin,mobRoot].forEach(r=>{r.classList.remove('is-conn');r.classList.add('is-on');});document.querySelectorAll('[data-st-main]').forEach(e=>e.textContent=res?.warning?'VPN 已启动 · 外网待验证':'已安全连接');if(res?.warning)showIsland(res.warning);triggerSheen();}}catch(e){if(window.HengXiAndroid){try{window.HengXiAndroid.stopVpn();}catch(_){}}forceOff();fail(e);}finally{busy=false;}};
pickNode=async function(i){try{let n=NODES[i];if(!n)return;let g=findSelectGroup(n.name);S.idx=i;settings.selectedNode=n.name;invoke('settings_save',{config:{...settings,custom:S.custom}}).catch(()=>{});renderNodes();document.querySelectorAll('[data-cur-node],[data-st-sub]').forEach(e=>e.textContent=n.name);if(S.phase==='on'){if(!g)throw Error('订阅没有包含此节点的策略组');await invoke('core_select_node',{group:g.name,name:n.name});showIsland('已切换至 '+n.name);}else{if(g)invoke('core_select_node',{group:g.name,name:n.name}).catch(()=>{});showIsland('已选择 '+n.name+'（开启连接后生效）');}}catch(e){fail(e);}};
speedTest=async function(silent){if(S.testing)return;if(!NODES.length){if(!silent)showIsland('请先同步节点');return;}S.testing=true;renderNodes();if(!silent)showIsland('正在物理直连测速全部节点…');try{let r=await invoke('core_speedtest',{nodes:NODES.map(({name,server,port})=>({name,server,port}))});r.forEach(x=>{let n=NODES.find(n=>n.name===x.name);if(n)n.ms=x.delay??'超时';});const alive=NODES.map((n,i)=>({n,i})).filter(x=>typeof x.n.ms==='number').sort((a,b)=>a.n.ms-b.n.ms);if(alive.length&&!NODES[S.idx]){const best=alive[0];S.idx=best.i;settings.selectedNode=best.n.name;invoke('settings_save',{config:{...settings,custom:S.custom}}).catch(()=>{});document.querySelectorAll('[data-cur-node],[data-st-sub]').forEach(e=>e.textContent=best.n.name);const g=findSelectGroup(best.n.name);if(g)invoke('core_select_node',{group:g.name,name:best.n.name}).catch(()=>{});}const okCnt=alive.length;showIsland(okCnt?`测速完成：${okCnt}/${r.length} 条可用，最快 ${alive[0].n.name} (${alive[0].n.ms}ms)`:'测速完成：当前暂无可用节点，请检查本地网络');}catch(e){if(!silent)fail(e);}finally{S.testing=false;renderNodes();}};
changeRule=async function(i,val){let old={...S.custom};if(val==='DEFAULT')delete S.custom[i];else S.custom[i]=val;try{await invoke('settings_save',{config:{...settings,custom:S.custom}});await refreshSub();}catch(e){S.custom=old;fail(e);}renderRules();};
resetRoutes=async function(){S.custom={};await invoke('settings_save',{config:{...settings,custom:{}}}).catch(fail);renderRules();await refreshSub();};
copyAction=async function(btn,msg){try{const invCode=(Array.isArray(invitations.codes)&&invitations.codes[0]?.code)||field(invitations,['invite_code','code','inviteCode']);let value=msg.includes('https://恒恒.com')?'https://恒恒.com':msg.includes('订阅')?settings.subUrl:msg.includes('邀请码')?invCode:(field(invitations,['invite_url','inviteUrl','url'])||(invCode?`https://account.litehengrui.top/?invite=${encodeURIComponent(invCode)}`:''));if(!value)throw Error('账户尚未提供此数据');await navigator.clipboard.writeText(value);showIsland('已复制');}catch(e){fail(e);}};
async function externalTG(){let u=field(portalState,['telegram_url','telegramUrl','tg_url'])||'https://t.me/litehengyunxi';try{await invoke('open_external',{url:u});}catch(e){fail(e);}}
async function saveSettings(el){
  const key=el.dataset.key;if(!key||el.dataset.saving)return;
  const next=!el.classList.contains('on'),previous={...settings};
  el.dataset.saving='1';
  try{
    if(key==='tunMode'&&next&&platform.windows&&!platform.admin){
      if(!window.confirm('开启 Windows TUN 需要管理员权限。是否以管理员身份重启？取消后继续使用系统代理。'))return;
      settings.tunMode=true;settings.systemProxy=true;
      await invoke('settings_save',{config:{...settings,custom:S.custom}});
      let elevated=false;
      try{elevated=await invoke('relaunch_as_admin');}catch(_){}
      if(!elevated){
        settings.tunMode=false;settings.systemProxy=true;
        await invoke('settings_save',{config:{...settings,custom:S.custom}});
        document.querySelectorAll('[data-key]').forEach(e=>e.classList.toggle('on',!!settings[e.dataset.key]));
        showIsland('已取消管理员重启，继续使用系统代理');
      }
      return;
    }
    settings[key]=next;
    await invoke('settings_save',{config:{...settings,custom:S.custom}});
    el.classList.toggle('on',next);
    if(S.phase==='on')showIsland('设置已保存，重新连接后生效');
  }catch(e){settings=previous;fail(e);}finally{delete el.dataset.saving;}
}
const oldToggleSeg=function(seg){const r=seg.classList.toggle('right');seg.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',i===(r?1:0)));};
function syncModeSegments(){document.querySelectorAll('.seg:not(#pay-seg)').forEach(seg=>{const global=settings.mode==='global';seg.classList.toggle('right',global);seg.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',i===(global?1:0)));});}
let modeQueue=Promise.resolve();
toggleSeg=async function(seg){
  if(seg.id==='pay-seg')return oldToggleSeg(seg);
  const mode=settings.mode==='global'?'rule':'global';
  settings.mode=mode;syncModeSegments();
  const config={...settings,custom:S.custom},selectedNode=NODES[S.idx]?.name||null;
  // Serialize rapid clicks so persisted settings, live core and both sliders agree.
  modeQueue=modeQueue.catch(()=>{}).then(async()=>{
    await invoke('settings_save',{config});
    await invoke('core_mode',{mode,selectedNode});
  });
  try{await modeQueue;}catch(e){fail(e);}
};
async function boot(){window.__TAURI__?.event?.listen("diagnostic-step",({payload:s})=>{let e=document.getElementById("dg-"+s.step);if(e){e.classList.toggle("ok",s.ok);e.lastElementChild.textContent=`${s.ok?"✓":"✕"} ${s.message} · ${s.ms} ms`;}}).catch(fail);
document.querySelectorAll('#dp-set .set-row .sw').forEach((el,i)=>{el.dataset.key=['autoSync','systemProxy','tunMode','allowLan','ipv6'][i];});
const dpSetGroup=document.querySelector('#dp-set .set-group');
if(dpSetGroup){dpSetGroup.insertAdjacentHTML('beforeend','<div class="set-row"><div><strong>退出当前账号</strong><small>退出登录并清除本地会话</small></div><button class="pill-btn" onclick="logoutApp()">退出登录</button></div>');}
const mobSecGroup=document.querySelector('#mp-acct .set-group:last-of-type');
if(mobSecGroup){mobSecGroup.insertAdjacentHTML('beforeend','<div class="set-row" style="padding:10px 0;"><div><strong style="font-size:12.5px;">退出登录</strong></div><button class="pill-btn" style="padding:4px 10px;font-size:11px;" onclick="logoutApp()">退出</button></div>');}
// Remove fabricated account history and prototype telemetry, retaining the exact visual components.
document.querySelectorAll('[data-st-main]').forEach(e=>e.textContent='未连接');document.querySelectorAll('[data-st-sub],[data-cur-node]').forEach(e=>e.textContent='正在同步线路…');['t-down','t-up','m-down','t-geo','m-geo'].forEach(id=>{let e=document.getElementById(id);if(e)e.textContent='—';});document.getElementById('bars-7d').innerHTML='<small>暂无流量历史</small>';document.getElementById('day-tip').textContent='等待账户数据';document.querySelectorAll('.code-val').forEach(e=>e.textContent='同步中…');document.querySelectorAll('.mini-list-row').forEach(e=>e.textContent='暂无记录');NODES.length=0;renderNodes();
try{window.__hxBootLoader?.set(16,'正在唤醒安全内核与配置…');const hasLocal=await invoke('portal_has_session').catch(()=>false);setAuth(!hasLocal);platform=await invoke('platform_info');settings.tunMode=!platform.windows;settings={...settings,...await invoke('settings_load')};settings.mode=settings.mode==='global'?'global':'rule';syncModeSegments();await invoke('core_mode',{mode:settings.mode,selectedNode:settings.selectedNode||null});if(platform.windows&&!platform.admin){settings.tunMode=false;settings.systemProxy=true;}S.custom=settings.custom||{};document.querySelectorAll('[data-key]').forEach(e=>e.classList.toggle('on',!!settings[e.dataset.key]));renderRules();if(hasLocal){window.__hxBootLoader?.set(36,'正在验证登录会话…');let session=await invoke('portal_session');if(authenticated(session)){setAuth(false);await loadPortal();}else{renderPortal({});setAuth(true);window.__hxBootLoader?.done('',true);}}else{renderPortal({});window.__hxBootLoader?.done('',true);}}catch(e){renderPortal({});setAuth(true);window.__hxBootLoader?.done('',true);fail(e);} }
let trafficBusy=false;
function renderTraffic() {
  const down=window.trafficDown||0, up=window.trafficUp||0;
  document.getElementById('t-down').textContent=formatSpeed(down);
  document.getElementById('t-up').textContent=formatSpeed(up);
  document.getElementById('m-down').textContent='↓ '+formatSpeed(down)+' · ↑ '+formatSpeed(up);
  const node=NODES[S.idx];
  const geo=typeof node?.ms==='number' ? node.ms+' ms' : (node?.name||'—');
  ['m-geo','t-geo'].forEach(id=>{document.getElementById(id).textContent=geo;});
}
async function pollTraffic() {
  if(S.phase!=='on'||trafficBusy)return;
  trafficBusy=true;
  try{
    const t=await invoke('core_traffic');
    if(S.phase!=='on')return;
    window.trafficDown=t.down||0;
    window.trafficUp=t.up||0;
    renderTraffic();
  }catch(e){window.trafficDown=0;window.trafficUp=0;if(S.phase==='on')renderTraffic();}
  finally{trafficBusy=false;}
}
setInterval(pollTraffic,1000);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModals();});boot();

async function showCoreLog(){
  try{
    const text=await invoke('android_core_log');
    let dialog=document.getElementById('core-log-dialog');
    if(!dialog){
      dialog=document.createElement('dialog');dialog.id='core-log-dialog';
      dialog.style.cssText='width:calc(100vw - 48px);max-width:560px;max-height:75vh;padding:18px;border:1px solid var(--ink-3);border-radius:14px;background:var(--glass-solid);color:var(--ink);';
      dialog.innerHTML='<strong>内核运行日志（最后 25 行）</strong><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:50vh;overflow:auto;font-size:11px;user-select:text;"></pre><button class="pill-btn" data-copy>复制日志</button> <button class="pill-btn" data-close>关闭</button>';
      dialog.querySelector('[data-close]').onclick=()=>dialog.close();
      document.body.appendChild(dialog);
    }
    const pre=dialog.querySelector('pre');pre.textContent=text||'日志为空';
    dialog.querySelector('[data-copy]').onclick=async()=>{
      try{await navigator.clipboard.writeText(pre.textContent);showIsland('日志已复制');}
      catch(_){const range=document.createRange();range.selectNodeContents(pre);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);showIsland('请长按所选日志复制');}
    };
    if(!dialog.open)dialog.showModal();
  }catch(e){fail(e);}
}

// Standalone top-layer dialog: does not alter proxy, traffic or theatre state.
function openSourceLicenses(){
  const dialog=document.getElementById('open-source-dialog');
  if(!dialog.open)dialog.showModal();
}
document.querySelectorAll('#open-source-links a').forEach(link=>{
  link.addEventListener('click',event=>{event.preventDefault();invoke('open_external',{url:link.href}).catch(fail);});
});
document.getElementById('open-source-dialog').addEventListener('click',event=>{
  if(event.target===event.currentTarget){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.currentTarget.close();}
});
