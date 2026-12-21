import {useEffect,useRef,useId,useState} from 'react';
export function OpeningCurtain({onDone}:{onDone:()=>void}) {
 const done=useRef(onDone);done.current=onDone;
 useEffect(()=>{const t=setTimeout(()=>done.current(),matchMedia('(prefers-reduced-motion: reduce)').matches?40:1080);return()=>clearTimeout(t)},[]);
 return <div className="opening-curtain" aria-hidden="true"><div className="opening-ring"/><div className="opening-logo"><img src="/hengxi-logo.jpg" alt=""/><i/></div></div>;
}
type Point={day:string;gb:number|null};
export function UsageCurve({points}:{points:Point[]}) {
 const id=useId().replace(/:/g,''),[active,setActive]=useState<number|null>(null);
 const max=Math.max(1,...points.map(d=>d.gb||0));
 const pts=points.map((d,i)=>({x:36+i*468/Math.max(1,points.length-1),y:d.gb==null?null:142-d.gb/max*117}));
 const groups:typeof pts[]=[];let g:typeof pts=[];
 pts.forEach(p=>{if(p.y==null){if(g.length)groups.push(g);g=[]}else g.push(p)});if(g.length)groups.push(g);
 const paths=groups.map(ps=>ps.reduce((d,p,i)=>i===0?`M ${p.x} ${p.y}`:`${d} C ${(ps[i-1].x+p.x)/2} ${ps[i-1].y}, ${(ps[i-1].x+p.x)/2} ${p.y}, ${p.x} ${p.y}`,''));
 return <div className="usage-curve" onMouseLeave={()=>setActive(null)}><div className="chart-heading"><span>近 7 日用量</span><small>GB · 账户实测记录</small></div>{points.some(p=>p.gb!=null)?<svg viewBox="0 0 540 180" role="group" aria-label="近七日流量曲线"><defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#68dcb6" stopOpacity=".28"/><stop offset="100%" stopColor="#68dcb6" stopOpacity="0"/></linearGradient></defs>{[0,.5,1].map(n=><g key={n} className="chart-grid"><line x1="36" x2="504" y1={142-n*117} y2={142-n*117}/><text x="24" y={146-n*117} textAnchor="end">{(max*n).toFixed(1)}</text></g>)}{paths.map((path,i)=><g key={i}><path d={`${path} L ${groups[i].at(-1)!.x} 142 L ${groups[i][0].x} 142 Z`} fill={`url(#${id})`}/><path className="usage-line" d={path}/></g>)}{pts.map((p,i)=><g key={i}><text className="chart-day" x={p.x} y="171" textAnchor="middle">{points[i].day}</text>{p.y!=null&&<circle className="usage-dot" cx={p.x} cy={p.y} r={active===i?4.5:3}/>}<rect className="chart-hit" x={p.x-30} y="10" width="60" height="140" tabIndex={0} role="button" aria-label={`${points[i].day} ${points[i].gb??'无记录'} GB`} onMouseEnter={()=>setActive(i)} onFocus={()=>setActive(i)} onBlur={()=>setActive(null)} onClick={()=>setActive(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setActive(i)}}}/></g>)}</svg>:<p className="footnote">暂无每日用量记录，不补造缺失数据。</p>}{active!=null&&points[active]&&<output className="chart-tooltip" role="status">{points[active].day} · {points[active].gb??'无记录'} GB</output>}</div>;
}
export function TrafficSummary({used,total,history}:{used:number|null;total:number|null;history:Point[]}) {
 const pct=used!=null&&total!=null&&total>0?Math.min(1,Math.max(0,used/total)):null;
 return <section className="traffic-overview panel"><div className="traffic-summary"><div className="traffic-ring"><svg viewBox="0 0 100 100" aria-label="流量使用比例"><circle cx="50" cy="50" r="43" className="ring-track"/>{pct!=null&&<circle cx="50" cy="50" r="43" className="ring-value" strokeDasharray={`${pct*270.18} 270.18`}/>}</svg><strong>{pct==null?'—':Math.round(pct*100)}<small>%</small></strong></div><div><h3>本期流量</h3><p>{used?.toFixed(1)??'—'} / {total?.toFixed(1)??'—'} GB</p></div></div><UsageCurve points={history}/></section>;
}
