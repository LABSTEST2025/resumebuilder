import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const nextConfigs = [...nextVitals, ...nextTs];

// Flat config requires a plugin and its rule to live in the same object. Reuse
// the plugin instances bundled with eslint-config-next instead of adding a
// second copy of eslint-plugin-react / @typescript-eslint.
const reactPlugin = nextConfigs.map((config) => config.plugins?.react).find(Boolean);
const typescriptPlugin = nextConfigs
  .map((config) => config.plugins?.["@typescript-eslint"])
  .find(Boolean);

const PROCESS_ENV_MESSAGE =
  "Seul src/server/env.ts peut lire process.env (les clés ne doivent jamais atteindre le navigateur) ; " +
  "les fichiers de configuration, les scripts et les e2e y sont aussi autorisés.";
const NEXT_PUBLIC_MESSAGE =
  "Aucune variable NEXT_PUBLIC_* ne doit exister : une variable préfixée NEXT_PUBLIC_ serait exposée au navigateur.";
const SECRET_ENV_MESSAGE =
  "Les clés OPENROUTER_* et FIRECRAWL_* ne sont lues que par l'agent Python ; Next ne doit pas y accéder.";

export default defineConfig([
  ...nextConfigs,
  {
    plugins: {
      react: reactPlugin,
      "@typescript-eslint": typescriptPlugin,
    },
    rules: {
      "react/no-danger": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: PROCESS_ENV_MESSAGE,
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/NEXT_PUBLIC_/]",
          message: NEXT_PUBLIC_MESSAGE,
        },
        {
          selector: "TemplateElement[value.raw=/NEXT_PUBLIC_/]",
          message: NEXT_PUBLIC_MESSAGE,
        },
        {
          selector: "MemberExpression[object.property.name='env'][property.name=/^(OPENROUTER|FIRECRAWL)/]",
          message: SECRET_ENV_MESSAGE,
        },
      ],
    },
  },
  {
    files: [
      "src/server/env.ts",
      "**/*.config.{js,mjs,cjs,ts,mts,cts}",
      "e2e/**",
      "scripts/**",
    ],
    rules: {
      "no-restricted-properties": "off",
      // The configuration and the secret check itself must spell out the
      // forbidden NEXT_PUBLIC_ prefix; they never use it as a variable.
      "no-restricted-syntax": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "agent/**",
    ".opencode/**",
    ".factory-config/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
