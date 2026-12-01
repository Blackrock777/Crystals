# Secondo Clic

Required Notice: Copyright 2026 Secondo Clic contributors.

The project-authored software uses the [PolyForm Noncommercial License 1.0.0](LICENSE). Bundled third-party code, fonts, open datasets and other materials retain their respective upstream terms. See the notices in [dist/vendor](dist/vendor), [dist/fonts](dist/fonts), [dist/qr](dist/qr), and [dist/ocr](dist/ocr). The [rehearsal notice](dist/rules-practice/NOTICE.md) covers its original exercise text and fictional case content. Its recordings have [separate attribution](dist/rules-practice/audio/ATTRIBUTION.md).

## Open data

The data snapshots in `dist/data/` are derived from public open data under the Italian Open Data Licence 2.0 (IODL 2.0):

- `medicines.json`: AIFA, *Banca dati farmaci*, `confezioni_fornitura.csv` (https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv). The extension package omits the marketing-authorisation holder column.
- `register.json`: Ministero della Salute, *Elenco dei soggetti autorizzati al commercio online di medicinali* (https://www.salute.gov.it/LogoCommercioElettronico/CercaSitoEComm). The extension package omits VAT numbers and legal names.
- `sellers.json`, `pharmacies-geo.json`: Ministero della Salute open data on pharmacies and parafarmacie.
- `packs.json`, `shortages.json`: AIFA open data.

Each file records its own source URL and build date. Snapshots may be out of date: the official sources are authoritative.
