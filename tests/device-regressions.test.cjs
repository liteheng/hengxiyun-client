const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
function external(bridge) {
 const calls=[];
 const source=read('ui/src/native.mjs');
 const events=new EventTarget();
 const window={HengXiAndroid:bridge,addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)};
 const result=(url,ok)=>{const e=new Event('hengxi-external');e.detail={url,ok};events.dispatchEvent(e);};
 const context={URL,Promise,Error,setTimeout,clearTimeout,window,invoke:(...args)=>{calls.push(args);return Promise.resolve();}};
 vm.createContext(context);
 vm.runInContext(source.slice(source.indexOf('export function safeExternal'),source.indexOf('export function normalizedSettings')).replace('export function','function'),context);
 return {open:context.safeExternal,calls,result};
}
test('Android external links route directly to native browser, never desktop Rust',async()=>{
 const opened=[];const f=external({openExternal:u=>{opened.push(u);queueMicrotask(()=>f.result(u,true));return true;}});
 await f.open('https://account.litehengrui.top/plans?planId=1');
 await f.open('https://t.me/hengxiyun');
 assert.equal(opened.length,2);assert.deepEqual(f.calls,[]);
});
test('Android browser false/exception becomes a friendly Chinese rejection without fallback',async()=>{
 for(const openExternal of [()=>false,()=>{throw Error('os error 2')}]) {
  const f=external({openExternal});await assert.rejects(f.open('https://account.litehengrui.top'),/无法打开浏览器/);assert.deepEqual(f.calls,[]);
 }
});
test('strict external URL validation runs before the Android bridge',()=>{
 let calls=0;const f=external({openExternal:()=>{calls++;return true;}});
 for(const url of ['http://account.litehengrui.top','javascript:alert(1)','https://evil.invalid','https://u:p@account.litehengrui.top','https://account.litehengrui.top:444/','https://account.litehengrui.top.evil.invalid/'])assert.throws(()=>f.open(url));
 assert.equal(calls,0);assert.deepEqual(f.calls,[]);
});
test('desktop external links keep the original strict IPC route',async()=>{
 const f=external();await f.open('https://account.litehengrui.top/plans');
 assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],'open_external');assert.equal(f.calls[0][1].url,'https://account.litehengrui.top/plans');
});
test('native titlebar is an empty macOS-only drag region, no duplicate page header',()=>{
 const app=read('ui/src/ClientApp.tsx');
 assert.match(app,/isMac&&<div className="window-titlebar native-titlebar"[^>]*\/>/);
 assert.doesNotMatch(app,/className="app-header"/);
 assert.doesNotMatch(app.match(/<div className="window-titlebar native-titlebar"[^>]*>/)?.[0]||'',/恒汐云|VERSION|v2\.0\.0/);
 assert.match(app,/className="account-settings"[\s\S]*?onClick=\{\(\)=>setPage\('settings'\)\}>设置/);
});
test('mobile viewport has an unbroken flex height chain and non-collapsing home',()=>{
 const base=read('ui/src/client.css'),native=read('ui/src/native.css'),merged=read('ui/src/merged.css');
 assert.match(base,/html,body,#root,\.native-root,\.native-root \.app-window\{height:100vh;height:100dvh;width:100%;display:flex;flex-direction:column;overflow:hidden;margin:0;background:#070b12/);
 for(const css of [native]) {
  for(const name of ['app-body','main-area','page','page-home'])assert.match(css,new RegExp('\\.native-root \\.'+name+'\\{flex:1;min-height:0;height:auto!important;'));
  assert.match(css,/\.page-home\{flex:1;min-height:0;height:auto!important;position:relative;overflow:hidden;display:block/);
  assert.match(css,/margin-top:auto;padding-bottom:max\(12px,env\(safe-area-inset-bottom\)\)/);
  assert.match(css,/page-heading\{flex-wrap:wrap;gap:10px/);
  assert.match(css,/node-actions>button\{flex:0 0 auto;min-width:118px/);
 }
 assert.match(base,/\.native-root \.sr-only\{position:absolute;width:1px;height:1px/);
 assert.match(merged,/\.native-root \.node-actions>button\{position:relative;isolation:isolate/);
});
test('Android day/night themes and activity use dark system bars with compatible icons',()=>{
 for(const folder of ['values','values-night']){
  const xml=read(`src-tauri/gen/android/app/src/main/res/${folder}/themes.xml`);
  for(const name of ['statusBarColor','navigationBarColor','windowBackground'])assert.ok(xml.includes(`name="android:${name}">#070b12</item>`));
  for(const name of ['windowLightStatusBar','windowLightNavigationBar'])assert.ok(xml.includes(`name="android:${name}">false</item>`));
 }
 const activity=read('src-tauri/gen/android/app/src/main/java/com/hengxiyun/client/MainActivity.kt');
 for(const name of ['statusBarColor','navigationBarColor'])assert.ok(activity.includes(`window.${name} = Color.parseColor("#070b12")`));
 assert.match(activity,/WindowInsetsControllerCompat\(window, window.decorView\)/);
 assert.match(activity,/@JavascriptInterface fun openExternal\(url: String\): Boolean/);
 assert.match(activity,/uri.rawUserInfo != null/);assert.match(activity,/Intent.ACTION_VIEW/);
 assert.match(activity,/runOnUiThread \{/);assert.doesNotMatch(activity,/FutureTask|CountDownLatch|TimeUnit/);assert.match(activity,/hengxi-external/);assert.match(activity,/resolveActivity/);
 assert.match(read('src-tauri/gen/android/app/build.gradle.kts'),/minSdk = 26/);
});
test('Windows waits for mixed port before egress while preserving disconnect/reload invariants',()=>{
 const rust=read('src-tauri/src/mihomo.rs');
 assert.match(rust,/wait_for_proxy_port_with\(Duration::from_secs\(4\)/);
 assert.match(rust,/TcpStream::connect\("127.0.0.1:17890"\)/);
 assert.ok(rust.indexOf('wait_for_proxy_port(&c).await?')<rust.indexOf('let verified = match proxy_ok().await'));
 for(const url of ['http://cp.cloudflare.com/generate_204','http://www.gstatic.com/generate_204','https://www.gstatic.com/generate_204'])assert.ok(rust.includes(url));
 assert.match(rust,/timeout\(Duration::from_secs\(8\)\)/);assert.match(rust,/for _ in 0\.\.3/);assert.match(rust,/Ok\(204\) => return Ok/);
 assert.match(rust,/enforce_windows_tun_policy\(&mut v, is_root\(\)\)/);
 assert.match(rust,/reqwest::Method::DELETE, "\/connections"/);assert.match(rust,/reload_owned_core_with\(&c, api\)/);
});

test('Android waits for actual launch acknowledgment and rejects asynchronous native failure',async()=>{
 for(const ok of [true,false]){
  const f=external({openExternal:u=>{queueMicrotask(()=>f.result(u,ok));return true;}});
  if(ok)await f.open('https://t.me/hengxiyun');else await assert.rejects(f.open('https://t.me/hengxiyun'),/无法打开浏览器/);
  assert.deepEqual(f.calls,[]);
 }
});
