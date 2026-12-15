import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cacheIndex = path.join(root, "agents", "_data", "index.json");
const allowCached = process.argv.includes("--allow-cached");
const hasCache = existsSync(cacheIndex);

function getPythonVersion(command) {
  const probe = spawnSync(
    command,
    ["-c", "import sys; sys.stdout.write('%d.%d' % sys.version_info[:2])"],
    { encoding: "utf8" }
  );
  if (probe.status !== 0) return null;

  const [majorText, minorText] = probe.stdout.trim().split(".");
  const major = Number.parseInt(majorText, 10);
  const minor = Number.parseInt(minorText, 10);
  return Number.isInteger(major) && Number.isInteger(minor) ? { major, minor } : null;
}

function isSupportedPython(command) {
  const version = getPythonVersion(command);
  return Boolean(version && version.major === 3 && version.minor >= 7);
}

function resolvePython() {
  if (process.env.PYTHON) {
    return isSupportedPython(process.env.PYTHON) ? process.env.PYTHON : null;
  }

  for (const candidate of ["python3", "python"]) {
    if (isSupportedPython(candidate)) return candidate;
  }
  return null;
}

const python = resolvePython();

if (!python) {
  if (allowCached && hasCache) {
    console.warn(
      "[prepare-rag] Python 3.7+ not found; keeping existing agents/_data. Run `npm run prepare-rag` with Python 3.7+ when source documents change."
    );
    process.exit(0);
  }
  console.error(
    "[prepare-rag] Python 3.7+ is required to rebuild the knowledge base. Install python3 or set PYTHON to a Python 3.7+ executable."
  );
  process.exit(1);
}

const pythonEnv = { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" };
const depsAvailable =
  spawnSync(python, ["-c", "import pypdf, docx"], { stdio: "ignore" }).status === 0;

// Deployment builds should not fail just because optional Python packages are
// absent when generated knowledge-base data is already available.
if (!depsAvailable) {
  if (allowCached && hasCache) {
    console.warn(
      "[prepare-rag] Python packages pypdf/python-docx are missing; keeping existing agents/_data. Install public/prepare-rag/requirements.txt when source documents change."
    );
    process.exit(0);
  }

  if (allowCached) {
    const requirementsPath = path.join(root, "public", "prepare-rag", "requirements.txt");
    console.warn("[prepare-rag] Installing Python dependencies for the knowledge base...");
    const install = spawnSync(
      python,
      ["-m", "pip", "install", "--disable-pip-version-check", "-r", requirementsPath],
      { cwd: root, stdio: "inherit", env: pythonEnv }
    );
    if (install.error || install.status !== 0) {
      console.error(
        "[prepare-rag] Failed to install public/prepare-rag/requirements.txt. Commit agents/_data or install the dependencies in the build environment."
      );
      process.exit(1);
    }
  }
}

const result = spawnSync(
  python,
  [path.join(root, "public", "prepare-rag", "prepare_rag_data.py")],
  {
    cwd: root,
    stdio: "inherit",
    env: pythonEnv,
  }
);

if (result.error) {
  console.error(`[prepare-rag] Failed to start ${python}: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
