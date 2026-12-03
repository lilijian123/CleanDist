import { useState } from 'react'
import { ErrorNotice, Panel, useOperation } from '../components/ui'
import type { Selected } from '../lib/contracts'
import { desktop, exportTrace, pickTraceFile } from '../lib/tauri'

type Mode = 'process'|'file'|'device'

export function BlockTrace({process}: {process:Selected}) {
  const capture = process.block_trace
  const [mode,setMode] = useState<Mode>('process')
  const [path,setPath] = useState('')
  const [device,setDevice] = useState('')
  const [message,setMessage] = useState('')
  const {busy,run,error} = useOperation()
  const choices = Object.keys(capture?.devices ?? {})
  const current = choices.includes(device) ? device : choices[0] ?? ''
  return <Panel title="块 I/O 追踪与 MQSim">
    <p className="muted">进程树模式通过 perf 采集 block:block_rq_issue。最长 30 秒，按设备导出无表头五列，时间单位为纳秒。</p>
    <p className="muted">采集需要系统工具与既有授权。遇到 sudo 授权错误时，在完成授权的同一终端启动 CleanDist。</p>
    <div className="row">
      <select aria-label="块 I/O 采集范围" value={mode} disabled={busy||capture?.active} onChange={(event)=>setMode(event.target.value as Mode)}>
        <option value="process">进程树（perf）</option><option value="file">ext4 文件（blktrace）</option><option value="device">整设备（blktrace）</option>
      </select>
      {mode!=='process' && <>
        <button disabled={busy||capture?.active} onClick={()=>void run(async()=>{const value=await pickTraceFile();if(typeof value==='string')setPath(value)})}>选择目标文件</button>
        <span className="truncate" title={path}>{path}</span>
      </>}
    </div>
    {mode==='device' && <p className="muted">根据所选文件定位设备。整设备模式可包含同设备上其他进程的读写。</p>}
    {mode==='file' && <p className="muted">按 ext4 文件物理扇区筛选设备请求。</p>}
    <div className="row">
      <button disabled={busy||capture?.stopping||(!capture?.active&&mode!=='process'&&!path)} onClick={()=>void run(async()=>{
        setMessage('')
        const enabled=!capture?.active
        await desktop('block_trace',{key:process.key,enabled,...(enabled&&mode!=='process'?{path,whole_device:mode==='device'}:{})})
      })}>{capture?.active?'停止采集':'开始采集'}</button>
      <select aria-label="导出设备" value={current} onChange={(event)=>setDevice(event.target.value)} disabled={!choices.length}>
        {!choices.length && <option value="">等待采集结果</option>}
        {choices.map((id)=><option key={id} value={id}>{id} · {capture?.devices[id]} 条</option>)}
      </select>
      <button disabled={busy||capture?.active||capture?.partial||capture?.stopping||!current} onClick={()=>void run(async()=>{
        const result=await exportTrace(process.key,current)
        if (result) setMessage('已导出 '+result.count+' 条 · '+result.path)
      })}>导出 MQSim .trace</button>
    </div>
    <ErrorNotice error={error}/>
    <p role="status">{message||capture?.status}</p>
  </Panel>
}
