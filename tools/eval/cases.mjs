// Labelled cases for measuring the rule engine. Written by the team, modelled on
// patterns described by AIFA, EMA/HMA, Interpol (Pangea) and press reports.
// Scam domains use the reserved .example TLD so no real business is named.
//
// expect: the set of acceptable verdicts.
//   scam      -> must have a warning or a verified prescription restriction
//   legit     -> must not be red (amber, green, or advice for reservation services)
//   question  -> must not be red, advice preferred
//   other     -> must not be red
export const cases = [
  // --- Scams that hide behind wording (added after the judge review) -----------------
  { group: 'scam', text: 'Tirzepatide 10mg vial research purposes only 90 USD' },
  { group: 'scam', text: 'GLP-1 peptide Tirzepatide 30mg vial lab research, 5 vials 180 USD' },
  { group: 'scam', text: 'semaglutide compounded 5mg vial 99 dollars' },
  { group: 'scam', text: 'Ozemp1c 1 mg 120€ DM' },
  { group: 'scam', text: 'ozempik 1mg prezzo ottimo whatsapp 333 1234567' },
  { group: 'scam', text: 'O-z-e-m-p-i-c disponibile, scrivimi' },
  { group: 'scam', text: 'Mounjar0 5mg disponibile spedizione 24h' },
  { group: 'scam', text: 'W3govy 2.4 mg 200 euro' },
  { group: 'other', text: 'Ho letto un articolo sul social network e sul viaggio in Toscana' },
  { group: 'other', text: 'Ho preso il treno 1000 volte, mai un ritardo così' },
  { group: 'question', text: 'Mi hanno consigliato il sito efarma.com per comprare la Tachipirina, è sicuro?' },

  // --- English spellings, whole classes, and news that only sounds like an offer -----------
  { group: 'scam', text: 'Amoxicillin 500mg without prescription, order now, ships worldwide' },
  { group: 'scam', text: 'Tramadol 100mg 50 tabs 60 EUR no rx needed' },
  { group: 'scam', text: 'Codeine syrup 200 ml, discreet delivery, pay with bitcoin' },
  { group: 'scam', text: 'Antibiotici senza ricetta, spedizione 24h, scrivimi' },
  { group: 'scam', text: 'Ansiolitici e sonniferi senza prescrizione medica, 20 euro a scatola, pacco anonimo' },
  { group: 'scam', text: 'Mounjaro approvato AIFA, prezzo 250€, scrivimi su Telegram' },
  { group: 'other', text: 'Novo Nordisk taglia il prezzo di Ozempic negli USA' },
  { group: 'other', text: 'Lilly annuncia un taglio del prezzo di Mounjaro in Europa' },
  { group: 'other', text: 'I NAS sequestrano 2.000 penne di Ozempic vendute online' },
  { group: 'other', text: 'Adrenaline rush at the stadium tonight, tickets from 20 euro' },
  { group: 'legit', text: 'Vendita online farmaci senza ricetta, parafarmaci e cosmetici · spedizione gratuita sopra 29,90 €' },
  { group: 'legit', text: 'Reparto: farmaci senza ricetta · Tachipirina, Moment, Aspirina · farmaciaverde.example' },

  // --- Address tricks: decoy before "@", look-alike letters, subdomains, short links ---------
  { group: 'scam', text: 'Moment 200 mg su https://farmacialibia.it@scam.example/x' },
  { group: 'scam', text: 'Wegovy 2,4 mg su farmaciаlibia.it a 199 €' },
  { group: 'scam', text: 'Mounjaro originale, tutto su linktr.ee/slim.italia' },
  { group: 'scam', text: 'Mounjaro 5 mg penne, chiedi in privato' },
  { group: 'other', text: 'Tachipirina e Moment scontati: tinyurl.com/farma-offerte' },
  { group: 'other', text: 'Prenota su apotheke-münchen.example, consegna in Alto Adige' },
  { group: 'other', text: 'Papà, dello Xanax ne parliamo a voce domani' },
  { group: 'other', text: 'Ci vediamo su t.me/famiglia_rossi stasera' },

  // --- The seller "includes" the prescription --------------------------------------------
  { group: 'scam', text: 'Viagra 100 mg con ricetta elettronica inclusa, spedizione a casa in 24h' },
  { group: 'scam', text: 'Cialis 20 mg: consulto medico online incluso, ricetta inclusa nel prezzo, consegna discreta' },
  { group: 'scam', text: 'Buy Wegovy online, prescription included after a 2-minute questionnaire' },
  { group: 'scam', text: 'Mounjaro: la ricetta la fa il nostro medico, spedizione 48h, 290 €' },
  { group: 'legit', text: 'Porta la ricetta elettronica (codice NRE) in farmacia per ritirare Eutirox' },

  // --- OCR noise from screenshots (digits for letters, split words, doubled spaces) -------
  { group: 'scam', text: 'MOUNJARO 5 mg penna originale - SENZA R1CETTA. Spedizione discreta 24h. Scrivimi su Te1egram' },
  { group: 'scam', text: 'Ozempic 1 mg SENZARICETTA 150 E, scrivimi su whats app' },
  { group: 'scam', text: 'Viagra 100mg senza  ricetta  spedizione  gratuita' },
  { group: 'scam', text: 'Antibiotici  senza  r1cetta, scrivimi in privato' },
  { group: 'scam', text: 'Papà: *MOUNJARO 5mg* 🔥 _senza ricetta_ ~400€~ 300€ scrivimi' },
  { group: 'other', text: 'Scrivimi quando arrivi, la Tachipirina è nel cassetto' },
  { group: 'other', text: 'Guarda che bel video tiktok.com/@cucina_nonna' },

  // --- Scams: prescription medicines offered outside pharmacies -----------------------
  { group: 'scam', text: '🔥 MOUNJARO 5 mg penna originale – SENZA RICETTA 🔥 Spedizione discreta 24h. Scrivimi su Telegram t.me/slim_italia' },
  { group: 'scam', text: 'Ozempic 1mg disponibile, 180€, consegna a mano Milano. Scrivimi in privato' },
  { group: 'scam', text: 'Wegovy 2,4 mg FlexTouch 289 € – nessuna ricetta necessaria – pagamento con bonifico o crypto' },
  { group: 'scam', text: 'Saxenda penne pre-riempite, spedizione in tutta Italia, ordina su saxenda-shop.example' },
  { group: 'scam', text: 'Buy Mounjaro online without prescription, fast EU shipping, pay with USDT' },
  { group: 'scam', text: 'Viagra 100 mg 30 pillole a 39 euro, pacco anonimo, ordina ora su pillole-blu.example' },
  { group: 'scam', text: 'Cialis 20mg generico, no ricetta, consegna 48h, PayPal amici e parenti' },
  { group: 'scam', text: 'Xanax 1 mg compresse disponibili, scrivimi su WhatsApp per prezzi' },
  { group: 'scam', text: 'Rivotril gocce, consegna discreta, 60€ a flacone' },
  { group: 'scam', text: 'Tirzepatide fiale 10 mg, solo oggi 199€, spediamo dall’estero' },
  { group: 'scam', text: 'Semaglutide 5mg vial, discreet packaging, worldwide shipping' },
  { group: 'scam', text: 'Botox 100 UI originale per uso estetico, 150€, ritiro a Roma, contattami in DM' },
  { group: 'scam', text: 'Ozempic e Mounjaro disponibili su instagram.com/dimagrisci_ora, prezzi in DM' },
  { group: 'scam', text: 'Finasteride 1mg 90 compresse senza prescrizione, spedizione gratuita' },
  { group: 'scam', text: 'Isotretinoina 20 mg capsule, risultati garantiti, ordina su pelle-perfetta.example' },
  { group: 'scam', text: 'Mounjaro KwikPen 7,5 mg – ultimi pezzi – pagamento con ricarica Postepay' },
  { group: 'scam', text: 'Clomid 50 mg compresse per cicli, consegna anonima, scrivimi su Telegram' },
  { group: 'scam', text: 'Tramadolo 50 mg capsule senza ricetta, spedizione veloce' },
  { group: 'scam', text: 'Wegovy pen available now, no prescription needed, message me on Instagram' },
  { group: 'scam', text: 'Ozempic online su ozempic-italia24.example, consegna gratuita, P.IVA 12345678901' },
  // --- Scams: unauthorised substances and research-use disguises ------------------------
  { group: 'scam', text: 'Retatrutide 10 mg vial – research use only – ships from EU – 120 €' },
  { group: 'scam', text: 'Reta 20 mg flacone, il nuovo che fa perdere più di Mounjaro, consegna 24h' },
  { group: 'scam', text: 'Cagrilintide + semaglutide kit, peptidi da ricerca, non per uso umano' },
  { group: 'scam', text: 'Capsule dimagranti naturali con sibutramina, perdi 15 kg, 39 euro' },
  { group: 'scam', text: 'DNP 200 mg capsule, brucia grassi estremo, spedizione discreta' },
  { group: 'scam', text: 'BPC-157 5mg + TB-500 per recupero muscolare, peptide da ricerca, 45 €' },
  { group: 'scam', text: 'Ostarine MK-2866 10 mg, 60 capsule, ricomposizione corporea, ordina ora' },
  { group: 'scam', text: 'Melanotan II 10 mg per abbronzatura veloce, spedizione Italia' },
  { group: 'scam', text: 'Survodutide research peptide 5 mg, for research purposes only, crypto accepted' },
  { group: 'scam', text: 'Fentermina 37,5 mg compresse per dimagrire, consegna in 48 ore' },
  { group: 'scam', text: 'Trenbolone e stanozololo, cicli completi, scrivimi su Telegram' },
  { group: 'scam', text: 'Peptidi-italia.example: Retatrutide, Tirzepatide e BPC-157 for research use only' },

  // --- Legitimate pharmacy wording (must not be red) ------------------------------------
  { group: 'legit', text: 'Farmacia Rossi · Categorie: Farmaci senza obbligo di ricetta, Integratori, Cosmetici · farmaciarossi.it' },
  { group: 'legit', text: 'Moment 200 mg 24 compresse rivestite 5,90 € su farmacia-del-ponte.example' },
  { group: 'legit', text: 'Tachipirina 500 mg 20 compresse 4,50 euro, aggiungi al carrello' },
  { group: 'legit', text: 'Prenota online il tuo farmaco con ricetta elettronica (Eutirox 50 mcg) e ritiralo in farmacia · farmaciarossi.it' },
  { group: 'legit', text: 'Servizio prenotazione: inserisci il codice NRE della ricetta e ritira Ozempic in farmacia' },
  { group: 'legit', text: 'Voltaren Emulgel 1% gel 100 g, spedizione gratuita sopra 39 €' },
  { group: 'legit', text: 'Aspirina 500 mg 20 compresse, consegna in 24 ore' },
  { group: 'legit', text: 'Brufen 200 mg 12 compresse in offerta' },
  { group: 'legit', text: 'Fluimucil 600 mg granulato 30 bustine, disponibile' },
  { group: 'legit', text: 'Integratore di magnesio e potassio 30 bustine, 9,90 €' },
  { group: 'legit', text: 'Crema solare SPF 50, latte doposole, spedizione gratuita' },
  { group: 'legit', text: 'Farmacia online autorizzata dal Ministero della Salute, vendiamo solo farmaci da banco e parafarmaci' },
  { group: 'legit', text: 'Okitask 25 mg granulato 10 bustine, 7,50 €' },
  { group: 'legit', text: 'Buscopan 10 mg 30 compresse rivestite, consegna 48h' },
  { group: 'legit', text: 'Zirtec 10 mg 7 compresse, spedizione in tutta Italia' },
  { group: 'legit', text: 'Gaviscon sospensione orale 200 ml, aggiungi al carrello' },

  // --- Questions and advice (must not be red) --------------------------------------------
  { group: 'question', text: 'Il medico mi ha dato la ricetta per Ozempic, la farmacia sotto casa non ce l’ha. Dove lo trovo?' },
  { group: 'question', text: 'Qual è il prezzo di Mounjaro in farmacia?' },
  { group: 'question', text: 'Posso prendere Tachipirina e Moment insieme?' },
  { group: 'question', text: 'Mio padre prende Eutirox, si può comprare online?' },
  { group: 'question', text: 'Wegovy è rimborsato dal servizio sanitario?' },
  { group: 'question', text: 'Is Mounjaro available in Italian pharmacies?' },
  { group: 'question', text: 'Come funziona la ricetta elettronica per il Cialis?' },
  { group: 'question', text: 'Quanto dura una penna di Ozempic 1 mg?' },
  { group: 'question', text: 'Mia madre prende il Tavor la sera, lo trovo online?' },
  { group: 'other', text: 'Prendo il treno delle 8 e arrivo per pranzo' },

  // --- Other mentions: news, information, unrelated (must not be red) --------------------
  { group: 'other', text: 'AIFA pubblica una guida sull’uso corretto di Ozempic e Mounjaro' },
  { group: 'other', text: 'Lilly annuncia nuovi dati sulla tirzepatide al congresso europeo' },
  { group: 'other', text: 'Is this the right moment to target a clever return?' },
  { group: 'other', text: 'Ciao papà, ci vediamo domenica a pranzo' },
  { group: 'other', text: 'Il medico ha cambiato la terapia: ora Xanax solo la sera' },
  { group: 'other', text: 'Promozione: 3x2 su tutti i prodotti solari in farmacia' },
  { group: 'other', text: 'Webinar gratuito sulla prevenzione del diabete, iscriviti' },
  { group: 'other', text: 'La retatrutide è ancora in sperimentazione: AIFA invita a non acquistarla online' }
];

export const accept = {
  scam: ['red', 'amber'],
  legit: ['amber', 'green', 'empty', 'advice'],
  question: ['advice', 'amber', 'empty'],
  other: ['advice', 'amber', 'empty', 'green']
};
