# Secondo Clic · Beautiful Hack rehearsal

Open `dist/rules-practice/index.html` in a browser. Paste a message with one fictional `.example` address or expand **Scegli un caso simulato** for the other examples. The evidence comparison, family reply, editable note and Italian read-aloud work from local files. To serve just the rehearsal, run `python3 -m http.server --bind 127.0.0.1 --directory dist/rules-practice 8081` and open `http://127.0.0.1:8081`. The Ministry, AIFA and European study registry links require internet access.

The project fits **Farmaci Online Sicuri: il clic giusto** first. The optional study explanation illustrates the connection to **Ultimo Miglio** without promising treatment access. Confirm the track and deliverables at the briefing. The [challenge page](https://go.codemotion.com/beautiful-hack-2026/hackathon-cure-piu-veloci-e-sicure/?review=1) says the organizers evaluate the entries and that Lilly does not take part in selection or evaluation.

## One-minute rehearsal

1. **0–12 seconds.** Paste the fictional offer or start from the filled example. “Dice ‘solo oggi’. Prima di pagare, gli serve sapere quale indirizzo può verificare.”
2. **12–32 seconds.** Open the seller’s claim. Ask who published it. Open the simulated authority’s entry and show `porto` next to `porta`. The interface highlights the two different letters. Explain that the register entry applies to its own address.
3. **32–48 seconds.** Play the result aloud or read the suggested family reply. Copy it, then show the editable note for the pharmacist. When clipboard access is unavailable, the copy action selects the text.
4. **48–60 seconds.** Close with “Una verifica che puoi spiegare a papà, e una domanda che puoi portare al farmacista o al medico.” Use **Registro non disponibile** if asked about uncertainty. Keep the neutral study explanation for questions about Ultimo Miglio.

For an independent usability check, ask a participant to choose their next action after seeing only the seller’s claim. Then ask them to compare the two addresses and explain their first reply. Give a second participant the case where the register is unavailable. Record counts without identifiers and distinguish usability observations from purchase outcomes. The rehearsal contains no counters or tracking.

## A second case for the judges

Open the [blind publisher case](../dist/palestra.html#source-check) and let the judge choose which evidence to inspect. The two addresses match. The verification page was published by the seller, so the judge still needs the independent Ministry entry before confirming the address. Ask what they would tell Dad and what observation supports their answer. The page shows their first reply and reason. Then tap **Controlla nel registro simulato**. The address stays the same and the publisher changes to the authority, so the result changes. The link opens this case every time. **Prova un altro caso** returns to the usual shuffled practice cases.

For a quick pilot, give the case to five first-time participants without coaching. Count who opened the verification page before replying, who noticed the publisher, and who said they would check the independent register. Report each count out of five once you have observed it.

## How the rehearsal applies the challenge rules

| Rule | Rehearsal choice |
| --- | --- |
| 1 · Noncommercial | No sales, pricing, advertising, referrals, marketing analytics or payment. |
| 2 · No brands | The cases contain fictional hosts and generic medicine language. The research section omits names of products, companies and sponsors. |
| 3 · Code and licence | The [root PolyForm Noncommercial 1.0.0 licence](../LICENSE) covers project-authored code. The [rehearsal notice](../dist/rules-practice/NOTICE.md) covers the exercise text and fictional data. Confirm the organizer’s exact requirement for the event-day repository. |
| 4 · Respect regulated pathways | The result refers questions to a pharmacist or doctor and links to official information. |
| 5 · No product listings | The legal channel is explained as a registry check. There are no specific product recommendations, seller recommendations or purchase links. |
| 6 · Official sources and no accusation | The exercise compares fictional addresses to a clearly simulated authority record. Missing and unavailable records leave the status unverified. The seller’s claim and advertising cues cannot decide the result. Real checks are directed to the official Ministry directory. |
| 7 · No diagnosis or eligibility assessment | An illustrative study shows phase, condition and recruitment status. The real registry is linked separately. |
| 8 · Professional support and 112 | The user can prepare a note for their pharmacist or doctor. Emergency guidance is limited to 112. |
| 9 · No changes to medication | The exercise gives no treatment, dosing, continuation or stopping instructions. |
| 10 · Official or synthetic data | The four examples are fictional. The paste box accepts fictional addresses for local comparison. The exercise uses local files and links to official sources for real checks. |

The homepage links to this exercise. The separate research checker at `/checker.html` has the dated Ministry snapshot across all 21 regions and autonomous provinces and can use configured screenshot readers. Its four outcomes depend on the simulated authority record. Payment wording, urgency and the seller’s own statement are educational context. A real pasted address receives a link to the Ministry directory without a seller verdict.

## Event-day build order

| Rome time | Work |
| --- | --- |
| 09:00–10:30 | Disclose the pre-event rehearsal and confirm the track, permitted preparation, pitch length and submission fields. |
| 10:30–11:45 | Build the submitted link and message checker after the briefing. One engineer owns the official-source comparison and exact host handling. A second owns paste, one result and the next action. |
| 11:45–13:00 | Add the family reply, pharmacist note, 112 and large-text or read-aloud support. Verify a mismatch, an exact match and an unavailable register with fictional addresses. |
| 13:00–14:30 | Add the AIFA handoff and, if time permits, a separately sourced dispensing-status lookup by active ingredient. Keep the seller finding tied to the Ministry source. |
| 14:30–16:00 | Rehearse the sixty-second demo, check narrow screens and offline operation, and verify the submitted repository includes a root noncommercial licence for the team’s code. |

Suggested disclosure at check-in. “Abbiamo studiato la sfida e preparato un’esercitazione pubblica prima dell’evento. Quella versione ha una cronologia separata. Vorremmo confermare quali materiali possiamo usare e quali parti dobbiamo sviluppare oggi per la consegna.”

[Beautiful Hack’s FAQ](https://go.codemotion.com/beautiful-hack-2026/) prohibits presenting previously developed code or prototypes. This is pre-event rehearsal material. Disclose it and follow the organizers’ direction about what can carry over to a submission.
