// Runs before the first paint, so a chosen theme never flashes as the other
// one. A file of its own because the site allows no inline scripts. The key is
// the one in src/hooks/useTheme.ts.
try {
  const theme = localStorage.getItem('weeklie.theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
} catch { /* the system theme applies */ }
