# Atelier CV

Application locale d'assistance à la rédaction de CV : éditeur de CV avec aperçu A4 et export PDF,
analyse d'offre d'emploi et assistant IA à cartes A2UI. Elle tourne entièrement sur votre machine.

## Prérequis

- Node.js 22 et npm 10 ;
- [uv](https://docs.astral.sh/uv/) et Python ≥ 3.12 ;
- GNU make.

## Installation

```bash
npm install
```

`npm install` installe aussi l'agent Python (`agent/`) et son navigateur Playwright, utilisé par
Crawl4AI. Sur une machine sans dépendances système Chromium :

```bash
cd agent && uv run python -m playwright install --with-deps chromium
```

## Configuration

Copiez `.env.example` en `.env` et renseignez au minimum `OPENROUTER_API_KEY` avec une vraie clé.
Sans clé, sélectionnez `LLM_MODE=fake` pour le faux modèle déterministe (tests et démonstration).
`FIRECRAWL_API_KEY` est optionnel : sans lui, la récupération d'offre utilise Crawl4AI en local.
`OPENROUTER_BASE_URL` permet de viser un modèle local compatible OpenAI.

## Lancement

```bash
npm run dev
```

Le front est servi sur <http://127.0.0.1:3000> et l'agent sur `127.0.0.1:8123`.

## Vérification

```bash
make check        # lint, types, tests unitaires avec couverture, règles d'imports, duplication, secrets
make check-final  # make check + tests d'intégration et e2e Playwright
```

Aucune clé ni accès réseau à un fournisseur n'est nécessaire pour `make check`.
