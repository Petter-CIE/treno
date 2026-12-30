# Varde Fitness – tréninkový parťák

Mobilní aplikace pro Android a iOS (Expo / React Native) pro plánování a vedení tréninku: kettlebell, posilovna, vlastní váha, kalistenika, kardio, běh a mobilita. Jazyky: čeština, norština (bokmål), angličtina, němčina, španělština, francouzština, portugalština (BR), italština, polština, švédština, dánština a finština.

> Název: **Varde Fitness** (norsky *varde* – kamenná mohyla, která ukazuje cestu). Powered by Norgain.

## Co appka umí (verze 1.0)

- **Úvodní nastavení** – disciplíny, vybavení (vč. vlastních kettlebellů), tréninkové dny, týdenní cíl.
- **Dnes** – dnešní trénink, týdenní přehled, série splněných týdnů, rychlý start (Tabata, EMOM, AMRAP, vlastní).
- **Můj plán** – osobní plán podle cíle (síla, svaly, hubnutí, kondice, zdraví), zkušeností, vybavení a tréninkových dnů. Sestaví se přímo v telefonu podle pevných pravidel, bez serveru.
- **Automatická progrese** – osobní plán podle deníku sám zvyšuje opakování a váhy, po neúspěchu nebo pauze ubere. Souhrn tréninku hned ukáže cíl na příště.
- **Plán** – týdenní kalendář, ruční přidávání tréninků, 10 hotových programů (posilovna, PPL, doma, první shyb, kalistenika, od nuly na 5 km, kettlebell, HIIT, mobilita).
- **Časovač** – série s pauzami, EMOM, AMRAP s počítáním kol, intervaly, běh/chůze, souvislé kardio. Hlasový trenér v jazyce appky, vibrace, displej nezhasne.
- **Knihovna cviků** – 70 cviků s vlastními animacemi (plynulé, na grafickém vlákně přes Reanimated, zvýrazněné pracující svaly, šipky směru a tempo) a popisem techniky, filtr a vyhledávání.
- **Deník** – zápis vah, vzdálenosti a tempa, RPE, poznámky, týdenní minuty, graf progresu u každého cviku.
- **Zdravotní aplikace** – nepovinně ukládá dokončené tréninky do Health Connect (Android; odtud je čte Google Health a další). Pro iPhone je připravené Apple Health. Appka jen zapisuje, nic nečte.
- **Připomínky** – lokální notifikace v tréninkové dny.
- Data jsou v telefonu (AsyncStorage). **Nepovinný účet** (Nastavení → Účet a záloha): přihlášení e-mailem jednorázovým kódem, záloha a synchronizace plánu, deníku a nastavení přes Supabase, smazání účtu v appce.
- **Dobrovolná podpora** – tlačítko v Nastavení otevře web s Vipps / PayPal. Zobrazí se, jakmile je vyplněné `SUPPORT_URL` v `src/lib/config.ts`. Dar nic neodemyká (pravidla App Store / Google Play).

## Spuštění

```bash
npm install
npx expo start          # Expo Go / development build
npx tsc --noEmit        # typecheck
npx expo lint           # lint
npx tsx scripts/check-data.ts   # kontrola obsahu (cviky, tréninky, programy, animace)
npx tsx --tsconfig tsconfig.json scripts/check-locales.ts   # kontrola překladů
npx tsx --tsconfig tsconfig.json scripts/check-planner.ts   # osobní plán pro všechny kombinace odpovědí (--print vypíše ukázky)
npx tsx --tsconfig tsconfig.json scripts/check-health.ts    # co se posílá do zdravotních aplikací
npx tsx --tsconfig tsconfig.json scripts/check-progress.ts  # automatická progrese: pravidla a simulace 16 týdnů
```

## Build a publikace

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Potřebuješ Apple Developer účet (99 USD/rok) a Google Play Console (jednorázově 25 USD). Bundle ID: `no.cie.varde`.

### Testovací APK bez účtu Expo

GitHub → Actions → **Android test APK** → Run workflow. Výsledek je v artefaktech běhu (`varde-fitness-test.apk`). Je podepsaný veřejným testovacím klíčem: nepatří na Google Play, nefunguje v něm přihlášení přes Google ani propojení s hodinkami a před instalací verze z obchodu se musí odinstalovat.

## Struktura

```
src/app/            obrazovky (Expo Router)
  (tabs)/           Dnes, Plán, Cviky, Deník, Nastavení
  timer.tsx         časovač tréninku
  summary.tsx       uložení tréninku do deníku
  custom.tsx        vlastní časovač
  onboarding.tsx    úvodní nastavení
  builder.tsx       průvodce osobním plánem
src/data/           cviky, tréninky, programy
src/lib/planner.ts  pravidla osobního plánu (výběr cviků, série, rozložení týdne)
src/lib/progress.ts automatická progrese (cíl na dnešek se vždy počítá z deníku, nikam se neukládá)
src/lib/figure.ts   kostra a pohyb (spline mezi klíčovými pozicemi), figureDraw.ts – tvar postavy, svaly, rekvizity
src/lib/            store (stav + persistence + záloha), sync (slučování dat), supabase, i18n, logika tréninku, jednotky, data
src/components/     UI komponenty, grafy
```

Nový cvik nebo program se přidává jen v `src/data/` – appka ho automaticky zobrazí. Po úpravě spusť `scripts/check-data.ts`.

## Další kroky (návrh)

1. **Denní check-in** – spánek, energie, nálada, jednoduché jídlo (bez počítání kalorií), propojené s tréninkem.
2. **GPS běh** (`expo-location`, poloha na pozadí) – trasa, mapa, mezičasy.
3. **Apple Health / Health Connect** – čtení dat (tep, váha). Zápis tréninků je hotový.
4. Druhá vlna jazyků (ja, ko, tr, nl, uk, hi, id); překlady nechat zkontrolovat rodilými mluvčími.
5. Ikona, splash screen a texty pro App Store / Google Play.

## Účet a záloha (Supabase)

- Projekt `varde-fitness` (ref `bcfhjofvcnzljpcoooab`, EU Frankfurt). URL a publishable klíč jsou v `src/lib/config.ts` – klíč je veřejný, data chrání row-level security.
- Tabulka `public.user_data` (jeden řádek na uživatele, `data` jsonb). Uživatel čte a zapisuje jen svůj řádek. Funkce `delete_my_account()` smaže uživatele i zálohu.
- Slučování (`src/lib/sync.ts`): deník a plán se sjednotí podle id, smazané položky si appka pamatuje 180 dní (aby se nevracely), u nastavení a programu vyhrává novější změna. Záloha běží po přihlášení, při otevření appky a 4 s po každé změně.
- Přihlášení: `signInWithOtp` → kód z e-mailu → `verifyOtp`. V šabloně e-mailu musí být `{{ .Token }}` (viz checklist).

## Zdravotní aplikace

- Nativní modul `modules/varde-health` (Kotlin: Health Connect, Swift: HealthKit), logika v `src/lib/health.ts`, převod tréninku v `src/lib/healthWorkout.ts`.
- Posílá se název, druh, začátek, konec a vzdálenost. Váhy, poznámky a RPE ne. Posílají se jen tréninky dokončené po zapnutí.
- Přepínač platí jen pro daný telefon a není v záloze, protože povolení patří telefonu. Smazání z deníku smaže trénink i tam.
- Health Connect potřebuje Android 9 (od Androidu 14 je součástí systému). Na starších telefonech se přepínač nezobrazí.
- Přidání dalšího oprávnění = nové prohlášení v Play Console (`store/release-checklist.md`, bod 6b).
- Přímý zápis do Samsung Health by vyžadoval schválené partnerství se Samsungem.

## Jazyky

Čeština, norština a angličtina jsou přímo v `src/lib/i18n.ts` a v datech. Ostatní jazyky jsou v `src/locales/<kód>.ts`. Co chybí, se zobrazí anglicky. Nový jazyk: přidat kód do `ExtraLang` (`src/lib/types.ts`), soubor v `src/locales/`, záznam v `src/locales/index.ts` a v `LANG_NAMES` / `LANG_TAG`.

Obsah appky není lékařská rada – v Nastavení je upozornění.

© CIE AS
