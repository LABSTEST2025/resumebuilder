# Plan P1 — découpage en tâches de code

Source : `GOAL.md` + `docs/factory/{brief,prd,ux,architecture}.md` (architecture §10 « Ordre de
construction » suivi, avec les ajustements ci-dessous). Ce document fixe **qui possède quel fichier**
et les conventions communes aux tâches ; le détail de chaque tâche est dans le plan (champs `desc` /
`done_when`). Tâches marquées 🔒 : relues en plus par `security-auditor`.

## Graphe de dépendances (dépendances directes)

| Tâche | Dépend de | Composants (architecture §3) |
|---|---|---|
| `scaffold-tooling` | — | X-TOOLING, X-CONTRACTS (fixtures de base), modules Python vides |
| `agent-runtime-e2e-harness` 🔒 | scaffold-tooling | P-CONFIG, P-MAIN, P-API (`create_app` + `/health`), X-E2E (piles, fixtures), T-APP minimal |
| `domain-contract` | scaffold-tooling | T-DOMAIN, P-DOMAIN, contrats |
| `ui-kit` | scaffold-tooling | T-UI, jetons `@theme` |
| `client-store` | domain-contract | T-STATE |
| `next-server-core` 🔒 | domain-contract | T-SERVER (`env`, `json-route`, `agent-client`), route `/api/offer/analyze` |
| `agent-fetch` 🔒 | agent-runtime-e2e-harness, domain-contract | P-FETCH, `FakeFetcher`, intégration Crawl4AI |
| `agent-llm` 🔒 | agent-runtime-e2e-harness, domain-contract | P-LLM |
| `agent-chat` 🔒 | agent-llm | P-CHAT |
| `agent-api` 🔒 | agent-fetch, agent-chat | P-EXTRACT, P-API (assemblage) |
| `a2ui-catalog` 🔒 | ui-kit, client-store | T-A2UI |
| `assistant-chat` 🔒 | a2ui-catalog, agent-api, next-server-core | T-ASSIST, route CopilotKit, `providers.tsx`, `e2e/chat.spec.ts` (v1) |
| `app-shell` | assistant-chat | T-SHELL, assemblage `src/app` |
| `cv-editor` | app-shell | T-EDITOR, `e2e/cv.spec.ts` (v1) |
| `cv-preview-pdf` 🔒 | app-shell | T-DOC, T-PREVIEW, `src/server/pdf`, route `/api/cv/pdf`, `e2e/pdf.spec.ts` |
| `offer-ui` 🔒 | app-shell | T-OFFER, `e2e/offer.spec.ts`, `e2e/ssrf-default.spec.ts` |
| `acceptance-e2e-readme` | cv-editor, cv-preview-pdf, offer-ui | specs finales (`injection`, `a11y`, `privacy`), extension de `chat.spec.ts` et `cv.spec.ts`, README final |

```
scaffold-tooling ─┬─ agent-runtime-e2e-harness ─┬─ agent-fetch ─────────────────┐
                  │                             └─ agent-llm ── agent-chat ─────┴─ agent-api ─┐
                  ├─ domain-contract ─┬─ client-store ─┐   (fetch, llm dépendent aussi de      │
                  │                   │                │    domain-contract)                   │
                  │                   └─ next-server-core ─────────────────────────────────────┤
                  └─ ui-kit ───────────────────────────┴─ a2ui-catalog ─────── assistant-chat ─┘
                                                                                     │
                                                                                 app-shell
                                                                    ┌────────────────┼────────────────┐
                                                                cv-editor     cv-preview-pdf      offer-ui
                                                                    └────────────────┼────────────────┘
                                                                          acceptance-e2e-readme
```

## Écarts assumés par rapport à l'architecture §10 (sans changer l'architecture)

1. **Capteurs en deux tâches** : `scaffold-tooling` (tout ce que lance `make check`) puis
   `agent-runtime-e2e-harness` (tout ce que `make check-final` ajoute : `playwright.config.ts`, piles
   e2e, serveur de fixtures, `main.py`, `config.py`, `/health` minimal, test d'intégration
   « Chromium démarre » pour que `make py-integration` ne soit jamais vide). Une seule tâche aurait été
   trop grosse pour une session. Les deux sont terminées avant toute tâche fonctionnelle qui en a besoin.
2. **T-DOMAIN et P-DOMAIN dans une même tâche** (`domain-contract`) : les deux côtés du contrat et
   `contracts/fixtures/expectations.json` ont un seul propriétaire.
3. **Dérisquage A2UI** (§10.4) découpé : `a2ui-catalog` (cartes React, testées unitairement) puis
   `assistant-chat` (T-ASSIST **complet**, route CopilotKit, `providers.tsx`, `e2e/chat.spec.ts` v1).
   Il précède la coquille et les fonctionnalités, comme demandé ; les replis R2/R3 se décident dans
   `assistant-chat`.
4. **P-EXTRACT et P-API dans `agent-api`**, l'assembleur Python (après `agent-fetch` et `agent-chat`) :
   il monte l'endpoint AG-UI et `/offer/analyze`, ainsi `api/app.py` n'a qu'un propriétaire par étape.
5. **La coquille précède les fonctionnalités** : `app-shell` crée des points d'entrée provisoires
   (`src/features/{cv-editor,cv-preview,offer}/index.ts`) que chaque fonctionnalité remplace dans son
   propre dossier ; les trois tâches parallèles ne partagent aucun fichier.
6. **`ui-kit` démarre dès `scaffold-tooling`**, et non « dès T-STATE livré » (§10.5) : la règle
   `ui-is-generic` lui interdit d'importer `src/state` ou `src/domain`, il n'a donc besoin de rien
   d'autre ; le démarrer plus tôt n'ajoute aucun risque.
7. **Specs e2e écrites en deux temps** quand elles traversent des fonctionnalités parallèles :
   - `e2e/chat.spec.ts` : v1 par `assistant-chat` (cartes, Accepter ⇒ CV **persisté** modifié + carte
     « Acceptée », Refuser, cible invalide, sans offre, erreur de run) ; **étendu** par
     `acceptance-e2e-readme` (Accepter ⇒ nouveau résumé visible dans le **champ de l'éditeur** et dans
     l'**aperçu** ; proposition périmée après une édition manuelle) — architecture §8 ligne
     `chat.spec.ts`, CA8, FR23 ;
   - `e2e/cv.spec.ts` : v1 par `cv-editor` (édition de toutes les sections, ajout/suppression/
     réordonnancement, rechargement, bannière NFR13) ; **étendu** par `acceptance-e2e-readme`
     (aperçu mis à jour sans navigation, section vide absente de l'aperçu, NFR1 indicatif) — CA3.
8. **Couche de vérification du PDF côté serveur** : `cv-preview-pdf` interdit tout accès réseau au
   Chromium de génération (NFR4 ; le HTML vient de données utilisateur) ; c'est une précision
   d'implémentation de §2 « PDF », pas un changement.

## Propriété des fichiers partagés

| Fichier / dossier | Propriétaire (créateur) | Modifié ensuite par (dans l'ordre des dépendances) |
|---|---|---|
| `package.json`, `package-lock.json`, `agent/pyproject.toml`, `agent/uv.lock` | `scaffold-tooling` (**toutes** les dépendances de l'architecture §2 et §9, scripts npm §9) | personne, sauf nécessité prouvée (à signaler dans le résumé de la tâche) |
| Capteurs `make check` (protégés) : `Makefile`, `eslint.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `.dependency-cruiser.cjs`, `.jscpd.json`, `agent/ruff.toml`, `agent/mypy.ini`, `agent/.coveragerc`, `agent/.importlinter`, `scripts/check-no-secrets.mjs` | `scaffold-tooling` | personne |
| Capteurs `make check-final` (protégés) : `playwright.config.ts`, `scripts/e2e-stack.mjs` | `agent-runtime-e2e-harness` | personne |
| `contracts/fixtures/*` | `scaffold-tooling` (CV complet, CV vide, offre) | `domain-contract` (complète `expectations.json`, y compris `catalogId`) ; ensuite lecture seule |
| `e2e/fixtures/**` (serveur, pages d'offre, redirection) | `agent-runtime-e2e-harness` | lecture seule pour les autres |
| `src/app/globals.css` | `scaffold-tooling` (import Tailwind) | `ui-kit` (jetons UX §8 dans `@theme`) |
| `src/app/layout.tsx`, `src/app/page.tsx` | `agent-runtime-e2e-harness` (minimaux) | `assistant-chat` (monte l'assistant), `app-shell` (assemblage final) |
| `src/app/providers.tsx` | `assistant-chat` | `app-shell` si nécessaire |
| `agent/resume_agent/api/app.py` | `agent-runtime-e2e-harness` (`create_app` + `/health`) | `agent-api` |
| `agent/resume_agent/config.py`, `agent/main.py` | `agent-runtime-e2e-harness` | personne |
| `agent/tests/conftest.py` (s'il existe) | `scaffold-tooling` | personne — les fixtures propres à un module vont dans `agent/tests/unit/<module>/conftest.py` |
| `agent/tests/fakes.py` (`FakeFetcher`) | `agent-fetch` | personne |
| `src/features/{cv-editor,cv-preview,offer}/index.ts` | `app-shell` (provisoires) | la tâche de la fonctionnalité (garde le nom exporté) |
| `e2e/smoke.spec.ts` | `agent-runtime-e2e-harness` | `app-shell` si l'assemblage change le titre/texte vérifié |
| `e2e/chat.spec.ts` | `assistant-chat` (v1) | `acceptance-e2e-readme` (éditeur + aperçu après Accepter, périmée) |
| `e2e/cv.spec.ts` | `cv-editor` (v1) | `acceptance-e2e-readme` (aperçu, NFR1) |
| `e2e/pdf.spec.ts` | `cv-preview-pdf` | personne |
| `e2e/offer.spec.ts`, `e2e/ssrf-default.spec.ts` | `offer-ui` | personne |
| `e2e/{injection,a11y,privacy}.spec.ts` | `acceptance-e2e-readme` | — |
| `README.md` | `scaffold-tooling` (minimal) | `acceptance-e2e-readme` (final, FR30, + `tests/readme.test.ts`) |

## Conventions communes

- **Points d'entrée des fonctionnalités** (importés par `src/features/shell` uniquement) :
  `CvEditor` (`src/features/cv-editor/index.ts`), `CvPreview` (`src/features/cv-preview/index.ts`),
  `OfferPanel` (`src/features/offer/index.ts`), `AssistantPanel` (`src/features/assistant/index.ts`).
- **Tests Python** : unitaires sous `agent/tests/unit/<module>/` (`config`, `domain`, `llm`, `fetch`,
  `extraction`, `chat`, `api`), commande ciblée `cd agent && uv run pytest tests/unit/<module>` ;
  intégration sous `agent/tests/integration/` (marqueur `integration`) ; contrats dans
  `agent/tests/test_contracts.py`. Une fixture propre à un module (ex. garde « aucun réseau » de
  `agent-llm`) vit dans `agent/tests/unit/<module>/conftest.py`, jamais dans `agent/tests/conftest.py`.
- **Tests TS** : colocalisés (`*.test.ts(x)`), sauf `tests/readme.test.ts`.
- **Amorçage des e2e** : un spec qui a besoin d'un CV ou d'une offre écrit l'enveloppe
  `{ "schemaVersion": 1, "cv": …, "offer": … }` dans `localStorage["atelier-cv/v1"]` (via
  `page.addInitScript` ou `page.evaluate` + rechargement) à partir de `contracts/fixtures/*.json`. Il ne
  dépend ainsi d'aucune autre fonctionnalité que celle qu'il teste.
- **Lancer un e2e ciblé** : `NEXT_TELEMETRY_DISABLED=1 npx next build && npx playwright test e2e/<x>.spec.ts`
  (les piles A/B et le serveur de fixtures sont démarrés par `playwright.config.ts`).
- **Tâches qui écrivent un e2e** : leur `checks` est `make check-final` (plus strict que `make check`).
- **Ne jamais casser l'existant** : chaque tâche laisse `make check` vert et les specs e2e déjà
  présents verts.
- **Textes** : mot pour mot depuis `docs/factory/ux.md` (§6) ; maquettes de référence dans
  `docs/factory/ux/mockups/`.
- **Next 16** : lire `node_modules/next/dist/docs/` avant d'écrire du code Next (`AGENTS.md`).
