import type { Metadata } from "next";
import {
  LegalDocumentLayout,
  type LegalTocItem,
} from "@/components/legal/LegalDocumentLayout";
import {
  LEGAL_PUBLISHED_AT,
  TERMS_VERSION,
} from "@/components/legal/legal-config";
import { COMPANY } from "@/lib/company";

export const metadata: Metadata = {
  title: "Algemene voorwaarden — EuroDeck",
  description:
    "Algemene voorwaarden van EuroDeck (LN Capital B.V.) voor autobedrijven en transporteurs.",
};

const TOC: LegalTocItem[] = [
  { id: "artikel-1", label: "1. Wie wij zijn" },
  { id: "artikel-2", label: "2. Begrippen" },
  { id: "artikel-3", label: "3. Voor wie EuroDeck is" },
  { id: "artikel-4", label: "4. Account en controle" },
  { id: "artikel-5", label: "5. Abonnement en betaling" },
  { id: "artikel-6", label: "6. Hoe een rit tot stand komt" },
  { id: "artikel-7", label: "7. Annuleren van een rit" },
  { id: "artikel-8", label: "8. Plichten van het autobedrijf" },
  { id: "artikel-9", label: "9. Plichten van de transporteur" },
  { id: "artikel-10", label: "10. Volmacht en aanmelding bij het ophaaladres" },
  { id: "artikel-11", label: "11. Foto’s" },
  { id: "artikel-12", label: "12. Vrachtbrief (CMR)" },
  { id: "artikel-13", label: "13. Wat je van andere gebruikers ziet" },
  { id: "artikel-14", label: "14. Regels voor gebruik en meldingen" },
  { id: "artikel-15", label: "15. Blokkeren en stoppen" },
  { id: "artikel-16", label: "16. Beschikbaarheid" },
  { id: "artikel-17", label: "17. Aansprakelijkheid" },
  { id: "artikel-18", label: "18. Overmacht" },
  { id: "artikel-19", label: "19. Rechten op EuroDeck" },
  { id: "artikel-20", label: "20. Privacy" },
  { id: "artikel-21", label: "21. Wijzigingen" },
  { id: "artikel-22", label: "22. Recht en geschillen" },
];

const SECTION_CLASS =
  "mt-8 border-t border-[var(--border-subtle)] pt-6 scroll-mt-20";
const H2_CLASS = "text-[16px] font-semibold text-[var(--text-primary)] mb-3";
const OL_CLASS =
  "list-decimal pl-5 space-y-2 text-[14px] leading-relaxed text-[var(--text-primary)]";
const UL_CLASS =
  "list-disc pl-5 space-y-2 text-[14px] leading-relaxed text-[var(--text-primary)]";
const P_CLASS = "text-[14px] leading-relaxed text-[var(--text-primary)]";

export default function VoorwaardenPage() {
  return (
    <LegalDocumentLayout activeDoc="voorwaarden" toc={TOC}>
      <header className="space-y-3">
        <h1 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
          Algemene voorwaarden EuroDeck
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Versie {TERMS_VERSION}, geldig vanaf{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {LEGAL_PUBLISHED_AT}
          </strong>
        </p>
        <p className={P_CLASS}>
          EuroDeck brengt autobedrijven en transporteurs bij elkaar voor het
          vervoer van auto’s. Het vervoer spreken zij onderling af. In deze
          voorwaarden staat wat je van EuroDeck mag verwachten en wat wij van
          jou verwachten.
        </p>
      </header>

      <section id="artikel-1" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>1. Wie wij zijn</h2>
        <ol className={OL_CLASS}>
          <li>
            EuroDeck is een handelsnaam van {COMPANY.legal_name} (hierna: LN
            Capital, wij of ons).
          </li>
          <li>
            Onze gegevens:
            <div className="mt-3 overflow-x-auto rounded-[8px] border border-[var(--border-subtle)]">
              <table className="w-full min-w-[360px] border-collapse text-left text-[13px]">
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  <tr>
                    <th
                      scope="row"
                      className="w-40 whitespace-nowrap bg-[var(--bg-elevated)] px-3.5 py-2.5 font-medium text-[var(--text-secondary)]"
                    >
                      Adres
                    </th>
                    <td className="px-3.5 py-2.5 text-[var(--text-primary)]">
                      {COMPANY.street}, {COMPANY.postal_code} {COMPANY.city}
                    </td>
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="w-40 whitespace-nowrap bg-[var(--bg-elevated)] px-3.5 py-2.5 font-medium text-[var(--text-secondary)]"
                    >
                      KVK-nummer
                    </th>
                    <td className="px-3.5 py-2.5 tabular-nums text-[var(--text-primary)]">
                      {COMPANY.kvk_number}
                    </td>
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="w-40 whitespace-nowrap bg-[var(--bg-elevated)] px-3.5 py-2.5 font-medium text-[var(--text-secondary)]"
                    >
                      Btw-nummer
                    </th>
                    <td className="px-3.5 py-2.5 tabular-nums text-[var(--text-primary)]">
                      {COMPANY.vat_number}
                    </td>
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="w-40 whitespace-nowrap bg-[var(--bg-elevated)] px-3.5 py-2.5 font-medium text-[var(--text-secondary)]"
                    >
                      E-mail
                    </th>
                    <td className="px-3.5 py-2.5 text-[var(--text-primary)]">
                      <a
                        href={`mailto:${COMPANY.email}`}
                        className="text-[var(--accent-primary)] hover:underline underline-offset-2"
                      >
                        {COMPANY.email}
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <th
                      scope="row"
                      className="w-40 whitespace-nowrap bg-[var(--bg-elevated)] px-3.5 py-2.5 font-medium text-[var(--text-secondary)]"
                    >
                      Website
                    </th>
                    <td className="px-3.5 py-2.5 text-[var(--text-primary)]">
                      eurodeck.nl
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </li>
          <li>
            Je kunt ons via dit e-mailadres bereiken in het Nederlands en
            Engels. Dit is ook het contactpunt voor autoriteiten.
          </li>
        </ol>
      </section>

      <section id="artikel-2" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>2. Begrippen</h2>
        <ul className={UL_CLASS}>
          <li>
            <strong className="font-semibold">Autobedrijf:</strong> een bedrijf
            dat via EuroDeck een auto laat vervoeren. In de app heet dit een
            handelaar.
          </li>
          <li>
            <strong className="font-semibold">Transporteur:</strong> een bedrijf
            dat via EuroDeck vervoer aanbiedt of uitvoert, met zijn chauffeurs.
          </li>
          <li>
            <strong className="font-semibold">Gebruiker:</strong> ieder bedrijf
            met een account, en iedereen die namens dat bedrijf inlogt.
          </li>
          <li>
            <strong className="font-semibold">Abonnement:</strong> de
            overeenkomst waarmee een bedrijf EuroDeck tegen betaling gebruikt.
          </li>
          <li>
            <strong className="font-semibold">Rit:</strong> een vervoersopdracht
            die een autobedrijf op EuroDeck plaatst.
          </li>
          <li>
            <strong className="font-semibold">Match:</strong> het moment waarop
            een rit aan een transporteur is toegewezen (artikel 6).
          </li>
          <li>
            <strong className="font-semibold">Volmacht:</strong> de
            afhaalmachtiging waarmee een chauffeur een auto mag ophalen.
          </li>
        </ul>
      </section>

      <section id="artikel-3" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>3. Voor wie EuroDeck is</h2>
        <ol className={OL_CLASS}>
          <li>
            EuroDeck is alleen voor bedrijven. Consumenten mogen geen account
            aanmaken.
          </li>
          <li>
            Deze voorwaarden gelden voor elk gebruik van EuroDeck. Je gaat ermee
            akkoord als je een account aanmaakt.
          </li>
          <li>
            Voorwaarden van gebruikers gelden niet tegenover LN Capital.
            Gebruikers mogen onderling wel eigen voorwaarden afspreken.
          </li>
        </ol>
      </section>

      <section id="artikel-4" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>4. Account en controle</h2>
        <ol className={OL_CLASS}>
          <li>
            Je meldt je aan als autobedrijf of als transporteur. Je krijgt de
            functies die daarbij horen. Je vult juiste en volledige
            bedrijfsgegevens in en houdt ze actueel.
          </li>
          <li>
            Wie een account aanmaakt of gebruikt, moet het bedrijf mogen
            vertegenwoordigen.
          </li>
          <li>
            Je houdt je inloggegevens geheim. Wat via jouw account gebeurt,
            geldt als door jouw bedrijf gedaan, tenzij je misbruik direct hebt
            gemeld en het je niet te verwijten is.
          </li>
          <li>
            Bij het aanmelden lever je een recent bewijs van je bedrijf aan,
            zoals een KVK-uittreksel of een vergelijkbaar document uit je eigen
            land. Dat geldt voor autobedrijven en transporteurs. Je account
            werkt pas volledig nadat wij het hebben goedgekeurd. Wijzig je later
            je bedrijfsnaam, land, KVK-nummer of btw-nummer, dan controleren wij
            je account opnieuw. Van transporteurs mogen wij ook een vergunning
            en verzekeringsbewijs vragen.
          </li>
          <li>
            Onze controle is een momentopname en geen garantie. Gebruikers
            controleren zelf met wie zij zaken doen. Een autobedrijf controleert
            ook of een transporteur geschikt, bevoegd en verzekerd is.
          </li>
          <li>
            Wij mogen een account weigeren of een controle intrekken als daar
            een goede reden voor is. Wij vertellen je die reden.
          </li>
        </ol>
      </section>

      <section id="artikel-5" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>5. Abonnement en betaling</h2>
        <ol className={OL_CLASS}>
          <li>
            EuroDeck is een betaald abonnement, voor autobedrijven en voor
            transporteurs.
          </li>
          <li>
            Een autobedrijf betaalt € 99 per maand, of € 1.068 per jaar (€ 89
            per maand). Een transporteur betaalt € 39 per maand, of € 420 per
            jaar (€ 35 per maand). Deze prijzen zijn exclusief btw. Je ziet jouw
            prijs voordat je het abonnement bevestigt.
          </li>
          <li>
            Je kunt EuroDeck eerst 30 dagen gratis proberen. De proefperiode
            begint zodra je account is goedgekeurd en geldt één keer per
            bedrijf. De proefperiode stopt vanzelf. Je betaalt pas als je daarna
            zelf een abonnement kiest.
          </li>
          <li>
            Het abonnement begint op de dag die wij bevestigen, maar nooit
            voordat je account is goedgekeurd. Een maandabonnement loopt steeds
            een maand door, tot je opzegt. Een jaarabonnement loopt een jaar.
            Daarna loopt het per maand door voor de maandprijs, tot je opzegt.
          </li>
          <li>
            Je kunt opzeggen per e-mail, met een opzegtermijn van één maand. Een
            jaarabonnement kun je op zijn vroegst laten stoppen aan het einde
            van het jaar. Tot de einddatum houd je toegang.
          </li>
          <li>
            Je betaalt vooraf, per maand of per jaar, via automatische incasso.
            Je geeft ons daarvoor een machtiging. Minstens 5 dagen voor elke
            incasso laten wij je het bedrag en de datum weten, bijvoorbeeld op
            de factuur.
          </li>
          <li>
            Lukt een incasso niet of wordt het bedrag teruggeboekt, dan sturen
            wij een herinnering om binnen 14 dagen alsnog te betalen. Doe je dat
            niet, dan mogen wij je toegang tijdelijk stoppen en de wettelijke
            handelsrente en incassokosten rekenen.
          </li>
          <li>
            Een prijsverhoging mailen wij minstens 30 dagen van tevoren. Je kunt
            dan opzeggen tot de dag waarop de nieuwe prijs ingaat, ook als je
            opzegtermijn langer is.
          </li>
          <li>
            Voor een deel van een betaalde maand of een betaald jaar geven wij
            geen geld terug, behalve als wij het abonnement beëindigen zonder
            dat jij iets fout hebt gedaan.
          </li>
          <li>
            Het abonnement staat los van de prijs van een rit. Wij rekenen geen
            commissie over ritten. Het autobedrijf en de transporteur regelen de
            betaling van ritten onderling. EuroDeck ontvangt of verwerkt
            daarvoor geen geld.
          </li>
        </ol>
      </section>

      <section id="artikel-6" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>6. Hoe een rit tot stand komt</h2>
        <ol className={OL_CLASS}>
          <li>
            Een autobedrijf plaatst een rit met een vaste prijs of vraagt om
            biedingen.
          </li>
          <li>
            <strong className="font-semibold">Vaste prijs:</strong> de match
            ontstaat zodra een transporteur de rit accepteert.
          </li>
          <li>
            <strong className="font-semibold">Bieden:</strong> de match ontstaat
            zodra het autobedrijf een bod accepteert. Andere openstaande
            biedingen op die rit vervallen dan.
          </li>
          <li>
            Een bod is bindend zolang het openstaat. Een transporteur kan een
            bod niet wijzigen, maar wel intrekken zolang het niet is
            geaccepteerd.
          </li>
          <li>
            Door de match ontstaat een vervoersovereenkomst tussen het
            autobedrijf en de transporteur. LN Capital is daarbij geen partij en
            treedt niet op als vervoerder of expediteur.
          </li>
          <li>
            Prijzen tussen gebruikers zijn exclusief btw, tenzij zij iets anders
            afspreken.
          </li>
        </ol>
      </section>

      <section id="artikel-7" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>7. Annuleren van een rit</h2>
        <ol className={OL_CLASS}>
          <li>
            Een autobedrijf kan een rit in EuroDeck annuleren totdat de auto is
            geladen.
          </li>
          <li>
            Kan een transporteur een rit na de match niet uitvoeren, dan meldt
            hij dat direct aan het autobedrijf.
          </li>
          <li>
            Of na de match kosten of schade vergoed moeten worden, volgt uit de
            afspraken tussen de gebruikers en uit de wet.
          </li>
        </ol>
      </section>

      <section id="artikel-8" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>8. Plichten van het autobedrijf</h2>
        <p className={`${P_CLASS} mb-2`}>Het autobedrijf:</p>
        <ol className={OL_CLASS}>
          <li>
            mag de auto laten vervoeren en geeft juiste gegevens over de auto,
            zoals maten, gewicht, schade en of de auto rijdt;
          </li>
          <li>
            geeft juiste adressen, tijden, contactgegevens en ophaalcodes door;
          </li>
          <li>
            zorgt dat de auto klaarstaat en dat de chauffeur hem mag meenemen;
          </li>
          <li>betaalt de afgesproken prijs aan de transporteur.</li>
        </ol>
      </section>

      <section id="artikel-9" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>9. Plichten van de transporteur</h2>
        <p className={`${P_CLASS} mb-2`}>De transporteur:</p>
        <ol className={OL_CLASS}>
          <li>
            heeft alle vergunningen die voor de rit nodig zijn, zoals een
            Eurovergunning of een gelijkwaardige vergunning uit het eigen land;
          </li>
          <li>
            heeft een vervoerdersverzekering die past bij de waarde van de
            vervoerde auto’s, en laat op verzoek een bewijs zien;
          </li>
          <li>
            gebruikt geschikt materieel en bevoegde chauffeurs, en houdt zich
            aan de regels voor rijtijden, lading en verkeer;
          </li>
          <li>
            geeft een rit alleen door aan een ander bedrijf als het autobedrijf
            dat vooraf goedkeurt;
          </li>
          <li>
            houdt zijn beschikbaarheid, locatie en vrije plekken op de kaart
            juist.
          </li>
        </ol>
      </section>

      <section id="artikel-10" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>
          10. Volmacht en aanmelding bij het ophaaladres
        </h2>
        <ol className={OL_CLASS}>
          <li>
            Het autobedrijf kan na de match in EuroDeck een volmacht maken of
            een eigen volmacht als PDF uploaden. Het autobedrijf is
            verantwoordelijk voor de inhoud.
          </li>
          <li>
            Een volmacht die in EuroDeck is gemaakt, geldt tot de datum die erop
            staat. Het autobedrijf kan hem eerder intrekken.
          </li>
          <li>
            Op een volmacht die in EuroDeck is gemaakt, staat een QR-code. Wie
            die scant, ziet of de volmacht nog geldig is. Een geüploade volmacht
            heeft geen QR-code van EuroDeck.
          </li>
          <li>
            De QR-controle vervangt geen controle van de identiteit van de
            chauffeur. Die gebeurt op het ophaaladres.
          </li>
          <li>
            Een kopie van een identiteitsbewijs, een BSN of een volledig
            documentnummer mag je niet in EuroDeck zetten.
          </li>
          <li>
            Een aanmelding bij een ophaaladres is een bericht. Wij garanderen
            niet dat het ophaaladres die leest of accepteert.
          </li>
        </ol>
      </section>

      <section id="artikel-11" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>11. Foto’s</h2>
        <ol className={OL_CLASS}>
          <li>
            De transporteur maakt bij het laden en bij het afleveren de foto’s
            waar EuroDeck om vraagt. Zonder die foto’s kan de status niet worden
            aangepast.
          </li>
          <li>
            De foto’s laten de zichtbare staat van de auto zien. Zichtbare
            schade legt de transporteur direct vast.
          </li>
          <li>
            Gebruikers mogen de foto’s van een rit gebruiken om die rit af te
            handelen, ook bij schade of een geschil.
          </li>
          <li>
            Je zorgt dat er zo min mogelijk mensen en privéspullen op de foto’s
            staan.
          </li>
        </ol>
      </section>

      <section id="artikel-12" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>12. Vrachtbrief (CMR)</h2>
        <ol className={OL_CLASS}>
          <li>
            EuroDeck maakt op dit moment geen digitale CMR. Gebruikers zorgen
            zelf voor de vereiste vrachtbrief, op papier of via een andere
            dienst.
          </li>
          <li>
            De volmacht, foto’s en statusmeldingen in EuroDeck vervangen de
            vrachtbrief niet.
          </li>
        </ol>
      </section>

      <section id="artikel-13" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>13. Wat je van andere gebruikers ziet</h2>
        <ol className={OL_CLASS}>
          <li>
            EuroDeck is zo ingericht dat een autobedrijf geen ritten of auto’s
            van andere autobedrijven ziet.
          </li>
          <li>
            Een gecontroleerde transporteur ziet op de kaart welke autobedrijven
            een open rit hebben, met de bedrijfsnaam, de ophaalplaats en het
            aantal open ritten. Het punt op de kaart is bij benadering. Van een
            open rit ziet hij onder meer het merk en model, de maten, de prijs,
            de tijden en de plaats van ophalen en afleveren. Het precieze
            ophaal- en afleveradres, het kenteken en de contactgegevens ziet
            alleen de gekozen transporteur, na de match.
          </li>
          <li>
            De beschikbaarheid die een transporteur op de kaart zet, is
            zichtbaar voor alle goedgekeurde gebruikers.
          </li>
          <li>
            Gegevens van andere gebruikers gebruik je alleen om een rit af te
            spreken en uit te voeren. Je mag ze niet verzamelen, doorverkopen
            of voor ongevraagde reclame gebruiken.
          </li>
        </ol>
      </section>

      <section id="artikel-14" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>14. Regels voor gebruik en meldingen</h2>
        <ol className={OL_CLASS}>
          <li>
            Je gebruikt EuroDeck niet voor iets dat verboden, misleidend of
            schadelijk is. Je plaatst geen neprit of nepbod en probeert de
            beveiliging niet te omzeilen.
          </li>
          <li>
            Je hebt het recht om te gebruiken wat je uploadt. Je geeft ons
            toestemming om het op te slaan en te tonen voor zover dat nodig is
            om EuroDeck te laten werken.
          </li>
          <li>
            Zie je iets dat volgens jou illegaal is of tegen deze voorwaarden
            ingaat? Meld het via het e-mailadres in artikel 1. Zet erbij om
            welke rit, gebruiker of welk document het gaat en wat er mis is.
          </li>
          <li>
            Een medewerker beoordeelt elke melding zorgvuldig. Je krijgt bericht
            van ons besluit.
          </li>
        </ol>
      </section>

      <section id="artikel-15" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>15. Blokkeren en stoppen</h2>
        <ol className={OL_CLASS}>
          <li>
            Je kunt je abonnement opzeggen volgens artikel 5. Lopende ritten
            handel je nog af.
          </li>
          <li>
            Wij mogen inhoud verwijderen of een account beperken, blokkeren of
            sluiten bij:
            <ul className="mt-2 list-disc pl-5 space-y-1.5">
              <li>overtreding van deze voorwaarden of de wet;</li>
              <li>
                onjuiste gegevens, fraude of een vermoeden daarvan met een
                concrete aanleiding;
              </li>
              <li>
                een risico voor andere gebruikers of voor de veiligheid van
                EuroDeck.
              </li>
            </ul>
          </li>
          <li>
            Wij leggen uit wat wij doen en waarom, tenzij de wet dat verbiedt.
            Waar dat redelijk is, waarschuwen wij eerst.
          </li>
          <li>
            Ben je het er niet mee eens, mail ons dan binnen 6 maanden. Iemand
            kijkt opnieuw naar het besluit en reageert binnen 14 dagen.
          </li>
          <li>
            Willen wij helemaal met EuroDeck stoppen, dan laten wij dat minstens
            30 dagen van tevoren weten. Je kunt je gegevens in die tijd
            opvragen.
          </li>
        </ol>
      </section>

      <section id="artikel-16" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>16. Beschikbaarheid</h2>
        <ol className={OL_CLASS}>
          <li>
            Wij doen ons best om EuroDeck goed en veilig te laten werken, maar
            garanderen niet dat het altijd en zonder fouten werkt.
          </li>
          <li>
            Kaarten, afstanden, voertuiggegevens van de RDW en gegevens van
            ophaaladressen komen deels van anderen en kunnen fouten bevatten.
            Controleer belangrijke gegevens zelf.
          </li>
          <li>
            Wij mogen EuroDeck aanpassen. Verdwijnt een belangrijk onderdeel,
            dan laten wij dat op tijd weten.
          </li>
        </ol>
      </section>

      <section id="artikel-17" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>17. Aansprakelijkheid</h2>
        <ol className={OL_CLASS}>
          <li>
            LN Capital is niet aansprakelijk voor de uitvoering van ritten
            tussen gebruikers. Denk aan schade aan of verlies van een auto,
            vertraging, niet betalen of een ongeldige vergunning.
          </li>
          <li>
            Is LN Capital toch aansprakelijk, dan alleen voor directe schade.
            Gevolgschade, gemiste winst en bedrijfsschade vergoeden wij niet.
          </li>
          <li>
            De vergoeding is maximaal het bedrag dat onze verzekeraar in dat
            geval uitkeert. Keert de verzekeraar niets uit, dan is het maximum
            het bedrag dat je in de 12 maanden ervoor voor EuroDeck hebt
            betaald, of € 500 als dat hoger is.
          </li>
          <li>
            Deze grenzen gelden niet bij opzet of bewuste roekeloosheid van LN
            Capital of zijn leiding, en ook niet waar de wet een beperking
            verbiedt.
          </li>
          <li>
            Meld schade zo snel mogelijk. Een claim tegen LN Capital vervalt 1
            jaar nadat je de schade kende of had kunnen kennen.
          </li>
          <li>
            Krijgt LN Capital een claim van een ander doordat jij deze
            voorwaarden of de wet hebt overtreden, dan vergoed je de schade en
            redelijke kosten die daaruit volgen.
          </li>
        </ol>
      </section>

      <section id="artikel-18" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>18. Overmacht</h2>
        <p className={P_CLASS}>
          Kunnen wij een afspraak niet nakomen door iets waar wij geen invloed
          op hebben, zoals een storing bij een leverancier, dan hoeven wij dat
          niet te doen zolang die situatie duurt.
        </p>
      </section>

      <section id="artikel-19" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>19. Rechten op EuroDeck</h2>
        <p className={P_CLASS}>
          De software, het ontwerp en de naam EuroDeck zijn van LN Capital of
          zijn leveranciers. Je mag EuroDeck gebruiken zolang je een account
          hebt. Kopiëren, namaken of automatisch uitlezen mag niet zonder onze
          schriftelijke toestemming, behalve waar de wet dat toestaat.
        </p>
      </section>

      <section id="artikel-20" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>20. Privacy</h2>
        <ol className={OL_CLASS}>
          <li>
            In onze privacyverklaring staat hoe wij met persoonsgegevens omgaan.
          </li>
          <li>
            Voer je gegevens van anderen in, zoals een chauffeur of
            contactpersoon, dan zorg je dat dit mag en dat zij het weten.
          </li>
        </ol>
      </section>

      <section id="artikel-21" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>21. Wijzigingen</h2>
        <ol className={OL_CLASS}>
          <li>
            Wij mogen deze voorwaarden wijzigen. Belangrijke wijzigingen mailen
            wij minstens 30 dagen van tevoren.
          </li>
          <li>
            Ga je niet akkoord, dan kun je opzeggen tot de ingangsdatum, ook als
            je opzegtermijn langer is. Voor een rit met een match blijven de
            oude voorwaarden gelden.
          </li>
        </ol>
      </section>

      <section id="artikel-22" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>22. Recht en geschillen</h2>
        <ol className={OL_CLASS}>
          <li>Op deze voorwaarden geldt Nederlands recht.</li>
          <li>
            Heb je een klacht, mail die dan eerst naar het adres in artikel 1.
            Wij reageren binnen 14 dagen.
          </li>
          <li>
            Komen wij er samen niet uit, dan beslist de rechtbank van het gebied
            waar LN Capital is gevestigd.
          </li>
          <li>
            Is een deel van deze voorwaarden ongeldig, dan blijft de rest
            gelden.
          </li>
          <li>Bij verschil tussen vertalingen geldt de Nederlandse tekst.</li>
        </ol>
      </section>
    </LegalDocumentLayout>
  );
}
