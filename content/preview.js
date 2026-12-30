
;(() => {
  var LOCAL = /^file:\/\/\/[^/]/
  var LINES = /^#L\d+(-L\d+)?$/
  var IMAGE = /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico|apng)$/i

  if (!LOCAL.test(location.href)) return

  var box = document.createElement('div')
  box.id = '_preview'
  box.setAttribute('role', 'tooltip')
  // Keep local preview content out of the Markdown page's DOM.
  var content = box.attachShadow({mode: 'closed'})
  var current, timer, pending

  function previewKind (link) {
    if (!LOCAL.test(link.href)) return null
    if (LINES.test(link.hash)) return 'lines'
    if (IMAGE.test(link.pathname)) return 'image'
    return null
  }

  function sourceLabel (link) {
    var name = link.pathname.split('/').pop()
    try {
      name = decodeURIComponent(name)
    }
    catch (err) {
      // Keep raw name when percent-encoding is malformed.
    }
    return link.hash ? name + ' ' + link.hash : name
  }

  function clearPending () {
    if (!pending) return
    pending.onload = pending.onerror = null
    pending = null
  }

  function hide () {
    clearTimeout(timer)
    clearPending()
    current = null
    box.classList.remove('_image')
    box.remove()
    content.textContent = ''
  }

  function position (link) {
    var rect = link.getBoundingClientRect()
    var top = rect.bottom + 6
    if (top + box.offsetHeight > innerHeight - 8 && rect.top > innerHeight - rect.bottom) {
      top = rect.top - box.offsetHeight - 6
    }
    box.style.top = Math.max(8, Math.min(top, innerHeight - box.offsetHeight - 8)) + 'px'
    box.style.left = Math.max(8, Math.min(rect.left, innerWidth - box.offsetWidth - 12)) + 'px'
  }

  function showText (link, text) {
    box.classList.remove('_image')
    box.dataset.source = sourceLabel(link)
    content.textContent = text == null ? 'Preview unavailable' : text
    document.body.appendChild(box)
    box.scrollTop = 0
    position(link)
  }

  function showImage (link, href) {
    clearPending()
    var img = new Image()
    img.alt = ''
    pending = img
    img.onload = () => {
      if (pending !== img || current !== link || !link.isConnected || link.href !== href || !link.matches(':hover')) return
      pending = null
      var label = sourceLabel(link)
      if (!/\.svg$/i.test(link.pathname) && img.naturalWidth && img.naturalHeight) {
        label += ' · ' + img.naturalWidth + '×' + img.naturalHeight
      }
      box.classList.add('_image')
      box.dataset.source = label
      content.textContent = ''
      document.body.appendChild(box)
      var rect = link.getBoundingClientRect()
      var chromeH = box.offsetHeight
      var maxW = Math.max(80, Math.min(680, Math.floor(innerWidth * 0.94)) - 30)
      var availH = Math.max(innerHeight - rect.bottom - 14, rect.top - 14)
      var maxH = Math.max(48, Math.min(availH, Math.round(innerHeight * 0.65), innerHeight - 16) - chromeH - 2)
      img.style.display = 'block'
      img.style.borderRadius = '4px'
      img.style.maxWidth = maxW + 'px'
      img.style.maxHeight = maxH + 'px'
      if (img.naturalWidth && img.naturalHeight) {
        var scale = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight)
        img.style.width = Math.max(1, Math.floor(img.naturalWidth * scale)) + 'px'
        img.style.height = 'auto'
      }
      content.appendChild(img)
      position(link)
    }
    img.onerror = () => {
      if (pending !== img || current !== link || !link.isConnected || link.href !== href || !link.matches(':hover')) return
      pending = null
      showText(link, null)
    }
    img.src = href
  }

  function show (link, kind) {
    if (!link.isConnected || !link.matches(':hover')) return hide()
    var href = link.href
    if (kind === 'image') return showImage(link, href)
    chrome.runtime.sendMessage({message: 'preview', href}, (text) => {
      if (chrome.runtime.lastError || current !== link || !link.isConnected || link.href !== href) return
      showText(link, text)
    })
  }

  document.addEventListener('mouseover', (event) => {
    if (!event.isTrusted) return
    var link = event.target.closest('#_html a[href]')
    if (!link || link.contains(event.relatedTarget)) return
    var kind = previewKind(link)
    if (!kind) return
    if (link === current && box.isConnected) {
      clearTimeout(timer)
      link.addEventListener('mouseleave', leave, {once: true})
      return
    }
    hide()
    current = link
    timer = setTimeout(() => show(link, kind), 300)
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
