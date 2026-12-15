import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cacheIndex = path.join(root, "agents", "_data", "index.json");
const filesDir = path.join(root, "public", "prepare-rag", "files");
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

function getRequiredPackages() {
  let entries = [];
  try {
    entries = readdirSync(filesDir);
  } catch {
    return [];
  }

  const extensions = new Set(entries.map((name) => path.extname(name).toLowerCase()));
  const packages = [];
  if (extensions.has(".pdf")) packages.push({ module: "pypdf", spec: "pypdf>=4.0.0" });
  if (extensions.has(".docx")) packages.push({ module: "docx", spec: "python-docx>=1.1.0" });
  return packages;
}

function hasRequiredDeps(packages) {
  if (packages.length === 0) return true;
  const importCode = `import ${packages.map((item) => item.module).join(", ")}`;
  return spawnSync(python, ["-c", importCode], { stdio: "ignore", env: pythonEnv }).status === 0;
}

const requiredPackages = getRequiredPackages();
let depsAvailable = hasRequiredDeps(requiredPackages);

// Deployment builds should not fail just because optional Python packages are
// absent when generated knowledge-base data is already available.
if (!depsAvailable) {
  if (allowCached && hasCache) {
    console.warn(
      "[prepare-rag] Required Python packages are missing; keeping existing agents/_data. Install public/prepare-rag/requirements.txt when source documents change."
    );
    process.exit(0);
  }

  if (allowCached) {
    const specs = requiredPackages.map((item) => item.spec);
    console.warn(`[prepare-rag] Installing Python dependencies: ${specs.join(", ")}`);
    const install = spawnSync(
      python,
      ["-m", "pip", "install", "--disable-pip-version-check", "--no-input", ...specs],
      { cwd: root, stdio: "inherit", env: pythonEnv }
    );

    // Some managed Python environments (e.g. pyenv) return a non-zero status
    // from post-install rehash hooks even though the packages are installed.
    depsAvailable = hasRequiredDeps(requiredPackages);
    if (!depsAvailable) {
      const detail = install.error ? install.error.message : `exit code ${install.status}`;
      console.error(
        `[prepare-rag] Failed to install Python dependencies (${detail}). Commit agents/_data or install public/prepare-rag/requirements.txt in the build environment.`
      );
      process.exit(1);
    }
    if (install.status !== 0) {
      console.warn(
        "[prepare-rag] pip reported a non-zero exit after installation, but the required packages are importable; continuing."
      );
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
