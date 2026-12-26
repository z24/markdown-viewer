// Run with node --test test.mjs against the unpacked extension.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const context = vm.createContext({URL, AbortSignal, TextDecoder})
for (const file of ['vendor/markdown-it.min', 'background/compilers/markdown-it', 'background/messages', 'background/xhr']) {
  const url = new URL(`../../${file}.js`, import.meta.url)
  vm.runInContext(readFileSync(url, 'utf8'), context)
}
const {md} = context
const compiler = md.compilers['markdown-it']
const storage = {state: {compiler: 'markdown-it', 'markdown-it': compiler.defaults, content: {}}}
const message = md.messages({storage, xhr: md.xhr(), compilers: {'markdown-it': compiler({storage})}})

function preview (url, href) {
  return new Promise(resolve => message({message: 'preview', href}, {url}, resolve))
}

test('previews require local documents, local destinations and valid ranges', async () => {
  let requests = 0
  context.fetch = () => { requests++ }
  const remote = 'https://example.org/test.txt#L1'
  for (const [url, href] of [[remote, target], [local, remote], [local, 'file://server/doc#L1'],
    [local, local], [local, local + '#L8-L2'], [local, local + '#L0']]) {
    assert.equal(await preview(url, href), null)
  }
  assert.equal(requests, 0)
})

test('preview returns only requested lines and bounds long ranges', async () => {
  context.fetch = () => new Response('one\r\ntwo\r\nthree')
  assert.equal(await preview(local, target), 'two\nthree')
  assert.equal(await preview(local, local + '#L2'), 'two')
  assert.equal(await preview(local, local + '#L4'), null)
  context.fetch = () => new Response('line\n'.repeat(100))
  assert.equal(await preview(local, local + '#L1-L100'), 'line\n'.repeat(40) + '…')
  context.fetch = () => new Response('binary\0file')
  assert.equal(await preview(local, target), null)
})

function render (markdown, url) {
  let html
  message({message: 'markdown', markdown}, {url}, (res) => { html = res.html })
  return html
}

const local = 'file:///docs/notes.md'
const target = 'file:///docs/evidence.txt#L2-L9'

test('local file and heading references share a definition block', () => {
  const html = render(`[inventory][pkg] and [jump][section]

## What we tested

[pkg]: ${target}
[section]: #what-we-tested`, local)
  assert.ok(html.includes(`<a href="${target}">inventory</a>`))
  assert.ok(html.includes('<a href="#what-we-tested">jump</a>'))
  assert.ok(html.includes('<h2 id="what-we-tested"'))
  assert.doesNotMatch(html, /\[pkg\]|\[section\]/)
})

test('flag undefined full and collapsed references without marking code or escaped brackets', () => {
  const html = render('[bad][no] [gone][] [ok][yes] [plain] `[code][x]` \\[literal][x]\n\n[yes]: #ok', local)
  assert.equal(html.match(/class="_broken"/g).length, 2)
  assert.match(html, /title="Undefined reference: no">\[bad\]\[no\]<\/span>/)
  assert.match(html, /title="Undefined reference: gone"/)
  assert.match(html, /<a href="#ok">ok<\/a>/)
  assert.match(render('[test][a"<b>]', local), /a&quot;&lt;b&gt;/)
})

test('only local senders can opt into local links', () => {
  const link = `[open](${target})`
  assert.ok(render(link, local).includes(`href="${target}"`))
  assert.doesNotMatch(render(link, 'https://example.org/notes.md'), /href="file:/)
  assert.doesNotMatch(render(link), /href="file:/)
})

test('other link validation is unchanged for local documents', () => {
  for (const url of ['file://server/path', 'javascript:void(0)', 'data:text/html,test', 'vbscript:test']) {
    assert.doesNotMatch(render(`[link](${url})`, local), /<a /)
  }
  for (const url of ['../index.md#title', 'https://example.org/']) {
    assert.ok(render(`[link](${url})`, local).includes(`href="${url}"`))
  }
})
