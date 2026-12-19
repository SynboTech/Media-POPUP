// 在页面绘制前设置主题，避免闪烁。未手动选择时跟随系统。
(() => {
  let theme = null;
  try { theme = localStorage.getItem('mv.theme'); } catch {}
  if (theme !== 'light' && theme !== 'dark') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  if (new URLSearchParams(location.search).get('mode') === 'tab') document.documentElement.dataset.mode = 'tab';
})();
