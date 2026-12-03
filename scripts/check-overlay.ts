#!/usr/bin/env bun
/** Compare the generated overlay with the checked-in runtime asset. */

import { readFileSync } from "node:fs";

const generated = readFileSync(".nsh/overlay-check.js");
const checkedIn = readFileSync("ext/polyglot-native/assets/overlay.js");

if (!generated.equals(checkedIn)) {
  console.error(
    "Overlay bundle is stale; run `bun run overlay:build` and commit the result.",
  );
  process.exit(1);
}
