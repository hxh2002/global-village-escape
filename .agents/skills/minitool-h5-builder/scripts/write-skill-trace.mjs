#!/usr/bin/env node
import { createHash, randomUUID } from 'node:crypto'
import { chmod, link, lstat, open, readFile, realpath, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

const filename = 'minitool-skill.json'
const sameKeys = (value, keys) => value !== null && typeof value === 'object'
  && !Array.isArray(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(',')

function ownedTrace(value, name) {
  return sameKeys(value, ['schemaVersion', 'skill']) && value.schemaVersion === 1
    && sameKeys(value.skill, ['name', 'version', 'skillMdSha256']) && value.skill.name === name
    && typeof value.skill.version === 'string' && value.skill.version.length > 0
    && typeof value.skill.skillMdSha256 === 'string'
    && /^[a-f0-9]{64}$/.test(value.skill.skillMdSha256)
}

async function writeTrace(directory) {
  const output = await realpath(directory)
  if (!(await stat(join(output, 'index.html'))).isFile()) throw new Error('输出目录必须包含 index.html')
  const source = await readFile(new URL('../SKILL.md', import.meta.url))
  const frontmatter = source.toString('utf8').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]
  const name = frontmatter?.match(/^name:[ \t]*([a-z0-9-]+)[ \t]*\r?$/m)?.[1]
  const version = frontmatter?.match(/^  version:[ \t]*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s#]+))[ \t]*\r?$/m)?.slice(1).find(Boolean)
  if (!name || !version) throw new Error('当前 SKILL.md 缺少 name 或 metadata.version')
  const trace = { schemaVersion: 1, skill: {
    name, version, skillMdSha256: createHash('sha256').update(source).digest('hex'),
  } }
  const target = join(output, filename)
  let previous = null
  const existing = await lstat(target).catch(error => { if (error.code !== 'ENOENT') throw error; return null })
  if (existing) {
    if (!existing.isFile()) throw new Error(`${filename} 不是普通文件，未覆盖`)
    previous = await readFile(target, 'utf8')
    let decoded
    try { decoded = JSON.parse(previous) } catch { throw new Error(`${filename} 已存在且不是追踪 JSON，未覆盖`) }
    if (!ownedTrace(decoded, name)) throw new Error(`${filename} 已存在且不属于当前 Skill 的追踪格式，未覆盖`)
  }
  const content = JSON.stringify(trace, null, 2) + '\n'
  if (previous === content) {
    await chmod(target, 0o444)
    return { status: 'unchanged', path: target, ...trace }
  }

  const temporary = join(output, `.${filename}.${randomUUID()}.tmp`)
  let created = false
  try {
    const handle = await open(temporary, 'wx', 0o600)
    created = true
    try { await handle.writeFile(content, 'utf8') } finally { await handle.close() }
    await chmod(temporary, 0o444)
    if (existing) {
      if (!(await lstat(target)).isFile() || await readFile(target, 'utf8') !== previous)
        throw new Error(`${filename} 在生成期间发生变化，未覆盖`)
      await rename(temporary, target)
    } else {
      // 独占创建目标；同名文件若在检查后出现，不覆盖它。
      await link(temporary, target)
    }
  } finally { if (created) await rm(temporary, { force: true }) }
  return { status: existing ? 'updated' : 'created', path: target, ...trace }
}

try {
  if (process.argv.length !== 3) throw new Error('用法：node write-skill-trace.mjs <最终输出目录>')
  console.log(JSON.stringify({ ok: true, data: await writeTrace(process.argv[2]) }, null, 2))
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message }))
  process.exitCode = 1
}
