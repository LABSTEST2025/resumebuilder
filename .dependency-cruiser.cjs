/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "Les cycles empêchent de tester et de faire évoluer un module isolément → extraire la partie commune dans `src/domain` ou `src/components/ui`.",
      from: {},
      to: { circular: true },
    },
    {
      name: "domain-is-pure",
      severity: "error",
      comment:
        "Le domaine est partagé par le client, le serveur et les tests : il ne dépend que de `zod` → passez les données en paramètre au lieu d'importer le store, React ou Next.",
      from: { path: "^src/domain", pathNot: "\\.test\\.(ts|tsx)$" },
      // Everything except the domain itself and the zod package (resolved as node_modules/zod/…):
      // internal modules outside src/domain, other npm packages, Node built-ins and assets.
      to: { path: "^(?!src/domain($|/)|(node_modules/)?zod($|/))" },
    },
    {
      name: "state-no-ui",
      severity: "error",
      comment:
        "Le store est la source de vérité indépendante de l'affichage et de l'agent → les composants lisent le store par `useAppState`, pas l'inverse.",
      from: { path: "^src/state", pathNot: "\\.test\\.(ts|tsx)$" },
      to: { path: "^(src/(features|a2ui|components|server|app)|@copilotkit)" },
    },
    {
      name: "ui-is-generic",
      severity: "error",
      comment:
        "Les composants UI génériques ne connaissent ni le CV ni le store → recevez textes et callbacks en props depuis `src/features/*`.",
      from: { path: "^src/components/ui", pathNot: "\\.test\\.(ts|tsx)$" },
      to: { path: "^src/(features|state|a2ui|server|domain)" },
    },
    {
      name: "cv-document-is-pure",
      severity: "error",
      comment:
        "`CvDocument` est rendu à la fois dans le navigateur et par le serveur PDF : il ne dépend que de `src/domain` et de props → passez le `cv` en prop.",
      from: { path: "^src/features/cv-document", pathNot: "\\.test\\.(ts|tsx)$" },
      to: {
        path: "^(src/(state|server|a2ui|app)|src/features/(?!cv-document)|@copilotkit)",
      },
    },
    {
      name: "features-isolated",
      severity: "error",
      comment:
        "Une fonctionnalité ne dépend pas d'une autre → partagez via `src/state` (données), `src/domain` (règles) ou `src/components/ui` (présentation) ; seule `shell` assemble les fonctionnalités.",
      from: {
        path: "^src/features/(?!shell/)([^/]+)/",
        pathNot: "\\.test\\.(ts|tsx)$",
      },
      // $1 is the feature name captured by `from.path`.
      to: { path: "^src/features/(?!$1/|cv-document/)" },
    },
    {
      name: "a2ui-not-features",
      severity: "error",
      comment:
        "Le catalogue A2UI est utilisé par l'assistant et ne doit pas créer de cycle → les cartes agissent via `useAppDispatch` (`src/state`) et rendent avec `src/components/ui`.",
      from: { path: "^src/a2ui", pathNot: "\\.test\\.(ts|tsx)$" },
      to: { path: "^src/(features|server|app)" },
    },
    {
      name: "server-only-from-api",
      severity: "error",
      comment:
        "`src/server` lit l'environnement et lance Chromium : il ne doit jamais finir dans le bundle navigateur → appelez-le uniquement depuis un route handler `src/app/api/**`.",
      from: { path: "^src/(?!server|app/api)", pathNot: "\\.test\\.(ts|tsx)$" },
      to: { path: "^src/server" },
    },
    {
      name: "server-no-client",
      severity: "error",
      comment:
        "Le code serveur ne dépend pas du code client → il n'utilise que `src/domain` et `src/features/cv-document` (rendu du PDF).",
      from: { path: "^src/server", pathNot: "\\.test\\.(ts|tsx)$" },
      to: { path: "^(src/(state|features/(?!cv-document)|a2ui|components)|@copilotkit/react-core)" },
    },
    {
      name: "client-no-node-builtins",
      severity: "error",
      comment:
        "Ce code s'exécute dans le navigateur → les opérations système passent par une route `src/app/api/**` qui délègue à `src/server`.",
      from: {
        path: "^src/(features|state|a2ui|components|domain)",
        pathNot: "\\.test\\.(ts|tsx)$",
      },
      to: {
        path: "^(node:)?(assert|async_hooks|buffer|child_process|cluster|console|constants|crypto|dgram|diagnostics_channel|dns|domain|events|fs|http|http2|https|inspector|module|net|os|path|perf_hooks|process|punycode|querystring|readline|repl|stream|string_decoder|test|timers|tls|trace_events|tty|url|util|v8|vm|wasi|worker_threads|zlib)($|/)|^(playwright-core|playwright)($|/)",
      },
    },
    {
      name: "no-test-imports-in-src",
      severity: "error",
      comment:
        "Le code applicatif ne dépend pas des tests → déplacez l'utilitaire partagé dans le module testé.",
      from: {
        path: "^src/(?!.*\\.test\\.)",
        pathNot: "\\.test\\.(ts|tsx)$",
      },
      to: { path: "(\\.test\\.(ts|tsx)$|^e2e/)" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(\\.next|coverage|dist|test-results)/" },
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
    },
    reporterOptions: {
      dot: { collapsePattern: "node_modules/(@[^/]+/[^/]+|[^/]+)" },
    },
  },
};
