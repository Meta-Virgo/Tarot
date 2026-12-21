// 由 static-analytics.cjs 分发。只读检查构建产物，不发送统计请求。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const [site, event] = process.argv.slice(2)
assert(site && event)
const dir = path.resolve(process.argv[4] || 'dist')
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8')
const scripts = (html.match(/<script\b[^>]*>/gi) || [])
  .filter(s => s.includes('data-website-id') || s.includes('pulse.monocanto.com/p.js'))
assert.equal(scripts.length, 1, '统计脚本数量异常')
const tag = Object.fromEntries([...scripts[0].matchAll(/([\w-]+)="([^"]*)"/g)].map(m => m.slice(1)))
assert.equal(tag.src, 'https://pulse.monocanto.com/p.js')
assert.match(tag['data-website-id'] || '', /^[\da-f-]{36}$/i)
assert.equal(tag['data-domains'], site + '.monocanto.com')
for (const key of ['data-exclude-search', 'data-exclude-hash']) assert.equal(tag[key], 'true')
const refs = [...html.matchAll(/(?:src|href)="\/?assets\/([^"/]+\.(?:js|css))"/g)].map(m => m[1])
assert(refs.some(f => f.endsWith('.js')), '找不到入口脚本')
const assets = path.join(dir, 'assets')
for (const name of refs) assert(fs.statSync(path.join(assets, name)).size > 0, name)
let found = false
for (const file of fs.readdirSync(assets).filter(f => f.endsWith('.js'))) {
  const js = fs.readFileSync(path.join(assets, file), 'utf8')
  if (site === 'tarot') assert(!/VITE_(?:SUPABASE|LIVEKIT)_/.test(js), '发现其他站点的构建参数')
  if (js.includes(event)) found = true
}
assert(found, '缺少业务统计事件')
console.log(site, '发布文件和统计配置正常')
