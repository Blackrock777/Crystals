/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
'use strict';

const menuId = 'secondo-clic-check-seller';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: menuId,
    title: 'Verifica con Secondo Clic',
    contexts: ['page', 'link', 'selection', 'image'],
    documentUrlPatterns: ['http://*/*', 'https://*/*']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === menuId) launchCheck(tab, info);
});

chrome.action.onClicked.addListener(tab => launchCheck(tab));

function launchCheck(tab, info) {
  void openCheck(tab, info).catch(() => console.warn('Secondo Clic could not open the check.'));
}

function httpUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { return null; }
  return /^https?:$/.test(parsed.protocol) && !parsed.username && !parsed.password ? parsed : null;
}

// This function runs only in the active page after the user invokes the extension.
// Take only visible text from the main page and a bounded list of badge candidates.
function readPageEvidence() {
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
  const main = document.querySelector('main, [role="main"]') || document.body;
  return { origin: location.origin, links: [...links], text: (main?.innerText || '').slice(0, 12000) };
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

async function collectCheck(tab, info) {
  const selected = info.selectionText?.trim();
  if (selected) return { text: selected.slice(0, 12000), source: 'selection' };
  const page = httpUrl(info.pageUrl || tab?.url);
  const target = httpUrl(info.linkUrl);
  if (info.mediaType === 'image' || info.srcUrl) {
    // The CDN serving the image is not seller evidence.
    const host = target && info.linkUrl !== info.srcUrl ? target.host : page?.host;
    return { site: host, source: 'image' };
  }
  if (info.linkUrl) return { site: target?.host, source: 'link' };
  if (!page) return null;

  const input = { site: page.host, opened: page.host, source: 'page' };
  if (!Number.isInteger(tab?.id)) return input;
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPageEvidence });
    const evidence = injection?.result;
    if (evidence?.origin !== page.origin) return input;
    input.text = evidence.text;
    if (evidence.links.length === 1) {
      input.badge = minimiseBadgeLink(evidence.links[0]);
      if (input.badge) input.source = 'badge';
    } else if (evidence.links.length > 1) {
      input.source = 'ambiguous';
    }
  } catch {
    // Restricted or closed tabs can still use the address-only check.
  }
  return input;
}

async function openCheck(tab, info = {}) {
  const input = await collectCheck(tab, info);
  const base = chrome.runtime.getURL('seller-check.html');
  if (!input?.site && !input?.text) {
    await chrome.tabs.create({ url: base });
    return;
  }
  const now = Date.now();
  const storage = chrome.storage.session;
  const previous = await storage.get(null);
  const expired = Object.keys(previous).filter(key => key.startsWith('capture-') && now - previous[key].time > 120000);
  if (expired.length) await storage.remove(expired);
  const key = 'capture-' + crypto.randomUUID();
  await storage.set({ [key]: { ...input, time: now } });
  try {
    await chrome.tabs.create({ url: base + '#capture=' + key });
  } catch (error) {
    await storage.remove(key);
    throw error;
  }
}
