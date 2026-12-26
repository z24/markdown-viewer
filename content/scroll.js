
var scroll = (() => {
  function onload (done) {
    Promise.all([
      new Promise((resolve) => {
        var timeout = setInterval(() => {
          if (document.styleSheets.length) {
            clearInterval(timeout)
            resolve()
          }
        }, 0)
      }),
      new Promise((resolve) => {
        var images = Array.from(document.querySelectorAll('img'))
        if (!images.length) {
          resolve()
        }
        else {
          Promise.race([
            new Promise((resolve) => {
              var loaded = 0
              images.forEach((img) => {
                img.addEventListener('load', () => {
                  if (++loaded === images.length) {
                    resolve()
                  }
                }, {once: true})
              })
            }),
            new Promise((resolve) => setTimeout(resolve, 500))
          ]).then(resolve)
        }
      }),
      new Promise((resolve) => {
        var code = Array.from(document.querySelectorAll('code[class^=language-]'))
        if (!state.content.syntax || !code.length) {
          resolve()
        }
        else {
          setTimeout(() => resolve(), 40)
        }
      }),
      new Promise((resolve) => {
        var diagrams = Array.from(document.querySelectorAll('code.mermaid'))
        if (!state.content.mermaid || !diagrams.length) {
          resolve()
        }
        else {
          var timeout = setInterval(() => {
            var svg = Array.from(document.querySelectorAll('code.mermaid svg'))
            if (diagrams.length === svg.length) {
              clearInterval(timeout)
              resolve()
            }
          }, 50)
        }
      }),
      new Promise((resolve) => {
        if (!state.content.mathjax) {
          resolve()
        }
        else {
          var timeout = setInterval(() => {
            if (mj.loaded) {
              clearInterval(timeout)
              resolve()
            }
          }, 50)
        }
      })
    ]).then(done)
  }
  function listen (container, done) {
    var listener = /html|body/i.test(container.nodeName) ? window : container
    var timeout = null
    listener.addEventListener('scroll', () => {
      clearTimeout(timeout)
      timeout = setTimeout(done, 100)
    })
  }
  function get (container, prefix, offset) {
    var key = prefix + location.origin + location.pathname
    if (offset !== undefined) {
      container.scrollTop = offset
      return
    }
    try {
      container.scrollTop = parseInt(localStorage.getItem(key))
    }
    catch (err) {
      chrome.storage.local.get(key, (res) => {
        container.scrollTop = parseInt(res[key])
      })
    }
  }
  function set (container, prefix) {
    var key = prefix + location.origin + location.pathname
    listen(container, () => {
      try {
        localStorage.setItem(key, container.scrollTop)
      }
      catch (err) {
        chrome.storage.local.set({[key]: container.scrollTop})
      }
    })
  }
  var sections = []
  var active
  function highlight () {
    if (state.raw || !sections.length) return
    // Find the last heading above the reading position without measuring every heading.
    var low = 0, high = sections.length
    while (low < high) {
      var mid = Math.floor((low + high) / 2)
      if (sections[mid].heading.getBoundingClientRect().top <= 32) low = mid + 1
      else high = mid
    }
    var bottom = window.scrollY > 0 && window.scrollY + innerHeight >= document.scrollingElement.scrollHeight - 1
    var link = sections[bottom ? sections.length - 1 : Math.max(0, low - 1)].link
    if (link === active) return
    active?.removeAttribute('aria-current')
    active = link
    active.setAttribute('aria-current', 'location')
    active.scrollIntoView({block: 'nearest'})
  }
  var listening = false
  return (update) => {
    if ($('#_toc') && state.raw) $('#_toc').style.visibility = 'hidden'
    onload(() => {
      var container = ((html = $('html')) => (
        html.scrollTop = 1,
        html.scrollTop ? (html.scrollTop = 0, html) : $('body')
      ))()

      var target = !update && location.hash ? fragmentTarget(location.hash) : null
      get(container, 'md-', target?.offsetTop)

      if (state.content.toc) {
        sections = Array.from(document.querySelectorAll('#_toc a[href]'), (link) => ({
          link, heading: fragmentTarget(link.hash)
        })).filter(({heading}) => heading)
        get($('#_toc'), 'md-toc-')
        highlight()
      }

      if (!listening) {
        listening = true
        set(container, 'md-')
        if (state.content.toc) {
          set($('#_toc'), 'md-toc-')
          window.addEventListener('scroll', highlight, {passive: true})
          window.addEventListener('resize', highlight)
        }
      }

      if ($('#_html')) $('#_html').style.visibility = 'visible'
      if ($('#_toc') && !state.raw) $('#_toc').style.visibility = 'visible'
    })
  }
})()
