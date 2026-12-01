/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
'use strict';

const menuId = 'secondo-clic-check-seller';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: menuId,
    title: 'Verifica farmacia con Secondo Clic',
    contexts: ['page', 'link'],
    documentUrlPatterns: ['http://*/*', 'https://*/*']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === menuId) void openCheck(tab, info.linkUrl);
});

chrome.action.onClicked.addListener(tab => { void openCheck(tab); });

function httpUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { return null; }
  return /^https?:$/.test(parsed.protocol) && !parsed.username && !parsed.password ? parsed : null;
}

// This function runs only in the active page after the user invokes the extension.
// Return a few link candidates rather than the contents of the page.
function readBadgeLinks() {
  const logoWording = /logo[\s_-]*(?:comune|ue|eu|europeo|ministero|farmac|vendita)|(?:ue|eu|common)[\s_-]*logo|bollino|logo_?min/i;
  const entryRoute = /\/logocommercioelettronico\/cercasitoecomm$|\/ecommerce_farmaci_integrazione\.jsp$/i;
  const links = new Set();
  for (const anchor of document.querySelectorAll('a[href]')) {
    const graphic = anchor.querySelector('img, svg');
    if (!graphic || !/^https?:\/\//i.test(anchor.href)) continue;
    const label = [
      anchor.getAttribute('aria-label'), anchor.title, graphic.getAttribute('alt'),
      graphic.getAttribute('src'), graphic.getAttribute('aria-label'), graphic.querySelector('title')?.textContent
    ].filter(Boolean).join(' ');
    const url = new URL(anchor.href);
    const ministryEntry = ['salute.gov.it', 'www.salute.gov.it'].includes(url.hostname) && entryRoute.test(url.pathname);
    if (logoWording.test(label) || ministryEntry) links.add(url.href);
    if (links.size > 1) break;
  }
  return { origin: location.origin, links: [...links] };
}

function minimiseBadgeLink(value) {
  const url = httpUrl(value);
  if (!url) return '';
  const authority = ['salute.gov.it', 'www.salute.gov.it'].includes(url.hostname);
  if (!authority) return url.origin;
  const detail = /\/logocommercioelettronico\/cercasitoecomm$|\/ecommerce_farmaci_integrazione\.jsp$/i.test(url.pathname);
  if (!detail) return url.origin;
  const useful = new URLSearchParams();
  for (const [key, val] of url.searchParams) {
    if (/^(volid|usemode)$/i.test(key)) useful.append(key, val.slice(0, 40));
  }
  return (url.origin + url.pathname + '?' + useful).slice(0, 500);
}

async function openCheck(tab, link) {
  const clickedLink = link !== undefined;
  const seller = httpUrl(clickedLink ? link : tab?.url);
  const fields = new URLSearchParams();
  if (seller) {
    fields.set('site', seller.host);
    fields.set('source', clickedLink ? 'link' : 'page');
    if (!clickedLink) fields.set('opened', seller.host);
  }
  if (seller && !clickedLink && Number.isInteger(tab?.id)) {
    try {
      const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readBadgeLinks });
      const evidence = injection?.result;
      if (evidence?.origin === seller.origin) {
        if (evidence.links.length === 1) {
          const badge = minimiseBadgeLink(evidence.links[0]);
          if (badge) {
            fields.set('badge', badge);
            fields.set('source', 'badge');
          }
        } else if (evidence.links.length > 1) {
          fields.set('source', 'ambiguous');
        }
      }
    } catch {
      // Restricted or closed tabs can still use the address-only check.
    }
  }
  const base = chrome.runtime.getURL('seller-check.html');
  await chrome.tabs.create({ url: fields.size ? base + '#' + fields : base });
}
