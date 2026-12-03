import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, NavLink, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { isTauri } from '@tauri-apps/api/core'
import { DesktopContext, ErrorNotice } from './components/ui'
import { desktop } from './lib/tauri'
import { usePreferences } from './lib/store'
import { usePythonStream } from './lib/usePythonStream'
import { MemoryPage } from './pages/Memory'
import { FilesPage } from './pages/Files'
import { AppsPage } from './pages/Apps'
import { SettingsPage } from './pages/Settings'
import './react.css'

const client = new QueryClient({defaultOptions:{queries:{retry:false, staleTime:1000, refetchOnWindowFocus:false}}})
const links = [['/memory','内存监测'],['/files','文件清理'],['/apps','应用清理'],['/settings','设置与演示']]

function App() {
  const boot = useQuery({queryKey:['bootstrap'],queryFn:()=>desktop('bootstrap'),staleTime:Infinity})
  const stream = usePythonStream()
  const {theme,setTheme} = usePreferences()
  useEffect(()=>{ if (boot.data) setTheme(boot.data.theme) },[boot.data,setTheme])
  return <div className="shell" data-theme={theme}>
    <aside><div className="brand"><span className="mark">C</span><div>CleanDist<small>Linux 工作台</small></div></div>
      <nav aria-label="主导航">{links.map(([path,title])=><NavLink key={path} to={path}>{title}</NavLink>)}</nav>
      <small className="muted">{isTauri() ? '本地 Python 服务' : '浏览器 Mock'}</small>
    </aside>
    <main><ErrorNotice error={boot.error || stream.error}/>{boot.data && stream.data
      ? <DesktopContext.Provider value={{boot:boot.data,state:stream.data}}><Routes>
          <Route path="/memory" element={<MemoryPage/>}/><Route path="/files" element={<FilesPage/>}/>
          <Route path="/apps" element={<AppsPage/>}/><Route path="/settings" element={<SettingsPage/>}/>
          <Route path="*" element={<Navigate replace to="/memory"/>}/>
        </Routes></DesktopContext.Provider>
      : !boot.error && !stream.error && <p role="status">正在连接桌面服务…</p>}
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}>
  <HashRouter><App/></HashRouter>
</QueryClientProvider></StrictMode>)
