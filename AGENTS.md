# AGENTS.md

## Next.js 16

Cette version de Next.js n'est pas celle des connaissances courantes : lisez le guide concerné dans
`node_modules/next/dist/docs/` (résolu depuis ce fichier ; dans un monorepo, le paquet `next` peut ne
pas être visible depuis la racine) avant d'écrire du code Next. Respectez les avis de dépréciation.

## Conventions du projet

- Interface et textes visibles en français ; identifiants et commentaires de code en anglais.
- Les textes d'interface sont repris mot pour mot de `docs/factory/ux.md`.
- TypeScript strict : pas de `any`, Zod pour toute donnée qui franchit une frontière.
- Python : Pydantic v2, fonctions asynchrones pour toute E/S, erreurs via `AppError`.
- Ne jamais lire `process.env` hors `src/server/env.ts` (règle ESLint) ; les secrets ne vivent que
  dans `.env` et ne sont lus que par l'agent Python.
- Avant de terminer : `make check`. Les tests ne dépendent ni du réseau ni d'un secret.
