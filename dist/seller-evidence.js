/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const engine = node ? require('./engine.js') : root.SecondoClic;
  const ministry = new Set(['www.salute.gov.it', 'salute.gov.it']);
  const exampleAuthority = 'registro-farmacie.example';
  const entryPath = '/logocommercioelettronico/cercasitoecomm';
  const legacyEntryPath = '/portale/temi/ecommerce_farmaci_integrazione.jsp';
  const codePattern = /^[a-z0-9]{1,24}$/i;
  const hostPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.?$/i;

  function webUrl(value) {
    if (!value || /[\s\\]/u.test(value)) return null;
    const candidate = /^https?:\/\//i.test(value) ? value : 'https://' + value;
    let url;
    try { url = new URL(candidate); } catch { return null; }
    if (url.username || url.password || url.port || !hostPattern.test(url.hostname)) return null;
    if (/^\d+(?:\.\d+){3}$/.test(url.hostname)) return null;
    return url;
  }

  function sellerAddress(value) {
    const text = String(value || '').trim();
    const candidates = /\s/u.test(text) ? text.match(/(?:https?:\/\/|www\.)[^\s<>"«»]+/gi) || [] : [text];
    const urls = candidates.map(candidate => webUrl(candidate.replace(/[.,!?…)\]}]+$/u, '')));
    if (!urls.length || urls.some(url => !url)) return { error: 'invalid' };
    const hosts = [...new Set(urls.map(url => url.hostname.replace(/\.$/, '')))];
    return hosts.length === 1 ? { host: hosts[0] } : { error: 'multiple' };
  }

  function badgeTarget(value, demo) {
    if (!value) return { state: 'notProvided' };
    const url = webUrl(value);
    if (!url) return { state: 'invalid' };
    const isAuthority = demo ? url.hostname === exampleAuthority : ministry.has(url.hostname);
    if (url.protocol !== 'https:' || !isAuthority) return { state: 'otherSource', host: url.hostname };

    const path = url.pathname.toLowerCase();
    const params = name => [...url.searchParams].filter(([key]) => key.toLowerCase() === name).map(([, val]) => val);
    const ids = params('volid');
    const modes = params('usemode');
    const detailRoute = path === entryPath && modes.length === 1 && modes[0].toLowerCase() === 'getdettaglio';
    if (!(detailRoute || path === legacyEntryPath) || ids.length !== 1 || !codePattern.test(ids[0])) {
      return { state: 'noEntry', host: url.hostname };
    }
    return { state: 'entry', host: url.hostname, code: ids[0].toUpperCase() };
  }

  function checkSeller({ seller, opened = '', badge = '', register, demo = false }) {
    const address = sellerAddress(seller);
    if (address.error) return { ...address, field: 'seller' };
    const { host } = address;
    const destination = opened.trim() ? sellerAddress(opened) : {};
    if (destination.error) return { ...destination, field: 'opened' };
    const openedHost = destination.host || null;
    const checkedHost = openedHost || host;
    const destinationChanged = comparableHost(checkedHost) !== comparableHost(host);
    if (demo && ![host, checkedHost].every(value => value.endsWith('.example'))) return { error: 'realDemo' };
    const available = Boolean(register?.entries?.length);
    const listed = engine.registerEntry(checkedHost, register);
    const badgeInfo = badgeTarget(badge.trim(), demo);
    const matchesCode = entry => engine.entryCodes(entry).some(code => code.toUpperCase() === badgeInfo.code);
    const linked = badgeInfo.state === 'entry'
      ? register?.entries?.filter(matchesCode) || [] : [];
    let badgeState = badgeInfo.state;
    if (badgeState === 'entry') {
      badgeState = matchesCode(listed) ? 'matching' : linked.length ? 'different' : 'unknownEntry';
    }
    return {
      host,
      openedHost,
      destinationChanged,
      date: register?.built || null,
      listing: listed ? 'listed' : available ? 'missing' : 'unavailable',
      badgeState,
      badgeHost: badgeInfo.host,
      entryHosts: badgeState === 'matching' ? [listed.domain] : linked.map(entry => entry.domain),
      officialUrl: !demo && listed?.code ? engine.entryUrl(listed.code) : engine.SOURCES.directory.url
    };
  }

  // Match the register importer's convention for a leading www.
  const comparableHost = host => host.replace(/^www\./, '');
  const samples = Object.freeze({
    different: { seller: 'farmacia-porto.example', badge: `https://${exampleAuthority}${entryPath}?useMode=getDettaglio&VOLID=DEMO01` },
    match: { seller: 'farmacia-porta.example', badge: `https://${exampleAuthority}${entryPath}?useMode=getDettaglio&VOLID=DEMO01` },
    redirected: {
      seller: 'farmacia-ponte.example',
      opened: 'farmacia-porta.example',
      badge: `https://${exampleAuthority}${entryPath}?useMode=getDettaglio&VOLID=DEMO01`
    },
    missing: { seller: 'farmacia-nebbia.example', badge: '' }
  });
  const demoRegister = Object.freeze({ entries: [{ domain: 'farmacia-porta.example', code: 'DEMO01' }] });

  const api = { checkSeller, sellerAddress, samples, demoRegister, directory: engine.SOURCES.directory.url };
  if (node) module.exports = api;
  else root.SecondoClicSeller = api;
})(globalThis);
