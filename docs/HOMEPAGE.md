# Homepage: teksten en bouwopdracht (taak 44)

Teksten goedgekeurd door Léon op 30-12-2026. Neem ze letterlijk over. Wat tussen `[ ]` staat is nog niet bekend: vul daar niets zelf in.

## Teksten

### Menu
Zo werkt het · Prijzen · Vragen · Inloggen · knop **30 dagen gratis proberen** (naar `#prijzen`)

### 1. Opening
- **Kop (`h1`):** Vind direct een transporteur voor je auto's in Europa
- **Tekst:** EuroDeck brengt autobedrijven en transporteurs rechtstreeks met elkaar in contact. Je betaalt een vast abonnement en geen commissie per rit.
- **Knoppen:** Ik ben autobedrijf · Ik ben transporteur
- **Onder de knoppen:** 30 dagen gratis. De proef stopt vanzelf.
- **Beeld:** kaart van Europa met een paar voorbeeldritten, bijschrift "Voorbeeld".

### 2. Zo werkt het
1. **Plaats je rit.** Vul de auto, het ophaaladres en het afleveradres in. Kies een vaste prijs of laat transporteurs bieden.
2. **Kies je transporteur.** Vergelijk de biedingen en accepteer het bod dat past. Bij een vaste prijs neemt een transporteur de rit direct aan.
3. **Laat de auto ophalen.** Maak een volmacht met QR-code of upload je eigen volmacht. De transporteur legt laden en afleveren vast met foto's.

### 3. Waarom EuroDeck
- **Andere autobedrijven zien jouw auto's niet.** Waar jij inkoopt, blijft van jou.
- **Geen commissie.** De ritprijs spreek je onderling af. Daar gaat niets vanaf.
- **Gecontroleerde bedrijven.** Elk bedrijf levert een bewijs aan. Pas na onze controle werkt het account volledig.
- **Adres blijft afgeschermd.** Alleen de gekozen transporteur ziet het precieze adres, het kenteken en de contactgegevens.

### 4. Voor transporteurs
- **Kop:** Vul je lege plekken
- **Tekst:** Zet op de kaart waar je bent, waar je heen gaat en hoeveel plekken je vrij hebt. Bekijk open ritten in heel Europa, breng een bod uit of neem een rit direct aan. Je houdt de hele ritprijs zelf.
- **Knop:** Aanmelden als transporteur

### 5. Prijzen
- **Kop:** Eén vast bedrag, geen commissie

| | Autobedrijf | Transporteur |
| --- | --- | --- |
| Per maand | € 99 | € 39 |
| Per jaar | € 1.068 (€ 89 per maand) | € 420 (€ 35 per maand) |
| Knop | Start als autobedrijf | Start als transporteur |

- **Onder de tabel:** Alle prijzen zijn exclusief btw. De eerste 30 dagen zijn gratis.

### 6. Veelgestelde vragen
- **Wat gebeurt er na de proefperiode?** De proef stopt vanzelf. Je betaalt pas als je zelf een abonnement kiest.
- **Wanneer begint mijn proefperiode?** Zodra wij je bedrijf hebben goedgekeurd.
- **Betaal ik commissie over een rit?** Nee. Je betaalt alleen het abonnement. De ritprijs regel je rechtstreeks met de ander.
- **Wie kan zich aanmelden?** Alleen bedrijven die auto's laten vervoeren of zelf vervoeren. Bij het aanmelden vragen wij een bewijs, zoals een KVK-uittreksel of een vergelijkbaar document uit je eigen land.
- **Wat zien anderen van mijn ritten?** Andere autobedrijven zien niets. Gecontroleerde transporteurs zien je bedrijfsnaam, de auto, de prijs, de tijden en de plaatsen van ophalen en afleveren. Het adres en de contactgegevens ziet alleen de gekozen transporteur.
- **Wie is verantwoordelijk voor het vervoer?** Het autobedrijf en de transporteur sluiten samen de vervoersovereenkomst. EuroDeck is daarbij geen partij. Controleer dus zelf of een transporteur goed verzekerd is.
- **Hoe zeg ik op?** Per e-mail, met een opzegtermijn van één maand. Een jaarabonnement loopt eerst een jaar en is daarna per maand opzegbaar.

### 7. Afsluiting
- **Kop:** Probeer EuroDeck 30 dagen gratis
- **Knoppen:** Ik ben autobedrijf · Ik ben transporteur

### 8. Onderaan de pagina
EuroDeck is een handelsnaam van LN Capital B.V. · De Kromme Nol 3, 4261 AN Wijk en Aalburg · KVK 92256562 · btw NL865959390B01 · info@lntrading.nl (uit `COMPANY` in `src/lib/company.ts`)

Algemene voorwaarden · Privacyverklaring · Inloggen

### Metadata
- **Titel:** EuroDeck: autotransport in Europa voor autobedrijven
- **Omschrijving:** Vind rechtstreeks een transporteur voor je auto's in Europa. Vast abonnement, geen commissie per rit. De eerste 30 dagen gratis.

## Bouwen

Branch `feat/ui-homepage` vanaf `main`.

1. **Route:** vervang de redirect in `src/app/page.tsx`. Zonder sessie toont `/` de homepage. Met sessie gaat `/` naar `ROLE_HOME[role]` uit `src/lib/roles.ts`.
2. **Indeling:** toon `/` zonder app-menu in `AppShell.tsx`. Ankers: `#zo-werkt-het`, `#prijzen` en `#vragen`.
3. **Knoppen:** `SIGNUP_PATHS.dealer` en `SIGNUP_PATHS.transporter`. Inloggen gaat naar `/login`.
4. **Prijzen:** lees de bedragen uit `SUBSCRIPTION_PRICES` en `SUBSCRIPTION_TRIAL_DAYS`. Het bedrag per maand bij een jaarabonnement is `yearly_eur / 12`. Typ geen bedragen over.
5. **Kaartbeeld:** een vaste afbeelding of SVG met verzonnen ritten en het label "Voorbeeld". Geen Mapbox en geen echte ritten, zodat er geen gegevens van bezoekers naar Mapbox gaan.
6. **Vormgeving:** bestaande kleuren uit `globals.css`, donker en licht, oranje alleen voor knoppen. Knoppen minimaal 48 px hoog.
7. **Toegankelijk:** één `h1`, vragen als `<details>`. De teksten en links werken zonder JavaScript.
8. **Niet doen:** geen LN Cars, geen digitale CMR, geen verzonnen aantallen, logo's of reviews, geen cookies of statistieken.

## Klaar als
- De pagina klopt op 1440 px en 390 px breed, in donker en licht.
- `/` doet het juiste met en zonder sessie, ook direct na in- en uitloggen in een productiebuild (`window.location.assign`, zie HANDOFF).
- `npm run typecheck`, `npm run lint`, `npm test` en `npm run build` slagen.

## Pas mergen naar `main` als
Een merge naar `main` staat meteen live. Laat de PR open tot:
- [x] de bedrijfsgegevens in blok 8 bekend zijn (ingevuld in `src/lib/company.ts`);
- [ ] `/voorwaarden` en `/privacy` bestaan met goedgekeurde tekst (taak 6).
