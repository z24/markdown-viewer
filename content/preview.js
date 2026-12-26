
;(() => {
  if (location.protocol !== 'file:') return

  var box = document.createElement('div')
  box.id = '_preview'
  box.setAttribute('role', 'tooltip')
  // Keep local source text out of the Markdown page's DOM.
  var content = box.attachShadow({mode: 'closed'})
  var current, timer

  function hide () {
    clearTimeout(timer)
    current = null
    box.remove()
    content.textContent = ''
  }

  function show (link) {
    if (!link.isConnected || !link.matches(':hover')) return hide()
    var href = link.href
    chrome.runtime.sendMessage({message: 'preview', href}, (text) => {
      if (chrome.runtime.lastError || current !== link || !link.isConnected || link.href !== href) return
      box.dataset.source = link.pathname.split('/').pop() + ' ' + link.hash
      content.textContent = text == null ? 'Preview unavailable' : text
      document.body.appendChild(box)
      box.scrollTop = 0
      var rect = link.getBoundingClientRect()
      var top = rect.bottom + 6
      if (top + box.offsetHeight > innerHeight - 8) top = rect.top - box.offsetHeight - 6
      box.style.top = Math.max(8, top) + 'px'
      box.style.left = Math.max(8, Math.min(rect.left, innerWidth - box.offsetWidth - 12)) + 'px'
    })
  }

  document.addEventListener('mouseover', (event) => {
    if (!event.isTrusted) return
    var link = event.target.closest('#_html a[href]')
    if (!link || link.contains(event.relatedTarget) || link.protocol !== 'file:' || !/^#L\d+(-L\d+)?$/.test(link.hash)) return
    if (link === current && box.isConnected) {
      clearTimeout(timer)
      link.addEventListener('mouseleave', leave, {once: true})
      return
    }
    hide()
    current = link
    timer = setTimeout(() => show(link), 300)
    link.addEventListener('mouseleave', leave, {once: true})
  })

  function leave () {
    clearTimeout(timer)
    timer = setTimeout(hide, 150)
  }
  box.addEventListener('mouseenter', () => clearTimeout(timer))
  box.addEventListener('mouseleave', leave)
  window.addEventListener('scroll', () => {
    if (box.isConnected) hide()
  })
  window.addEventListener('resize', hide)
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide()
  })
})()
