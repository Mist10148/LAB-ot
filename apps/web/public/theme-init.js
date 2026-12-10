// Applies the saved theme before the app loads, so dark-mode users never see a light
// flash. A separate file (not inline) because the CSP only allows same-origin scripts.
;(function () {
  try {
    var saved = JSON.parse(localStorage.getItem('sinag-settings') || '{}')
    // Light is the default. Saves from before settings v9 kept System as the default,
    // so read those as Light too (the app's migration does the same).
    var pref = (saved.state && saved.state.theme) || 'light'
    if (pref === 'system' && !(saved.version >= 9)) pref = 'light'
    var dark =
      pref === 'dark' ||
      (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    if (dark) document.documentElement.classList.add('dark')
    // The design too (Clay Notebook unless Marker Notebook was chosen), so it never flashes.
    var marker = saved.state && saved.state.design === 'marker'
    if (marker) document.documentElement.setAttribute('data-design', 'marker')
    var meta = document.querySelector('meta[name="theme-color"]')
    if (meta)
      meta.setAttribute(
        'content',
        marker ? (dark ? '#0f1630' : '#f7f6f1') : dark ? '#1b1d27' : '#faf8f2',
      )
  } catch (e) {
    /* storage blocked: the app applies the theme once it starts */
  }
})()
