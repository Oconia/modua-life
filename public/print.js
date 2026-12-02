(() => {
 'use strict';
 let expanded = [];
 window.addEventListener('beforeprint', () => {
  if (expanded.length) return;
  const article = document.querySelector('.dialog .story-article');
  const root = article || (!document.body.classList.contains('modal-open') ? document.querySelector('main') : null);
  if (!root) return;
  expanded = [...root.querySelectorAll('details:not([open])')];
  for (const detail of expanded) detail.open = true;
 });
 window.addEventListener('afterprint', () => {
  for (const detail of expanded) if (detail.isConnected) detail.open = false;
  expanded = [];
 });
})();
