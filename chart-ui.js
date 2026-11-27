/* The chart summary remains available without hover. A single fixed tooltip
   avoids clipping, duplicate IDs and dozens of live regions. */
(function () {
  const tip = document.createElement('div');
  tip.id = 'quiver-chart-tooltip'; tip.className = 'chart-tooltip'; tip.role = 'tooltip'; tip.hidden = true;
  document.body.append(tip); let active = null, touchPinned = null;
  function hide() { tip.hidden = true; active?.removeAttribute('aria-describedby'); active = null; }
  function show(target) {
    if (!target) return;
    active?.removeAttribute('aria-describedby'); active = target;
    tip.textContent = target.dataset.chartTotal; tip.hidden = false;
    target.setAttribute('aria-describedby', tip.id);
    const rect = target.getBoundingClientRect(), width = tip.offsetWidth, height = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2)) + 'px';
    tip.style.top = (rect.top > height + 12 ? rect.top - height - 8 : Math.min(window.innerHeight - height - 8, rect.bottom + 8)) + 'px';
  }
  const bar = target => target.closest?.('[data-chart-total]');
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') show(bar(e.target)); });
  document.addEventListener('pointerout', e => { if (bar(e.target) && !bar(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', e => { const target = bar(e.target); if (target) show(target); else hide(); });
  document.addEventListener('focusout', e => { if (bar(e.target)) hide(); });
  document.addEventListener('click', e => { const target = bar(e.target); if (!target) { touchPinned = null; hide(); } else if (touchPinned === target) { touchPinned = null; hide(); } else { touchPinned = target; show(target); } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { touchPinned = null; hide(); }
    if ((e.key === 'Enter' || e.key === ' ') && bar(e.target)) { e.preventDefault(); show(bar(e.target)); }
  });
  window.addEventListener('resize', hide); window.addEventListener('scroll', hide, true);
  new MutationObserver(() => { if (active && !active.isConnected) hide(); }).observe(document.querySelector('#content'), { childList: true, subtree: true });
})();
