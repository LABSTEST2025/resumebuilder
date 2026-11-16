# Atelier CV

Application locale d'assistance à la rédaction de CV : éditeur de CV avec aperçu A4 et export PDF,
analyse d'offre d'emploi et assistant IA à cartes A2UI. Tout tourne sur votre machine : le CV et
l'offre active sont enregistrés dans le navigateur et aucun service de télémétrie n'est contacté.

## Prérequis

- Node.js 22 et npm 10 ;
- [uv](https://docs.astral.sh/uv/) et Python ≥ 3.12 ;
- GNU make ;
- sous Linux, les bibliothèques système de Chromium (voir l'installation ci-dessous).

## Installation

```bash
npm install
```

`npm install` installe le front, puis exécute `postinstall`, qui :

1. synchronise l'agent Python depuis `agent/uv.lock` (`uv sync --frozen`) ;
2. télécharge le navigateur Chromium utilisé par **Crawl4AI** (Playwright Python) ;
3. télécharge aussi Chromium pour Playwright côté Node (e2e et export PDF).

Le navigateur de Crawl4AI est donc installé par `npm install` ; aucune commande supplémentaire
n'est nécessaire quand les bibliothèques système sont déjà présentes. Sur une machine Linux neuve
(où manquent les dépendances système de Chromium), installez-les explicitement — la commande
`--with-deps` demande les droits administrateur :

```bash
cd agent && uv run python -m playwright install --with-deps chromium
cd .. && npx playwright install --with-deps chromium
```

Pour ne réinstaller que le navigateur de Crawl4AI après une mise à jour :

```bash
cd agent && uv run --frozen python -m playwright install chromium
```

## Configuration

Copiez le modèle fourni, puis renseignez-le :

```bash
cp .env.example .env
chmod 600 .env
```

`.env` n'est jamais commité. Seul l'agent Python lit les clés ; le serveur Next.js ne les reçoit
pas et aucune variable `NEXT_PUBLIC_*` n'existe, donc aucune clé ne peut atteindre le navigateur.

| Variable | Rôle |
|---|---|
| `OPENROUTER_API_KEY` | Clé du fournisseur du modèle (OpenRouter ou compatible OpenAI). Nécessaire avec le vrai modèle ; inutile avec `LLM_MODE=fake`. |
| `OPENROUTER_MODEL` | Identifiant du modèle, par exemple `openai/gpt-5.5`. |
| `OPENROUTER_BASE_URL` | URL de base compatible OpenAI. La valeur par défaut vise OpenRouter ; pointez-la vers un modèle local compatible OpenAI pour travailler hors ligne. |
| `FIRECRAWL_API_KEY` | Clé Firecrawl **optionnelle**. Vide (défaut) : la récupération d'offre utilise Crawl4AI en local. Non vide : Firecrawl est utilisé à la place. |
| `LLM_MODE` | `openrouter` (défaut) ou `fake` pour le **faux modèle déterministe** des tests et des démonstrations sans clé. |
| `OFFER_FETCH_ALLOW_LOCALHOST` | `0` (défaut) refuse localhost et les adresses privées ; `1` autorise les hôtes loopback **pour les tests e2e uniquement**. |
| `AGENT_PORT` | Port d'écoute de l'agent, sur `127.0.0.1` uniquement (défaut `8123`). |
| `AGENT_URL` | URL AG-UI de l'agent lue par le serveur Next.js (défaut `http://127.0.0.1:8123/`). |

Les réglages de confidentialité sont désactivés d'office par les scripts npm et par l'agent :
`NEXT_TELEMETRY_DISABLED`, `COPILOTKIT_TELEMETRY_DISABLED`, `CRAWL4AI_NO_CLOUD_NOTICE`,
`LANGSMITH_TRACING` et `LANGCHAIN_TRACING_V2` sont documentés dans `.env.example` pour information.
L'environnement réel l'emporte sur `.env` pour ces variables.

### Travailler sans clé : le faux modèle

Avec `LLM_MODE=fake`, l'agent utilise un modèle déterministe local : chat, extraction des points
clés et cartes A2UI fonctionnent sans `OPENROUTER_API_KEY` et sans aucun appel à un fournisseur.
C'est le mode utilisé par `make check` et `make check-final`. Sans clé et sans `LLM_MODE=fake`,
l'application ne plante pas : elle indique clairement la variable manquante.

## Lancement

```bash
npm run dev
```

Le front est servi sur <http://127.0.0.1:3000> et l'agent sur `127.0.0.1:8123`. `npm run dev`
lance les deux processus ensemble ; `AGENT_URL` doit pointer vers l'agent. Pour un build de
production local :

```bash
npm run build
npm run start
```

Le CV et l'offre active sont persistés dans le `localStorage` du navigateur : ils survivent au
rechargement de la page et au redémarrage de l'agent. Une section vide n'apparaît ni dans
l'aperçu ni dans le PDF.

## Vérification

```bash
make check        # lint, types, tests unitaires avec couverture, imports, duplication, secrets
make check-final  # make check + intégration Crawl4AI + e2e Playwright
```

Les deux commandes passent **sans clé d'API** et **sans accès réseau** à OpenRouter ou Firecrawl.
Les tests e2e démarrent leurs propres piles sur des ports dédiés (décalables par
`FACTORY_PORT_BASE` / `E2E_PORT_OFFSET`), utilisent le faux modèle et le vrai Crawl4AI sur une page
d'offre servie localement.

## Récupération des offres et limites

Le serveur récupère la page de l'offre (jamais le navigateur) : Crawl4AI par défaut, Firecrawl si
`FIRECRAWL_API_KEY` est définie. Avant toute récupération, l'URL est validée — `http`/`https`
uniquement, refus de localhost, des adresses privées, link-local et loopback après résolution DNS,
y compris après chaque redirection. La taille et la durée sont bornées.

**Limite Firecrawl (risque R6).** Firecrawl effectue lui-même la récupération et suit ses propres
redirections : celles-ci échappent à notre validation SSRF. L'URL initiale est validée avant envoi
et une redirection ne peut atteindre que le réseau depuis lequel Firecrawl navigue, jamais votre
machine ni votre réseau local ; cette limite est assumée et documentée. Avec Crawl4AI, chaque
redirection est revalidée localement. Si une page reste inaccessible (connexion requise, anti-bot,
timeout), l'application l'indique et propose de coller le texte de l'offre ; la suite de l'analyse
est identique.

## Données et confidentialité

Le CV et l'offre active ne sont envoyés qu'au fournisseur du modèle configuré
(`OPENROUTER_BASE_URL`) pour le chat et l'extraction, et à Firecrawl uniquement si
`FIRECRAWL_API_KEY` est active (l'URL de l'offre seule). Aucun autre service tiers n'est contacté,
aucune télémétrie n'est émise : `privacy.spec.ts` vérifie en e2e que le navigateur ne parle qu'à
l'origine de l'application et qu'aucune clé de test ne fuit dans les réponses, les fichiers servis,
l'état AG-UI ou les journaux de l'agent.


## Screenshot Page Principale

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshot/sc02.png">
  <source media="(prefers-color-scheme: light)" srcset="screenshot/sc02.png">
  <img alt="Screenshot 1" src="screenshot/sc02.png">
</picture>


## Screenshot Résumé de l'offre

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshot/sc01.png">
  <source media="(prefers-color-scheme: light)" srcset="screenshot/sc01.png">
  <img alt="Screenshot 2" src="screenshot/sc01.png">
</picture>
