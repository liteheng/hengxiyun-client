const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('ui/src/native.mjs','utf8');
function fixture(state='started',readyFailure=false) {
  const events=new EventTarget(), calls=[], stops=[];
  const window={
    addEventListener:events.addEventListener.bind(events),
    removeEventListener:events.removeEventListener.bind(events),
    __TAURI__:{core:{invoke:async(command,args)=>{
      calls.push({command,args});
      if(command==='core_connect')return {nativeVpn:true,configPath:'/data/user/0/com.hengxiyun.client/files/mihomo/config.yaml'};
      if(command==='android_core_ready'&&readyFailure)throw Error('controller unavailable');
      return {connected:command!=='core_disconnect',verified:true};
    }}}
  };
  window.HengXiAndroid={
    stopVpn:()=>stops.push('stop'),
    isVpnRunning:()=>true,
    prepareAndStartVpn:path=>{
      assert.match(path,/\/files\/mihomo\/config.yaml$/);
      queueMicrotask(()=>{const e=new Event('hengxi-vpn');e.detail={state,error:state==='denied'?'denied':''};events.dispatchEvent(e);});
      return '{"status":"pending"}';
    }
  };
  const context={window,setTimeout,clearTimeout,Error,JSON,forceOff(){},fail(){}};
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('async function invoke('),source.indexOf('export function safeExternal')),context);
  return {context,window,calls,stops,invoke:(...args)=>context.invoke(...args)};
}
test('desktop connect/disconnect remains direct invoke with unchanged arguments',async()=>{
  const f=fixture();delete f.window.HengXiAndroid;
  const args={systemProxy:true,selectedNode:'desktop'};
  assert.equal((await f.invoke('core_connect',args)).nativeVpn,true);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].args,args);
  await f.invoke('core_disconnect');assert.equal(f.stops.length,0);
});
test('Android waits for native start then verifies controller and selects node',async()=>{
  const f=fixture();const args={selectedGroup:'恒汐云',selectedNode:'node'};
  const r=await f.invoke('core_connect',args);assert.equal(r.verified,true);
  assert.deepEqual(f.calls.map(x=>x.command),['core_connect','android_core_ready']);
  assert.equal(f.calls[1].args.name,'node');assert.equal(f.calls[1].args.group,'恒汐云');
});
test('Android disconnect stops the foreground service',async()=>{
  const f=fixture();await f.invoke('core_disconnect');assert.deepEqual(f.stops,['stop']);
});
test('permission denial cannot be reported as connected',async()=>{
  const f=fixture('denied');await assert.rejects(f.invoke('core_connect'),/denied/);
  assert.equal(f.calls.length,1);assert.deepEqual(f.stops,['stop']);
});
test('native service failure tears down VPN',async()=>{
  const f=fixture('error');await assert.rejects(f.invoke('core_connect'));
  assert.deepEqual(f.stops,['stop']);
});
test('controller failure stops native VPN instead of marking connected',async()=>{
  const f=fixture('started',true);await assert.rejects(f.invoke('core_connect'),/controller unavailable/);
  assert.deepEqual(f.stops,['stop']);
});

test('revocation during controller readiness never marks VPN as connected',async()=>{
  const f=fixture();f.window.HengXiAndroid.isVpnRunning=()=>false;
  await assert.rejects(f.invoke('core_connect'),/VPN/);assert.deepEqual(f.stops,['stop']);
});
