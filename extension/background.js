/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
'use strict';
importScripts('capture.js');

const MENU_ID = 'clic-giusto-check';
const CAPTURE_TTL = 120000;

chrome.runtime.onInstalled.addListener(({ reason }) => {
  // removeAll first: a reinstall or update must not fail on a duplicate id.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: chrome.i18n.getMessage('menuTitle') || 'Verifica con il clic giusto',
      contexts: ['page', 'link', 'selection', 'image'],
      documentUrlPatterns: ['http://*/*', 'https://*/*']
    }, () => void chrome.runtime.lastError);
  });
  if (reason === 'install') void chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) launch(tab, info);
});
chrome.action.onClicked.addListener(tab => launch(tab, {}));

function launch(tab, info) {
  void openCheck(tab, info).catch(error => console.warn('Il clic giusto: check not opened', error));
}

// Runs in the page, only after the person asked for a check. It returns the visible text of
// the main content and the links around images (where the EU logo lives), nothing else.
function readPage() {
  const candidates = [];
  for (const anchor of document.querySelectorAll('a[href]')) {
    const graphic = anchor.querySelector('img, svg');
    if (!graphic || !/^https?:\/\//i.test(anchor.href)) continue;
    const label = [anchor.getAttribute('aria-label'), anchor.title, graphic.getAttribute('alt'),
      graphic.getAttribute('src'), graphic.getAttribute('aria-label'), graphic.querySelector?.('title')?.textContent]
      .filter(Boolean).join(' ').slice(0, 300);
    candidates.push({ href: anchor.href.slice(0, 1000), label });
    if (candidates.length >= 60) break;
  }
  const main = document.querySelector('main, [role="main"]') || document.body;
  return { origin: location.origin, candidates, text: (main?.innerText || '').slice(0, 12000) };
}

// Runs in the page for a right-clicked ad or redirect link: the destination Google keeps on
// the link (data-pcu) and the text of the ad card, which shows the shop's address.
function readLinkCard(href) {
  const anchor = [...document.querySelectorAll('a[href]')].find(a => a.href === href);
  if (!anchor) return { origin: location.origin, card: null };
  const destination = (anchor.getAttribute('data-pcu') || anchor.getAttribute('data-rw') || '').split(',')[0].trim();
  let box = anchor;
  for (let i = 0; i < 6 && box.parentElement && (box.innerText || '').length < 80; i++) box = box.parentElement;
  return { origin: location.origin, card: { destination: destination.slice(0, 1000), text: (box.innerText || anchor.innerText || '').slice(0, 4000) } };
}

async function hasConsent() {
  const { consent } = await chrome.storage.local.get('consent');
  return consent === true;
}

async function openCheck(tab, info) {
  const base = chrome.runtime.getURL('seller-check.html');
  if (!(await hasConsent())) {
    await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
    return;
  }
  const pageUrl = info.pageUrl || tab?.url;
  let evidence = null;
  const wantsPage = !info.selectionText && !info.linkUrl && !info.srcUrl && Number.isInteger(tab?.id);
  if (wantsPage && ClicCapture.httpUrl(pageUrl)) {
    try {
      const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
      evidence = injection?.result || null;
    } catch {
      // Restricted pages (Web Store, PDFs) still get the address-only check.
    }
  }
  const link = info.linkUrl && ClicCapture.httpUrl(info.linkUrl);
  if (link && ClicCapture.hidesSeller(link) && Number.isInteger(tab?.id)) {
    try {
      const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readLinkCard, args: [info.linkUrl] });
      evidence = injection?.result || null;
    } catch {
      // Without access to the page the link alone is checked.
    }
  }
  const input = ClicCapture.buildInput(info, pageUrl, evidence);
  if (!input) {
    await chrome.tabs.create({ url: base });
    return;
  }
  const storage = chrome.storage.session;
  const now = Date.now();
  const previous = await storage.get(null);
  const expired = Object.keys(previous).filter(key => key.startsWith('capture-') && now - previous[key].time > CAPTURE_TTL);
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
