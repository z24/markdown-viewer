
var md = {compilers: {}}

md.compilers['markdown-it'] = (() => {
  var defaults = {
    breaks: false,
    html: true,
    linkify: true,
    typographer: false,
    xhtmlOut: false,
    langPrefix: 'language-',
    quotes: '“”‘’',
    // plugins
    abbr: false,
    attrs: false,
    cjk: false,
    deflist: false,
    footnote: false,
    ins: false,
    mark: false,
    sub: false,
    sup: false,
    tasklists: false,
  }

  var description = {
    breaks: 'Convert \\n in paragraphs into <br>',
    html: 'Enable HTML tags in source',
    linkify: 'Autoconvert URL-like text to links',
    typographer: 'Enable some language-neutral replacement + quotes beautification',
    xhtmlOut: 'Use / to close single tags (<br />)',
    // plugins
    abbr: 'Abbreviation <abbr>\n*[word]: Text',
    attrs: 'Custom attributes\n# header {#id}',
    cjk: 'Suppress linebreaks between east asian characters',
    deflist: 'Definition list <dl>\ntitle\n: definition',
    footnote: 'Footnotes\nword[^1]\n[^1]: text',
    ins: 'Inserted text <ins>\n++text++',
    mark: 'Marked text <mark>\n==text==',
    sub: 'Subscript <sub>\n~text~',
    sup: 'Superscript <sup>\n^text^',
    tasklists: 'Task lists\n- [x]\n- [ ]',
  }

  // Let the built-in link rule resolve references first. A lone [label] is ordinary prose.
  function unresolved (state, silent) {
    if (silent || state.linkLevel || state.src[state.pos] !== '[') return false
    var {parseLinkLabel} = state.md.helpers
    var label = parseLinkLabel(state, state.pos, true)
    if (label < 0 || state.src[label + 1] !== '[') return false
    var end = parseLinkLabel(state, label + 1)
    if (end < 0 || state.src[end + 1] === '(') return false

    var ref = state.src.slice(label + 2, end) || state.src.slice(state.pos + 1, label)
    var open = state.push('unresolved_open', 'span', 1)
    open.attrSet('class', '_broken')
    open.attrSet('title', `Undefined reference: ${ref}`)
    state.push('text', '', 0).content = state.src.slice(state.pos, end + 1)
    state.push('unresolved_close', 'span', -1)
    state.pos = end + 1
    return true
  }

  var ctor = ({storage: {state}}) => ({
    defaults,
    description,
    compile: (markdown, source = '') => {
      var parser = mdit.mdit(state['markdown-it'])
      parser.inline.ruler.after('link', 'unresolved', unresolved)
      if (source.startsWith('file:///')) {
        // A rejected destination also breaks subsequent definitions in the same block.
        var validate = parser.validateLink
        parser.validateLink = (url) => /^file:\/\/\/(?![\\/])/i.test(url) || validate(url)
      }
      return parser
        .use(mdit.anchor, {
          slugify: (s) => new mdit.slugger().slug(s)
        })
        .use(state['markdown-it'].abbr ? mdit.abbr : () => {})
        .use(state['markdown-it'].attrs ? mdit.attrs : () => {})
        .use(state['markdown-it'].cjk ? mdit.cjk : () => {})
        .use(state['markdown-it'].deflist ? mdit.deflist : () => {})
        .use(state['markdown-it'].footnote ? mdit.footnote : () => {})
        .use(state['markdown-it'].ins ? mdit.ins : () => {})
        .use(state['markdown-it'].mark ? mdit.mark : () => {})
        .use(state['markdown-it'].sub ? mdit.sub : () => {})
        .use(state['markdown-it'].sup ? mdit.sup : () => {})
        .use(state['markdown-it'].tasklists ? mdit.tasklists : () => {})
        .render(markdown)
    }
  })

  return Object.assign(ctor, {defaults, description})
})()
