// Applies the saved theme before the app loads, so dark-mode users never see a light
// flash. A separate file (not inline) because the CSP only allows same-origin scripts.
;(function () {
  try {
    var saved = JSON.parse(localStorage.getItem('sinag-settings') || '{}')
    var pref = (saved.state && saved.state.theme) || 'system'
    var dark =
      pref === 'dark' ||
      (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    if (dark) document.documentElement.classList.add('dark')
    var meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', dark ? '#0f1630' : '#f7f6f1')
  } catch (e) {
    /* storage blocked: the app applies the theme once it starts */
  }
})()
