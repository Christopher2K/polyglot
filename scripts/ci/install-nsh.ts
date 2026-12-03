#!/usr/bin/env bun
/** Install the pinned NSH release on hosts that cannot use the Nix devShell. */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** NSH release every host installs. */
const nshVersion = "0.7.2";

/** A pinned NSH archive for one host. */
type NshRelease = {
  /** NSH platform suffix in the release asset name. */
  platform: string;
  /** Release asset file name. */
  asset: string;
  /** Published SHA-256 of the asset. */
  sha256: string;
  /** Executable path inside the extracted archive's `nsh` directory. */
  executable: string;
};

/**
 * Pinned archives per `${process.platform}/${process.arch}`.
 *
 * The Linux and macOS hashes mirror `nix/nsh.nix`; the Windows hash is the
 * published `nsh-windows-x86_64.zip` asset for the same release.
 */
const releases: Record<string, NshRelease> = {
  "linux/x64": {
    platform: "linux-x86_64",
    asset: "nsh-linux-x86_64.tar.gz",
    sha256: "cb087e1e6afeb4ce4c2e70d8f803ccffe376b0a73d48605e492ec50fbbd45bec",
    executable: "nsh/bin/nsh",
  },
  "darwin/arm64": {
    platform: "macos-arm64",
    asset: "nsh-macos-arm64.tar.gz",
    sha256: "cac434767b137f0ba98e4bf609bcffa3daaa87f858c0036235a4be4a36986a42",
    executable: "nsh/bin/nsh",
  },
  "win32/x64": {
    platform: "windows-x86_64",
    asset: "nsh-windows-x86_64.zip",
    sha256: "f22684757c75e744a3ede334ee0f3c395970f81e975349f33295d61734b7d640",
    executable: "nsh/bin/nsh.exe",
  },
};

/** Stop with an install error. */
function fail(message: string): never {
  throw new Error(message);
}

/** Run a command and return its trimmed stdout. */
function run(command: string, args: readonly string[]): string {
  const result = spawnSync(command, [...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (result.error) {
    fail(`could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(
      `${[command, ...args].join(" ")} exited with status ${
        result.status ?? "unknown"
      }`,
    );
  }
  return (result.stdout ?? "").trim();
}

/** Hash a file with SHA-256. */
function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** Whether an installed executable reports the pinned NSH version. */
function isInstalled(executable: string): boolean {
  if (!existsSync(executable)) {
    return false;
  }
  try {
    return run(executable, ["--version"]).startsWith(`nsh ${nshVersion}`);
  } catch {
    return false;
  }
}

/** The bsdtar Windows ships, which also extracts zip archives. */
function tarCommand(): string {
  if (process.platform !== "win32") {
    return "tar";
  }
  return join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
}

/** Download and install NSH, returning its bin directory. */
async function install(): Promise<string> {
  const key = `${process.platform}/${process.arch}`;
  const release = releases[key];
  if (!release) {
    fail(`NSH ${nshVersion} has no pinned archive for ${key}`);
  }

  const root = join(
    process.env.RUNNER_TEMP ?? tmpdir(),
    "polyglot-nsh",
    nshVersion,
  );
  const installRoot = join(root, release.platform);
  const executable = join(installRoot, release.executable);
  const binDir = dirname(executable);

  if (isInstalled(executable)) {
    console.log(`✓ NSH ${nshVersion} already installed at ${executable}`);
    return binDir;
  }

  rmSync(installRoot, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  const archive = join(root, release.asset);
  const local = process.env.POLYGLOT_NSH_ARCHIVE;
  if (local) {
    if (!existsSync(local)) {
      fail(`POLYGLOT_NSH_ARCHIVE does not exist: ${local}`);
    }
    copyFileSync(local, archive);
  } else {
    const url =
      `https://github.com/longbridge/nsh/releases/download/` +
      `v${nshVersion}/${release.asset}`;
    console.log(`Downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok) {
      fail(`download failed: ${response.status} ${response.statusText}`);
    }
    await Bun.write(archive, response);
  }

  const digest = sha256(archive);
  if (digest !== release.sha256) {
    fail(
      `checksum mismatch for ${release.asset}: ${digest}, ` +
        `expected ${release.sha256}`,
    );
  }
  console.log(`✓ ${release.asset} sha256 ${digest}`);

  mkdirSync(installRoot, { recursive: true });
  run(tarCommand(), ["-xf", archive, "-C", installRoot]);
  if (!existsSync(executable)) {
    fail(`archive did not contain ${release.executable}`);
  }
  if (process.platform !== "win32") {
    chmodSync(executable, 0o755);
  }
  const version = run(executable, ["--version"]);
  if (!version.startsWith(`nsh ${nshVersion}`)) {
    fail(`installed "${version}", expected nsh ${nshVersion}`);
  }
  console.log(`✓ ${version}`);
  return binDir;
}

const binDir = await install();
const githubPath = process.env.GITHUB_PATH;
if (githubPath) {
  appendFileSync(githubPath, `${binDir}\n`);
  console.log(`Added ${binDir} to GITHUB_PATH`);
} else {
  console.log(`Add ${binDir} to PATH`);
}
