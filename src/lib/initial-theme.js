{
  const root = document.documentElement;
  const previewNight = new URLSearchParams(location.search).get('night') === '1';
  if (root.hasAttribute('data-home') && (previewNight || new Date().getHours() < 5)) {
    root.dataset.night = '';
  }
  try {
    const saved = localStorage.getItem('zhw-theme');
    if (saved === 'dark' || saved === 'light') root.dataset.theme = saved;
  } catch { /* 系统外观仍然可用。 */ }
  if (previewNight && root.hasAttribute('data-home')) delete root.dataset.theme;
}
