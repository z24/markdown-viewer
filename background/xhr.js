
md.xhr = () => {

  var get = (url, done) => {
    ;(async () => {
      await new Promise(async (resolve, reject) => {
        try {
          var res = await fetch(url + '?preventCache=' + Date.now())
          done(null, await res.text())
        }
        catch (err) {
          done(err)
        }
      })
    })()
  }

  // Read only the requested excerpt, with a hard limit on work for large or binary files.
  async function preview (source, href) {
    var url = new URL(href)
    var match = /^#L([1-9]\d*)(?:-L([1-9]\d*))?$/.exec(url.hash)
    if (!/^file:\/\/\/[^/]/.test(source) || !/^file:\/\/\/[^/]/.test(url.href) || !match) return null

    var first = Number(match[1])
    var last = Number(match[2] || match[1])
    if (last < first) return null
    url.hash = ''
    var res = await fetch(url.href, {redirect: 'error', signal: AbortSignal.timeout(5000)})
    if (!res.ok) return null

    var reader = res.body.getReader()
    var decoder = new TextDecoder()
    var limit = Math.min(last, first + 39)
    var bytes = 0, line = 1, pending = ''
    var lines = []
    try {
      while (line <= limit) {
        var {value, done} = await reader.read()
        if (done) {
          pending += decoder.decode()
          if (pending && line >= first) lines.push(pending)
          break
        }
        bytes += value.length
        if (bytes > 2 * 1024 * 1024 || value.includes(0)) return null
        var chunk = (pending + decoder.decode(value, {stream: true})).split(/\r?\n/)
        pending = chunk.pop()
        for (var item of chunk) {
          if (line >= first) lines.push(item)
          if (++line > limit) break
        }
      }
    }
    finally {
      await reader.cancel()
    }
    if (!lines.length) return null
    var excerpt = lines.join('\n')
    return excerpt.slice(0, 12000) + (last > limit || excerpt.length > 12000 ? '\n…' : '')
  }

  return {get, preview}
}
