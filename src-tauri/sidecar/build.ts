import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'linux') throw new Error('Build the Python sidecar on the target Linux distribution.')
process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const triple = execFileSync('rustc', ['-vV'], {encoding:'utf8'}).match(/^host: (.+)$/m)?.[1]
if (!triple) throw new Error('rustc did not report a host target.')
mkdirSync('src-tauri/binaries', {recursive:true})
execFileSync(process.env.CLEANDIST_PYTHON || 'python3', [
  '-m', 'PyInstaller', '--noconfirm', '--onefile',
  '--paths', '.', '--name', 'cleandist-python-' + triple,
  '--distpath', 'src-tauri/binaries',
  '--workpath', 'src-tauri/target/pyinstaller', '--specpath', 'src-tauri/target/pyinstaller',
  '--add-data', resolve('src/platforms/linux/device_capture.sh') + ':src/platforms/linux',
  'src-tauri/sidecar/entry.py',
], {stdio:'inherit'})
