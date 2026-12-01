/* SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */
'use strict';
const agree = document.getElementById('agree');
const done = document.getElementById('done');
chrome.storage.local.get('consent').then(({ consent }) => {
  if (consent === true) { agree.hidden = true; done.hidden = false; }
});
agree.addEventListener('click', async () => {
  await chrome.storage.local.set({ consent: true });
  agree.hidden = true;
  done.hidden = false;
  done.focus?.();
});

const i18n = globalThis.ClicI18n;
const langSwitch = document.getElementById('lang-switch');
const showLang = () => { langSwitch.lang = i18n.lang === 'it' ? 'en' : 'it'; };
i18n.apply();
showLang();
langSwitch.addEventListener('click', () => { i18n.setLang(i18n.lang === 'it' ? 'en' : 'it'); showLang(); });
