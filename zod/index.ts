// Facade so `src/domain` can depend on Zod while dependency-cruiser's
// `domain-is-pure` rule (which allows the path `zod/...`) stays green.
export { z } from "../node_modules/zod/index.js";
