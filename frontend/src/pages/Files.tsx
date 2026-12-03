import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AiPanel } from '../components/AiPanel'
import { Confirm, ErrorNotice, Pagination, Panel, useDesktop, useOperation, VirtualRows } from '../components/ui'
import type { Calls, FileAi, Preview, Workspace } from '../lib/contracts'
import { formatBytes } from '../lib/format'
import { desktop, pickFolder } from '../lib/tauri'
import { DirectoryPanel } from './Directories'

const tools = {cleanup:'分类清理',large:'大文件清理',duplicates:'重复文件清理',matrix:'空间矩阵分析',quota:'目录配额',vault:'应用回收站'}
type Tool = keyof typeof tools

function FileWorkspace({workspace}: {workspace:Workspace}) {
  const {state} = useDesktop()
  const current = state.files.workspaces[workspace]
  const {run,busy,error} = useOperation()
  const [draft,setDraft] = useState(current.roots)
  const [scope,setScope] = useState('')
  const [group,setGroup] = useState('')
  const [search,setSearch] = useState('')
  const [minimum,setMinimum] = useState((workspace==='large'?50:1)*1024**2)
  const [page,setPage] = useState(0)
  const [chosen,setChosen] = useState<string[]>([])
  const [preview,setPreview] = useState<Preview|null>(null)
  const [reportOpen,setReportOpen] = useState(false)
  const [message,setMessage] = useState('')
  const [relative,setRelative] = useState('')
  const [ai,setAi] = useState<FileAi|null>(null)
  const params = {workspace,tool:workspace,scope}
  const revision = [current.generation,current.duplicates.job,current.duplicates.complete]
  const enabled = current.generation>0 && !current.busy && !current.duplicates.busy
  const groups = useQuery({queryKey:['file-groups',params,revision,search],
    enabled:enabled&&workspace!=='matrix',queryFn:()=>desktop('file_groups',{...params,query:search})})
  const rows = useQuery({queryKey:['file-rows',params,revision,group,search,page,minimum],
    enabled:enabled&&workspace!=='matrix',queryFn:()=>desktop('file_rows',{...params,group,query:search,limit:100,offset:page*100,minimum:workspace==='large'||workspace==='duplicates'?minimum:0})})
  const matrix = useQuery({queryKey:['matrix',params,current.generation,relative],
    enabled:enabled&&workspace==='matrix',queryFn:()=>desktop('matrix',{workspace,scope,relative})})
  const reports = useQuery({queryKey:['reports',workspace,current.generation,current.duplicates.job],
    enabled:reportOpen,queryFn:()=>desktop('reports',{workspace})})

  function resetResults() {setChosen([]);setPage(0);setAi(null)}
  function openPreview(ids:Calls['cleanup_preview'][0]['ids']) {
    return run(async()=>setPreview(await desktop('cleanup_preview',{workspace,tool:workspace,ids})))
  }
  function toggle(id:string) {setChosen((values)=>values.includes(id)?values.filter((value)=>value!==id):[...values,id])}
  return <>
    <Panel title={tools[workspace]}>
      <div className="row">
        <button disabled={busy||current.busy} onClick={()=>void run(async()=>{
          const path=await pickFolder()
          if(typeof path==='string') setDraft((values)=>[...new Set([...values,path])])
        })}>添加文件夹</button>
        <button className="primary" disabled={!draft.length||busy||current.busy} onClick={()=>void run(async()=>{
          await desktop('scan',{workspace,roots:draft,kind:'folder',minimum:minimum})
          resetResults();setGroup('');setScope('');setRelative('');setMessage('')
        })}>开始扫描</button>
        {current.busy && <button disabled={busy} onClick={()=>void run(async()=>{await desktop('scan_cancel',{workspace})})}>取消扫描</button>}
        {workspace==='duplicates' && <button disabled={!draft.length||busy||current.busy} onClick={()=>void run(async()=>{
          if (current.duplicates.busy) await desktop('duplicates_cancel',{workspace})
          else await desktop('duplicates',{workspace,scope,minimum:minimum})
          resetResults();setGroup('')
        })}>{current.duplicates.busy?'取消查重':'开始查重'}</button>}
        <button aria-pressed={reportOpen} onClick={()=>setReportOpen(!reportOpen)}>查看回收报告</button>
      </div>
      <ul className="stack">{draft.map((path)=><li className="row" key={path}><span>{path}</span><button disabled={busy||current.busy} aria-label={'移除 '+path} onClick={()=>setDraft(draft.filter((other)=>other!==path))}>移除</button></li>)}</ul>
      <p className="muted">Linux 扫描所选文件夹，跳过链接、重解析点和特殊文件。</p>
      <p role="status">{message||current.duplicates.message||current.status}</p>
      {current.errors.map((text,index)=><p className="warning" key={index}>{text}</p>)}
      <ErrorNotice error={!preview && (error||rows.error||groups.error||matrix.error)}/>
      <div className="row">
        <select aria-label="扫描范围" value={scope} onChange={(event)=>{setScope(event.target.value);setGroup('');setRelative('');resetResults()}}><option value="">全部扫描位置</option>{current.roots.map((path)=><option key={path}>{path}</option>)}</select>
        {workspace!=='matrix' && <>
          <input aria-label="搜索文件" placeholder="搜索文件" value={search} onChange={(event)=>{setSearch(event.target.value);setGroup('');resetResults()}}/>
          <select aria-label="结果分组" value={group} onChange={(event)=>{setGroup(event.target.value);resetResults()}}>
            <option value="">全部分组</option>{groups.data?.map((item)=><option key={item.id} value={item.id}>{item.name} · {item.count} 项{item.keep_one?' · 至少保留一份':''}</option>)}
          </select>
        </>}
        {(workspace==='large'||workspace==='duplicates') && <select aria-label="最小 MiB" value={minimum} onChange={(event)=>{setMinimum(Number(event.target.value));resetResults()}}>
          {(workspace==='duplicates'?[512000,1048576,52428800,209715200]:[1,10,50,100,500].map((size)=>size*1024**2))
            .map((size)=><option value={size} key={size}>≥ {formatBytes(size)}</option>)}
        </select>}
      </div>
      {workspace==='matrix' ? matrix.data && <div className="stack">
        <div className="row">{matrix.data.relative && <button onClick={()=>setRelative(matrix.data!.parent)}>返回上一级</button>}<strong>{matrix.data.path}</strong></div>
        <div className="row" aria-label="空间矩阵">{matrix.data.nodes.map((node,index)=>
          <button key={node.id||index} title={node.name+' · '+formatBytes(node.bytes)} className="truncate" disabled={!node.directory}
            style={{flexGrow:Math.max(1,Math.min(50,node.bytes / Math.max(1,matrix.data!.nodes[0]?.bytes)*50)),minHeight:52}}
            onClick={()=>setRelative(node.relative)}>{node.name} · {formatBytes(node.bytes)}</button>)}</div>
      </div> : <>
        <VirtualRows rows={rows.data?.rows??[]} label="扫描结果" render={(row)=><div className="row justify-between">
          <label className="row min-w-0"><input type="checkbox" aria-label={'选择 '+row.name} disabled={row.readonly||busy||current.busy} checked={chosen.includes(row.id)} onChange={()=>toggle(row.id)}/>
            <span className="truncate max-w-[28vw]" title={row.path}>{row.name}</span><span className="muted">{formatBytes(row.bytes)} · {row.risk==='high'?'高风险只读':row.risk==='medium'?'中风险':'低风险'}</span></label>
          <button title={row.reason} onClick={()=>setAi({...params,id:row.id})}>AI 解读</button></div>}/>
        <Pagination result={rows.data} page={page} change={setPage}/>
        <div className="row">
          <button className="primary" disabled={!chosen.length||busy||!enabled} onClick={()=>void openPreview(chosen)}>预览回收</button>
          <span className="datum">已选择 {chosen.length} 项</span>
          {group && <>
            <button disabled={busy||!enabled} onClick={()=>void openPreview({groups:[group],scope,query:search,minimum:workspace==='cleanup'?0:minimum})}>预览分组回收</button>
            <button onClick={()=>setAi({...params,group})}>解读分组</button>
          </>}
          {workspace==='cleanup' && <button disabled={busy||!enabled} onClick={()=>void openPreview({recommended:true,scope,query:search})}>预览推荐项</button>}
        </div>
      </>}
    </Panel>
    {ai && <><button disabled={busy} onClick={()=>void run(async()=>{if(state.ai.busy) await desktop("ai_cancel");setAi(null)})}>关闭解读</button><AiPanel key={"id" in ai?ai.id:ai.group} file={ai}/></>}
    {reportOpen && <Panel title="最近 20 次回收报告">
      <ErrorNotice error={reports.error}/>
      {!reports.data?.length && <p className="muted">暂无报告</p>}
      {reports.data?.slice(0,20).map((report)=><details key={report.timestamp} open={reports.data?.length===1}>
        <summary>{new Date(report.timestamp*1000).toLocaleString()} · {report.message}</summary>
        <p>已回收 {formatBytes(report.bytes)} · 成功 {report.success} · 跳过 {report.skipped} · 失败 {report.failed}</p>
        {report.results.map((item)=><p key={item.path}>{item.path} · {item.state} · {item.message}</p>)}
      </details>)}
    </Panel>}
    {preview && <Confirm title="清理预览" confirm="确认回收" busy={busy} required={preview.medium} close={()=>setPreview(null)} onConfirm={()=>void run(async()=>{
      const report=await desktop('cleanup_execute',{workspace,token:preview.token,confirm_medium:preview.medium})
      setMessage(report.message);setPreview(null);resetResults()
    })}>
      <p>已核验所选文件身份，执行前将严格复核。路径或身份变化会跳过或报告失败。</p>
      <p>同分区回收通常不会立即释放空间。</p>
      <p>{preview.count} 项 · {formatBytes(preview.bytes)}{preview.medium?' · 包含中风险文件，请单独确认':''}</p>
      <ul className="confirm-list">{preview.files.map((item)=><li key={item.path}>{item.path}</li>)}</ul>
      {preview.files.length<preview.count && <p>此处显示前 {preview.files.length} 项。</p>}
      {preview.notes.map((item)=><p key={item.name+item.reason}>{item.name} · {item.reason}</p>)}
      <ErrorNotice error={error}/>
    </Confirm>}
  </>
}

export function FilesPage() {
  const [tool,setTool] = useState<Tool>('cleanup')
  return <><h1>文件清理</h1><nav className="row" aria-label="文件工具">
    {(Object.entries(tools) as [Tool,string][]).map(([id,name])=><button key={id} aria-pressed={tool===id} onClick={()=>setTool(id)}>{name}</button>)}
  </nav>{tool==='quota'||tool==='vault' ? <DirectoryPanel key={tool} mode={tool}/> : <FileWorkspace key={tool} workspace={tool}/>}</>
}
