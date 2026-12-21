const {test}=require('node:test');const assert=require('node:assert/strict');const {chromium}=require('@playwright/test');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve('ui/dist');
const fixture={user:{maskedEmail:'te***@example.invalid'},subscription:{id:'ent_a',plan:'测试周期套餐',hasSubscription:true,url:'https://sub.example.invalid/a',expiresAtIso:'2027-01-21T00:00:00Z',resetIntervalDays:30,nextResetAt:'2027-01-20T00:00:00Z'},packages:[{id:'ent_a',planName:'测试周期套餐',status:'active'},{id:'ent_b',planName:'测试流量套餐',status:'active'}],usage:{remaining:'90.0',used:'10 GB',total:'100 GB'},orders:{count:3,completed:2,pending:1},traffic:{history:[{date:'12-19',totalGb:1},{date:'12-20',missing:true},{date:'12-21',totalGb:2}]},tgBinding:{bound:false}};
function install({fixture,force=false,authenticated=true}){
 window.calls=[];window.authenticated=authenticated;
 window.__TAURI__={window:{getCurrentWindow:()=>({onCloseRequested:async fn=>{window.closeGuard=fn;return ()=>{};}})},core:{invoke:async(cmd,args)=>{
  window.calls.push({cmd,args});
  switch(cmd){
   case'settings_load':return {tunMode:true,mode:'rule',rememberMe:true};
   case'portal_client_version':return {ok:true,hasUpdate:force,forceUpdate:force,latestVersion:force?'2.0.1':'2.0.0',notes:'测试发布说明',downloadUrl:'https://account.litehengrui.top/downloads/test.apk'};
   case'portal_session':await new Promise(r=>setTimeout(r,200));return {authenticated:window.authenticated,user:fixture.user,csrfToken:'test-csrf'};
   case'portal_login':await new Promise(r=>setTimeout(r,300));if(window.rejectLogin)throw Error('邮箱或密码错误');window.authenticated=true;return {authenticated:true};
   case'portal_logout':window.authenticated=false;return {ok:true};
   case'portal_data':return {...fixture,subscription:{...fixture.subscription,id:args.entitlementId||'ent_a',plan:args.entitlementId==='ent_b'?'测试流量套餐':fixture.subscription.plan}};
   case'portal_checkin_status':return {signedToday:!!window.signed,streakDays:window.signed?3:2,pendingBonusGb:0};
   case'portal_checkin_claim':window.signed=true;return {ok:true,bonusGb:0,message:'签到成功，当前奖励已达上限'};
   case'portal_plans':return {ok:true,plans:[{id:1,name:'潮汐版',traffic_gb:150,device_limit:5,duration_days:30,price_cents:790,original_price_cents:990},{id:2,name:'星澜版',traffic_gb:450,device_limit:5,duration_days:90,price_cents:1190},{id:3,name:'极光版',traffic_gb:900,device_limit:10,duration_days:30,price_cents:1990},{id:4,name:'微光',traffic_gb:900,device_limit:5,duration_days:3650,price_cents:3840}]};
   case'sub_sync':if(window.delayRefresh)await new Promise(r=>window.finishRefresh=r);return {nodes:Array.from({length:17},(_,i)=>({name:'测试线路 '+(i+1),server:'example.invalid',port:443,kind:i===16?'Hysteria2':'VLESS Reality'})),groups:[{name:'恒汐云',type:'select',proxies:Array.from({length:17},(_,i)=>'测试线路 '+(i+1))}],rules:[]};
   case'core_connect':return {connected:true,verified:!window.rejectEgress};
   case'core_disconnect':return {connected:false};
   case'core_traffic':return {down:1024,up:512};
   case'core_speedtest':if(window.delaySpeedtest)await new Promise(r=>window.finishSpeedtest=r);return args.nodes.map((n,i)=>({name:n.name,delay:i===16?null:10+i,method:'tcp-rtt'}));
   case'core_diagnostics':return [{ok:true,message:'controller reachable',ms:1},{ok:false,message:'probe failed',ms:8}];
   case'portal_redeem':return {activation:{entitlementId:'ent_b'}};
   case'portal_activation_status':return {activations:[{entitlementId:'ent_b',entitlementStatus:'active',subscription:{url:'https://sub.example.invalid/b'}}]};
   default:return {};
  }
 }}};
}
test('V2 built frontend: native IPC, 17 nodes, mobile viewport, mandatory update, no errors or 404s',async t=>{
 const b=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});t.after(()=>b.close());
 const context=await b.newContext({viewport:{width:1120,height:780}});
 // Fulfil every app resource from the local build; no listening socket or external network.
 await context.route('https://client.test/**',async route=>{
   const req=route.request();const name=path.join(root,decodeURIComponent(new URL(req.url()).pathname));
   if(!name.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
   if(!fs.existsSync(name)||!fs.statSync(name).isFile()){
     if(new URL(req.url()).pathname!=='/')return route.fulfill({status:404,body:''});
     return route.fulfill({path:path.join(root,'index.html'),contentType:'text/html'});
   }
   return route.fulfill({path:name,contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.jpg')?'image/jpeg':'text/html'});
 });
 const page=await context.newPage(),errors=[],failed=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});page.on('response',r=>{if(r.status()>=400)failed.push(r.url());});
 await page.addInitScript(install,{fixture});const url='https://client.test/';await page.goto(url);await page.getByTestId('session-check').waitFor();assert.equal(await page.getByTestId('auth-screen').count(),0);await page.getByRole('switch',{name:'点击开启',exact:true}).waitFor();
 await page.waitForTimeout(1200);
 assert.equal(await page.locator('.preview-toolbar,.traffic-lights,.preview-footer').count(),0);
 assert.deepEqual(await page.locator('.app-window').evaluate(e=>({w:e.clientWidth,h:e.clientHeight})),{w:1120,h:780});
 assert.match(await page.locator('.home-top').innerText(),/每 30 天自动重置/);
 await page.getByRole('switch',{name:'点击开启',exact:true}).click();await page.getByRole('switch',{name:'断开连接',exact:true}).waitFor();
 assert.equal(await page.locator('.mag-txt').innerText(),'已保护');
 await page.evaluate(()=>window.showIsland('Tray hook works'));await page.getByRole('status').filter({hasText:'Tray hook works'}).waitFor();
 await page.screenshot({path:'verification/v2/desktop-home.png'});
 await page.evaluate(()=>window.toggleConnect());await page.getByRole('switch',{name:'点击开启',exact:true}).waitFor();
 await page.evaluate(()=>{window.rejectEgress=true;window.toggleConnect();});await page.getByRole('status').filter({hasText:'出口验证'}).waitFor();assert.equal(await page.locator('.mag-txt').innerText(),'点击开启');await page.evaluate(()=>window.rejectEgress=false);
 await page.getByRole('radio',{name:'线路',exact:true}).click();assert.equal(await page.locator('.node-row').count(),17);
 await page.getByRole('button',{name:'一键测速',exact:true}).click();await page.getByText('10 ms',{exact:true}).waitFor();assert.equal(await page.getByText('超时',{exact:true}).count(),1);
 await page.locator('.node-row').nth(1).click();
 await page.getByRole('radio',{name:'套餐',exact:true}).click();assert.match(await page.locator('.price').first().innerText(),/7.9/);assert.match(await page.locator('.price').first().innerText(),/8 折/);
 await page.getByRole('button',{name:'立即开通 · ¥7.9',exact:true}).first().click();await page.getByRole('status').filter({hasText:'已在浏览器打开官网结算页'}).waitFor();
 assert.ok((await page.evaluate(()=>window.calls)).some(x=>x.cmd==='open_external'&&x.args.url.endsWith('/plans?planId=1')));
 assert.match(await page.locator('.plan-grid').innerText(),/150 GB \/ 月（每 30 天自动重置）· 5 台设备/);
 for(let i=0;i<6;i++){
  await page.getByRole('radio',{name:i%2===0?'不限时流量':'周期套餐',exact:true}).click();
  const paints=await page.locator('.plan-cta').evaluateAll(async buttons=>{const result=[];for(let n=0;n<4;n++){await new Promise(requestAnimationFrame);for(const b of buttons)result.push({background:getComputedStyle(b).backgroundColor,material:b.querySelector('[data-glass-material]')?.getAttribute('data-glass-material')});}return result;});
  for(const paint of paints){assert.ok(['rgb(27, 38, 53)','rgba(0, 0, 0, 0)'].includes(paint.background),paint.background);assert.notEqual(paint.material,'tinted');}
 }
 assert.equal(await page.locator('.plan-card').count(),3);assert.equal(await page.locator('.plan-card.featured h2').innerText(),'星澜版');
 for(const card of await page.locator('.plan-card').all())assert.equal(await card.locator('.plan-specs li').count(),4);
 for(const [width,columns] of [[1120,3],[900,2],[390,1]]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.locator('.plan-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),columns);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 await page.screenshot({path:'verification/macos-v2-hands-on/plans-mobile.png'});await page.setViewportSize({width:1120,height:780});
 await page.screenshot({path:'verification/macos-v2-hands-on/plans-desktop.png'});
 await page.getByRole('button',{name:'兑换卡密',exact:true}).click();await page.getByRole('textbox',{name:'16位卡密'}).fill('ABCD1234EFGH5678');await page.getByRole('button',{name:'确认兑换',exact:true}).click();await page.getByText('权益已开通，订阅已刷新',{exact:true}).waitFor();await page.getByRole('button',{name:'关闭',exact:true}).click();
 await page.getByRole('radio',{name:'我的',exact:true}).click();assert.match(await page.locator('.orders').innerText(),/共 3 笔/);assert.equal(await page.locator('.usage-line').count(),2);await page.screenshot({path:'verification/v2/desktop-account.png'});
 await page.getByRole('radio',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'一键连通性诊断',exact:true}).click();await page.getByText('✕ probe failed · 8 ms',{exact:true}).waitFor();await page.getByRole('switch',{name:'TUN 增强模式',exact:true}).click();
 await page.setViewportSize({width:390,height:844});await page.getByRole('radio',{name:'连接',exact:true}).click();await page.screenshot({path:'verification/v2/mobile-home.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.equal(await page.locator('.app-window').evaluate(e=>e.clientHeight),844);
 await page.getByRole('radio',{name:'我的',exact:true}).click();await page.getByRole('button',{name:'退出账号',exact:true}).click();await page.getByRole('button',{name:'确认退出',exact:true}).click();await page.getByTestId('auth-screen').waitFor();assert.equal(await page.locator('input[type=password]').inputValue(),'');await page.screenshot({path:'verification/v2/mobile-login.png'});
 await page.getByRole('textbox',{name:'邮箱',exact:true}).fill('test@example.invalid');await page.getByRole('textbox',{name:'密码',exact:true}).fill('TestOnly');await page.evaluate(()=>window.rejectLogin=true);await page.getByRole('button',{name:'登录',exact:true}).click();
 await page.getByRole('button',{name:'登录中…',exact:true}).waitFor();await page.getByRole('button',{name:'重试',exact:true}).waitFor();
 assert.equal(await page.locator('.login-submit [data-glass-drop]').count(),0);
 assert.equal(await page.locator('.login-submit').evaluate(e=>getComputedStyle(e).color),'rgb(243, 247, 253)');
 await page.screenshot({path:'verification/macos-v2-hands-on/login-retry.png'});
 await page.getByRole('textbox',{name:'密码',exact:true}).fill('Edited');await page.getByRole('button',{name:'登录',exact:true}).waitFor();
 assert.equal(await page.getByRole('alert').count(),0);await page.evaluate(()=>window.rejectLogin=false);
 await page.getByRole('textbox',{name:'密码',exact:true}).press('Enter');await page.getByRole('switch',{name:'点击开启',exact:true}).waitFor();
 const forced=await context.newPage();await forced.setViewportSize({width:390,height:844});forced.on('pageerror',e=>errors.push(e.message));await forced.addInitScript(install,{fixture,force:true});await forced.goto(url);await forced.getByRole('dialog',{name:'更新至 2.0.1'}).waitFor();await forced.keyboard.press('Escape');assert.equal(await forced.getByRole('dialog').isVisible(),true);assert.equal(await forced.getByRole('button',{name:'关闭',exact:true}).count(),0);assert.equal(await forced.evaluate(()=>{let prevented=false;window.closeGuard({preventDefault:()=>prevented=true});return prevented}),true);await forced.evaluate(()=>window.toggleConnect());assert.equal((await forced.evaluate(()=>window.calls)).filter(x=>x.cmd==='core_connect').length,0);await forced.screenshot({path:'verification/v2/mobile-force-update.png'});

 // Regression matrix: Android bridge + narrow real-device viewport dimensions.
 fs.mkdirSync('verification/device-fixes',{recursive:true});
 for(const viewport of [{width:360,height:800},{width:390,height:844}])await t.test(`Android ${viewport.width}x${viewport.height}: home, nav, action states and browser bridge`,async()=>{
  const mobile=await context.newPage();await mobile.setViewportSize(viewport);
  mobile.on('pageerror',e=>errors.push(e.message));
  await mobile.addInitScript(install,{fixture});
  await mobile.addInitScript(()=>{
   Object.defineProperty(navigator,'userAgent',{get:()=> 'Android WebView'});
   window.externalUrls=[];
   window.HengXiAndroid={isVpnRunning:()=>false,openExternal:url=>{
    window.externalUrls.push(url);
    queueMicrotask(()=>window.dispatchEvent(new CustomEvent('hengxi-external',{detail:{url,ok:true}})));
    return true;
   }};
  });
  await mobile.goto(url);await mobile.getByRole('switch',{name:'点击开启',exact:true}).waitFor();await mobile.waitForTimeout(1500);
  assert.equal(await mobile.locator('.is-android').count(),1);
  assert.equal(await mobile.locator('.window-titlebar,.native-titlebar,.app-header').count(),0);
  const geometry=await mobile.evaluate(()=>{
   const box=selector=>{const e=document.querySelector(selector),r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,display:getComputedStyle(e).display}};
   return Object.fromEntries(['html','body','#root','.native-root','.app-window','.page-home','.snoopy-theater','.hero-center','.mag-switch','.dock','.mobile-nav'].map(s=>[s,box(s)]));
  });
  for(const name of ['html','body','#root','.native-root','.app-window'])assert.equal(geometry[name].h,viewport.height,name);
  for(const name of ['.page-home','.snoopy-theater','.hero-center','.mag-switch','.dock','.mobile-nav']){
   const b=geometry[name];assert.ok(b.w>0&&b.h>0,name+' nonzero');assert.ok(b.x>=-1&&b.right<=viewport.width+1,name+' horizontal bounds');assert.ok(b.y>=0&&b.bottom<=viewport.height+1,name+' viewport bounds');
  }
  assert.ok(Math.abs(geometry['.mobile-nav'].bottom-viewport.height)<1,'nav at viewport bottom');
  assert.ok(geometry['.page-home'].bottom<=geometry['.mobile-nav'].y+1,'home excludes nav');
  assert.ok(geometry['.hero-center'].bottom<=geometry['.dock'].y,'hero does not overlap dock');
  assert.ok(geometry['.dock'].bottom<=geometry['.mobile-nav'].y,'dock does not overlap nav');
  const canvas=await mobile.locator('.snoopy-theater').evaluate(e=>({width:e.width,height:e.height}));assert.ok(canvas.width>0&&canvas.height>0);
  await mobile.screenshot({path:`verification/device-fixes/android-${viewport.width}-home.png`});
  fs.writeFileSync(`verification/device-fixes/android-${viewport.width}-geometry.json`,JSON.stringify({geometry,canvas},null,2));
  await mobile.getByRole('radio',{name:'线路',exact:true}).click();
  const actions=mobile.locator('.node-actions');
  const checkActions=async()=>{
   const boxes=await actions.locator('button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,hidden:[...e.querySelectorAll('.sr-only')].every(s=>s.getBoundingClientRect().width<=1)}}));
   for(const b of boxes){assert.ok(b.x>=0&&b.right<=viewport.width,'action stays in viewport');assert.ok(b.w>=118&&b.h>0);assert.equal(b.hidden,true,'status-only labels visually hidden');}
   const [a,b]=boxes;assert.ok(a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y,'action boxes never overlap');
   assert.equal(await mobile.locator('.page-nodes h1').count(),1);
   assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  };
  await checkActions();
  await mobile.evaluate(()=>window.delayRefresh=true);await mobile.getByRole('button',{name:'刷新订阅',exact:true}).click();await actions.locator('[data-state=pending]').waitFor();await checkActions();
  await mobile.screenshot({path:`verification/device-fixes/android-${viewport.width}-nodes-pending.png`});
  await mobile.waitForFunction(()=>typeof window.finishRefresh==='function');await mobile.evaluate(()=>{window.delayRefresh=false;window.finishRefresh();});await actions.locator('[data-state=success]').waitFor();await checkActions();
  await mobile.evaluate(()=>window.delaySpeedtest=true);await mobile.getByRole('button',{name:'一键测速',exact:true}).click();await actions.locator('[data-state=pending]').waitFor();await checkActions();
  await mobile.waitForFunction(()=>typeof window.finishSpeedtest==='function');await mobile.evaluate(()=>{window.delaySpeedtest=false;window.finishSpeedtest();});await mobile.waitForFunction(()=>document.querySelectorAll('.node-actions button')[1]?.getAttribute('data-state')==='success');await checkActions();
  await mobile.screenshot({path:`verification/device-fixes/android-${viewport.width}-nodes-success.png`});
  await mobile.getByRole('radio',{name:'套餐',exact:true}).click();await mobile.getByRole('button',{name:'立即开通 · ¥7.9',exact:true}).click();await mobile.getByRole('status').filter({hasText:'已在浏览器打开官网结算页'}).waitFor();
  assert.equal((await mobile.evaluate(()=>window.externalUrls)).length,1);assert.equal((await mobile.evaluate(()=>window.calls)).filter(c=>c.cmd==='open_external').length,0);
  await mobile.getByRole('radio',{name:'我的',exact:true}).click();await mobile.locator('.page-heading .account-settings').click();await mobile.locator('.page-heading h1').filter({hasText:'设置'}).waitFor();
  await mobile.close();
 });
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
 fs.writeFileSync('verification/v2/browser-calls.json',JSON.stringify(await page.evaluate(()=>window.calls),null,2));
});
