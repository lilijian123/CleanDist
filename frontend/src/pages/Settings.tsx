import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ErrorNotice, Panel, useDesktop, useOperation } from '../components/ui'
import { desktop } from '../lib/tauri'
import { usePreferences, type Theme } from '../lib/store'

export function SettingsPage() {
  const {boot,state:{demo}} = useDesktop()
  const client = useQueryClient()
  const {busy,run,error} = useOperation()
  const {theme,setTheme} = usePreferences()
  const [model,setModel] = useState(boot.model)
  const [key,setKey] = useState('')
  const [message,setMessage] = useState('')
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void run(async()=>{
      const settings=await desktop('settings_save',{theme,model,...(key?{key}:{})})
      client.setQueryData(['bootstrap'],{...boot,...settings})
      setKey('');setMessage('设置已保存')
    })
  }
  async function clear() {
    const settings=await desktop('settings_clear_key')
    client.setQueryData(['bootstrap'],{...boot,...settings})
    setKey('');setMessage('已移除保存的 Key')
  }
  return <><h1>设置与演示</h1><ErrorNotice error={error||boot.settings_error}/>
    <Panel title="外观与 DeepSeek">
      <form className="stack" onSubmit={save}>
        <label>主题 <select value={theme} onChange={(event)=>setTheme(event.target.value as Theme)}>
          <option value="dark">深色</option><option value="light">浅色</option></select></label>
        <label>模型 <select value={model} onChange={(event)=>setModel(event.target.value)}>
          {boot.models.map((name)=><option key={name}>{name}</option>)}</select></label>
        <label>API Key <input type="password" value={key} autoComplete="new-password" spellCheck={false} onChange={(event)=>setKey(event.target.value)}
          onCopy={(event)=>event.preventDefault()} onCut={(event)=>event.preventDefault()} onDragStart={(event)=>event.preventDefault()}
          placeholder={boot.has_key?'已配置 · 留空保留':'输入 DeepSeek API Key'}/></label>
        <p className="muted">Python 将密钥加密保存至本机 .env，使用独立 .env.key。界面只显示配置状态。</p>
        <div className="row"><button className="primary" disabled={busy}>保存设置</button>
          <button type="button" disabled={busy||!boot.has_key} onClick={()=>void run(clear)}>移除已保存的 Key</button></div>
      </form>
      <p role="status">{message}</p>
    </Panel>
    <Panel title="体验演示">
      <p className="muted">启动约 2 分钟的测试负载，持有约 32 MB 内存并追加约 16 MB 日志。停止操作仅结束本应用启动的测试进程。</p>
      {demo.path && <p>演示目录 {demo.path}</p>}
      <button disabled={busy} onClick={()=>void run(async()=>{await desktop('demo',{enabled:!demo.running})})}>{demo.running?'停止演示':'启动体验演示'}</button>
    </Panel>
  </>
}
