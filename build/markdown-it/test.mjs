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

function loadPreview (pageUrl = local, {innerWidth = 1200, innerHeight = 900} = {}) {
  var timers = new Map()
  var nextTimer = 1
  var images = []
  var messages = []
  var bodyChildren = []
  var shadow = null
  var boxEl = null

  function makeEventTarget () {
    var map = new Map()
    return {
      addEventListener (type, fn, opts) {
        if (!map.has(type)) map.set(type, [])
        map.get(type).push({fn, once: !!opts?.once})
      },
      dispatch (type, event = {}) {
        var list = (map.get(type) || []).slice()
        for (var entry of list) {
          if (entry.once) {
            var cur = map.get(type)
            var idx = cur.indexOf(entry)
            if (idx >= 0) cur.splice(idx, 1)
          }
          entry.fn(event)
        }
      },
      listenerCount: () => [...map.values()].reduce((n, l) => n + l.length, 0)
    }
  }

  var docTarget = makeEventTarget()
  var winTarget = makeEventTarget()

  function makeBox () {
    var classes = new Set()
    var target = makeEventTarget()
    var el = {
      id: '',
      dataset: {},
      style: {},
      scrollTop: 0,
      isConnected: false,
      get offsetWidth () {
        var img = shadow?.children[0]
        return img ? (parseInt(img.style.width, 10) || 200) + 30 : 240
      },
      get offsetHeight () {
        var img = shadow?.children[0]
        if (!img) return 50
        var w = parseInt(img.style.width, 10) || img.naturalWidth || 200
        var h = img.naturalWidth ? Math.round(w * img.naturalHeight / img.naturalWidth) : 150
        return 50 + h
      },
      setAttribute () {},
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c)
      },
      attachShadow () {
        var root = {
          children: [],
          _text: '',
          get textContent () { return this._text },
          set textContent (v) { this._text = String(v); this.children = [] },
          appendChild (node) { this.children.push(node); return node }
        }
        shadow = root
        return root
      },
      remove () {
        var i = bodyChildren.indexOf(el)
        if (i >= 0) bodyChildren.splice(i, 1)
        el.isConnected = false
      },
      ...target
    }
    boxEl = el
    return el
  }

  function FakeImage () {
    var img = {alt: '', style: {}, naturalWidth: 0, naturalHeight: 0, onload: null, onerror: null, _src: ''}
    Object.defineProperty(img, 'src', {
      get: () => img._src,
      set: (v) => { img._src = v; images.push(img) }
    })
    return img
  }

  var loc = new URL(pageUrl)
  var env = vm.createContext({
    URL,
    location: {href: loc.href, protocol: loc.protocol},
    innerWidth,
    innerHeight,
    Image: FakeImage,
    setTimeout (fn, ms) {
      var id = nextTimer++
      timers.set(id, {fn, ms})
      return id
    },
    clearTimeout (id) { timers.delete(id) },
    chrome: {
      runtime: {
        lastError: null,
        sendMessage (req, cb) { messages.push({req, cb}) }
      }
    },
    document: {
      createElement: () => makeBox(),
      body: {
        appendChild (el) {
          if (!bodyChildren.includes(el)) bodyChildren.push(el)
          el.isConnected = true
          return el
        }
      },
      addEventListener: docTarget.addEventListener,
    },
    window: {
      addEventListener: winTarget.addEventListener,
    }
  })
  vm.runInContext(readFileSync(new URL('../../content/preview.js', import.meta.url), 'utf8'), env)

  function makeLink (rawHref, {rect = {top: 100, bottom: 120, left: 40}, hovered = true} = {}) {
    var u = new URL(rawHref, pageUrl)
    var target = makeEventTarget()
    var link = {
      href: u.href,
      protocol: u.protocol,
      pathname: u.pathname,
      hash: u.hash,
      isConnected: true,
      hovered,
      closest: (sel) => sel === '#_html a[href]' ? link : null,
      contains: () => false,
      matches: (sel) => sel === ':hover' && link.hovered,
      getBoundingClientRect: () => rect,
      ...target
    }
    return link
  }

  function flushTimers () {
    for (var [id, t] of [...timers.entries()]) {
      timers.delete(id)
      t.fn()
    }
  }

  function hover (link, {isTrusted = true} = {}) {
    docTarget.dispatch('mouseover', {isTrusted, target: link, relatedTarget: null})
  }

  return {
    hover, flushTimers, makeLink, images, messages,
    get box () { return boxEl },
    get shadow () { return shadow },
    docListeners: () => docTarget.listenerCount(),
    pressEscape: () => docTarget.dispatch('keydown', {key: 'Escape'})
  }
}

test('image links preview local images with decoded header and aspect-preserving scale', () => {
  const html = render('Look at [pcb-front.png](pcb-front.png)', local)
  assert.ok(html.includes('<a href="pcb-front.png">pcb-front.png</a>'))

  const p = loadPreview()
  const link = p.makeLink('pcb%20front.png')
  p.hover(link)
  p.flushTimers()
  assert.equal(p.messages.length, 0)
  assert.equal(p.images.length, 1)
  assert.equal(p.images[0].src, 'file:///docs/pcb%20front.png')

  p.images[0].naturalWidth = 1600
  p.images[0].naturalHeight = 1200
  p.images[0].onload()

  assert.equal(p.box.isConnected, true)
  assert.equal(p.box.classList.contains('_image'), true)
  assert.equal(p.box.dataset.source, 'pcb front.png · 1600×1200')
  assert.equal(p.shadow.children[0], p.images[0])
  assert.equal(p.images[0].style.width, '650px')
  assert.equal(p.images[0].style.height, 'auto')

  // Small images keep natural size and SVGs omit raster pixel dimensions.
  const svg = p.makeLink('diagram.svg?v=1')
  p.hover(svg)
  p.flushTimers()
  p.images[1].naturalWidth = 300
  p.images[1].naturalHeight = 150
  p.images[1].onload()
  assert.equal(p.box.dataset.source, 'diagram.svg')
  assert.equal(p.images[1].style.width, '300px')
})

test('broken local image shows unavailable message and line-range previews keep working', () => {
  const p = loadPreview()
  const broken = p.makeLink('missing.JPG')
  p.hover(broken)
  p.flushTimers()
  p.images[0].onerror()
  assert.equal(p.box.isConnected, true)
  assert.equal(p.box.classList.contains('_image'), false)
  assert.equal(p.box.dataset.source, 'missing.JPG')
  assert.equal(p.shadow.textContent, 'Preview unavailable')

  // Explicit #L line range takes precedence even for .svg files.
  const svgLines = p.makeLink('diagram.svg#L1-L5')
  p.hover(svgLines)
  p.flushTimers()
  assert.equal(p.images.length, 1)
  assert.equal(p.messages.length, 1)
  assert.equal(p.messages[0].req.href, 'file:///docs/diagram.svg#L1-L5')
  p.messages[0].cb('<svg>')
  assert.equal(p.box.classList.contains('_image'), false)
  assert.equal(p.box.dataset.source, 'diagram.svg #L1-L5')
  assert.equal(p.shadow.textContent, '<svg>')
})

test('image previews reject remote, UNC, non-image, untrusted, and cancelled hovers', () => {
  assert.equal(loadPreview('https://example.org/notes.md').docListeners(), 0)
  assert.equal(loadPreview('file://server/share/notes.md').docListeners(), 0)

  const p = loadPreview()
  for (const href of ['https://example.org/a.png', 'file://server/share/a.png', 'notes.md', 'a.png/', 'doc.pdf']) {
    p.hover(p.makeLink(href))
  }
  p.hover(p.makeLink('pcb-front.png'), {isTrusted: false})
  p.flushTimers()
  assert.equal(p.images.length, 0)
  assert.equal(p.messages.length, 0)

  // Escaping while an image is still loading prevents late onload from showing the box.
  const slow = p.makeLink('pcb-front.png')
  p.hover(slow)
  p.flushTimers()
  assert.equal(p.images.length, 1)
  p.pressEscape()
  assert.equal(p.images[0].onload, null)
  assert.equal(p.box.isConnected, false)
})
