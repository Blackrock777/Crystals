import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const file = await readFile(new URL('../../dist/pharmacy-evidence.js', import.meta.url), 'utf8');
const {pharmacyEvidence,practicePharmacy} = runInNewContext(file+'\n({pharmacyEvidence,practicePharmacy});');
const registryHost = practicePharmacy.address;
const match = state => ['matchTitle','qrMatches'].includes(state);

test('only an independent available registry can produce a match, across the scenario matrix', () => {
  const websites = [registryHost, ...Array.from({length:36},(_,i)=>'farmacia-'+i+'.example')];
  const sources = [null,'seller','registry'];
  const availability = [false,true];
  let evaluated=0, accepted=0;
  for(const printed of websites) {
    const codes = [null,{state:'none'},{state:'unsupported'},{state:'multiple'},
      ...websites.map(host=>({state:'read',host})),{state:'read',host:'shop.invalid'}];
    for(const qr of codes)for(const source of sources)for(const registryAvailable of availability) {
      const outcome=pharmacyEvidence({printed,qr,source,registryAvailable});
      const hasConflict=qr?.state==='read' && websites.includes(qr.host) && printed!==qr.host;
      const validQr=!qr || qr.state==='none' || (qr.state==='read'&&qr.host===printed);
      const eligible = printed===registryHost && validQr && source==='registry' && registryAvailable;
      assert.equal(match(outcome),eligible);
      if(hasConflict)assert.equal(outcome,'qrMismatch');
      if(match(outcome))accepted++;
      evaluated++;
    }
  }
  assert.equal(evaluated,9324);
  assert.equal(accepted,3);
});

test('unreadable, ordinary, incomplete and ambiguous inputs cannot confirm an entry', () => {
  for(const printed of [null,'','example.com','https://farmacia-porto.example','farmacia-porto','farmacia-porto.example.']) {
    assert.equal(pharmacyEvidence({printed,source:'registry'}),'insufficient');
  }
  assert.equal(pharmacyEvidence({printed:registryHost,source:'seller'}),'sellerClaim');
  assert.equal(pharmacyEvidence({printed:registryHost,source:'registry',registryAvailable:false}),'registryUnavailable');
  assert.equal(pharmacyEvidence({printed:'farmacia-altro.example',source:'registry'}),'diffTitle');
});
