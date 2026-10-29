# Wort-Statistik

> Auto-generated — `yarn words:stats` (oder `yarn content:generate` regeneriert Bio + Core). Quelle: `src/games/**/generated/*.ts` + `src/games/packs/bio/generated/bioTargets.ts`.
> Letztes Update: 2026-10-29 · Core via DWDS + LanguageTool POS + SUBTLEX-DE Zipf und Englisch-Review, Bio ohne Zipf (alle validen Shapes).

## Überblick

| Kategorie | Wörter | Hinweis |
|---|---|---|
| Core allowed (alle ratebaren, 4–7) | 45632 | `allowedGuesses` — immer vollständig, auch Bio ist hier drin (Union) |
| Core klassisch Targets (Zipf ≥ Threshold, base only) | 2464 | `targetWords` — was ohne Pack als Lösung kommt |
| Bio Targets (4–7, ohne Zipf) | 76 | `bioTargetWordsByLength` — nur wenn Pack aktiviert |

* `allowedGuesses` enthält **immer** Core ∪ Bio (auch wenn Bio in Settings aus) — nur Targets sind gated. Siehe `src/games/packs/allowed.ts`.*

## Core pro Länge & Schwierigkeit

| Länge | allowed | klassisch | erweitert | hart | easy | medium | hard | unknown |
|---|---|---|---|---|---|---|---|
| 4 | 2356 | 581 | 632 | 989 | 569 | 551 | 215 | 1021 |
| 5 | 6246 | 532 | 632 | 1505 | 922 | 1220 | 457 | 3647 |
| 6 | 13368 | 653 | 878 | 2322 | 1157 | 1940 | 835 | 9436 |
| 7 | 23662 | 698 | 968 | 2957 | 960 | 2238 | 1143 | 19321 |

* Thresholds: 4→2.2, 5–7→2.9 (`wordConfig.ts:WORD_THRESHOLDS_BY_LENGTH`), Tiers: easy ≥3.8, medium ≥2.9, hard ≥2.2. `klassisch=base∩≥thr`, `erweitert=base+plural+verb-finite∩≥thr`, `hart=alle∖genitive∩≥2.2`.*

### Buckets pro Länge (aus wordMeta)

| Länge | base | plural | verb-finite | partizip | konjunktiv | imperativ | adj-flex | genitive |
|---|---|---|---|---|---|---|---|---|
| 4 | 1070 | 0 | 77 | 0 | 108 | 544 | 22 | 535 |
| 5 | 2246 | 35 | 303 | 10 | 859 | 809 | 137 | 1847 |
| 6 | 4254 | 240 | 1075 | 287 | 2876 | 815 | 410 | 3411 |
| 7 | 7286 | 572 | 1892 | 1486 | 5720 | 981 | 969 | 4756 |

* Genitive nie Target, aber in allowed für Wortleiter-Graph. *

## Bio-Paket (ohne Zipf)

| Länge | Bio Targets | Anteil an Core klassisch | Beispiele |
|---|---|---|---|
| 4 | 13 | 2.2% | alge, auge, biom, blut, darm |
| 5 | 32 | 6.0% | algen, amöbe, amobe, arten, biome |
| 6 | 20 | 3.1% | atmung, embryo, enzyme, gehirn, gelenk |
| 7 | 11 | 1.6% | antigen, biotope, ferment, habitat, knochen |

* Bio: `scripts/data/bio.tsv` + optional Wikidata (`WIKIDATA_BIO=1`) → `scripts/import-bio-words.mjs`. Kein Zipf-Filter, alle Shapes `a-zäöü{4,7}` ∩ !genitive sind Targets. Frequenz in App: `normal`=merge uniform (~3% Bio), `haeufig`=70% Bio / 30% Core (deterministisch, siehe `src/games/packs/selection.ts`). Gilt für alle Spiele 4–7; Galgenwort 4–10 gefiltert.

## Packs & Freischaltung

- Pack `bio` ist Premium-gated via `src/premium/packsAccess.ts` (`isPackGated()` + `hasPremiumAccess()`). Settings rendert Toggle nur wenn nicht gegated oder Premium vorhanden, sonst Paywall-CTA. So kann später ein Flag / Paywall alles verstecken ohne Game-Logik zu ändern.
- `allowedGuesses` bleibt immer Union (kein Gate) — Gate betrifft nur Daily/Next Target-Auswahl (siehe `src/games/*/daily.ts`).

## Quellen & Pipeline

- Core: DWDS Lemma DB + LanguageTool german-pos-dict → `scripts/import-dwds-words.mjs` (pro Länge 4 Dateien: allowed/target/erweitert/hart/wordMeta) — Zipf via `scripts/data/subtlex-de.tsv`.
- Core targets: English-only matches are blocked; ambiguous overlaps require a durable decision in `scripts/data/word-review-overrides.tsv` (`yarn words:review:generate`).
- Bio: `scripts/data/bio.tsv` → `scripts/import-bio-words.mjs` (pro Länge Bio-Targets).
- Shared Helpers: `scripts/pipeline/shared.mjs`, Adapter: `scripts/sources/{dwds,morphology,bio}.mjs`. Neu = 1 Adapter + 1 TSV + `wordConfig.ts:PACKS`.
- Generierung: `yarn content:generate` (words:import + bio + wortleiter) · Quick-Skip: `scripts/content-generate-if-needed.mjs`.

---
*Regenerieren: `yarn words:stats` nach `yarn content:generate`. Nicht von Hand editieren — Script überschreibt.*
