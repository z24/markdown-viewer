
// Select a line range in the browser's plain-text view without rendering it as Markdown.
;(() => {
  var match = /^#L([1-9]\d*)(?:-L([1-9]\d*))?$/.exec(location.hash)
  var pre = document.querySelector('pre')
  if (!match || !pre || location.protocol !== 'file:' || document.contentType !== 'text/plain') return

  var first = Number(match[1])
  var last = Number(match[2] || match[1])
  if (last < first) return

  // Browsers can split long files across adjacent text nodes.
  pre.normalize()
  var text = pre.firstChild
  if (!text || text.nodeType !== Node.TEXT_NODE) return

  var start = 0
  for (var line = 1; line < first; line++) {
    start = text.data.indexOf('\n', start) + 1
    if (!start) return
  }
  var end = start
  for (; line <= last; line++) {
    end = text.data.indexOf('\n', end) + 1
    if (!end) break
  }

  var range = document.createRange()
  range.setStart(text, start)
  range.setEnd(text, end ? end - 1 : text.length)
  var selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
  window.scrollBy(0, range.getBoundingClientRect().top - window.innerHeight / 4)
})()
