(function () {
  const STORAGE_KEY = 'tensor_portal_theme';

  function getStoredTheme() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'bright') return saved;
    } catch (_err) {
      return 'bright';
    }
    return 'bright';
  }

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'bright';
    if (document.documentElement) {
      document.documentElement.setAttribute('data-theme', resolved);
    }
    return resolved;
  }

  function setTheme(theme) {
    const resolved = applyTheme(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, resolved);
    } catch (_err) {
      return resolved;
    }
    return resolved;
  }

  function toggleTheme() {
    return setTheme(getTheme() === 'dark' ? 'bright' : 'dark');
  }

  function getTheme() {
    const attr = document.documentElement && document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'bright') return attr;
    return getStoredTheme();
  }

  applyTheme(getStoredTheme());

  window.PortalTheme = { getTheme, setTheme, applyTheme, toggleTheme };
})();
