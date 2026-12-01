// The bundled registry is fictional. Only an explicit registry lookup can
// add independent evidence to a practice case.
const practicePharmacy = Object.freeze({
  address: 'farmacia-porto.example',
  registry: 'registro-farmacie.example'
});
const trainingHostname = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+example$/i;

function pharmacyEvidence({printed, qr, source, registryAvailable = true}) {
  if (!trainingHostname.test(printed)) return 'insufficient';
  if (qr?.state === 'read') {
    if (!trainingHostname.test(qr.host)) return 'insufficient';
    if (qr.host !== printed) return 'qrMismatch';
  } else if (qr && qr.state !== 'none') {
    return 'insufficient';
  }

  if (source === 'seller') return 'sellerClaim';
  if (source !== 'registry') return 'askSource';
  if (!registryAvailable) return 'registryUnavailable';
  if (printed !== practicePharmacy.address) return 'diffTitle';
  return qr?.state === 'read' ? 'qrMatches' : 'matchTitle';
}
