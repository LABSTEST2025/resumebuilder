# Brief produit — Resume builder assisté par IA (CV, offre, chat A2UI)

Source : `GOAL.md` (spec de l'objectif). Ce brief reformule l'intention, décrit l'existant et
sépare les **faits** (vérifiés dans le dépôt ou la spec, avec leur source) des **hypothèses**
(signalées `[H]`). Il ne contient ni exigences numérotées, ni design, ni choix technique
nouveau : ce sont les rôles des phases prd, ux, architecture et plan.

---

## 1. Intention

**Problème.** Adapter son CV à chaque offre d'emploi est long et répétitif : lire l'offre, en
extraire l'essentiel (poste, missions, compétences attendues, mots-clés), puis reformuler le CV
pour mettre en avant ce qui correspond. (GOAL.md, « Contexte »)

**Ce qu'on veut.** Une application web **lancée en local** qui réunit trois interfaces autour
d'un même état (le CV et une offre active) :

1. **CV** — rédiger son CV section par section, avec un aperçu A4 en direct et un export PDF
   fidèle, le tout persisté localement.
2. **Offre** — coller l'URL d'une offre ; le **serveur** la récupère (Crawl4AI par défaut,
   Firecrawl si une clé est fournie), la convertit en Markdown, et le modèle de l'agent en
   extrait des **points clés structurés**. En cas d'échec de récupération, l'utilisateur colle le
   texte et obtient le même résultat.
3. **Chat IA** — un agent qui connaît le CV et l'offre affiche des **cartes A2UI** : une carte de
   correspondance CV / offre et des cartes de **proposition de modification** (avant / après) avec
   *Accepter* / *Refuser*. Rien n'est modifié dans le CV sans acceptation explicite.

**Pourquoi ce cadrage.** L'IA assiste, l'utilisateur décide : l'agent propose, l'humain valide
chaque changement. Ce principe porte aussi la défense contre l'injection de prompt venant du
contenu des offres (donnée non fiable). Le « pourquoi maintenant » n'est pas énoncé par la spec ;
le seul élément de contexte factuel est l'existence d'un projet de référence éprouvé
(`kanbanA2User`) dont la stack est imposée.

## 2. Utilisateurs et usages

**Utilisateur principal** : une personne en recherche d'emploi, francophone, qui lance l'outil
sur sa propre machine (portable inclus), seule (pas de comptes, pas de multi-utilisateur —
GOAL.md « Hors périmètre »).

Situations d'usage (déduites de la spec) :

- **Première rédaction du CV** : remplir les sections (infos personnelles, accroche, expériences,
  formations, compétences par catégorie, langues, projets), réordonner les entrées, vérifier
  l'aperçu, exporter en PDF.
- **Candidature à une offre** : coller l'URL d'une offre (ou son texte si le site bloque, p. ex.
  LinkedIn), lire les points clés extraits, puis demander à l'agent ce qui correspond / manque et
  des reformulations ; accepter ou refuser chaque proposition ; exporter le PDF adapté.
- **Reprise plus tard** : rouvrir l'application (après rechargement de page ou redémarrage de
  l'agent) et retrouver le CV et l'offre active.

Contraintes d'usage explicites : interface **en français**, **accessible au clavier**,
**utilisable sur un écran de portable**.

**Utilisateur secondaire** : le développeur / la factory, qui doit pouvoir installer
(`npm install` installe aussi l'agent Python), configurer (`.env`), lancer (`npm run dev`) et
vérifier (`make check`, `make check-final`) **sans aucune clé d'API ni accès réseau aux
fournisseurs**.

## 3. État existant

### 3.1 Ce dépôt (`resumeBuilder`) — faits vérifiés

Le dépôt ne contient **aucun code applicatif**. Contenu suivi par git (branche de tâche
`factory/task/analysis`, issue de `b80bbe0`) :

| Chemin | Nature |
|---|---|
| `GOAL.md` | Spec de l'objectif (source de vérité de ce brief). |
| `.env.example` | Modèle de `.env` **de la software factory** : il documente uniquement `OPENROUTER_API_KEY`, lu par le superviseur. Il ne documente pas encore les variables de l'application. |
| `.gitignore` | `node_modules/`, `dist/`, `.venv/`, `__pycache__/`, `coverage/`, `.next/`, `playwright-report/`, `test-results/`. **Ne contient pas `.env`.** |
| `opencode.json` | Permissions opencode : lecture/écriture de `*.env` refusée aux agents, `.env.example` autorisé. |
| `.factory-config/factory.toml` | Configuration de la factory (pipeline, rôles, checks `make check` / `make check-final`, fichiers protégés, `post_worktree`). |
| `.factory-config/contracts/*.md` | Contrats des rôles de la factory. |
| `.opencode/skills/{frontend-design,ux-mockups,security-audit}` | Skills disponibles pour les agents. |

Pas de `package.json`, pas de `Makefile`, pas de dossier `agent/`, pas de `README.md`, pas de
tests, pas de `docs/` avant ce brief.

Autres faits utiles, tirés de `.factory-config/factory.toml` et de l'environnement :

- **`.env` n'est ignoré que localement** : via `.git/info/exclude` (`/.env`), pas via `.gitignore`.
  Un autre clone ne l'ignorerait pas.
- **Fichiers protégés** (modifiables seulement si le plan l'autorise par `allow_protected`) :
  `Makefile`, `tsconfig.json`, `eslint.config.*`, `vitest.config.*`, `jest.config.*`,
  `playwright.config.*`, `ruff.toml`, `pyrightconfig.json`, `mypy.ini`, `.coveragerc`,
  `.dependency-cruiser.*`, `.importlinter`, `.semgrep*`, `.jscpd.json`, `opencode.json`,
  `.opencode/**`, etc. Le squelette qui crée ces fichiers devra donc être autorisé par le plan.
- **Secrets retirés de l'environnement des agents et des checks** (`secret_env` par défaut :
  `*_API_KEY`, `OPENROUTER_*`, …). Les checks tournent donc réellement sans
  `OPENROUTER_API_KEY` ni `FIRECRAWL_API_KEY`, ce qui rejoint l'exigence « tests sans clé ».
- **`post_worktree`** prévoit déjà : `npm ci` si `package-lock.json` existe ; `uv sync --frozen`
  puis `python -m playwright install chromium` dans `agent/` si `agent/uv.lock` existe ;
  `npx playwright install chromium` si Playwright est installé côté Node. Il suppose donc un
  `package-lock.json` racine et un `agent/uv.lock`.
- **Outils présents sur la machine** (vérifiés) : Node v22.23.2, npm 10.9.8, uv 0.12.22,
  Python 3.12.3, GNU make ; cache Playwright partagé `~/.cache/ms-playwright` avec
  `chromium-1248` et `chromium_headless_shell-1248`.
- Le `format` du superviseur est vide : aucun formatage automatique n'est appliqué.

### 3.2 Projet de référence `kanbanA2User` — faits vérifiés

Présent localement dans `~/coding/kanbanA2User` (hors de ce dépôt ; à lire, jamais à modifier).
Il fixe la stack et les conventions à reprendre :

| Élément | Référence |
|---|---|
| Scripts npm | `dev` = `concurrently` (`dev:ui` = `next dev`, `dev:agent` = `cd agent && uv run main.py`) ; `postinstall` → `install:agent` = `cd agent && uv sync`. |
| Versions front | `next` 16.4.6, `react` 19.3.0, `@copilotkit/{react-core,runtime,a2ui-renderer}` ^1.86.0, `@ag-ui/client` 1.0.2, `hono` ^4, `zod` ^3.25, Tailwind 4.3.3, ESLint 9 + `eslint-config-next`, TypeScript 5. |
| Runtime CopilotKit | `src/app/api/copilotkit/[[...slug]]/route.ts` : `CopilotRuntime` (`@copilotkit/runtime/v2`) + `HttpAgent` vers `AGENT_URL` (défaut `http://localhost:8123/`), `InMemoryAgentRunner`, `a2ui: { injectA2UITool: false }`, servi par Hono. |
| Front | `src/app/providers.tsx` (`<CopilotKit runtimeUrl="/api/copilotkit" a2ui={{ catalog }}>`), `src/app/page.tsx` (`CopilotChat`, `useAgent()`, `agent.setState(...)`). |
| Catalogue A2UI | `src/a2ui/definitions.ts` (props Zod, `DynamicStringSchema`) + `src/a2ui/catalog.tsx` (`createCatalog`), `catalogId` partagé avec l'agent. A2UI v0.9. |
| Agent | `agent/main.py` : FastAPI + `create_agent` (LangChain/LangGraph), `ChatOpenAI` sur `OPENROUTER_BASE_URL`, middlewares `CopilotKitMiddleware` et `StateStreamingMiddleware`, `MemorySaver`, endpoint AG-UI sur `/` (port `AGENT_PORT`, défaut 8123), `.env` racine chargé par `python-dotenv`. |
| Cartes « à schéma fixe » | `agent/src/a2ui_<nom>.py` + `agent/src/a2ui_schemas/<nom>.json` : le schéma fixe l'arbre de composants, la fonction Python calcule le modèle de données depuis l'état (`a2ui.render(create_surface, update_components, update_data_model)`). |
| `agent/pyproject.toml` | Python ≥ 3.12, `copilotkit`, `fastapi`, `langchain`, `langchain-openai`, `langgraph`, `python-dotenv`, `uvicorn` ; `[tool.uv] package = false`. |
| `AGENTS.md` | Avertit que Next.js 16 a des changements incompatibles : lire `node_modules/next/dist/docs/` avant d'écrire du code. |
| `.gitignore` | Ignore `.env*` sauf `.env.example`. |

Ce que la référence **ne fournit pas** (vérifié) :

- **Aucun test, aucun `Makefile`, aucun typage Python, aucune couverture, aucune règle
  d'imports, aucun e2e** : tout l'outillage de `make check` / `make check-final` est à créer.
- **Aucune persistance** : l'état vit en mémoire (`MemorySaver`, `InMemoryAgentRunner`) et
  repart à zéro au rechargement (README de la référence, « État partagé »).
- **Aucune carte A2UI interactive** : ses cartes sont en lecture seule ; il n'y a pas d'exemple
  de bouton A2UI dont l'action revient au front ou à l'agent (Accepter / Refuser).
- **Aucun faux modèle**, aucune récupération de page web, aucun export PDF.
- Elle expose `COPILOTKIT_TELEMETRY_DISABLED` comme **optionnel** dans son `.env.example`.

## 4. Contraintes (faits, issus de `GOAL.md` sauf mention)

### Produit
- Trois interfaces : CV, Offre, Chat IA ; état partagé (CV + offre active) visible
  immédiatement dans les trois.
- CV : sections et champs listés dans la spec ; entrées des sections répétables ajoutables,
  modifiables, supprimables, **réordonnables** ; compétences regroupables par catégorie ;
  date de fin « en cours ».
- Aperçu A4 sobre, mis à jour à chaque saisie sans rechargement ; **section vide absente** de
  l'aperçu et du PDF.
- PDF A4 **téléchargé**, fidèle à l'aperçu, **texte sélectionnable**, pagination correcte
  au-delà d'une page **sans couper une ligne**.
- CV et offre active **persistés localement** (survivent au rechargement et au redémarrage de
  l'agent). **Une seule offre active**.
- Offre : récupération **côté serveur** uniquement ; un récupérateur à **interface unique**,
  deux implémentations (Crawl4AI par défaut ; Firecrawl seulement si `FIRECRAWL_API_KEY` est
  définie) ; repli par **collage de texte** avec message d'erreur clair ; points clés : poste,
  entreprise, lieu, type de contrat, missions, compétences requises, compétences appréciées,
  mots-clés, points du CV à mettre en avant ; affichés avec le **lien source**.
- L'extraction utilise **le modèle de l'agent (OpenRouter)**, pas l'extraction LLM du crawler.
- Chat : cartes A2UI au minimum pour la **correspondance CV / offre** (compétences couvertes,
  manquantes) et la **proposition de modification** d'une section (avant / après,
  Accepter / Refuser) ; modification appliquée **seulement après acceptation explicite**.

### Technique (stack imposée, calquée sur `kanbanA2User`)
- Front : Next.js (App Router) + TypeScript + React + Tailwind.
- Chat et cartes : CopilotKit (`@copilotkit/react-core`, `@copilotkit/runtime` auto-hébergé
  dans une route Next.js, `@copilotkit/a2ui-renderer`), AG-UI, **A2UI v0.9**, catalogue déclaré
  en Zod (`definitions.ts`) et rendu en React (`catalog.tsx`).
- Agent : Python ≥ 3.12 géré par **uv** dans `agent/`, FastAPI + LangGraph + `copilotkit`,
  modèle via `langchain-openai` sur OpenRouter ; `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`,
  `OPENROUTER_BASE_URL` configurables (modèle local compatible OpenAI possible).
- Cartes « à schéma fixe » : schéma JSON fixe + fonction Python qui calcule les données depuis
  l'état réel ; le modèle ne fournit que des paramètres simples.
- `npm install` installe aussi l'agent ; `npm run dev` lance front et agent ensemble.
- `Makefile` racine : `make check` (lint, typage, tests unitaires avec couverture TS et Python,
  règles d'imports) ; `make check-final` (`make check` + e2e Playwright couvrant les critères
  d'acceptation).
- Tests sans réseau ni clé : **faux modèle déterministe** sélectionnable par variable
  d'environnement (tests unitaires et e2e) ; **faux récupérateur** pour les tests unitaires ;
  l'e2e utilise le **vrai Crawl4AI** sur une page d'offre **servie localement**.

### Sécurité et données
- Secrets uniquement dans `.env` (jamais commité) ; `.env.example` documente
  `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_BASE_URL`, `FIRECRAWL_API_KEY`
  (optionnel). **Aucune clé exposée au navigateur.**
- Données envoyées **uniquement** au fournisseur du modèle configuré (et à Firecrawl si activé) ;
  **aucun autre tiers, aucune télémétrie**.
- **SSRF** : validation avant toute récupération — http/https uniquement ; refus de localhost
  et des IP privées / link-local / loopback **après résolution DNS, y compris après
  redirection** ; taille de page et durée bornées ; option explicite, **désactivée par défaut**,
  autorisant localhost pour l'e2e.
- **Injection de prompt** : contenu de l'offre traité comme donnée non fiable, **délimité** dans
  le prompt ; il ne peut jamais déclencher seul une modification du CV.

### Factory (faits, `.factory-config/factory.toml` et contrat de tâche)
- Les commandes `make check` et `make check-final` sont fixes pour ce run ; le projet doit les
  faire fonctionner.
- Les fichiers de configuration des capteurs sont protégés (voir 3.1).
- Les phases amont n'écrivent que sous `docs/factory/`.

### Hors périmètre (GOAL.md)
Comptes, stockage serveur, synchronisation ; plusieurs templates ; plusieurs offres ou
historique ; import/export JSON et import de CV existant ; contournement de connexion /
anti-bot ; lettre de motivation ; multilingue.

## 5. Hypothèses

Chacune est marquée `[H]` ; aucune ne change le périmètre.

- **[H1] Persistance côté navigateur.** « Persisté localement » + « survit au redémarrage de
  l'agent » + « stockage serveur » hors périmètre ⇒ le CV et l'offre active sont stockés dans le
  navigateur (p. ex. `localStorage`), et l'état de l'agent n'est qu'une copie synchronisée.
  Raisonnable car c'est la seule lecture compatible avec les trois énoncés. Le mécanisme exact
  revient à l'architecture.
- **[H2] Un seul `.env` et un seul `.env.example` à la racine**, partagés entre la factory et
  l'application. Le fichier existant (factory) devra être **complété**, pas remplacé : il
  documente déjà `OPENROUTER_API_KEY` pour le superviseur ; il faudra y ajouter
  `OPENROUTER_MODEL`, `OPENROUTER_BASE_URL`, `FIRECRAWL_API_KEY` et les variables propres à
  l'application. Raisonnable : la référence charge `.env` à la racine, et `opencode.json`
  protège déjà `*.env`.
- **[H3] `.gitignore` doit lister `.env`** (et `.env*` sauf `.env.example`, comme la
  référence), car l'exclusion actuelle n'est que locale (`.git/info/exclude`). Raisonnable :
  exigence « jamais commité » valable pour tout clone.
- **[H4] Télémétrie CopilotKit désactivée d'office** (pas seulement « optionnellement » comme
  dans la référence), puisque la spec interdit toute télémétrie. Idem pour toute télémétrie
  éventuelle de Next.js ou de Crawl4AI. Raisonnable : contrainte explicite « aucune
  télémétrie ».
- **[H5] Le « faux modèle » remplace le LLM pour tous les usages** (chat, appels d'outils,
  extraction des points clés), avec des sorties déterministes suffisantes pour produire les deux
  cartes A2UI et les points clés attendus par l'e2e. Raisonnable : sinon les critères « avec le
  faux modèle » ne sont pas testables sans clé.
- **[H6] La fonction d'Accepter/Refuser est rendue par le catalogue A2UI du front** et
  l'acceptation est une action de l'utilisateur dans l'UI, jamais une décision du modèle.
  Raisonnable : c'est le sens de « appliquée qu'après acceptation explicite ». Le circuit
  technique de l'action revient à l'architecture.
- **[H7] « Une section du CV »** dans une proposition de modification couvre au moins le résumé
  et une entrée ou section répétable (p. ex. puces d'une expérience, liste de compétences). Le
  grain exact (section entière vs entrée) est un détail de PRD/architecture, pas de périmètre.
- **[H8] Un « type de contrat » ou tout autre point clé absent de l'offre est affiché comme
  non précisé**, pas inventé. Raisonnable au regard de la règle « pas de fabrication » et de la
  nature de l'extraction.
- **[H9] L'option localhost de test est une variable d'environnement serveur** (pas un réglage
  de l'UI), inactive par défaut. Raisonnable : la spec parle d'« option explicite » pour l'e2e
  et un réglage UI rouvrirait la SSRF.
- **[H10] Les versions de la référence sont le point de départ** (Next 16.4.6, React 19.3,
  CopilotKit ^1.86, A2UI v0.9). Raisonnable : stack « déjà éprouvée ». L'architecture peut les
  ajuster si une contrainte l'impose.

## 6. Risques et inconnues

1. **SSRF avec un crawler à navigateur (élevé).** Crawl4AI pilote Chromium : les redirections,
   les sous-ressources et la résolution DNS se font dans le navigateur, hors de portée d'une
   simple validation préalable de l'URL. Garantir « refus après redirection » et éviter le
   *DNS rebinding* (résolution différente entre validation et récupération) demande une
   conception soignée (interception des requêtes, blocage des sous-ressources, ou récupération
   HTML contrôlée puis conversion). Firecrawl récupère côté service tiers : la validation de
   l'URL s'y applique avant envoi, la redirection est hors de notre contrôle (à documenter).
2. **Bornes de taille et de durée** sur une récupération par navigateur : à imposer au crawler
   et au serveur, et à tester.
3. **Cartes A2UI interactives sans précédent** dans la référence : faire remonter l'action d'un
   bouton (Accepter / Refuser) jusqu'à l'état du CV, de façon testable, est le point le moins
   éprouvé de la stack. À dérisquer tôt (prototype / tâche dédiée).
4. **Synchronisation de l'état** entre la persistance navigateur ([H1]), l'état de l'agent
   (en mémoire dans la référence) et les trois interfaces : risque d'écrasement (p. ex. l'agent
   renvoie un état périmé après une édition manuelle), ou de nouveau thread qui repart vide.
5. **Injection de prompt** : le délimiteur seul ne suffit pas ; la garantie réelle vient du fait
   qu'aucun outil de l'agent n'écrit dans le CV sans action utilisateur. Il faut que ce soit vrai
   par construction (aucun outil « appliquer » côté agent) et vérifié par test (critère e2e
   dédié).
6. **Export PDF** : il doit être *téléchargé* (pas une boîte d'impression), A4, texte
   sélectionnable, fidèle à l'aperçu, paginé sans couper une ligne. Selon l'approche (rendu
   navigateur, Chromium côté serveur, bibliothèque PDF), la fidélité et la pagination diffèrent
   fortement ; c'est un choix d'architecture à fort impact. L'e2e exige l'extraction de texte du
   PDF.
7. **Crawl4AI en e2e et en CI locale** : dépendance lourde (Playwright/Chromium côté Python),
   temps d'installation et de démarrage ; doit fonctionner sans réseau sur une page servie
   localement, avec l'option localhost activée seulement pour l'e2e.
8. **Couverture et capteurs à créer de zéro** (lint, typage TS/Python, tests unitaires avec
   couverture, règles d'imports, e2e) et protégés une fois créés : seuils et outils doivent être
   fixés dès le squelette, sinon chaque tâche ultérieure devra demander `allow_protected`.
9. **Next.js 16 et CopilotKit v2** : API récentes, différentes des connaissances courantes des
   modèles (avertissement explicite de la référence, `AGENTS.md`). Risque d'erreurs des agents
   codeurs si la documentation embarquée n'est pas consultée.
10. **Déterminisme du faux modèle avec LangGraph / `create_agent`** : il doit produire des
    appels d'outils valides (pas seulement du texte) pour déclencher les cartes A2UI ; c'est à
    concevoir, la référence n'en a pas.
11. **Fuite de clé vers le navigateur** : la route CopilotKit tourne côté serveur ; il faut
    s'assurer qu'aucune variable sensible n'est préfixée `NEXT_PUBLIC_` ni sérialisée dans
    l'état AG-UI.
12. **`.env` partagé factory / application ([H2])** : les checks n'ont pas les secrets (bonne
    chose), mais l'application ne doit pas échouer au démarrage sans `OPENROUTER_API_KEY` quand
    le faux modèle est sélectionné (la référence fait `os.environ["OPENROUTER_API_KEY"]`, qui
    lève une erreur).

## 7. Questions ouvertes (ne changent pas le périmètre)

À trancher par la phase indiquée ; aucune ne modifie ce qui doit être livré.

- **prd** : grain exact d'une proposition de modification (section entière, entrée, ou champ) —
  voir [H7] ; libellés et formats des points clés quand une information est absente ([H8]) ;
  format des dates (mois/année ?) et niveaux de langue proposés (libre ou échelle CECRL).
- **ux** : disposition des trois interfaces sur un écran de portable (onglets, colonnes,
  panneau latéral) ; place de l'aperçu A4 par rapport à l'éditeur ; mécanisme de réordonnancement
  accessible au clavier (boutons monter/descendre vs glisser-déposer + alternative clavier).
- **architecture** : mécanisme de persistance navigateur et de synchronisation avec l'état de
  l'agent ([H1], risque 4) ; technique d'export PDF (risque 6) ; stratégie SSRF pour Crawl4AI et
  Firecrawl (risques 1–2) ; circuit de l'action Accepter / Refuser (risque 3) ; nom et forme des
  variables d'environnement du faux modèle et de l'option localhost ([H9]) ; outils et seuils des
  capteurs de `make check` (risque 8).
- **plan** : ordre de dérisquage (squelette + capteurs, puis cartes interactives et récupération
  sécurisée tôt) et autorisations `allow_protected` pour la tâche de squelette.
