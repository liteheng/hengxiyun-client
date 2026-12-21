const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const mod=import('../ui/src/native.mjs');
function fixture(Controller,override=()=>undefined){
 global.window={};
 const calls=[];
 const portal={user:{maskedEmail:'te***@example.invalid'},subscription:{id:'ent_a',url:'https://subscription.example.invalid/a',plan:'A',resetIntervalDays:30,nextResetAt:'2027-01-21'},packages:[{id:'ent_a',status:'active'},{id:'ent_b',status:'active'}],usage:{remaining:'90',used:'10 GB',total:'100 GB'},orders:{count:3,completed:2,pending:1},traffic:{history:[]}};
 const c=new Controller(async(command,args)=>{
  calls.push({command,args});const value=override(command,args);if(value!==undefined)return value;
  switch(command){
   case'settings_load':return {tunMode:true,rememberMe:true};
   case'portal_client_version':return {ok:true,hasUpdate:false,forceUpdate:false,latestVersion:'2.0.0'};
   case'portal_session':return {authenticated:true,user:portal.user};
   case'portal_data':return {...portal,subscription:{...portal.subscription,id:args.entitlementId||'ent_a'}};
   case'portal_plans':return {ok:true,plans:[{id:1,price_cents:1592,original_price_cents:1990}]};
   case'portal_checkin_status':return {signedToday:false,streakDays:2};
   case'sub_sync':return {nodes:[{name:'node',server:'example.invalid',port:443}],groups:[{name:'恒汐云',type:'select',proxies:['node']}],rules:[]};
   case'core_connect':return {connected:true,verified:true};
   case'core_disconnect':return {connected:false};
   case'portal_redeem':return {activation:{entitlementId:'ent_a'}};
   case'portal_activation_status':return {activations:[{entitlementId:'ent_a',entitlementStatus:'active',subscription:{url:portal.subscription.url}}]};
   default:return {};
  }
 });return {c,calls};
}
test('startup checks version/session and consumes portal aggregate orders and real plans',async()=>{const {ClientController}=await mod;const {c,calls}=fixture(ClientController);await c.boot();assert.equal(c.s.authenticated,true);assert.equal(c.s.plans[0].price_cents,1592);assert.equal(c.s.portal.orders.pending,1);assert.equal(c.s.nodes.length,1);assert.deepEqual(calls.find(x=>x.command==='portal_client_version').args.current,'2.0.0');});
test('connect cannot show protection until verified success; reject verified:false',async()=>{const {ClientController}=await mod;const {c,calls}=fixture(ClientController,cmd=>cmd==='core_connect'?{connected:true,verified:false}:undefined);await c.boot();await assert.rejects(c.connect(),/验证/);assert.equal(c.s.phase,'off');assert.ok(calls.some(x=>x.command==='core_disconnect'));});
test('three-state sequence and rapid-click guard',async()=>{const {ClientController}=await mod;let complete;const {c,calls}=fixture(ClientController,cmd=>cmd==='core_connect'?new Promise(r=>complete=r):undefined);await c.boot();const p=c.connect();await c.connect();await new Promise(r=>setImmediate(r));assert.equal(c.s.phase,'verifying');assert.equal(calls.filter(x=>x.command==='core_connect').length,1);complete({connected:true,verified:true});await p;assert.equal(c.s.phase,'on');await c.connect();assert.equal(c.s.phase,'off');});
test('forced update blocks connect even when hasUpdate:false; failure cannot dismiss policy',async()=>{const {ClientController}=await mod;let fail=false;const {c,calls}=fixture(ClientController,cmd=>cmd==='portal_client_version'?fail?Promise.reject(Error('offline')):{ok:true,hasUpdate:false,forceUpdate:true}:undefined);await c.boot();await assert.rejects(c.connect(),/更新/);assert.equal(calls.filter(x=>x.command==='core_connect').length,0);fail=true;await assert.rejects(c.checkVersion());assert.equal(c.s.release.forceUpdate,true);});
test('unknown/network failure fails open quietly and retries after connect',async()=>{
 const {ClientController}=await mod;const {c,calls}=fixture(ClientController,cmd=>cmd==='portal_client_version'?Promise.reject(Error('offline')):undefined);
 await c.boot();assert.equal(c.s.versionChecked,false);assert.equal(c.s.notice,'');await c.connect();assert.equal(c.s.phase,'on');
 assert.ok(calls.filter(x=>x.command==='portal_client_version').length>=2);assert.match(c.s.updateMessage,/更新检查失败/);
});
test('pending version request cannot delay boot or block connect',async()=>{
 const {ClientController}=await mod;let finish;const {c,calls}=fixture(ClientController,cmd=>cmd==='portal_client_version'?new Promise(r=>finish=r):undefined);
 await c.boot();assert.equal(c.s.booting,false);assert.equal(c.s.versionChecked,false);await c.connect();assert.equal(c.s.phase,'on');
 assert.equal(calls.filter(x=>x.command==='portal_client_version').length,1);finish({ok:true,hasUpdate:false,forceUpdate:false});await c.checkVersion();
});
test('timed-out version check allows connect; explicit manual retry recovers',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {ClientController}=await mod;let pending=true;
 const {c}=fixture(ClientController,cmd=>cmd==='portal_client_version'&&pending?new Promise(()=>{}):undefined);
 await c.boot();t.mock.timers.tick(8001);await new Promise(r=>setImmediate(r));assert.match(c.s.updateMessage,/超时/);assert.equal(c.s.notice,'');
 pending=false;await c.connect();assert.equal(c.s.phase,'on');await c.checkVersion();assert.equal(c.s.release.forceUpdate,false);
});
test('only explicit ok:true policy can force update, including server minimum version',async()=>{
 const {ClientController}=await mod;
 for(const response of [{ok:false,hasUpdate:true,forceUpdate:true},{hasUpdate:false,forceUpdate:true},{ok:true,hasUpdate:false,forceUpdate:false,latestVersion:'2.0.0'}]) {
  const {c}=fixture(ClientController,cmd=>cmd==='portal_client_version'?response:undefined);await c.boot();await c.connect();assert.equal(c.s.phase,'on');
 }
 const forced=fixture(ClientController,cmd=>cmd==='portal_client_version'?{ok:true,forceUpdate:true}:undefined);await forced.c.boot();await assert.rejects(forced.c.connect(),/更新/);
 const {c}=fixture(ClientController,cmd=>cmd==='portal_client_version'?{ok:true,data:{hasUpdate:false,forceUpdate:false,minVersion:'2.0.1'}}:undefined);
 await c.boot();await assert.rejects(c.connect(),/更新/);
});
test('late explicit mandatory update disconnects a pending connection',async()=>{
 const {ClientController}=await mod;let finishVersion,finishCore;
 const {c}=fixture(ClientController,cmd=>cmd==='portal_client_version'?new Promise(r=>finishVersion=r):cmd==='core_connect'?new Promise(r=>finishCore=r):undefined);
 await c.boot();const invalidProtected=[];c.subscribe(()=>{if(c.s.release?.forceUpdate&&c.s.phase==='on')invalidProtected.push(c.s.phase)});const connecting=c.connect();await new Promise(r=>setImmediate(r));
 finishVersion({ok:true,hasUpdate:false,forceUpdate:true});await c.checkVersion();finishCore({connected:true,verified:true});
 await assert.rejects(connecting,/更新/);assert.equal(c.s.phase,'off');assert.deepEqual(invalidProtected,[]);
});
test('external proxy warning is advisory and displayed before native connect',async()=>{
 const {ClientController,PROXY_WARNING}=await mod;let c;
 ({c}=fixture(ClientController,cmd=>cmd==='platform_info'?{externalProxy:true}:cmd==='core_connect'?(assert.equal(c.s.notice,PROXY_WARNING),{connected:true,verified:true}):undefined));
 await c.boot();await c.connect();assert.equal(c.s.phase,'on');assert.equal(c.s.notice,PROXY_WARNING);
});
test('proxy inspection failure cannot block a successful connection',async()=>{
 const {ClientController}=await mod;const {c}=fixture(ClientController,cmd=>cmd==='platform_info'?Promise.reject(Error('unsupported')):undefined);
 await c.boot();await c.connect();assert.equal(c.s.phase,'on');
});
test('plan switching disconnects and requests the selected entitlement',async()=>{const {ClientController}=await mod;const {c,calls}=fixture(ClientController);await c.boot();await c.connect();await c.selectPlan('ent_b');assert.equal(c.s.phase,'off');assert.equal(c.s.portal.subscription.id,'ent_b');assert.equal(c.s.settings.entitlementId,'ent_b');assert.ok(calls.some(x=>x.command==='portal_data'&&x.args.entitlementId==='ent_b'));});
test('TUN and network settings save actual aliases and disconnect before reconfigure',async()=>{const {ClientController}=await mod;const {c,calls}=fixture(ClientController);await c.boot();await c.connect();await c.changeSetting('tun',false);assert.equal(c.s.phase,'off');const config=calls.filter(x=>x.command==='settings_save').at(-1).args.config;assert.equal(config.tun,false);assert.equal(config.tunMode,false);await c.changeSetting('autoUpdateInterval',12);assert.equal(c.s.settings.autoUpdateInterval,12);});
test('redeem retries reuse UUID and double submit is guarded; portal/sub refreshed',async()=>{const {ClientController}=await mod;let fail=true,release;const {c,calls}=fixture(ClientController,cmd=>cmd==='portal_redeem'?fail?Promise.reject(Error('timeout')):new Promise(r=>release=r):undefined);await c.boot();await assert.rejects(c.redeem('ABCD1234EFGH5678'));fail=false;const p=c.redeem('ABCD1234EFGH5678');await c.redeem('ABCD1234EFGH5678');release({activation:{entitlementId:'ent_a'}});await p;const rs=calls.filter(x=>x.command==='portal_redeem');assert.equal(rs.length,2);assert.equal(rs[0].args.idempotencyKey,rs[1].args.idempotencyKey);assert.match(rs[0].args.idempotencyKey,/^[a-f0-9-]{36}$/);assert.equal(c.s.activationMessage,'权益已开通，订阅已刷新');});
test('logout orders disconnect before clearing session and removes account state',async()=>{const {ClientController}=await mod;const {c,calls}=fixture(ClientController);await c.boot();await c.connect();await c.logout();assert.equal(c.s.authenticated,false);assert.equal(c.s.nodes.length,0);assert.deepEqual(c.s.portal,{});assert.ok(calls.findIndex(x=>x.command==='core_disconnect')<calls.findIndex(x=>x.command==='portal_logout'));});
test('failed restoration preserves live network warning but still clears login',async()=>{const {ClientController}=await mod;const {c}=fixture(ClientController,cmd=>cmd==='core_disconnect'?Promise.reject(Error('restore failed')):undefined);await c.boot();await c.connect();await c.logout();assert.equal(c.s.phase,'on');assert.equal(c.s.authenticated,false);assert.match(c.s.notice,/restore failed/);});
test('check-in duplicate/cap messages refresh actual state, no fabricated rewards',async()=>{const {ClientController}=await mod;const {c,calls}=fixture(ClientController,cmd=>cmd==='portal_checkin_claim'?Promise.reject(Error('ALREADY_CHECKED_IN')):undefined);await c.boot();await c.claim();assert.match(c.s.notice,/ALREADY/);assert.equal(calls.filter(x=>x.command==='portal_checkin_status').length,2);});
test('no missing traffic samples are filled; units remain truthful',async()=>{const {historyPoints,usageGB}=await mod;assert.deepEqual(historyPoints([{date:'12-20',missing:true,totalGb:3},{date:'12-21',totalGb:0}]),[{day:'12-20',gb:null},{day:'12-21',gb:0}]);assert.equal(usageGB('512 MB'),.5);assert.equal(usageGB('等待同步'),null);});
test('secure external links reject credentials, alternate host, protocols and ports',async()=>{const {safeExternal}=await mod;for(const u of ['http://account.litehengrui.top','https://evil.invalid','https://user@account.litehengrui.top','https://account.litehengrui.top:444/a'])assert.throws(()=>safeExternal(u));});
test('native registrations, version coherence, CSRF retry and safety invariants',()=>{
 const portal=fs.readFileSync('src-tauri/src/portal.rs','utf8'),lib=fs.readFileSync('src-tauri/src/lib.rs','utf8'),core=fs.readFileSync('src-tauri/src/mihomo.rs','utf8');
 for(const cmd of ['portal_checkin_status','portal_checkin_claim','portal_client_version','portal_activation_status'])assert.equal(lib.split('portal::'+cmd).length-1,2);
 assert.match(portal,/Hengxiyun\/2\.0\.0/);assert.match(portal,/Idempotency-Key/);assert.match(portal,/!refreshed/);assert.match(portal,/CSRF_CHECK_FAILED/);assert.match(portal,/CSRF_INVALID/);
 assert.match(lib,/init_android_home/);assert.match(lib,/api.prevent_exit/);assert.match(core,/External URL not allowed/);assert.doesNotMatch(core,/calibrate_delay|0\.30|0\.82/);
 for(const name of ['package.json','src-tauri/tauri.conf.json','src-tauri/tauri.android.conf.json'])assert.equal(JSON.parse(fs.readFileSync(name)).version,'2.0.0');
 assert.match(fs.readFileSync('src-tauri/gen/android/app/build.gradle.kts','utf8'),/2000000/);
});

 test('production UI has no preview chrome, mock fixtures, or fabricated telemetry',()=>{
  const app=fs.readFileSync('ui/src/ClientApp.tsx','utf8'),native=fs.readFileSync('ui/src/native.mjs','utf8');
  assert.doesNotMatch(app,/演示|HX-DEMO|demo@|FIND YOUR BEST ROUTE|恒汐同行者|你好，恒汐|preview-toolbar|traffic-lights/);
  assert.doesNotMatch(native,/Math.random|Math.sin/);
 });
 test('live node switching invokes real selection and verifies before protection',async()=>{
  const {ClientController}=await mod;const {c,calls}=fixture(ClientController);await c.boot();await c.connect();await c.selectNode('node');
  assert.equal(c.s.phase,'on');assert.ok(calls.some(x=>x.command==='core_select_node'));assert.equal(calls.filter(x=>x.command==='core_connect').length,2);
 });
 test('loss of core telemetry stops reporting protection',async()=>{
  const {ClientController}=await mod;const {c}=fixture(ClientController,cmd=>cmd==='core_traffic'?Promise.reject(Error('core gone')):undefined);
  await c.boot();await c.connect();await c.poll();assert.equal(c.s.phase,'off');assert.equal(c.s.traffic,null);
 });
test('connected subscription refresh revalidates instead of trusting the reload',async()=>{
 const {ClientController}=await mod;const {c,calls}=fixture(ClientController);await c.boot();await c.connect();await c.refresh();assert.equal(c.s.phase,'on');assert.equal(calls.filter(x=>x.command==='core_connect').length,2);
});

test('Remember Me defaults off, clears legacy session before session lookup and never auto-enters',async()=>{
 const {ClientController,normalizedSettings}=await mod;assert.equal(normalizedSettings().rememberMe,false);
 const {c,calls}=fixture(ClientController,cmd=>cmd==='settings_load'?{}:undefined);
 assert.equal(c.s.booting,true);assert.equal(c.s.authenticated,false);await c.boot();
 assert.equal(c.s.booting,false);assert.equal(c.s.authenticated,false);
 assert.ok(calls.some(x=>x.command==='portal_logout'&&x.args.localOnly));assert.ok(!calls.some(x=>x.command==='portal_session'));
});
test('Remember Me is saved before login and opt-out remains ephemeral',async()=>{
 const {ClientController}=await mod;
 for(const remember of [true,false]){const {c,calls}=fixture(ClientController);await c.login(' test@example.invalid ','password',remember);
 assert.equal(c.s.settings.rememberMe,remember);assert.equal(c.s.authenticated,true);
 assert.ok(calls.findIndex(x=>x.command==='settings_save')<calls.findIndex(x=>x.command==='portal_login'));
 assert.equal(calls.find(x=>x.command==='settings_save').args.config.rememberMe,remember);}
});
test('logout clears local UI, remember state and account identifiers even on API/restore failure',async()=>{
 const {ClientController}=await mod;
 for(const failed of ['portal_logout','core_disconnect','settings_save']){const {c,calls}=fixture(ClientController,cmd=>cmd===failed?Promise.reject(Error('offline')):undefined);
 c.set({authenticated:true,user:{email:'fixture@example.invalid'},settings:{rememberMe:true,subUrl:'fixture',entitlementId:'fixture'}});
 await c.logout();assert.equal(c.s.authenticated,false);assert.equal(c.s.settings.rememberMe,false);assert.equal(c.s.settings.subUrl,'');assert.deepEqual(c.s.user,{});assert.equal(c.connectionBusy,false);assert.ok(calls.some(x=>x.command==='portal_logout'));}
});
test('boot keeps checking state until the saved-session request finishes',async()=>{
 const {ClientController}=await mod;let resolve;const waiting=new Promise(r=>resolve=r);
 const {c}=fixture(ClientController,cmd=>cmd==='portal_session'?waiting:undefined);const boot=c.boot();
 await new Promise(r=>setImmediate(r));assert.equal(c.s.booting,true);assert.equal(c.s.authenticated,false);
 resolve({authenticated:false});await boot;assert.equal(c.s.booting,false);
 const app=fs.readFileSync('ui/src/ClientApp.tsx','utf8');assert.match(app,/s.booting\?<div className="session-check"/);
});
test('prices trim decimals, discounts round and quotas/devices are truthful',async()=>{
 const {discountLabel,planSpecs,formatPrice,planPeriod,planPresentation}=await mod;
 for(const [price,label] of [[790,'7.9'],[1190,'11.9'],[1990,'19.9'],[750,'7.5'],[1592,'15.92'],[1000,'10'],[0,'0']])assert.equal(formatPrice(price),label);
 assert.equal(discountLabel(790,990),'8 折');assert.equal(discountLabel(2080,2600),'8 折');assert.equal(discountLabel(750,1000),'7.5 折');assert.equal(discountLabel(1000,1000),'');
 assert.deepEqual(planSpecs({traffic_gb:450,duration_days:90,device_limit:5}),['150 GB / 月（每 30 天自动重置）· 5 台设备']);
 assert.deepEqual(planSpecs({traffic_gb:900,duration_days:180,deviceLimit:5}),['150 GB / 月（每 30 天自动重置）· 5 台设备']);
 assert.deepEqual(planSpecs({traffic_gb:150,duration_days:30,device_limit:5}),['150 GB 三网高速流量 · 5 台设备在线']);
 assert.deepEqual(planSpecs({traffic_gb:900,duration_days:3650,device_limit:5}),['900 GB 永久有效 · 5 台设备']);
 assert.match(planSpecs({name:'不限时',traffic_gb:900})[0],/永久有效/);
 for(const [p,label] of [[{duration_days:30},'/ 月'],[{duration_days:90},'/ 季'],[{duration_days:180},'/ 半年'],[{name:'微光'},'一次买断']])assert.equal(planPeriod(p),label);
 for(const name of ['潮汐版','星澜版','极光版','微光','星河','动态套餐'])assert.equal(planPresentation({name}).benefits.length,3);
 assert.equal(planPresentation({name:'星澜版'}).featured,true);assert.equal(planPresentation({name:'潮汐版'}).featured,false);
 assert.equal(planPresentation({name:'微光'}).badge,'永久有效');assert.match(planPresentation({name:'动态套餐'}).subtitle,/全网高速节点/);
 assert.equal(planPresentation({name:'潮汐版'}).subtitle,'轻盈起航 · 学生党与日常办公高速首选');
 assert.equal(planPresentation({name:'星澜版'}).subtitle,'主流首选 · 4K 追剧 / AI / 开发丝滑全开');
 assert.equal(planPresentation({name:'极光版'}).subtitle,'重度 4K 影音 / 多设备协同 / 家庭团队旗舰');
});
test('login is one submit pill, error clears on input edit, split hosts never paint a rectangle',()=>{
 const app=fs.readFileSync('ui/src/ClientApp.tsx','utf8');
 assert.match(app,/<GlassButton type="submit"[^>]*className="primary login-submit w-full"/);assert.doesNotMatch(app,/<Action className="primary w-full"/);
 assert.match(app,/authPending\?'登录中…':authError\?'重试':'登录'/);
 for(const name of ['Email','Password'])assert.match(app,new RegExp('set'+name+"\\(e.target.value\\);setAuthError\\(''\\)"));
 assert.match(app,/className=\{'split-action '\+className\}/);
 for(const file of ['client.css','merged.css','native.css']){const css=fs.readFileSync('ui/src/'+file,'utf8');assert.doesNotMatch(css,/\.primary\[data-glass-host\]\s*\{/);assert.match(css,/\.split-action\[data-glass-host\]\{background:transparent!important;border:0!important;box-shadow:none!important/);}
});
test('plan CTA and primary first paint use only neutral clear glass; browser guidance is explicit',()=>{
 const app=fs.readFileSync('ui/src/ClientApp.tsx','utf8');assert.doesNotMatch(app,/tinted|plan-volume/);
 assert.match(app,/material="clear" className="primary plan-cta/);assert.match(app,/立即开通 · ¥/);assert.match(app,/已在浏览器打开官网结算页/);assert.match(app,/WEBSITE\+'\/register'/);
 for(const file of ['client.css','merged.css']){const css=fs.readFileSync('ui/src/'+file,'utf8');for(const rule of css.matchAll(/\.(?:primary|plan-card\.featured)[^}]*}/g))assert.doesNotMatch(rule[0],/accent-solid|#50b992|#68bda2/);}
 const rust=fs.readFileSync('src-tauri/src/portal.rs','utf8');const logout=rust.slice(rust.indexOf('pub async fn portal_logout'),rust.indexOf('pub async fn portal_data'));
 assert.ok(logout.indexOf('p.jar.clear()')<logout.indexOf('req.send().await'));assert.ok(logout.indexOf('p.save()?')<logout.indexOf('req.send().await'));assert.match(rust,/rememberMe.*true/);assert.match(rust,/fn clear\(&self\)[\s\S]*?Jar::default/);
});

test('pricing hierarchy, four benefit rows, checkout and responsive columns stay intact',()=>{
 const app=fs.readFileSync('ui/src/ClientApp.tsx','utf8'),css=fs.readFileSync('ui/src/native.css','utf8');
 for(const token of ['view.name','view.badge','view.subtitle','formatPrice(p.price_cents)','planPeriod(p)','专享折扣价 · 续费同享','[...planSpecs(p),...view.benefits]','立即开通 · ¥','周期套餐','不限时流量','兑换卡密','刷新账户','每日签到'])assert.ok(app.includes(token),token);
 assert.match(css,/@media\(min-width:960px\).*?repeat\(3,minmax\(0,1fr\)\)/);assert.match(css,/@media\(min-width:721px\).*?repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/page-plans\{background:#070b12;animation:none/);
});
test('portal transport retry is single-shot, shared-cookie, no HTTP retry; logout remains isolated',()=>{
 const rust=fs.readFileSync('src-tauri/src/portal.rs','utf8'),core=fs.readFileSync('src-tauri/src/mihomo.rs','utf8');
 assert.match(rust,/direct_client: Client/);assert.match(rust,/cookie_provider\(jar.clone\(\)\)/);assert.match(rust,/builder.no_proxy\(\)/);
 assert.match(rust,/error.is_connect\(\) \|\| error.is_timeout\(\)/);assert.match(rust,/try_clone\(\)/);
 assert.match(core,/fn detect_existing_proxy/);assert.match(core,/check_listener_ports\(\)\?/);assert.match(core,/if owns_running_core\(&c\)\?/);
 assert.match(core,/"bypass":bypass/);assert.match(core,/if !failures.is_empty/);
});
