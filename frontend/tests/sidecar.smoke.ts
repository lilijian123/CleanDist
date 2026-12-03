import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const [program, ...parameters] = process.argv.slice(2)
if (!program) throw new Error('Provide a Linux sidecar binary or a Python command with entry.py.')
const root = await mkdtemp(join(tmpdir(),'cleandist-sidecar-test-'))
const scan = join(root, 'scan')
await mkdir(scan)
await mkdir(join(scan,'__pycache__'))
const path = join(scan, '__pycache__', 'demo.pyc')
await writeFile(path, 'temporary log')
const child = spawn(program, [...parameters,'--settings-dir',join(root,'settings'),'--host-pid',String(process.pid)],{
  env:{...process.env, XDG_DATA_HOME:join(root,'data'), TMPDIR:root},stdio:['pipe','pipe','inherit'],
})
const exited = once(child,'exit')
const messages = createInterface({input:child.stdout})[Symbol.asyncIterator]()
let id = 0
let signalTarget: ChildProcess | undefined
async function call(action:string,payload:object={}) {
  child.stdin.write(JSON.stringify({id:++id,action,payload})+'\n')
  const message = await messages.next()
  assert.equal(message.done,false,'Sidecar closed before reply')
  const value = JSON.parse(message.value as string)
  assert.equal(value.id,id)
  return value.reply
}
async function data(action:string,payload:object={}) {
  const reply = await call(action,payload)
  assert.equal(reply.ok,true,reply.error)
  return reply.data
}

try {
  const boot = await data('bootstrap')
  assert.equal(boot.platform,'Linux')
  assert.equal(boot.has_key,false)

  async function scanWorkspace(workspace:string) {
    await data('scan',{workspace,roots:[scan],kind:'folder',minimum:1})
    for (let attempt=0;attempt<100;attempt++) {
      const {files} = await data('state')
      const work = files.workspaces[workspace]
      if (!work.busy && !work.duplicates.busy) {
        assert.equal(work.errors.length,0,JSON.stringify(work.errors))
        return
      }
      await sleep(50)
    }
    assert.fail(workspace+' scan did not complete')
  }

  await scanWorkspace('cleanup')
  const files = await data('file_rows',{workspace:'cleanup'})
  assert.equal(files.rows.length,1, JSON.stringify(await data('state')))
  const preview = await data('cleanup_preview',{workspace:'cleanup',tool:'cleanup',ids:[files.rows[0].id]})
  assert.equal(preview.files[0].path,path)
  await writeFile(path,'file changed after preview and should stay in place')
  const report = await data('cleanup_execute',{workspace:'cleanup',token:preview.token,confirm_medium:true})
  assert.equal(report.success,0)
  assert.equal(await readFile(path,'utf8'),'file changed after preview and should stay in place')
  assert.equal((await data('reports',{workspace:'cleanup'})).length,1)
  assert.equal((await call('cleanup_execute',{workspace:'cleanup',token:preview.token})).ok,false)

  await scanWorkspace('matrix')
  assert.ok((await data('matrix',{workspace:'matrix',scope:'',relative:''})).nodes.length)
  await scanWorkspace('duplicates')
  await data('duplicates',{workspace:'duplicates',scope:'',minimum:1})
  const host = await call('process_stop',{key:[process.pid,1],confirmed:true})
  assert.equal(host.ok,false)
  assert.match(host.error,/CleanDist 宿主/)
  const protectedLimit = await call('process_limit_apply',{key:[process.pid,1],confirmed:true,cpu_cores:1})
  assert.equal(protectedLimit.ok,false)
  assert.match(protectedLimit.error,/CleanDist 宿主/)

  signalTarget = spawn('/usr/bin/python3', ['-c', 'import signal,sys; signal.signal(signal.SIGTERM, lambda *_: sys.exit(26)); print("ready", flush=True); signal.pause()'])
  const targetExited = once(signalTarget,'exit')
  await once(signalTarget.stdout!, 'data')
  const pid = signalTarget.pid!
  let targetKey: [number,number] | undefined
  for (let attempt=0;attempt<40 && !targetKey;attempt++) {
    const candidates = await data('process_rows',{query:String(pid)})
    targetKey = candidates.rows.find((item:{key:[number,number]})=>item.key[0]===pid)?.key
    if (!targetKey) await sleep(100)
  }
  assert.ok(targetKey, 'test process appeared in the sampler')
  assert.equal((await call('process_select',{key:[pid,targetKey[1]+60]})).ok,false)
  await data('process_select',{key:targetKey})
  assert.equal((await call('process_stop',{key:targetKey,confirmed:false})).ok,false)
  await data('process_stop',{key:targetKey,confirmed:true,force:true,descendants:true})
  assert.deepEqual(await targetExited,[26,null], 'bridge only sends SIGTERM despite supplied legacy flags')

  const demo = await data('demo',{enabled:true})
  assert.equal(demo.running,true)
  await sleep(2500)
  assert.match(await readFile(join(demo.path,'运行日志.log'),'utf8'),/demo data/)
  await data('demo',{enabled:false})
  assert.equal((await data('state')).demo.running,false)
  await data('_stop_sidecar')
  child.stdin.end()
  assert.deepEqual(await exited,[0,null])
  console.log('Linux sidecar passed: bootstrap, scan, stale file rejection, one-use preview, PID/SIGTERM boundary, demo lifecycle, shutdown.')
} finally {
  if (signalTarget?.exitCode===null && signalTarget.signalCode===null) signalTarget.kill()
  child.stdin.end()
  if (child.exitCode===null && child.signalCode===null) child.kill()
  await exited.catch(()=>undefined)
  await rm(root,{recursive:true,force:true})
}
