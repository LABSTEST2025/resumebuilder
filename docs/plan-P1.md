# Plan P1 — découpage en tâches de code

Source : `GOAL.md` + `docs/factory/{brief,prd,ux,architecture}.md` (architecture §10 « Ordre de
construction » suivi, avec les ajustements ci-dessous). Ce document fixe **qui possède quel fichier**
et les conventions communes aux tâches ; le détail de chaque tâche est dans le plan (champ `desc`).

## Graphe de dépendances

```
scaffold-tooling ─┬─ agent-runtime-e2e-harness ─┬─ agent-fetch ───────────────┐
                  │                             ├─ agent-llm ── agent-chat ───┼─ agent-api ─┐
                  ├─ domain-contract ───────────┤ (fetch, llm dépendent aussi │             │
                  │                             │  de domain-contract)        │             │
                  │                             ├─ client-store ─┐            │             │
                  │                             └─ next-server-core ──────────┼─────────────┤
                  └─ ui-kit ─────────────────────── a2ui-catalog ─┴─ assistant-chat ────────┘
                                                                        │
                                                                    app-shell
                                                         ┌──────────────┼──────────────┐
                                                     cv-editor    cv-preview-pdf    offer-ui
                                                         └──────────────┼──────────────┘
                                                            acceptance-e2e-readme
```

## Écarts assumés par rapport à l'architecture §10 (sans changer l'architecture)

1. **Capteurs en deux tâches** : `scaffold-tooling` (tout ce que lance `make check`) puis
   `agent-runtime-e2e-harness` (tout ce que `make check-final` ajoute : `playwright.config.ts`, piles
   e2e, serveur de fixtures, `main.py`, `config.py`, `/health` minimal). Une seule tâche aurait été
   trop grosse pour une session. Les deux sont terminées avant toute tâche fonctionnelle qui en a besoin.
2. **T-DOMAIN et P-DOMAIN dans une même tâche** (`domain-contract`) : les deux côtés du contrat et les
   fixtures `contracts/fixtures/` ont un seul propriétaire ; aucune autre tâche ne les modifie.
3. **Dérisquage A2UI** (§10.4) découpé : `a2ui-catalog` (cartes React, testées unitairement) puis
   `assistant-chat` (T-ASSIST **complet**, route CopilotKit, `providers.tsx`, `e2e/chat.spec.ts`). Il
   précède la coquille et les fonctionnalités, comme demandé ; les replis R2/R3 se décident dans
   `assistant-chat`.
4. **P-API est l'assembleur Python** (`agent-api`, après `agent-fetch`, `agent-llm`, `agent-chat`) : il
   monte l'endpoint AG-UI et `/offer/analyze`, ainsi `api/app.py` n'a qu'un propriétaire par étape.
5. **La coquille précède les fonctionnalités** : `app-shell` crée des points d'entrée provisoires
   (`src/features/{cv-editor,cv-preview,offer}/index.ts`) que chaque fonctionnalité remplace dans son
   propre dossier ; les trois tâches parallèles ne partagent donc aucun fichier, et chacune peut
   écrire son e2e.

## Propriété des fichiers partagés

| Fichier / dossier | Propriétaire (créateur) | Modifié ensuite par (dans l'ordre des dépendances) |
|---|---|---|
| `package.json`, `package-lock.json`, `agent/pyproject.toml`, `agent/uv.lock` | `scaffold-tooling` (**toutes** les dépendances de l'architecture §2 et §9) | personne, sauf nécessité prouvée (à signaler dans le résumé de la tâche) |
| Configurations des capteurs (protégées) | `scaffold-tooling`, `agent-runtime-e2e-harness` | personne |
| `contracts/fixtures/*` | `scaffold-tooling` (CV complet, CV vide, offre) | `domain-contract` (complète `expectations.json`, corrige) ; ensuite lecture seule |
| `src/app/globals.css` | `scaffold-tooling` (import Tailwind) | `ui-kit` (jetons UX §8 dans `@theme`) |
| `src/app/layout.tsx`, `src/app/page.tsx` | `agent-runtime-e2e-harness` (minimaux) | `assistant-chat` (monte l'assistant), `app-shell` (assemblage final) |
| `src/app/providers.tsx` | `assistant-chat` | `app-shell` si nécessaire |
| `agent/resume_agent/api/app.py` | `agent-runtime-e2e-harness` (`create_app` + `/health`) | `agent-api` |
| `agent/resume_agent/config.py`, `agent/main.py` | `agent-runtime-e2e-harness` | personne |
| `agent/tests/fakes.py` (`FakeFetcher`) | `agent-fetch` | personne |
| `src/features/{cv-editor,cv-preview,offer}/index.ts` | `app-shell` (provisoires) | la tâche de la fonctionnalité (garde le nom exporté) |
| `README.md` | `scaffold-tooling` (minimal) | `acceptance-e2e-readme` (final, FR30) |

## Conventions communes

- **Points d'entrée des fonctionnalités** (importés par `src/features/shell` uniquement) :
  `CvEditor` (`src/features/cv-editor/index.ts`), `CvPreview` (`src/features/cv-preview/index.ts`),
  `OfferPanel` (`src/features/offer/index.ts`), `AssistantPanel` (`src/features/assistant/index.ts`).
- **Amorçage des e2e** : un spec qui a besoin d'un CV ou d'une offre écrit l'enveloppe
  `{ "schemaVersion": 1, "cv": …, "offer": … }` dans `localStorage["atelier-cv/v1"]` (via
  `page.addInitScript` ou `page.evaluate` + rechargement) à partir de `contracts/fixtures/*.json`. Il ne
  dépend ainsi d'aucune autre fonctionnalité que celle qu'il teste.
- **Lancer un e2e ciblé** : `NEXT_TELEMETRY_DISABLED=1 npx next build && npx playwright test e2e/<x>.spec.ts`
  (les piles A/B et le serveur de fixtures sont démarrés par `playwright.config.ts`).
- **Ne jamais casser l'existant** : chaque tâche laisse `make check` vert et les specs e2e déjà
  présents verts.
- **Textes** : mot pour mot depuis `docs/factory/ux.md` (§6) ; maquettes de référence dans
  `docs/factory/ux/mockups/`.
