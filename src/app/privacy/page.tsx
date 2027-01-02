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
  title: "Privacyverklaring — EuroDeck",
  description:
    "Privacyverklaring van EuroDeck (LN Capital B.V.) over hoe wij met persoonsgegevens omgaan.",
};

const TOC: LegalTocItem[] = [
  { id: "artikel-1", label: "1. Wie verantwoordelijk is" },
  { id: "artikel-2", label: "2. Over wie wij gegevens hebben" },
  { id: "artikel-3", label: "3. Welke gegevens wij gebruiken en waarom" },
  { id: "artikel-4", label: "4. Locatie van chauffeurs" },
  { id: "artikel-5", label: "5. Wat je niet in EuroDeck mag zetten" },
  { id: "artikel-6", label: "6. Wie gegevens kan zien" },
  { id: "artikel-7", label: "7. Bedrijven die ons helpen" },
  { id: "artikel-8", label: "8. Gegevens buiten Europa" },
  { id: "artikel-9", label: "9. Hoelang wij gegevens bewaren" },
  { id: "artikel-10", label: "10. Cookies en opslag op je apparaat" },
  { id: "artikel-11", label: "11. Beveiliging" },
  { id: "artikel-12", label: "12. Automatische besluiten" },
  { id: "artikel-13", label: "13. Jouw rechten" },
  { id: "artikel-14", label: "14. Wijzigingen" },
];

const SECTION_CLASS =
  "mt-8 border-t border-[var(--border-subtle)] pt-6 scroll-mt-20";
const H2_CLASS = "text-[16px] font-semibold text-[var(--text-primary)] mb-3";
const UL_CLASS =
  "list-disc pl-5 space-y-2 text-[14px] leading-relaxed text-[var(--text-primary)]";
const P_CLASS = "text-[14px] leading-relaxed text-[var(--text-primary)]";
const TABLE_WRAPPER_CLASS =
  "overflow-x-auto rounded-[8px] border border-[var(--border-subtle)]";
const TH_CLASS =
  "bg-[var(--bg-elevated)] px-3.5 py-2.5 text-left text-[12px] font-semibold text-[var(--text-secondary)]";
const TD_CLASS =
  "px-3.5 py-2.5 align-top text-[13px] leading-relaxed text-[var(--text-primary)]";

export default function PrivacyPage() {
  return (
    <LegalDocumentLayout activeDoc="privacy" toc={TOC}>
      <header className="space-y-3">
        <h1 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
          Privacyverklaring EuroDeck
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Versie {TERMS_VERSION}, geldig vanaf{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            {LEGAL_PUBLISHED_AT}
          </strong>
        </p>
        <p className={P_CLASS}>
          EuroDeck gebruikt persoonsgegevens om autobedrijven en transporteurs
          ritten te laten afspreken en uitvoeren. Wij verkopen geen gegevens,
          tonen geen advertenties en volgen je niet op andere websites.
        </p>
      </header>

      <section id="artikel-1" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>1. Wie verantwoordelijk is</h2>
        <div className="space-y-3">
          <p className={P_CLASS}>
            EuroDeck (eurodeck.nl) is een handelsnaam van {COMPANY.legal_name},{" "}
            {COMPANY.street}, {COMPANY.postal_code} {COMPANY.city}, KVK{" "}
            <span className="tabular-nums">{COMPANY.kvk_number}</span>. LN
            Capital is verantwoordelijk voor de verwerking die in deze
            verklaring staat. Vragen of verzoeken stuur je naar{" "}
            <a
              href={`mailto:${COMPANY.email}`}
              className="text-[var(--accent-primary)] hover:underline underline-offset-2"
            >
              {COMPANY.email}
            </a>
            .
          </p>
          <p className={P_CLASS}>
            Het autobedrijf en de transporteur zijn zelf verantwoordelijk voor
            wat zij buiten EuroDeck met gegevens doen, bijvoorbeeld in hun eigen
            administratie.
          </p>
        </div>
      </section>

      <section id="artikel-2" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>2. Over wie wij gegevens hebben</h2>
        <ul className={UL_CLASS}>
          <li>
            Mensen die namens een autobedrijf of transporteur een account
            gebruiken.
          </li>
          <li>Chauffeurs die op een volmacht of aanmelding staan.</li>
          <li>Contactpersonen op een ophaal- of afleveradres.</li>
          <li>Ontvangers van e-mails die via EuroDeck worden verstuurd.</li>
        </ul>
        <p className={`${P_CLASS} mt-3`}>
          Heb je zelf geen account, dan kregen wij je gegevens van het
          autobedrijf of de transporteur die de rit regelt.
        </p>
      </section>

      <section id="artikel-3" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>3. Welke gegevens wij gebruiken en waarom</h2>
        <div className={TABLE_WRAPPER_CLASS}>
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th scope="col" className={TH_CLASS}>
                  Gegevens
                </th>
                <th scope="col" className={TH_CLASS}>
                  Waarvoor
                </th>
                <th scope="col" className={TH_CLASS}>
                  Grondslag
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">Account:</strong>{" "}
                  bedrijfsnaam, naam contactpersoon, e-mail, telefoon, adres,
                  KVK- en btw-nummer, versleuteld opgeslagen wachtwoord, soort
                  account, wanneer je je updates voor het laatst bekeek
                </td>
                <td className={TD_CLASS}>
                  Inloggen, contact, controle van bedrijven
                </td>
                <td className={TD_CLASS}>
                  Overeenkomst en gerechtvaardigd belang
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">
                    Bewijs van je bedrijf:
                  </strong>{" "}
                  KVK-uittreksel of vergelijkbaar document, met de namen en
                  gegevens die erop staan. Bij transporteurs soms ook een
                  vergunning of verzekeringsbewijs
                </td>
                <td className={TD_CLASS}>
                  Controleren of het bedrijf echt bestaat en of jij het mag
                  vertegenwoordigen, en fraude voorkomen
                </td>
                <td className={TD_CLASS}>Gerechtvaardigd belang</td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">Abonnement:</strong>{" "}
                  factuurgegevens, rekeningnummer (IBAN), naam van de
                  rekeninghouder, incassomachtiging, bedragen, betaalstatus
                </td>
                <td className={TD_CLASS}>
                  Factureren, het abonnement incasseren, betalingen bijhouden,
                  belastingadministratie
                </td>
                <td className={TD_CLASS}>
                  Overeenkomst, gerechtvaardigd belang en wettelijke plicht
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">
                    Standaardhandtekening
                  </strong>
                  , als je die toevoegt
                </td>
                <td className={TD_CLASS}>Op een volmacht zetten</td>
                <td className={TD_CLASS}>
                  Overeenkomst en gerechtvaardigd belang
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">
                    Beschikbaarheid van een transporteur:
                  </strong>{" "}
                  naam, bedrijf, locatie, bestemming, vertrek- en aankomstdatum,
                  vrije plekken, kenteken vrachtwagen, opmerking
                </td>
                <td className={TD_CLASS}>
                  Tonen op de kaart, zodat autobedrijven vervoer vinden
                </td>
                <td className={TD_CLASS}>
                  Overeenkomst en gerechtvaardigd belang
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">Adresboek:</strong> namen,
                  adressen en notities die je zelf opslaat of inlaadt
                </td>
                <td className={TD_CLASS}>Adressen opnieuw gebruiken</td>
                <td className={TD_CLASS}>
                  Overeenkomst en gerechtvaardigd belang
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">Rit:</strong> kenteken,
                  chassisnummer en kenmerken van de auto, adressen,
                  contactpersonen, ophaalcode, tijden, prijs, instructies
                </td>
                <td className={TD_CLASS}>De rit afspreken en uitvoeren</td>
                <td className={TD_CLASS}>
                  Overeenkomst en gerechtvaardigd belang
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">Biedingen:</strong> prijs,
                  voorgestelde tijd, bericht
                </td>
                <td className={TD_CLASS}>Een transporteur kiezen</td>
                <td className={TD_CLASS}>
                  Overeenkomst en gerechtvaardigd belang
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">Foto’s van de auto:</strong>{" "}
                  foto, tijdstip, opmerking en, als je dat toestaat, de locatie
                </td>
                <td className={TD_CLASS}>
                  De staat van de auto vastleggen bij laden en afleveren
                </td>
                <td className={TD_CLASS}>Gerechtvaardigd belang</td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">
                    Volmacht en aanmelding:
                  </strong>{" "}
                  naam chauffeur, kenteken vrachtwagen, korte notitie over de
                  ID-controle, geüploade PDF, aantal en laatste tijdstip van
                  QR-controles
                </td>
                <td className={TD_CLASS}>De auto veilig laten ophalen</td>
                <td className={TD_CLASS}>Gerechtvaardigd belang</td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">E-mails:</strong> adres,
                  inhoud en of het versturen is gelukt
                </td>
                <td className={TD_CLASS}>
                  Berichten over ritten, documenten en inloggen
                </td>
                <td className={TD_CLASS}>
                  Overeenkomst en gerechtvaardigd belang
                </td>
              </tr>
              <tr>
                <td className={TD_CLASS}>
                  <strong className="font-semibold">
                    Technische gegevens:
                  </strong>{" "}
                  IP-adres, browser, tijdstip, foutmeldingen
                </td>
                <td className={TD_CLASS}>
                  EuroDeck laten werken, beveiligen en fouten oplossen
                </td>
                <td className={TD_CLASS}>Gerechtvaardigd belang</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-4 space-y-3">
          <p className={P_CLASS}>
            <strong className="font-semibold">Overeenkomst</strong> gebruiken
            wij als grondslag als jij zelf de contractpartij bent, bijvoorbeeld
            met een eenmanszaak. Werk je voor een bedrijf, dan is de grondslag
            ons gerechtvaardigd belang en dat van de gebruikers: ritten veilig
            en aantoonbaar laten verlopen. Moeten wij gegevens bewaren of
            afgeven van de wet, dan is die wettelijke plicht de grondslag.
          </p>
          <p className={P_CLASS}>
            Zonder de verplichte accountgegevens kun je geen account gebruiken.
            Zonder de verplichte ritgegevens kan een rit niet worden geplaatst.
          </p>
        </div>
      </section>

      <section id="artikel-4" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>4. Locatie van chauffeurs</h2>
        <ul className={UL_CLASS}>
          <li>
            EuroDeck volgt chauffeurs niet doorlopend. De locatie wordt alleen
            opgehaald als de gebruiker daar zelf op tikt, en bij het maken van
            een foto als de telefoon daar toestemming voor heeft.
          </li>
          <li>
            Je kunt voor de kaart ook met de hand een plaats kiezen. Dan is geen
            toegang tot de locatie van je telefoon nodig.
          </li>
          <li>
            De transporteur kiest hoelang de beschikbaarheid op de kaart staat:
            12, 24 of 48 uur. Vult hij een vertrek- of aankomstdatum in, dan kan
            dat langer zijn, tot maximaal 60 dagen. Daarna is de beschikbaarheid
            niet meer zichtbaar voor anderen.
          </li>
          <li>
            Toegang tot je locatie zet je uit in de instellingen van je telefoon
            of browser.
          </li>
          <li>
            Werkgevers moeten hun chauffeurs vooraf vertellen dat zij EuroDeck
            gebruiken en waarvoor.
          </li>
        </ul>
      </section>

      <section id="artikel-5" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>5. Wat je niet in EuroDeck mag zetten</h2>
        <p className={P_CLASS}>
          Wij vragen niet om een BSN, een kopie van een identiteitsbewijs of een
          volledig documentnummer, en willen die ook niet ontvangen. Zien wij
          zulke gegevens toch, dan verwijderen wij ze. Stuur als bewijs van je
          bedrijf dus alleen een bedrijfsdocument, en maak privégegevens die wij
          niet nodig hebben onleesbaar.
        </p>
      </section>

      <section id="artikel-6" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>6. Wie gegevens kan zien</h2>
        <div className={TABLE_WRAPPER_CLASS}>
          <table className="w-full min-w-[520px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th scope="col" className={`${TH_CLASS} w-1/3`}>
                  Wie
                </th>
                <th scope="col" className={TH_CLASS}>
                  Wat
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Andere autobedrijven
                </td>
                <td className={TD_CLASS}>
                  Geen ritten, auto’s of locaties van jouw autobedrijf
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Alle goedgekeurde gebruikers
                </td>
                <td className={TD_CLASS}>
                  De beschikbaarheid die een transporteur op de kaart zet:
                  bedrijf, naam, locatie, bestemming, vertrek- en aankomstdatum,
                  vrije plekken, kenteken van de vrachtwagen en opmerking
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Gecontroleerde transporteurs
                </td>
                <td className={TD_CLASS}>
                  Op de kaart welke autobedrijven een open rit hebben, met de
                  bedrijfsnaam, de ophaalplaats bij benadering en het aantal
                  open ritten. Van open ritten: gegevens van de auto, prijs,
                  tijden en plaats van ophalen en afleveren. Geen precies
                  ophaal- of afleveradres, kenteken, chassisnummer of
                  contactpersoon
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Het autobedrijf en de transporteur van een rit, na de match
                </td>
                <td className={TD_CLASS}>
                  Alle gegevens van die rit en elkaars bedrijfs- en
                  contactgegevens
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>Het ophaaladres</td>
                <td className={TD_CLASS}>
                  De aanmelding en de volmacht die een gebruiker verstuurt
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Iedereen met de QR-code van een volmacht
                </td>
                <td className={TD_CLASS}>
                  De status van de volmacht, de namen van de bedrijven en
                  chauffeur, het kenteken van auto en vrachtwagen, de laatste 6
                  tekens van het chassisnummer, de ophaalplaats en de notitie
                  over de ID-controle
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>Alleen jij</td>
                <td className={TD_CLASS}>
                  Je adresboek. Andere gebruikers zien het niet
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Medewerkers die aan EuroDeck werken
                </td>
                <td className={TD_CLASS}>
                  Wat nodig is voor controle, hulp, facturen, beveiliging en
                  beheer
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={`${P_CLASS} mt-4`}>
          Wij geven gegevens verder alleen aan een overheid of andere partij als
          de wet dat verplicht, of als het nodig is bij een geschil of fraude.
        </p>
      </section>

      <section id="artikel-7" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>7. Bedrijven die ons helpen</h2>
        <div className={TABLE_WRAPPER_CLASS}>
          <table className="w-full min-w-[560px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th scope="col" className={TH_CLASS}>
                  Bedrijf
                </th>
                <th scope="col" className={TH_CLASS}>
                  Wat het doet
                </th>
                <th scope="col" className={TH_CLASS}>
                  Waar
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr>
                <td className={`${TD_CLASS} font-medium`}>Supabase</td>
                <td className={TD_CLASS}>
                  Database, inloggen en opslag van foto’s en documenten
                </td>
                <td className={TD_CLASS}>
                  Opslag in Ierland. Hulp en beheer kunnen vanuit Singapore en
                  de Verenigde Staten plaatsvinden
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>Vercel</td>
                <td className={TD_CLASS}>De website en app draaien</td>
                <td className={TD_CLASS}>
                  Verwerking door onze app in Ierland. Technische gegevens
                  kunnen in de Verenigde Staten en andere landen worden verwerkt
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>Mapbox</td>
                <td className={TD_CLASS}>
                  Kaarten tonen en adressen zoeken. Mapbox ontvangt je IP-adres,
                  het deel van de kaart dat je bekijkt en het adres of de
                  locatie die je opzoekt
                </td>
                <td className={TD_CLASS}>Verenigde Staten</td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>Resend</td>
                <td className={TD_CLASS}>E-mails versturen</td>
                <td className={TD_CLASS}>Verenigde Staten</td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Onze bank, betaaldienst en boekhoudprogramma
                </td>
                <td className={TD_CLASS}>
                  Facturen en incasso van het abonnement
                </td>
                <td className={TD_CLASS}>
                  Mail ons voor de namen en landen
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={`${P_CLASS} mt-4`}>
          Voertuiggegevens halen wij op bij de RDW. Daarvoor sturen wij alleen
          het kenteken van de auto naar de open data van de RDW, niet jouw naam
          of account.
        </p>
      </section>

      <section id="artikel-8" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>8. Gegevens buiten Europa</h2>
        <p className={P_CLASS}>
          Worden gegevens buiten de Europese Economische Ruimte verwerkt, dan
          gebeurt dat op basis van het EU-VS-gegevensbeschermingskader (Data
          Privacy Framework) of de modelcontracten van de Europese Commissie.
          Mail ons als je hier een kopie van of meer uitleg over wilt.
        </p>
      </section>

      <section id="artikel-9" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>9. Hoelang wij gegevens bewaren</h2>
        <div className={TABLE_WRAPPER_CLASS}>
          <table className="w-full min-w-[520px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th scope="col" className={`${TH_CLASS} w-2/5`}>
                  Gegevens
                </th>
                <th scope="col" className={TH_CLASS}>
                  Bewaartijd
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Account, standaardhandtekening en adresboek
                </td>
                <td className={TD_CLASS}>
                  Zolang het account bestaat, daarna maximaal 3 maanden
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Bewijs van je bedrijf
                </td>
                <td className={TD_CLASS}>
                  Maximaal 30 dagen na onze goedkeuring of afwijzing. Nemen wij
                  geen besluit, dan maximaal 90 dagen na het uploaden. Na een
                  besluit bewaren wij bij het account alleen de uitkomst, de
                  datum, de reden van een afwijzing en wie de controle deed
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Account zonder abonnement dat niet meer wordt gebruikt
                </td>
                <td className={TD_CLASS}>
                  2 jaar na de laatste keer inloggen. Wij mailen je voordat wij
                  het verwijderen
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Beschikbaarheid en locatie op de kaart
                </td>
                <td className={TD_CLASS}>
                  Maximaal 30 dagen nadat de beschikbaarheid is verlopen
                </td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Rit met een match, met foto’s, biedingen, volmacht en
                  aanmeldingen
                </td>
                <td className={TD_CLASS}>3 jaar na aflevering of annulering</td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Rit zonder match, met biedingen
                </td>
                <td className={TD_CLASS}>1 jaar na de laatste wijziging</td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Verstuurde e-mails bij Resend
                </td>
                <td className={TD_CLASS}>30 dagen</td>
              </tr>
              <tr>
                <td className={`${TD_CLASS} font-medium`}>
                  Facturen, betalingen en incassomachtiging van het abonnement
                </td>
                <td className={TD_CLASS}>
                  7 jaar, vanwege de wettelijke bewaarplicht
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 space-y-3">
          <p className={P_CLASS}>
            Voor ritten kiezen wij 3 jaar, omdat een claim over internationaal
            vervoer in ernstige gevallen tot 3 jaar later kan komen. Loopt er
            een geschil, dan bewaren wij de gegevens die daarvoor nodig zijn tot
            het klaar is. In back-ups kunnen verwijderde gegevens nog korte tijd
            voorkomen.
          </p>
          <p className={P_CLASS}>
            Stopt een gebruiker terwijl een rit nog bewaard moet blijven, dan
            houden wij alleen de gegevens die bij die rit horen.
          </p>
        </div>
      </section>

      <section id="artikel-10" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>10. Cookies en opslag op je apparaat</h2>
        <p className={`${P_CLASS} mb-2`}>
          EuroDeck gebruikt alleen wat nodig is om te werken:
        </p>
        <ul className={UL_CLASS}>
          <li>een cookie om je ingelogd te houden;</li>
          <li>
            je keuzes op je eigen apparaat, zoals een licht of donker scherm en
            of je een melding hebt weggeklikt.
          </li>
        </ul>
        <p className={`${P_CLASS} mt-3`}>
          Wij gebruiken geen cookies voor advertenties of bezoekersstatistieken.
          Daarom vragen wij geen toestemming met een cookiemelding.
        </p>
      </section>

      <section id="artikel-11" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>11. Beveiliging</h2>
        <p className={P_CLASS}>
          Verbindingen met EuroDeck zijn versleuteld. Per gebruiker is ingesteld
          welke gegevens zichtbaar zijn. Foto’s en documenten staan in een
          afgesloten opslag en zijn alleen te openen via tijdelijke links. Is er
          een datalek met risico voor jou, dan melden wij dat zoals de wet
          voorschrijft.
        </p>
      </section>

      <section id="artikel-12" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>12. Automatische besluiten</h2>
        <p className={P_CLASS}>
          EuroDeck neemt geen besluiten over mensen zonder dat er iemand naar
          kijkt. Een medewerker controleert nieuwe bedrijven, en het autobedrijf
          kiest zelf een bod.
        </p>
      </section>

      <section id="artikel-13" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>13. Jouw rechten</h2>
        <p className={`${P_CLASS} mb-2`}>Je kunt ons vragen om:</p>
        <ul className={UL_CLASS}>
          <li>je gegevens te bekijken, te verbeteren of te verwijderen;</li>
          <li>het gebruik ervan te beperken;</li>
          <li>
            je gegevens in een bruikbaar bestand te ontvangen, als de wet dat
            recht geeft.
          </li>
        </ul>
        <div className="mt-3 space-y-3">
          <p className={P_CLASS}>
            <strong className="font-semibold">Je kunt ook bezwaar maken</strong>{" "}
            tegen gebruik op basis van ons gerechtvaardigd belang. Wij stoppen
            dan, tenzij wij zwaarwegende redenen hebben om door te gaan.
          </p>
          <p className={P_CLASS}>
            Mail je verzoek naar het adres in artikel 1. Wij reageren binnen een
            maand en kunnen je vragen te laten zien dat jij het bent. Stuur
            daarvoor geen kopie van je identiteitsbewijs. Is een verzoek
            ingewikkeld, dan mag de termijn met twee maanden worden verlengd.
            Dat laten wij binnen de eerste maand weten.
          </p>
          <p className={P_CLASS}>
            Heb je een klacht, dan lossen wij die graag samen op. Je kunt ook
            altijd een klacht indienen bij de{" "}
            <a
              href="https://www.autoriteitpersoonsgegevens.nl"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-primary)] hover:underline underline-offset-2"
            >
              Autoriteit Persoonsgegevens
            </a>
            .
          </p>
        </div>
      </section>

      <section id="artikel-14" className={SECTION_CLASS}>
        <h2 className={H2_CLASS}>14. Wijzigingen</h2>
        <p className={P_CLASS}>
          Verandert er iets in EuroDeck, dan passen wij deze verklaring aan.
          Belangrijke wijzigingen mailen wij vooraf aan gebruikers. Bovenaan
          staat vanaf wanneer deze versie geldt.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}
