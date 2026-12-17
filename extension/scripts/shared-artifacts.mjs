import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(process.env.EXTENSION_SHARED_ROOT?.trim() || '/mnt/hgfs/Share')
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  throw new Error(`共享目录不存在，请检查 EXTENSION_SHARED_ROOT 和挂载状态：${root}`)
}

const cli = fileURLToPath(new URL('../../scripts/otter-extension-cli.mjs', import.meta.url))
const out = path.join(root, 'otter-extension')
const args = process.argv.includes('--zip') ? ['pack', '--dist', out, '-o', root] : ['build', '-o', out]
execFileSync(process.execPath, [cli, ...args], { stdio: 'inherit' })
