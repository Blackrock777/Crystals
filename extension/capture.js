/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
// What a right-click hands to the check, as pure functions: the service worker loads this
// file with importScripts, and Node tests require it. Nothing here touches the network.
(function (root) {
  'use strict';

  const MINISTRY = new Set(['salute.gov.it', 'www.salute.gov.it']);
  // Words that name the EU common logo, not a shop's own logo ("logo-farmacia-rossi.png").
  const LOGO_WORDS = /\b(?:logo[\s_-]*(?:comune|ministero|ministeriale|ue|eu)|(?:eu|ue)[\s_-]*(?:common[\s_-]*)?logo|common[\s_-]*logo|bollino[\s_-]*(?:ue|eu|ministero|ministeriale)?|elenco[\s_-]*(?:ufficiale|ministero)|vendita[\s_-]*online[\s_-]*autorizzata)\b/i;
  const MAX_TEXT = 12000;

  function httpUrl(value) {
    let url;
    try { url = new URL(value); } catch { return null; }
    return /^https?:$/.test(url.protocol) ? url : null;
  }

  // A link with a user name ("https://farmacia.it@other.example") shows one address and
  // opens another: it is reported as text so the check can point out the trick.
  const hidesAddress = url => Boolean(url && (url.username || url.password));

  // The Ministry's logo links use several pages (p2_6.jsp, CercaSitoEComm, the veterinary
  // register...). What identifies the seller is the single VOLID entry code.
  const volidOf = url => {
    const ids = [...url.searchParams].filter(([key]) => key.toLowerCase() === 'volid').map(([, v]) => v.trim().toUpperCase());
    return ids.length === 1 && /^[A-Z0-9]{1,24}$/.test(ids[0]) ? ids[0] : null;
  };
  const isMinistryEntry = url => MINISTRY.has(url.hostname) && Boolean(volidOf(url));

  // candidates: [{ href, label }] read from linked images on the page.
  // Links straight to a Ministry entry win; wording is only a fallback, and a link back to
  // the page's own site is never the EU logo. Two different candidates are ambiguous.
  function pickBadge(candidates, pageOrigin) {
    const urls = [];
    for (const candidate of candidates || []) {
      const url = httpUrl(candidate.href);
      if (url) urls.push({ url, label: String(candidate.label || '') });
    }
    const distinct = list => [...new Set(list.map(({ url }) => url.href))];
    // A human and a veterinary logo for the same seller share one entry code: one badge.
    const entries = urls.filter(({ url }) => isMinistryEntry(url));
    const codes = [...new Set(entries.map(({ url }) => volidOf(url)))];
    if (codes.length === 1) return { badge: minimiseBadgeLink(entries[0].url.href) };
    if (codes.length > 1) return { ambiguous: true };
    const worded = distinct(urls.filter(({ url, label }) => url.origin !== pageOrigin && LOGO_WORDS.test(label)));
    if (worded.length === 1) return { badge: minimiseBadgeLink(worded[0]) };
    if (worded.length > 1) return { ambiguous: true };
    return {};
  }

  // Keeps only what identifies the entry, so nothing else from the page is stored.
  function minimiseBadgeLink(value) {
    const url = httpUrl(value);
    if (!url) return '';
    if (!isMinistryEntry(url)) return url.origin;
    const useful = new URLSearchParams();
    for (const [key, val] of url.searchParams) {
      if (/^volid$/i.test(key)) useful.append(key, val.slice(0, 40));
    }
    return (url.origin + url.pathname + '?' + useful).slice(0, 500);
  }

  // Ad and redirect links on search pages hide the shop. For these, the extension also reads
  // the ad's card on the page (its destination attribute and the address it displays).
  const SEARCH_LINK = /(?:^|\.)(?:google\.[a-z.]{2,6}|googleadservices\.com|doubleclick\.net|bing\.com)$/i;
  const hidesSeller = url => Boolean(url && SEARCH_LINK.test(url.hostname));

  // card: { destination, text } read around the clicked link, or null.
  function fromCard(card) {
    const destination = httpUrl(card?.destination);
    if (destination && !hidesSeller(destination)) {
      return { site: (destination.hostname + destination.pathname + destination.search).slice(0, 2000), source: 'adCard' };
    }
    const text = String(card?.text || '').trim();
    return text ? { text: text.slice(0, 4000), source: 'adCard' } : null;
  }

  // info: chrome.contextMenus OnClickData (or {} for the toolbar button).
  // evidence: what the page script returned, or null when the page could not be read.
  function buildInput(info, pageUrl, evidence) {
    const page = httpUrl(pageUrl);
    const selected = info?.selectionText?.trim();
    if (selected) return { text: selected.slice(0, MAX_TEXT), source: 'selection', pageHost: page?.hostname || null };
    const link = info?.linkUrl ? httpUrl(info.linkUrl) : null;
    if (hidesAddress(link)) return { text: info.linkUrl.slice(0, 500), source: 'hiddenAddress' };
    if (info?.mediaType === 'image' || info?.srcUrl) {
      // The server that hosts an image is not the seller: use the link around it, or the page.
      const host = link && info.linkUrl !== info.srcUrl ? link.hostname : page?.hostname;
      return host ? { site: host, source: 'image' } : null;
    }
    // The path and query travel too, so a wrapped link ("google.com/url?q=…") can be
    // unwrapped to the real seller. The port is dropped: it is not part of the seller.
    if (info?.linkUrl) {
      if (!link) return null;
      const card = hidesSeller(link) && evidence?.origin === page?.origin ? fromCard(evidence.card) : null;
      return card || { site: (link.hostname + link.pathname + link.search).slice(0, 2000), source: 'link' };
    }
    if (!page) return null;
    const input = { site: page.hostname, opened: page.hostname, source: 'page', capture: true };
    if (!evidence || evidence.origin !== page.origin) return input;
    input.text = String(evidence.text || '').slice(0, MAX_TEXT);
    const picked = pickBadge(evidence.candidates, page.origin);
    if (picked.badge) { input.badge = picked.badge; input.source = 'badge'; }
    else if (picked.ambiguous) input.source = 'ambiguous';
    return input;
  }

  const api = { httpUrl, pickBadge, minimiseBadgeLink, buildInput, hidesSeller, LOGO_WORDS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ClicCapture = api;
})(globalThis);
