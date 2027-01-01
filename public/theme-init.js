(function () {
  try {
    var saved = localStorage.getItem('batchhub_theme');
    var theme = saved;
    if (!theme || theme === 'system') {
      theme =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark';
    }
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'light') {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', '#F8F7F4');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      var metaDark = document.querySelector('meta[name="theme-color"]');
      if (metaDark) metaDark.setAttribute('content', '#000000');
    }
  } catch (e) {}
})();
