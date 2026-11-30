#!/usr/bin/env bun
/** Polyglot release orchestration. */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/** App metadata that drives packaging. */
type AppMetadata = {
  /** nsh.json slug and packaged executable name. */
  name: string;
  /** Bundle identifier. */
  id: string;
  /** Semver app version. */
  version: string;
  /** Monotonic build number. */
  build: number;
};

/** Release metadata written beside the artifact. */
type ReleaseManifest = {
  version: string;
  build: number;
  commit: string;
  dirty: boolean;
  createdAt: string;
  checks: "passed" | "skipped";
  portable: boolean;
  artifact: { name: string; sha256: string; bytes: number };
  toolchain: { nsh: string; rustc: string; bun: string };
};

/** Minimal cargo metadata package shape. */
type CargoPackage = {
  id: string;
  name: string;
  version: string;
  license: string | null;
  license_file: string | null;
  manifest_path: string;
};

/** Minimal cargo metadata output. */
type CargoMetadata = {
  packages: CargoPackage[];
  workspace_members: string[];
};

/** Minimal npm package shape. */
type NpmPackage = {
  version?: string;
  license?: string;
};

/** Command options for {@link run}. */
type RunOptions = {
  /** Capture stdout instead of streaming it. */
  capture?: boolean;
};

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const displayName = "Polyglot";
/** Executable name produced by `nsh package --name`. */
const packagedExecutable = displayName;
const nativeManifest = "ext/polyglot-native/Cargo.toml";
const iconPath = "app/assets/brand-logo.png";
const distRoot = "dist";
const maxBuffer = 64 * 1024 * 1024;

/** How `nsh package --target` names an operating system. */
const releaseTargets = {
  linux: "linux",
  macos: "macos",
  windows: "windows",
} as const;

/** Operating system a release artifact is built for. */
type ReleaseTarget = (typeof releaseTargets)[keyof typeof releaseTargets];

/** The Rust vendor and environment suffix per target. */
const rustSuffixes = {
  linux: "unknown-linux-gnu",
  macos: "apple-darwin",
  windows: "pc-windows-msvc",
} as const;

/** The release target Node's `process.platform` names. */
const targetsByNodePlatform = {
  darwin: releaseTargets.macos,
  linux: releaseTargets.linux,
  win32: releaseTargets.windows,
} as const;

/** The target this tool runs on: what it packages and verifies. */
const hostTarget: ReleaseTarget =
  targetsByNodePlatform[
    process.platform as keyof typeof targetsByNodePlatform
  ] ?? releaseTargets.linux;

/** The architecture in artifact names, as Nix spells it. */
const hostArch = process.arch === "arm64" ? "aarch64" : "x86_64";

/** The Rust target triple for this host. */
const hostTriple = `${hostArch}-${rustSuffixes[hostTarget]}`;

/** The glibc loader a portable Linux runner must name. */
const linuxLoaderPath =
  hostArch === "aarch64"
    ? "/lib/ld-linux-aarch64.so.1"
    : "/lib64/ld-linux-x86-64.so.2";
const semverPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

process.chdir(repoRoot);

/** Run a command, streaming its output. */
function run(
  command: string,
  args: readonly string[],
  options: RunOptions = {},
): string {
  const result = spawnSync(command, [...args], {
    encoding: "utf8",
    env: process.env,
    maxBuffer,
    stdio: options.capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (result.error) {
    throw new Error(`could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `${[command, ...args].join(" ")} exited with status ${result.status ?? "unknown"}`,
    );
  }
  return (result.stdout ?? "").trim();
}

/** Run a command, returning whether it succeeded and its stdout. */
function tryRun(
  command: string,
  args: readonly string[],
): { ok: boolean; stdout: string } {
  const result = spawnSync(command, [...args], {
    encoding: "utf8",
    maxBuffer,
    stdio: ["ignore", "pipe", "ignore"],
  });
  return { ok: result.status === 0, stdout: (result.stdout ?? "").trim() };
}

/** Resolve an executable from PATH. */
function which(tool: string): string | null {
  const result = tryRun("sh", ["-c", `command -v ${tool}`]);
  return result.ok ? result.stdout.split("\n")[0] : null;
}

/** Stop with a release-tool error. */
function fail(message: string): never {
  throw new Error(message);
}

/** Read and parse a JSON file. */
function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

/** Read the release metadata from nsh.json. */
function readApp(): AppMetadata {
  const raw = readJson<Record<string, unknown>>("nsh.json");
  const { name, id, version, build } = raw;
  if (
    typeof name !== "string" ||
    typeof id !== "string" ||
    typeof version !== "string" ||
    typeof build !== "number"
  ) {
    fail("nsh.json is missing name, id, version, or build");
  }
  if (!semverPattern.test(version)) {
    fail(`nsh.json version "${version}" is not semver`);
  }
  if (!Number.isInteger(build) || build < 1) {
    fail("nsh.json build must be a positive integer");
  }
  return { name, id, version, build };
}

/** Rewrite nsh.json with a new version and build number. */
function writeApp(app: AppMetadata): void {
  const raw = readJson<Record<string, unknown>>("nsh.json");
  raw.version = app.version;
  raw.build = app.build;
  writeFileSync("nsh.json", `${JSON.stringify(raw, null, 2)}\n`);
}

/** Read the native crate version from Cargo.toml. */
function cargoVersion(): string {
  const cargo = readFileSync(nativeManifest, "utf8");
  const match = /^\[package\][\s\S]*?^version\s*=\s*"([^"]+)"/m.exec(cargo);
  if (!match) {
    fail(`could not read the [package] version from ${nativeManifest}`);
  }
  return match[1];
}

/** Rewrite the native crate version in Cargo.toml. */
function writeCargoVersion(version: string): void {
  if (cargoVersion() === version) {
    return;
  }
  const cargo = readFileSync(nativeManifest, "utf8");
  const updated = cargo.replace(
    /^(\[package\][\s\S]*?^version\s*=\s*")[^"]+(")/m,
    `$1${version}$2`,
  );
  if (updated === cargo) {
    fail(`could not update the [package] version in ${nativeManifest}`);
  }
  writeFileSync(nativeManifest, updated);
}

/** Rewrite the native crate version in Cargo.lock. */
function writeCargoLockVersion(version: string): void {
  const path = "ext/polyglot-native/Cargo.lock";
  if (!existsSync(path)) {
    return;
  }
  const lock = readFileSync(path, "utf8");
  const updated = lock.replace(
    /(\[\[package\]\]\nname = "polyglot-native"\nversion = ")[^"]+(")/,
    `$1${version}$2`,
  );
  if (updated !== lock) {
    writeFileSync(path, updated);
  }
}

/** Run git with captured output. */
function git(...args: string[]): string {
  return run("git", args, { capture: true });
}

/** Run git, returning null when the command fails. */
function gitOrNull(...args: string[]): string | null {
  const result = tryRun("git", args);
  return result.ok ? result.stdout : null;
}

/** Whether the working tree has no changes. */
function isClean(): boolean {
  return gitOrNull("status", "--porcelain") === "";
}

/** Whether a tag exists. */
function tagExists(tag: string): boolean {
  return (
    gitOrNull("rev-parse", "--verify", "--quiet", `refs/tags/${tag}`) !== null
  );
}

/** Hash a file with SHA-256. */
function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** Directory for a release's artifacts. */
function releaseDir(version: string): string {
  return join(distRoot, `v${version}`);
}

/** Conventional artifact name for this host's release target. */
function artifactName(app: AppMetadata): string {
  return `${app.name}-${app.version}-${hostTarget}-${hostArch}.tar.gz`;
}

/** Tools every release gate needs, whatever the host. */
const gateTools = ["git", "bun", "nsh", "cargo", "tar", "nixfmt"] as const;

/** Tools only a Linux release build needs. */
const linuxTools = ["patchelf", "pkg-config"] as const;

/** Host libraries a Linux release build links against. */
const linuxModules = ["alsa", "gtk4", "webkitgtk-6.0"] as const;

/** Ensure the release toolchain and host libraries are available. */
function assertToolchain(): void {
  const tools: readonly string[] = [
    ...gateTools,
    ...(hostTarget === releaseTargets.linux ? linuxTools : []),
  ];
  const missing = tools.filter((tool) => which(tool) === null);
  if (missing.length > 0) {
    fail(`missing ${missing.join(", ")}; run this inside \`devenv shell\``);
  }
  if (!existsSync("node_modules")) {
    fail("node_modules is missing; run `bun install`");
  }
  if (hostTarget !== releaseTargets.linux) {
    return;
  }
  for (const module of linuxModules) {
    if (!tryRun("pkg-config", ["--exists", module]).ok) {
      fail(
        `missing ${module} development files; run this inside \`devenv shell\``,
      );
    }
  }
}

/** Stop unless this host can build the Linux release the project publishes. */
function assertLinuxRelease(step: string): void {
  if (hostTarget === releaseTargets.linux) {
    return;
  }
  fail(
    `${step} packages the Linux release artifact, which needs a Linux host; ` +
      `this host is ${hostTarget}. Run it in CI or on a Linux machine.`,
  );
}

/** Warn while the bundle id is still the scaffold placeholder. */
function warnPlaceholder(app: AppMetadata): void {
  if (app.id.startsWith("com.example.")) {
    console.warn(
      `\nwarning: nsh.json still uses the placeholder bundle id ${app.id};\n` +
        "         change it before publishing. Apps with one id share their data.\n",
    );
  }
}

/** Stop publication while the bundle id is a placeholder. */
function assertPublishable(app: AppMetadata, allowPlaceholder?: boolean): void {
  if (app.id.startsWith("com.example.") && !allowPlaceholder) {
    fail(
      "nsh.json still has the placeholder bundle id; set a permanent id, " +
        "or pass --allow-placeholder-id for an internal build",
    );
  }
}

/** Fail when nsh.json and Cargo.toml disagree. */
function assertVersionSync(app: AppMetadata): void {
  const cargo = cargoVersion();
  if (cargo !== app.version) {
    fail(
      `version drift: nsh.json ${app.version}, ${nativeManifest} ${cargo}; ` +
        `run \`bun run release bump ${app.version}\``,
    );
  }
  const lockPath = "ext/polyglot-native/Cargo.lock";
  if (existsSync(lockPath)) {
    const match =
      /\[\[package\]\]\nname = "polyglot-native"\nversion = "([^"]+)"/.exec(
        readFileSync(lockPath, "utf8"),
      );
    if (match && match[1] !== app.version) {
      fail(
        `version drift: nsh.json ${app.version}, ${lockPath} ${match[1]}; ` +
          `run \`bun run release bump ${app.version}\``,
      );
    }
  }
}

/** Resolve a bump alias or explicit version. */
function resolveVersion(current: string, input: string): string {
  if (semverPattern.test(input)) {
    return input;
  }
  if (input !== "major" && input !== "minor" && input !== "patch") {
    fail(`expected major, minor, patch, or a semver version, got "${input}"`);
  }
  const [major, minor, patch] = current.split("-")[0].split(".").map(Number);
  if (input === "major") return `${major + 1}.0.0`;
  if (input === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/** Compare the numeric parts of two semver versions. */
function compareVersions(left: string, right: string): number {
  const parse = (version: string) =>
    version.split("-")[0].split(".").map(Number);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** Parse a positive integer flag. */
function positiveInteger(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    fail(`${label} must be a positive integer`);
  }
  return parsed;
}

/** Print a section heading. */
function heading(message: string): void {
  console.log(`\n${message}`);
}

/** Run one verification gate. */
function gate(label: string, action: () => void): void {
  console.log(`→ ${label}`);
  action();
}

/** Run every release gate. */
function check(): void {
  const app = readApp();
  assertToolchain();
  assertVersionSync(app);
  warnPlaceholder(app);
  heading(`Checking Polyglot ${app.version} (build ${app.build})`);

  gate("Biome", () => run("bunx", ["biome", "check", "."]));
  const nixFiles = [
    "flake.nix",
    "devenv.nix",
    ...readdirSync("nix")
      .filter((file) => file.endsWith(".nix"))
      .map((file) => join("nix", file)),
  ];
  gate("Nix format", () => run("nixfmt", ["--check", ...nixFiles]));
  gate("Release tool types", () =>
    run("bunx", ["tsc", "--noEmit", "-p", "scripts"]),
  );
  gate("Overlay bundle", () => run("bun", ["run", "overlay:check"]));
  gate("NSH typecheck", () => run("nsh", ["check"]));
  gate("NSH tests", () => run("nsh", ["test"]));
  gate("Rust format", () =>
    run("cargo", ["fmt", "--manifest-path", nativeManifest, "--", "--check"]),
  );
  gate("Rust Clippy", () =>
    run("cargo", [
      "clippy",
      "--manifest-path",
      nativeManifest,
      "--all-targets",
      "--",
      "-D",
      "warnings",
    ]),
  );
  gate("Rust tests", () =>
    run("cargo", ["test", "--manifest-path", nativeManifest]),
  );

  console.log("\nAll release gates passed.");
  if (hostTarget !== releaseTargets.linux) {
    console.log(
      `Packaging stays on Linux: build, verify, pin, and tag refuse to run on ${hostTarget}.`,
    );
  }
}

/** Bump the app version and build number. */
function bump(args: string[]): void {
  const { values, positionals } = parseArgs({
    args,
    options: { build: { type: "string" } },
    allowPositionals: true,
  });
  if (positionals.length !== 1) {
    fail("usage: bun run release bump <major|minor|patch|x.y.z> [--build N]");
  }
  const app = readApp();
  const version = resolveVersion(app.version, positionals[0]);
  const build =
    values.build === undefined
      ? app.build + 1
      : positiveInteger(values.build, "--build");

  if (
    tagExists(`v${app.version}`) &&
    compareVersions(version, app.version) <= 0
  ) {
    fail(`v${app.version} is already tagged; choose a greater version`);
  }
  if (version === app.version && build <= app.build) {
    fail(`build ${build} must be greater than ${app.build}`);
  }

  writeApp({ ...app, version, build });
  writeCargoVersion(version);
  writeCargoLockVersion(version);

  console.log(
    `Bumped ${app.version} (build ${app.build}) -> ${version} (build ${build}).`,
  );
  console.log(
    `Next: review the diff, commit it, then run \`bun run release build --notes notes/v${version}.md\`.`,
  );
}

/** Find the directory nsh package produced. */
function findPackageDir(root: string): string {
  const directories = readdirSync(root)
    .map((name) => join(root, name))
    .filter((path) => statSync(path).isDirectory());
  const match = directories.find((path) => existsSync(join(path, "nsh")));
  if (!match) {
    fail(`nsh package did not produce an app directory in ${root}`);
  }
  return match;
}

/** Find the packaged executable. */
function findRunner(directory: string, name: string): string {
  const named = join(directory, name);
  if (existsSync(named) && statSync(named).isFile()) {
    return named;
  }
  const executable = readdirSync(directory).find((entry) => {
    const path = join(directory, entry);
    return statSync(path).isFile() && (statSync(path).mode & 0o111) !== 0;
  });
  if (!executable) {
    fail(`could not find the packaged executable in ${directory}`);
  }
  return join(directory, executable);
}

/** Make the packaged runner load against the host glibc instead of the Nix store. */
function portabilize(runner: string): void {
  run("patchelf", [
    "--set-interpreter",
    linuxLoaderPath,
    "--remove-rpath",
    runner,
  ]);
  const interpreter = run("patchelf", ["--print-interpreter", runner], {
    capture: true,
  });
  if (interpreter !== linuxLoaderPath) {
    fail(`unexpected runner interpreter after patching: ${interpreter}`);
  }
  const rpath = run("patchelf", ["--print-rpath", runner], { capture: true });
  if (rpath !== "") {
    fail(`runner still has an rpath after patching: ${rpath}`);
  }
  console.log(`✓ portable runner: ${linuxLoaderPath}, no rpath`);
}

/** Force the tested cairo renderer in the packaged desktop entry. */
function setDesktopRenderer(directory: string): void {
  const desktop = readdirSync(directory).find((entry) =>
    entry.endsWith(".desktop"),
  );
  if (!desktop) {
    fail(`nsh package produced no desktop entry in ${directory}`);
  }
  const path = join(directory, desktop);
  const content = readFileSync(path, "utf8");
  if (content.includes("GSK_RENDERER=cairo")) {
    return;
  }
  const updated = content.replace(
    /^Exec=(.+)$/m,
    "Exec=env GSK_RENDERER=cairo $1",
  );
  if (updated === content) {
    fail(`could not add GSK_RENDERER=cairo to ${desktop}`);
  }
  writeFileSync(path, updated);
}

/** Copy license texts from a package directory. */
function copyLicenseFiles(
  source: string,
  destination: string,
  explicit: string | null,
): string[] {
  const candidates = new Set<string>();
  if (explicit) {
    candidates.add(resolve(source, explicit));
  }
  if (existsSync(source)) {
    for (const entry of readdirSync(source)) {
      if (/^(licen[cs]e|copying|notice|unlicense)([.\-_]|$)/i.test(entry)) {
        const path = join(source, entry);
        if (statSync(path).isFile()) {
          candidates.add(path);
        }
      }
    }
  }
  const copied: string[] = [];
  for (const path of candidates) {
    if (!existsSync(path)) continue;
    mkdirSync(destination, { recursive: true });
    const name = basename(path);
    if (!existsSync(join(destination, name))) {
      copyFileSync(path, join(destination, name));
      copied.push(name);
    }
  }
  return copied;
}

/** Copy the NSH runtime license next to the release. */
function copyNshLicense(destination: string): string | null {
  const nsh = which("nsh");
  if (!nsh) return null;
  const real = realpathSync(nsh);
  const roots = [
    dirname(real),
    resolve(dirname(real), ".."),
    resolve(dirname(real), "../.."),
  ];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root)) {
      if (!/^(licen[cs]e|copying)/i.test(entry)) continue;
      const path = join(root, entry);
      if (!statSync(path).isFile()) continue;
      const directory = join(destination, "nsh");
      mkdirSync(directory, { recursive: true });
      copyFileSync(path, join(directory, entry));
      return `nsh/${entry}`;
    }
  }
  return null;
}

/** Build the bundled license notice and texts. */
function writeLicenses(app: AppMetadata, destination: string): void {
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });

  const summary: string[] = [
    "# Third-party licenses",
    "",
    `Polyglot ${app.version} is distributed under GPL-3.0 (see \`LICENSE\`).`,
    "",
    "The full texts are in the adjacent directories.",
    "",
  ];

  copyFileSync("LICENSE", join(destination, "Polyglot-GPL-3.0.txt"));
  const fontDir = join(destination, "fonts");
  mkdirSync(fontDir, { recursive: true });
  for (const font of ["Geist-OFL.txt", "JetBrainsMono-OFL.txt"]) {
    const path = join("app", "assets", font);
    if (existsSync(path)) {
      copyFileSync(path, join(fontDir, font));
    }
  }
  summary.push(
    "## Fonts",
    "",
    "- Geist — SIL Open Font License 1.1 (`fonts/Geist-OFL.txt`)",
    "- JetBrains Mono — SIL Open Font License 1.1 (`fonts/JetBrainsMono-OFL.txt`)",
    "",
  );

  const nshLicense = copyNshLicense(destination);
  summary.push(
    "## Runtime",
    "",
    `- NSH ${run("nsh", ["--version"], { capture: true })} — Apache-2.0${
      nshLicense ? ` (\`${nshLicense}\`)` : " (license text not found)"
    }`,
    "",
  );

  const metadata = JSON.parse(
    run(
      "cargo",
      [
        "metadata",
        "--manifest-path",
        nativeManifest,
        "--format-version",
        "1",
        "--filter-platform",
        hostTriple,
      ],
      { capture: true },
    ),
  ) as CargoMetadata;
  const workspace = new Set(metadata.workspace_members);
  const rustDir = join(destination, "rust");
  summary.push(
    "## Rust crates",
    "",
    "| Crate | License | Texts |",
    "| --- | --- | --- |",
  );
  const packages = metadata.packages
    .filter((crate) => !workspace.has(crate.id))
    .sort(
      (left, right) =>
        left.name.localeCompare(right.name) ||
        left.version.localeCompare(right.version),
    );
  for (const crate of packages) {
    const directory = join(rustDir, `${crate.name}-${crate.version}`);
    const copied = copyLicenseFiles(
      dirname(crate.manifest_path),
      directory,
      crate.license_file,
    );
    const texts = copied
      .map((file) => `\`rust/${crate.name}-${crate.version}/${file}\``)
      .join(", ");
    summary.push(
      `| ${crate.name} ${crate.version} | ${crate.license ?? "unknown"} | ${
        texts || "—"
      } |`,
    );
  }
  summary.push("");

  const packageJson = readJson<{
    dependencies?: Record<string, string>;
  }>("package.json");
  const npmDir = join(destination, "npm");
  summary.push(
    "## JavaScript packages",
    "",
    "| Package | License | Texts |",
    "| --- | --- | --- |",
  );
  for (const dependency of Object.keys(packageJson.dependencies ?? {})) {
    const manifest = resolve("node_modules", dependency, "package.json");
    if (!existsSync(manifest)) continue;
    const npm = readJson<NpmPackage>(manifest);
    const directory = join(npmDir, dependency.replace("/", "__"));
    const copied = copyLicenseFiles(dirname(manifest), directory, null);
    const texts = copied
      .map((file) => `\`npm/${dependency.replace("/", "__")}/${file}\``)
      .join(", ");
    summary.push(
      `| ${dependency} ${npm.version ?? ""} | ${
        npm.license ?? "unknown"
      } | ${texts || "—"} |`,
    );
  }
  summary.push(
    "",
    "Bun and Biome are build-time tools and are not distributed with the app.",
    "",
  );

  writeFileSync(
    join(destination, "THIRD_PARTY_LICENSES.md"),
    `${summary.join("\n")}\n`,
  );
}

/** Write release notes from a reviewed file or generate a draft. */
function writeNotes(
  app: AppMetadata,
  destination: string,
  notesPath: string | undefined,
): void {
  const target = join(destination, "release-notes.md");
  if (notesPath) {
    if (!existsSync(notesPath)) {
      fail(`notes file not found: ${notesPath}`);
    }
    const notes = readFileSync(notesPath, "utf8").trim();
    if (notes.length === 0) {
      fail(`notes file is empty: ${notesPath}`);
    }
    writeFileSync(target, `${notes}\n`);
    return;
  }

  const previous = gitOrNull(
    "describe",
    "--tags",
    "--abbrev=0",
    "--match",
    "v*",
    "HEAD",
  );
  const range = previous ? `${previous}..HEAD` : "HEAD";
  const log = git("log", range, "--no-merges", "--pretty=- %s (%h)");
  const draft = [
    `# Polyglot v${app.version}`,
    "",
    "> Draft generated from git history. Replace it with user-facing notes before publishing.",
    "",
    "## Changes",
    "",
    log || "- No commits found.",
    "",
  ].join("\n");
  writeFileSync(target, draft);
}

/** Write the machine-readable release record. */
function writeManifest(
  app: AppMetadata,
  destination: string,
  details: {
    artifact: string;
    sha256: string;
    bytes: number;
    commit: string;
    dirty: boolean;
    checks: "passed" | "skipped";
    portable: boolean;
  },
): void {
  const manifest: ReleaseManifest = {
    version: app.version,
    build: app.build,
    commit: details.commit,
    dirty: details.dirty,
    createdAt: new Date().toISOString(),
    checks: details.checks,
    portable: details.portable,
    artifact: {
      name: details.artifact,
      sha256: details.sha256,
      bytes: details.bytes,
    },
    toolchain: {
      nsh: run("nsh", ["--version"], { capture: true }),
      rustc: run("rustc", ["--version"], { capture: true }),
      bun: run("bun", ["--version"], { capture: true }),
    },
  };
  writeFileSync(
    join(destination, "release.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

/** Build the release artifact. */
function build(args: string[]): void {
  const { values } = parseArgs({
    args,
    options: {
      notes: { type: "string" },
      "allow-dirty": { type: "boolean" },
      "skip-checks": { type: "boolean" },
      "allow-released": { type: "boolean" },
    },
  });
  const app = readApp();
  assertLinuxRelease("release build");
  assertToolchain();
  assertVersionSync(app);

  const dirty = !isClean();
  if (dirty && !values["allow-dirty"]) {
    fail("working tree is dirty; commit the release changes first");
  }
  if (tagExists(`v${app.version}`) && !values["allow-released"]) {
    fail(`v${app.version} is already tagged; bump the version first`);
  }
  const commit = git("rev-parse", "HEAD");

  if (!values["skip-checks"]) {
    check();
  } else {
    warnPlaceholder(app);
  }
  if (!dirty && !isClean()) {
    fail(
      "release gates modified tracked files; review and commit them, then rebuild",
    );
  }

  const directory = releaseDir(app.version);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });

  heading(`Building Polyglot ${app.version} (build ${app.build})`);
  run("bun", ["run", "overlay:build"]);

  const packageRoot = join(".nsh", "release", `v${app.version}`);
  rmSync(packageRoot, { recursive: true, force: true });
  mkdirSync(packageRoot, { recursive: true });
  run("nsh", [
    "package",
    "--target",
    "linux",
    "--out",
    packageRoot,
    "--name",
    displayName,
    "--id",
    app.id,
    "--app-version",
    app.version,
    "--build",
    String(app.build),
    "--icon",
    iconPath,
  ]);

  const packageDir = findPackageDir(packageRoot);
  const runner = findRunner(packageDir, packagedExecutable);
  portabilize(runner);
  setDesktopRenderer(packageDir);

  const licenses = join(directory, "licenses");
  writeLicenses(app, licenses);
  cpSync(licenses, join(packageDir, "licenses"), { recursive: true });
  copyFileSync("LICENSE", join(packageDir, "LICENSE"));

  const name = artifactName(app);
  const artifact = join(directory, name);
  const parent = dirname(packageDir);
  run("tar", [
    "-czf",
    resolve(artifact),
    "-C",
    parent,
    "--sort=name",
    "--mtime=@0",
    "--owner=0",
    "--group=0",
    "--numeric-owner",
    basename(packageDir),
  ]);

  const digest = sha256(artifact);
  writeFileSync(join(directory, "SHA256SUMS"), `${digest}  ${name}\n`);
  writeNotes(app, directory, values.notes);
  const bytes = statSync(artifact).size;
  writeManifest(app, directory, {
    artifact: name,
    sha256: digest,
    bytes,
    commit,
    dirty,
    checks: values["skip-checks"] ? "skipped" : "passed",
    portable: true,
  });

  heading("Release ready");
  console.log(`  artifact  ${artifact}`);
  console.log(`  sha256    ${digest}`);
  console.log(`  bytes     ${bytes}`);
  console.log(`  notes     ${join(directory, "release-notes.md")}`);
  if (dirty) {
    console.log(
      "\nwarning: built from a dirty tree; do not publish this build.",
    );
  }
  console.log(
    `\nNext: run acceptance with this artifact, then \`bun run release pin\`.`,
  );
}

/** Verify the archive, checksums, and release record. */
function verify(): void {
  assertLinuxRelease("release verify");
  assertToolchain();
  const app = readApp();
  const directory = releaseDir(app.version);
  const manifestPath = join(directory, "release.json");
  if (!existsSync(manifestPath)) {
    fail(
      `no release manifest at ${manifestPath}; run \`bun run release build\` first`,
    );
  }
  const manifest = readJson<ReleaseManifest>(manifestPath);
  if (manifest.version !== app.version || manifest.build !== app.build) {
    fail(
      `release.json is for ${manifest.version} build ${manifest.build}, ` +
        `but nsh.json is ${app.version} build ${app.build}`,
    );
  }

  const artifact = join(directory, manifest.artifact.name);
  if (!existsSync(artifact)) {
    fail(`missing artifact: ${artifact}`);
  }
  const digest = sha256(artifact);
  if (digest !== manifest.artifact.sha256) {
    fail(`checksum mismatch for ${manifest.artifact.name}`);
  }
  const sums = readFileSync(join(directory, "SHA256SUMS"), "utf8").trim();
  if (sums !== `${digest}  ${manifest.artifact.name}`) {
    fail("SHA256SUMS does not match the artifact");
  }

  const entries = run("tar", ["-tzf", artifact], { capture: true })
    .split("\n")
    .filter((entry) => entry.length > 0);
  const executablePattern = new RegExp(`(^|/)${packagedExecutable}$`);
  const required: Array<{ label: string; pattern: RegExp }> = [
    { label: "executable", pattern: executablePattern },
    { label: "desktop entry", pattern: /\.desktop$/ },
    { label: "AppStream metainfo", pattern: /\.metainfo\.xml$/ },
    {
      label: "license notice",
      pattern: /(^|\/)licenses\/THIRD_PARTY_LICENSES\.md$/,
    },
    { label: "project license", pattern: /(^|\/)LICENSE$/ },
  ];
  for (const item of required) {
    if (!entries.some((entry) => item.pattern.test(entry))) {
      fail(`archive is missing its ${item.label}`);
    }
  }
  if (entries.some((entry) => entry.includes("node_modules/@biomejs"))) {
    fail("archive contains development packages");
  }
  if (
    entries.some(
      (entry) => entry.startsWith("/") || entry.split("/").includes(".."),
    )
  ) {
    fail("archive contains unsafe paths");
  }

  const runnerEntry = entries.find((entry) => executablePattern.test(entry));
  if (!runnerEntry) {
    fail("archive has no runner to inspect");
  }
  const desktopEntry = entries.find((entry) => entry.endsWith(".desktop"));
  if (!desktopEntry) {
    fail("archive has no desktop entry to inspect");
  }
  const extractRoot = join(".nsh", "verify", `v${app.version}`);
  rmSync(extractRoot, { recursive: true, force: true });
  mkdirSync(extractRoot, { recursive: true });
  run("tar", ["-xzf", artifact, "-C", extractRoot, runnerEntry, desktopEntry]);
  const desktop = readFileSync(join(extractRoot, desktopEntry), "utf8");
  if (!desktop.includes("GSK_RENDERER=cairo")) {
    fail("desktop entry does not force GSK_RENDERER=cairo");
  }
  const runner = join(extractRoot, runnerEntry);
  const interpreter = run("patchelf", ["--print-interpreter", runner], {
    capture: true,
  });
  if (interpreter !== linuxLoaderPath) {
    fail(
      `archive runner uses ${interpreter}; rebuild it with \`bun run release build\``,
    );
  }
  const rpath = run("patchelf", ["--print-rpath", runner], { capture: true });
  if (rpath !== "") {
    fail(`archive runner still has an rpath: ${rpath}`);
  }
  if (!manifest.portable) {
    fail("release.json does not mark the artifact as portable");
  }

  heading(`Verified Polyglot ${app.version} (build ${app.build})`);
  console.log(`  sha256    ${digest}`);
  console.log(`  artifact  ${artifact}`);
  console.log("\nUpload these files to the GitHub release:");
  console.log(`  ${artifact}`);
  console.log(`  ${join(directory, "SHA256SUMS")}`);
  console.log(`  ${join(directory, "release-notes.md")}`);
}

/** Reject an artifact that was not built from a clean, checked tree. */
function assertArtifactPublishable(
  app: AppMetadata,
  allowDirty?: boolean,
): void {
  const manifestPath = join(releaseDir(app.version), "release.json");
  if (!existsSync(manifestPath)) {
    return;
  }
  const manifest = readJson<ReleaseManifest>(manifestPath);
  if (manifest.checks !== "passed") {
    fail(
      "artifact was built with --skip-checks; rebuild it with the release gates",
    );
  }
  if (manifest.dirty && !allowDirty) {
    fail("artifact was built from a dirty tree; rebuild it before publishing");
  }
}

/** Write the Nix pin for the built artifact. */
function pin(args: string[]): void {
  const { values } = parseArgs({
    args,
    options: {
      "base-url": { type: "string" },
      "allow-placeholder-id": { type: "boolean" },
      "allow-prerelease": { type: "boolean" },
      "allow-dirty": { type: "boolean" },
    },
  });
  const app = readApp();
  assertLinuxRelease("release pin");
  assertPublishable(app, values["allow-placeholder-id"]);
  if (app.version.includes("-") && !values["allow-prerelease"]) {
    fail(
      "refusing to pin a prerelease; pass --allow-prerelease for an internal build",
    );
  }
  const artifact = join(releaseDir(app.version), artifactName(app));
  if (!existsSync(artifact)) {
    fail(`missing ${artifact}; run \`bun run release build\` first`);
  }
  assertArtifactPublishable(app, values["allow-dirty"]);
  verify();

  const digest = `sha256-${createHash("sha256")
    .update(readFileSync(artifact))
    .digest("base64")}`;
  const repository = githubRepository();
  const base =
    values["base-url"]?.replace(/\/$/, "") ??
    `https://github.com/${repository}/releases/download/v${app.version}`;
  const content = [
    "# Generated by `bun run release pin`; do not edit by hand.",
    "{",
    `  version = "${app.version}";`,
    `  build = ${app.build};`,
    `  artifact = "${artifactName(app)}";`,
    `  url = "${base}/${artifactName(app)}";`,
    `  hash = "${digest}";`,
    "}",
    "",
  ].join("\n");
  mkdirSync("nix", { recursive: true });
  writeFileSync("nix/release.nix", content);
  run("nixfmt", ["nix/release.nix"]);

  heading("Nix pin written");
  console.log("  nix/release.nix");
  console.log(`  ${digest}`);
  console.log(
    "\nNext: commit the pin, tag the release, then publish the artifact.",
  );
}

/** Resolve the GitHub owner/repo from origin. */
function githubRepository(): string {
  const remote = gitOrNull("remote", "get-url", "origin");
  if (!remote) {
    fail("no origin remote; pass --base-url");
  }
  const cleaned = remote.replace(/\.git$/, "");
  const match = /github\.com[:/]([^/]+)\/(.+)$/.exec(cleaned);
  if (!match) {
    fail(`origin is not a GitHub remote: ${remote}; pass --base-url`);
  }
  return `${match[1]}/${match[2]}`;
}

/** Create the annotated release tag. */
function tag(args: string[]): void {
  const { values } = parseArgs({
    args,
    options: {
      push: { type: "boolean" },
      "allow-dirty": { type: "boolean" },
      "allow-placeholder-id": { type: "boolean" },
    },
  });
  const app = readApp();
  assertLinuxRelease("release tag");
  assertPublishable(app, values["allow-placeholder-id"]);
  if (!values["allow-dirty"] && !isClean()) {
    fail("working tree is dirty; commit the release pin first");
  }
  const name = `v${app.version}`;
  if (tagExists(name)) {
    fail(`tag ${name} already exists`);
  }
  if (!app.version.includes("-") && !existsSync("nix/release.nix")) {
    fail(
      "missing nix/release.nix; run `bun run release pin` and commit it first",
    );
  }
  const artifactPath = join(releaseDir(app.version), artifactName(app));
  if (!existsSync(artifactPath)) {
    fail(`missing ${artifactPath}; run \`bun run release build\` first`);
  }
  if (existsSync("nix/release.nix")) {
    const pin = readFileSync("nix/release.nix", "utf8");
    if (!pin.includes(`version = "${app.version}"`)) {
      fail(
        `nix/release.nix is not pinned to ${app.version}; run \`bun run release pin\``,
      );
    }
    const pinned = /hash = "([^"]+)"/.exec(pin);
    const digest = `sha256-${createHash("sha256")
      .update(readFileSync(artifactPath))
      .digest("base64")}`;
    if (!pinned || pinned[1] !== digest) {
      fail(
        "nix/release.nix hash does not match the artifact; run `bun run release pin`",
      );
    }
  }
  assertArtifactPublishable(app, values["allow-dirty"]);
  verify();

  git("tag", "-a", name, "-m", `Polyglot ${name}`);
  if (values.push) {
    git("push", "origin", "HEAD");
    git("push", "origin", name);
  } else {
    console.log(
      `\nTag created. Push it with: git push origin HEAD && git push origin ${name}`,
    );
  }
  console.log(
    `Create the release: https://github.com/${githubRepository()}/releases/new?tag=${name}`,
  );
}

/** Print usage. */
function help(): void {
  console.log(`Polyglot release tool

Usage:
  bun run release check
  bun run release bump <major|minor|patch|x.y.z> [--build N]
  bun run release build [--notes FILE] [--allow-dirty] [--skip-checks] [--allow-released]
  bun run release verify
  bun run release pin [--base-url URL] [--allow-placeholder-id] [--allow-prerelease] [--allow-dirty]
  bun run release tag [--push] [--allow-dirty] [--allow-placeholder-id]

Run every command from the repository root inside \`devenv shell\`.
See docs/RELEASING.md for the full runbook.`);
}

/** Dispatch a release command. */
async function main(): Promise<void> {
  const [command = "help", ...args] = process.argv.slice(2);
  const commands: Record<string, (rest: string[]) => void | Promise<void>> = {
    check,
    bump,
    build,
    verify,
    pin,
    tag,
    help,
  };
  const handler = commands[command];
  if (!handler) {
    fail(`unknown command "${command}"; run \`bun run release help\``);
  }
  await handler(args);
}

try {
  await main();
} catch (error) {
  console.error(
    `\nerror: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
