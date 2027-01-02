/** Tells our own server that a page was opened. No cookies, and nothing is kept in the browser. */
export function countVisit(path: string) {
  // Programs that drive a browser say so.
  if (navigator.webdriver || !path.startsWith('/')) return;
  const send = (body: object) =>
    fetch('/api/seen', {
      method: 'POST',
      // It goes on when the visitor leaves the page.
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, ...body }),
    }).catch(() => {});

  const address = new URL(location.href);
  const link = address.searchParams.get('from') ?? '';
  const came = URL.canParse(document.referrer) ? new URL(document.referrer).hostname : '';
  send({ what: 'view', from: came === location.hostname ? '' : came, link });
  if (link) {
    // So a copied address doesn't count for this link.
    address.searchParams.delete('from');
    history.replaceState(history.state, '', address);
  }

  const followed = (e: MouseEvent) => {
    if (e.type === 'auxclick' && e.button !== 1) return;
    const to = (e.target as Element).closest<HTMLAnchorElement>('[data-project] a[href^="http"]');
    if (to) send({ what: /(^|\.)git(hub|lab)\.com$/.test(to.hostname) ? 'code' : 'demo' });
  };
  document.addEventListener('click', followed);
  document.addEventListener('auxclick', followed);
}
