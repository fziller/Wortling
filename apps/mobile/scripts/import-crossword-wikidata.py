"""Import Wikidata facts for offline crossword generation."""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

queries = {
    "countries": 'SELECT ?country ?countryLabel ?capital ?capitalLabel ?countryLinks ?capitalLinks WHERE { ?country wdt:P31 wd:Q6256; wdt:P36 ?capital; wikibase:sitelinks ?countryLinks. ?capital wikibase:sitelinks ?capitalLinks. FILTER(?countryLinks >= 75 && ?capitalLinks >= 60) FILTER NOT EXISTS { ?country wdt:P576 ?ended. } SERVICE wikibase:label { bd:serviceParam wikibase:language "de". } }',
    "states": 'SELECT ?state ?stateLabel ?capital ?capitalLabel WHERE { ?state wdt:P31 wd:Q1221156; wdt:P36 ?capital. SERVICE wikibase:label { bd:serviceParam wikibase:language "de". } }',
    "elements": 'SELECT ?element ?elementLabel ?symbol ?links WHERE { ?element wdt:P31 wd:Q11344; wdt:P246 ?symbol; wikibase:sitelinks ?links. FILTER(?links >= 100) SERVICE wikibase:label { bd:serviceParam wikibase:language "de". } }',
    "currencies": 'SELECT ?country ?countryLabel ?currency ?currencyLabel WHERE { ?country wdt:P31 wd:Q6256; wdt:P38 ?currency; wikibase:sitelinks ?links. FILTER(?links >= 75) FILTER NOT EXISTS { ?country wdt:P576 ?ended. } SERVICE wikibase:label { bd:serviceParam wikibase:language "de". } }',
    "languages": 'SELECT ?country ?countryLabel ?language ?languageLabel WHERE { ?country wdt:P31 wd:Q6256; wdt:P37 ?language; wikibase:sitelinks ?links. FILTER(?links >= 75) FILTER NOT EXISTS { ?country wdt:P576 ?ended. } SERVICE wikibase:label { bd:serviceParam wikibase:language "de". } }',
    "mountains": 'SELECT ?country ?countryLabel ?mountain ?mountainLabel WHERE { ?country wdt:P31 wd:Q6256; wdt:P610 ?mountain; wikibase:sitelinks ?links. FILTER(?links >= 75) FILTER NOT EXISTS { ?country wdt:P576 ?ended. } SERVICE wikibase:label { bd:serviceParam wikibase:language "de". } }',
}
filenames = {"countries": "wikidata-current-capitals.json", "states": "wikidata-states.json", "elements": "wikidata-elements.json", "currencies": "wikidata-currencies.json", "languages": "wikidata-languages.json", "mountains": "wikidata-mountains.json"}

def load(key):
    if len(sys.argv) > 1:
        return json.loads((Path(sys.argv[1]) / filenames[key]).read_text(encoding="utf-8"))["results"]["bindings"]
    url = "https://query.wikidata.org/sparql?" + urlencode({"query": queries[key], "format": "json"})
    request = Request(url, headers={"User-Agent": "Wortkniff/1.0 (offline crossword content; contact via project repository)"})
    with urlopen(request, timeout=90) as response:
        return json.load(response)["results"]["bindings"]

entries = defaultdict(set)

def add(answer, clue):
    answer = answer.upper()
    if re.fullmatch(r"[A-ZÄÖÜ]{4,7}", answer) and answer.casefold() not in clue.casefold() and not re.search(r"\bQ\d+\b", clue):
        entries[answer].add(clue)

def capitals(key, entity, prefix):
    pairs = defaultdict(set)
    for row in load(key):
        name, capital = row[f"{entity}Label"]["value"], row["capitalLabel"]["value"]
        if not re.fullmatch(r"Q\d+", name) and not re.fullmatch(r"Q\d+", capital):
            pairs[name].add(capital)
    for name, values in pairs.items():
        if len(values) != 1:
            continue
        capital = next(iter(values))
        add(capital, f"{prefix} {name}")
        if key == "countries":
            add(name, f"Land mit der Hauptstadt {capital}")

capitals("countries", "country", "Hauptstadt von")
capitals("states", "state", "Landeshauptstadt von")
for row in load("elements"):
    add(row["elementLabel"]["value"], f"Chemisches Element mit dem Symbol {row['symbol']['value']}")

def country_facts(key, field, prefix):
    facts = defaultdict(dict)
    for row in load(key):
        name = row["countryLabel"]["value"]
        facts[name][row[field]["value"]] = row[f"{field}Label"]["value"]
    for name, values in facts.items():
        if len(values) != 1 or re.fullmatch(r"Q\d+", name):
            continue
        answer = next(iter(values.values()))
        if not re.fullmatch(r"Q\d+", answer):
            add(answer, f"{prefix} {name}")

country_facts("currencies", "currency", "Währung von")
country_facts("languages", "language", "Amtssprache von")
country_facts("mountains", "mountain", "Höchster Berg von")

result = [{"word": word, "clues": sorted(clues)} for word, clues in sorted(entries.items())]
if len(result) < 40:
    raise SystemExit(f"Only {len(result)} candidate words returned; refusing to overwrite data")
output = Path(__file__).resolve().parent / "data" / "crossword-wikidata.json"
output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Exported {len(result)} Wikidata answers to {output}")
