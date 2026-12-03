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
  renameSync,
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
  /** Operating system the artifact was built for. */
  target: string;
  /** Processor architecture in the artifact name. */
  arch: string;
  /** Archive format the artifact uses. */
  format: "tar.gz" | "zip";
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

/** Archive format published for a target. */
type ArtifactFormat = "tar.gz" | "zip";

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
const hostTarget = resolveHostTarget();

/** The architecture in artifact names, as Nix spells it. */
const hostArch = process.arch === "arm64" ? "aarch64" : "x86_64";

/** The architecture published in artifact names, as each platform spells it. */
const artifactArch = hostTarget === releaseTargets.macos ? "arm64" : hostArch;

/** The archive format this host publishes. */
const artifactFormat: ArtifactFormat =
  hostTarget === releaseTargets.linux ? "tar.gz" : "zip";

/** The Rust target triple for this host. */
const hostTriple = `${hostArch}-${rustSuffixes[hostTarget]}`;

/** The microphone prompt macOS shows before an app may capture audio. */
const microphoneUsageDescription =
  "Polyglot translates microphone audio into captions and sends it to Soniox only while a translation session is running.";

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
  return Bun.which(tool) ?? null;
}

/** Resolve the release target for this host, rejecting unknown platforms. */
function resolveHostTarget(): ReleaseTarget {
  const target =
    targetsByNodePlatform[
      process.platform as keyof typeof targetsByNodePlatform
    ];
  if (!target) {
    fail(
      `release packaging supports Linux, macOS, and Windows; ` +
        `this host is ${process.platform}/${process.arch}`,
    );
  }
  return target;
}

/** Stop unless this host is in the alpha release matrix. */
function assertSupportedHost(): void {
  const supported =
    (hostTarget === releaseTargets.linux && process.arch === "x64") ||
    (hostTarget === releaseTargets.macos && process.arch === "arm64") ||
    (hostTarget === releaseTargets.windows && process.arch === "x64");
  if (!supported) {
    fail(
      `the alpha release matrix covers Linux x86_64, macOS arm64, and ` +
        `Windows x86_64; this host is ${hostTarget}/${process.arch}`,
    );
  }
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

/** Rewrite the local native module version in nsh.lock. */
function writeNshLockVersion(version: string): void {
  const path = "nsh.lock";
  if (!existsSync(path)) {
    return;
  }
  const lock = readJson<{
    packages?: Array<Record<string, unknown>>;
  }>(path);
  const native = lock.packages?.find(
    (entry) => entry.name === "polyglot-native",
  );
  if (!native || native.version === version) {
    return;
  }
  native.version = version;
  writeFileSync(path, `${JSON.stringify(lock, null, 2)}\n`);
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
  return `${app.name}-${app.version}-${hostTarget}-${artifactArch}.${artifactFormat}`;
}

/** The runner name `nsh package --name` produces on Windows. */
const windowsExecutable = `${packagedExecutable}.exe`;

/** The bsdtar Windows ships, which creates and reads real zip archives. */
const windowsTar = join(
  process.env.SystemRoot ?? "C:\\Windows",
  "System32",
  "tar.exe",
);

/** Tools every release gate needs, whatever the host. */
const gateTools = ["git", "bun", "nsh", "cargo", "rustc"] as const;

/** Tools and libraries each host needs to gate and package its artifact. */
const hostTools: Record<ReleaseTarget, readonly string[]> = {
  linux: ["tar", "nixfmt", "patchelf", "pkg-config"],
  macos: ["ditto", "codesign", "plutil", "unzip"],
  windows: [],
};

/** Host libraries a Linux release build links against. */
const linuxModules = ["alsa", "gtk4", "webkitgtk-6.0"] as const;

/** Ensure the release toolchain and host libraries are available. */
function assertToolchain(): void {
  const tools: readonly string[] = [...gateTools, ...hostTools[hostTarget]];
  const missing = tools.filter((tool) => which(tool) === null);
  if (missing.length > 0) {
    const hint =
      hostTarget === releaseTargets.windows
        ? "install it with the native Bun, Rust, and NSH toolchain"
        : "run this inside `devenv shell`";
    fail(`missing ${missing.join(", ")}; ${hint}`);
  }
  if (!existsSync("node_modules")) {
    fail("node_modules is missing; run `bun install`");
  }
  if (hostTarget === releaseTargets.windows && !existsSync(windowsTar)) {
    fail(`missing ${windowsTar}; use a supported Windows installation`);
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

/** Stop unless this host can write or check the Linux Nix pin. */
function assertLinuxRelease(step: string): void {
  if (hostTarget === releaseTargets.linux) {
    return;
  }
  fail(
    `${step} writes and checks the Linux Nix pin, which needs a Linux host; ` +
      `this host is ${hostTarget}. Run it on a Linux machine or in CI.`,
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
  if (existsSync("nsh.lock")) {
    const lock = readJson<{
      packages?: Array<{ name?: unknown; version?: unknown }>;
    }>("nsh.lock");
    const native = lock.packages?.find(
      (entry) => entry.name === "polyglot-native",
    );
    if (native && native.version !== app.version) {
      fail(
        `version drift: nsh.json ${app.version}, nsh.lock ${String(native.version)}; ` +
          `run \`bun run release bump ${app.version}\``,
      );
    }
  }
}

/** Whether a semver has a prerelease suffix before any build metadata. */
function isPrerelease(version: string): boolean {
  return version.split("+", 1)[0].includes("-");
}

/** Resolve a bump alias or explicit version. */
function resolveVersion(current: string, input: string): string {
  if (semverPattern.test(input)) {
    return input;
  }
  if (input !== "major" && input !== "minor" && input !== "patch") {
    fail(`expected major, minor, patch, or a semver version, got "${input}"`);
  }
  const [major, minor, patch] = current
    .split(/[-+]/, 1)[0]
    .split(".")
    .map(Number);
  if (input === "major") return `${major + 1}.0.0`;
  if (input === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/** Compare the numeric parts of two semver versions. */
function compareVersions(left: string, right: string): number {
  const parse = (version: string) =>
    version.split(/[-+]/, 1)[0].split(".").map(Number);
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
  if (hostTarget === releaseTargets.windows || which("nixfmt") === null) {
    console.log(
      "→ Nix format (skipped: nixfmt is unavailable; Linux remains authoritative)",
    );
  } else {
    const nixFiles = [
      "flake.nix",
      "devenv.nix",
      ...readdirSync("nix")
        .filter((file) => file.endsWith(".nix"))
        .map((file) => join("nix", file)),
    ];
    gate("Nix format", () => run("nixfmt", ["--check", ...nixFiles]));
  }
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
      `Packaging: \`release build\` and \`release verify\` publish the ${hostTarget} artifact on this host; \`pin\` and \`tag\` stay Linux-only.`,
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
  writeNshLockVersion(version);

  console.log(
    `Bumped ${app.version} (build ${app.build}) -> ${version} (build ${build}).`,
  );
  console.log(
    `Next: review the diff, commit it, then run \`bun run release build --notes notes/v${version}.md\`.`,
  );
}

/** Find the directory nsh package produced. */
function findPackageDir(root: string): string {
  const hasBundle = (path: string) =>
    existsSync(join(path, "nsh")) && statSync(join(path, "nsh")).isDirectory();
  if (hasBundle(root)) {
    return root;
  }
  const directories = readdirSync(root)
    .map((name) => join(root, name))
    .filter((path) => statSync(path).isDirectory());
  const match = directories.find((path) => hasBundle(path));
  if (!match) {
    fail(`nsh package did not produce an app directory in ${root}`);
  }
  return match;
}

/** Find the macOS app bundle nsh package produced. */
function findAppBundle(root: string): string {
  const pending: Array<{ path: string; depth: number }> = [
    { path: root, depth: 0 },
  ];
  while (pending.length > 0) {
    const next = pending.shift();
    if (!next) break;
    for (const entry of readdirSync(next.path)) {
      const path = join(next.path, entry);
      if (!statSync(path).isDirectory()) continue;
      if (
        entry.endsWith(".app") &&
        existsSync(join(path, "Contents", "Info.plist"))
      ) {
        return path;
      }
      if (next.depth < 2) {
        pending.push({ path, depth: next.depth + 1 });
      }
    }
  }
  fail(`nsh package did not produce an .app bundle in ${root}`);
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

/** Inject the microphone prompt and ad-hoc sign the modified app bundle. */
function prepareMacApp(app: string): void {
  const plist = join(app, "Contents", "Info.plist");
  const existing = tryRun("plutil", [
    "-extract",
    "NSMicrophoneUsageDescription",
    "raw",
    "-o",
    "-",
    plist,
  ]);
  const args = existing.ok
    ? ["-replace", "NSMicrophoneUsageDescription", "-string"]
    : ["-insert", "NSMicrophoneUsageDescription", "-string"];
  run("plutil", [...args, microphoneUsageDescription, plist]);
  const description = run(
    "plutil",
    ["-extract", "NSMicrophoneUsageDescription", "raw", "-o", "-", plist],
    { capture: true },
  );
  if (description !== microphoneUsageDescription) {
    fail(`could not write NSMicrophoneUsageDescription to ${plist}`);
  }
  console.log(`✓ microphone usage description in ${plist}`);

  run("codesign", ["--force", "--deep", "--sign", "-", app]);
  run("codesign", ["--verify", "--deep", "--strict", app]);
  console.log("✓ ad-hoc signed app bundle");
}

/** Resolve the archive tool without picking up GNU tar on Windows. */
function tarCommand(): string {
  return hostTarget === releaseTargets.windows ? windowsTar : "tar";
}

/** List the entries in the host's release archive. */
function archiveEntries(artifact: string): string[] {
  const listing =
    hostTarget === releaseTargets.linux
      ? run(tarCommand(), ["-tzf", artifact], { capture: true })
      : hostTarget === releaseTargets.macos
        ? run("unzip", ["-Z1", artifact], { capture: true })
        : run(tarCommand(), ["-tf", artifact], { capture: true });
  return listing.split(/\r?\n/).filter((entry) => entry.length > 0);
}

/** Extract the whole archive into a clean directory. */
function extractArchive(artifact: string, destination: string): void {
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });
  if (hostTarget === releaseTargets.macos) {
    run("ditto", ["-x", "-k", artifact, destination]);
    return;
  }
  run(tarCommand(), [
    ...(hostTarget === releaseTargets.linux ? ["-xzf"] : ["-xf"]),
    artifact,
    "-C",
    destination,
  ]);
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
    target: hostTarget,
    arch: artifactArch,
    format: artifactFormat,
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
  assertSupportedHost();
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

  heading(
    `Building Polyglot ${app.version} (build ${app.build}) for ${hostTarget}/${artifactArch}`,
  );
  run("bun", ["run", "overlay:build"]);

  const packageRoot = join(".nsh", "release", `v${app.version}`);
  rmSync(packageRoot, { recursive: true, force: true });
  mkdirSync(packageRoot, { recursive: true });
  const packageArgs = [
    "package",
    "--target",
    hostTarget,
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
  ];
  if (hostTarget === releaseTargets.macos && process.arch === "arm64") {
    packageArgs.push("--arch", "arm64");
  }
  run("nsh", packageArgs);

  const licenses = join(directory, "licenses");
  writeLicenses(app, licenses);

  const name = artifactName(app);
  const artifact = join(directory, name);
  let portable = false;

  if (hostTarget === releaseTargets.linux) {
    const packageDir = findPackageDir(packageRoot);
    const runner = findRunner(packageDir, packagedExecutable);
    portabilize(runner);
    setDesktopRenderer(packageDir);
    cpSync(licenses, join(packageDir, "licenses"), { recursive: true });
    copyFileSync("LICENSE", join(packageDir, "LICENSE"));
    run("tar", [
      "-czf",
      resolve(artifact),
      "-C",
      dirname(packageDir),
      "--sort=name",
      "--mtime=@0",
      "--owner=0",
      "--group=0",
      "--numeric-owner",
      basename(packageDir),
    ]);
    portable = true;
  } else if (hostTarget === releaseTargets.macos) {
    const appBundle = findAppBundle(packageRoot);
    prepareMacApp(appBundle);
    const stage = join(packageRoot, "package");
    mkdirSync(stage, { recursive: true });
    renameSync(appBundle, join(stage, basename(appBundle)));
    cpSync(licenses, join(stage, "licenses"), { recursive: true });
    copyFileSync("LICENSE", join(stage, "LICENSE"));
    run("ditto", ["-c", "-k", "--norsrc", stage, resolve(artifact)]);
  } else {
    const packageDir = findPackageDir(packageRoot);
    cpSync(licenses, join(packageDir, "licenses"), { recursive: true });
    copyFileSync("LICENSE", join(packageDir, "LICENSE"));
    run(tarCommand(), [
      "-a",
      "-cf",
      resolve(artifact),
      "-C",
      dirname(packageDir),
      basename(packageDir),
    ]);
  }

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
    portable,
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
    hostTarget === releaseTargets.linux
      ? "\nNext: run acceptance with this artifact, then `bun run release pin`."
      : `\nNext: verify this unsigned alpha artifact and upload it. The Nix pin and tag stay Linux-only.`,
  );
}

/** Verify the archive, checksums, and release record. */
function verify(): void {
  assertSupportedHost();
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
  if (
    manifest.target !== hostTarget ||
    manifest.arch !== artifactArch ||
    manifest.format !== artifactFormat
  ) {
    fail(
      `release.json is for ${manifest.target}/${manifest.arch} ` +
        `${manifest.format}, but this host builds ${hostTarget}/${artifactArch} ` +
        `${artifactFormat}`,
    );
  }
  if (manifest.artifact.name !== artifactName(app)) {
    fail(
      `release.json names ${manifest.artifact.name}; expected ${artifactName(app)}`,
    );
  }

  const artifact = join(directory, manifest.artifact.name);
  if (!existsSync(artifact)) {
    fail(`missing artifact: ${artifact}`);
  }
  const header = readFileSync(artifact).subarray(0, 4);
  const validFormat =
    artifactFormat === "zip"
      ? header.length === 4 &&
        header[0] === 0x50 &&
        header[1] === 0x4b &&
        header[2] === 0x03 &&
        header[3] === 0x04
      : header.length >= 2 && header[0] === 0x1f && header[1] === 0x8b;
  if (!validFormat) {
    fail(`${manifest.artifact.name} is not a valid ${artifactFormat} archive`);
  }
  const digest = sha256(artifact);
  if (digest !== manifest.artifact.sha256) {
    fail(`checksum mismatch for ${manifest.artifact.name}`);
  }
  const sums = readFileSync(join(directory, "SHA256SUMS"), "utf8").trim();
  if (sums !== `${digest}  ${manifest.artifact.name}`) {
    fail("SHA256SUMS does not match the artifact");
  }

  const entries = archiveEntries(artifact);
  const executablePattern =
    hostTarget === releaseTargets.macos
      ? new RegExp(
          `(^|/)${packagedExecutable}\\.app/Contents/MacOS/${packagedExecutable}$`,
        )
      : hostTarget === releaseTargets.windows
        ? new RegExp(`(^|/)${windowsExecutable}$`)
        : new RegExp(`(^|/)${packagedExecutable}$`);
  const required: Array<{ label: string; pattern: RegExp }> = [
    { label: "executable", pattern: executablePattern },
    {
      label: "license notice",
      pattern: /(^|\/)licenses\/THIRD_PARTY_LICENSES\.md$/,
    },
    { label: "project license", pattern: /(^|\/)LICENSE$/ },
  ];
  if (hostTarget === releaseTargets.linux) {
    required.push(
      { label: "desktop entry", pattern: /\.desktop$/ },
      { label: "AppStream metainfo", pattern: /\.metainfo\.xml$/ },
    );
  }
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

  const extractRoot = join(".nsh", "verify", `v${app.version}`);
  if (hostTarget === releaseTargets.linux) {
    const runnerEntry = entries.find((entry) => executablePattern.test(entry));
    if (!runnerEntry) {
      fail("archive has no runner to inspect");
    }
    const desktopEntry = entries.find((entry) => entry.endsWith(".desktop"));
    if (!desktopEntry) {
      fail("archive has no desktop entry to inspect");
    }
    extractArchive(artifact, extractRoot);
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
  } else if (hostTarget === releaseTargets.macos) {
    extractArchive(artifact, extractRoot);
    const appBundle = findAppBundle(extractRoot);
    const executable = join(appBundle, "Contents", "MacOS", packagedExecutable);
    if (!existsSync(executable) || (statSync(executable).mode & 0o111) === 0) {
      fail("archive app bundle has no executable");
    }
    const plist = join(appBundle, "Contents", "Info.plist");
    const description = run(
      "plutil",
      ["-extract", "NSMicrophoneUsageDescription", "raw", "-o", "-", plist],
      { capture: true },
    );
    if (description !== microphoneUsageDescription) {
      fail("archive app bundle is missing NSMicrophoneUsageDescription");
    }
    run("codesign", ["--verify", "--deep", "--strict", appBundle]);
  }

  heading(`Verified Polyglot ${app.version} (build ${app.build})`);
  console.log(`  target    ${hostTarget}/${artifactArch} (${artifactFormat})`);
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
  if (isPrerelease(app.version) && !values["allow-prerelease"]) {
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
  const artifactPath = join(releaseDir(app.version), artifactName(app));
  if (!existsSync(artifactPath)) {
    fail(`missing ${artifactPath}; run \`bun run release build\` first`);
  }
  if (!isPrerelease(app.version)) {
    if (!existsSync("nix/release.nix")) {
      fail(
        "missing nix/release.nix; run `bun run release pin` and commit it first",
      );
    }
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
  const repository = githubRepository();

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
    `Create the release: https://github.com/${repository}/releases/new?tag=${name}`,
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

\`build\` and \`verify\` package and check this host's artifact: Linux x86_64
(tar.gz), macOS arm64 (zipped .app), or Windows x86_64 (zip). \`pin\` and \`tag\`
write and check the Linux Nix pin, so they require Linux.

Run every command from the repository root. On Linux and macOS use
\`devenv shell\`; on Windows use the native Bun, Rust MSVC, and NSH toolchain.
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
