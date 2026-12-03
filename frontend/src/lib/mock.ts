import type { Action, Boot, Dependency, DesktopState, FileRow, FileState, Key, Preview, Receipt, Residues, Root, Transport, VaultPreview, Workspace } from './contracts'

const sample: FileRow = {id:'demo-log', name:'sample.log', path:'/home/demo/Downloads/sample.log', bytes:16384, risk:'low', reason:'演示日志', readonly:false, group:'logs'}
const key: Key = [4242, 1700000000]
const emptyFile = (): FileState => ({generation:0, busy:false, roots:[], status:'等待扫描', errors:[], duplicates:{busy:false, job:0, complete:false}})

export function createMock(): Transport {
  const boot: Boot = {theme:'dark', model:'deepseek-chat', models:['deepseek-chat','deepseek-reasoner'], has_key:false, settings_error:'', platform:'Linux', home:'/home/demo', app_sources:['桌面应用','Snap应用','Flatpak应用','便携候选']}
  const state: DesktopState = {
    files:{workspaces:{cleanup:emptyFile(), large:emptyFile(), duplicates:emptyFile(), matrix:emptyFile()}},
    memory:{selected:null, total:8*1024**3, available:4*1024**3, percent:50, process_count:1},
    apps:{busy:false, generation:0, stage:'等待扫描'},
    dependencies:{busy:false, generation:0},
    directories:{generation:0, roots:[], vault:[]},
    control:{capabilities:{available:true,cpu:true,memory:true,io:true, devices:[{id:'8:0',label:'8:0'}]},managed:[]},
    ai:{busy:false}, demo:{running:false,path:''},
  }
  const rows: Partial<Record<Workspace, FileRow[]>> = {}
  const reports: Partial<Record<Workspace, Receipt[]>> = {}
  const previews: Partial<Record<Workspace, Preview>> = {}
  let serial = 0
  const apt: Dependency = {id:'apt:demo',name:'demo-tools',source:'APT',config_only:false,orphan:true,keep:false,
    uninstall_available:true,dependency_status:'known',dependencies:[],reverse_dependencies:[]}
  const packages = new Map<string, Dependency>([[apt.id,apt]])
  let residues: Residues | null = null
  let packagePlan: {token:string;id:string;purge:boolean} | null = null
  let vaultPlan: VaultPreview | null = null
  const makeVaultPlan = (paths:string[]) => {
    vaultPlan = {token:'vault-'+ ++serial,files:paths.map((path)=>({path,bytes:sample.bytes}))}
    return vaultPlan
  }
  function dispatch(action: Action, data: Record<string, unknown>): unknown {
    const workspace = (data.workspace ?? 'cleanup') as Workspace
    const file = state.files.workspaces[workspace]
    const results = rows[workspace] ?? []
    const pagination = <T,>(items: T[]) => {
      const offset = Number(data.offset ?? 0)
      return {rows:items.slice(offset, offset + Number(data.limit ?? 100)), total:items.length}
    }
    switch (action) {
      case 'bootstrap': return boot
      case 'state': return state
      case 'scan':
        file.roots = data.roots as string[]
        file.generation++
        file.status = '扫描完成'
        rows[workspace] = [sample]
        delete previews[workspace]
        return file
      case 'file_groups': return results.length ? [{id:'logs',name:'日志',count:1,bytes:sample.bytes,risk:'low',reason:sample.reason,keep_one:false}] : []
      case 'file_rows': return pagination(results.filter((row) => row.path.includes(String(data.query ?? ''))))
      case 'matrix': return {relative:'',parent:'',path:'Downloads',nodes:results.map((row) => ({...row,directory:false,relative:''}))}
      case 'duplicates': file.duplicates = {job:file.duplicates.job+1,complete:true,busy:false}; return file
      case 'cleanup_preview': {
        const selection = data.ids as string[] | {recommended?:boolean;groups?:string[]}
        const ids = Array.isArray(selection) ? selection : results.filter((row)=>selection.recommended||selection.groups?.includes(row.group)).map((row)=>row.id)
        if (!ids.length || !ids.every((id) => results.some((row) => row.id === id))) throw new Error('请选择已扫描文件')
        const preview = {token:'mock-' + ++serial,count:1,bytes:sample.bytes,medium:false,files:[sample],notes:[{name:'日志',risk:'low',reason:sample.reason}]}
        previews[workspace] = preview
        return preview
      }
      case 'cleanup_execute': {
        const preview = previews[workspace]
        if (!preview || preview.token !== data.token) throw new Error('清理预览已失效，请重新预览')
        delete previews[workspace]
        rows[workspace] = []
        file.generation++
        const report = {timestamp:Date.now()/1000,success:1,failed:0,skipped:0,bytes:sample.bytes,message:'已移入回收站 1 项',results:[{path:sample.path,state:'成功',message:'已移入回收站'}]}
        reports[workspace] = [report, ...(reports[workspace] ?? [])].slice(0,20)
        return report
      }
      case 'reports': return reports[workspace] ?? []
      case 'process_rows': return pagination([{id:'demo',key,depth:0,name:'cleandist-demo',rss:33554432}])
      case 'process_select':
        state.memory.selected = {key,name:'cleandist-demo',rss:33554432,trace:{active:false,events:[]},
          report:{metrics:{rss:33554432,uss:24000000,cpu_percent:1.8,read_bps:120400,write_bps:45000},
            curves:{rss:[[0,32000000],[1,33554432]],cpu_percent:[[0,1],[1,1.8]],read_bps:[[0,20000],[1,120400]],write_bps:[[0,10000],[1,45000]]},
            threads:[{id:4242,cpu_percent:1.8}],open_files:[{path:sample.path}],mappings:[]}}
        return state.memory.selected
      case 'process_stop': return {exited:true,message:'演示进程已结束'}
      case 'process_trace': {
        if (state.memory.selected) state.memory.selected.trace = {active:Boolean(data.enabled),events:[{path:sample.path,operation:'write'}]}
        return null
      }
      case 'block_trace': {
        const result = {active:Boolean(data.enabled),partial:false,stopping:false,count:1,status:data.enabled?'采集中':'采集完成',devices:{'8:0':1}}
        if (state.memory.selected) state.memory.selected.block_trace = result
        return result
      }
      case 'apps_scan': state.apps.generation++; state.apps.stage = '扫描完成'; return state.apps
      case 'app_rows': return pagination([{id:'demo',name:'演示应用',source:'桌面应用',publisher:'演示维护者',version:'1.0',path:'/usr/share/applications/demo.desktop'}])
      case 'deps_scan': state.dependencies.generation++; return state.dependencies
      case 'deps_rows': return pagination([...packages.values()].filter((item)=>
        item.name.includes(String(data.query??'')) && (!data.orphans||item.orphan) &&
        (data.config_only ? item.config_only : true)))
      case 'deps_details': {
        const item=packages.get(String(data.id))
        if (!item) throw new Error('软件包不存在')
        return item
      }
      case 'deps_preview': {
        const id=(data.ids as string[])[0]
        const item=packages.get(id)
        if (!item) throw new Error('软件包不存在')
        packagePlan={id,purge:Boolean(data.purge),token:'apt-'+ ++serial}
        return {...packagePlan,affected:[item],changes:[(data.purge?'Purg ':'Remv ')+item.name],permission:'浏览器模拟 APT'}
      }
      case 'deps_uninstall': {
        if (!packagePlan||packagePlan.token!==data.token||!data.confirmed) throw new Error('卸载预览无效')
        const item=packages.get(packagePlan.id)!
        if (packagePlan.purge) packages.delete(item.id)
        else {item.config_only=true;item.orphan=false}
        packagePlan=null
        residues={token:'residue-'+ ++serial,complete:true,notes:[],items:[{id:'residue-file',path:sample.path,bytes:sample.bytes,owner:item.name,evidence:'演示残留'}]}
        state.dependencies.result={residues}
        state.dependencies.generation++
        return {message:'浏览器已模拟卸载',residues}
      }
      case 'deps_residues': return residues
      case 'deps_residue_recycle': {
        if (!residues||residues.token!==data.token||!data.confirmed) throw new Error('残留清单无效')
        const selected=data.ids as string[]
        for (const item of residues.items.filter((item)=>selected.includes(item.id))) {
          state.directories.vault.unshift({id:'vault-item-'+ ++serial,original:item.path,bytes:item.bytes,status:'vaulted',source:'residue'})
        }
        residues={...residues,items:residues.items.filter((item)=>!selected.includes(item.id))}
        state.dependencies.result={residues}
        return {message:'已模拟回收残留',residues}
      }
      case 'portable_register': {
        const path=String(data.path)
        const id='portable:'+path
        const item: Dependency={id,path,name:String(data.name),source:'Portable',config_only:false,orphan:false,keep:packages.get(id)?.keep??false,
          is_dependency:Boolean(data.is_dependency), present:true,dependency_status:data.dependencies===null?'unknown':'known',
          dependencies:((data.dependencies??[]) as string[]).flatMap((id)=>packages.get(id)??[]),reverse_dependencies:[]}
        packages.set(id,item)
        state.dependencies.generation++
        return item
      }
      case 'portable_keep': {
        const item=packages.get(String(data.id))
        if (!item) throw new Error('便携应用未登记')
        item.keep=Boolean(data.keep)
        state.dependencies.generation++
        return item
      }
      case 'portable_preview': {
        const item=packages.get(String(data.id))
        if (!item?.path) throw new Error('便携应用未登记')
        return makeVaultPlan([item.path])
      }
      case 'directory_add': {
        const root: Root={id:'root-'+ ++serial,path:String(data.path),generation:1,bytes:sample.bytes,
          limit_bytes:Number(data.limit_bytes),over_bytes:0,status:'递归 inotify · 浏览器模拟'}
        state.directories.roots.push(root)
        return root
      }
      case 'directory_remove':
        state.directories.roots=state.directories.roots.filter((root)=>root.id!==data.id)
        return null
      case 'directory_rows': return pagination(state.directories.roots.some((root)=>root.id===data.id)?[sample]:[])
      case 'vault_preview': return makeVaultPlan(data.paths as string[])
      case 'vault_recycle': {
        if (!vaultPlan||vaultPlan.token!==data.token||!data.confirmed) throw new Error('回收预览无效')
        for (const item of vaultPlan.files) state.directories.vault.unshift({
          id:'vault-item-'+ ++serial,original:item.path,bytes:item.bytes,status:'vaulted',source:'mock',
        })
        vaultPlan=null
        return {message:'已模拟移入应用回收站'}
      }
      case 'vault_restore': case 'vault_purge': {
        if (!data.confirmed) throw new Error('请先确认')
        const ids=action==='vault_restore'?[data.id]:data.ids as string[]
        state.directories.vault.forEach((item)=>{if(ids.includes(item.id))item.status=action==='vault_restore'?'restored':'purged'})
        return null
      }
      case 'settings_save':
        Object.assign(boot,{theme:data.theme,model:data.model,has_key:boot.has_key || Boolean(data.key)})
        return boot
      case 'settings_clear_key': boot.has_key = false; return boot
      case 'ai': state.ai = {busy:false,request:++serial,target:'浏览器演示',text:'这是基于演示元数据的本地模拟结果。'}; return state.ai
      case 'ai_request': return {messages:[{role:'user',content:'演示摘要'}]}
      case 'ai_cancel': state.ai.busy = false; return state.ai
      case 'demo': state.demo = {running:Boolean(data.enabled),path:'/tmp/cleandist-demo'}; return state.demo
      case 'scan_cancel': case 'duplicates_cancel': case 'process_limit_apply': case 'process_limit_clear': return null
      default: throw new Error('浏览器 Mock 尚未提供该操作')
    }
  }
  return async (action, ...args) => structuredClone(dispatch(action, (args[0] ?? {}) as Record<string, unknown>)) as never
}
