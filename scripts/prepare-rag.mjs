import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolvePython() {
  if (process.env.PYTHON) return process.env.PYTHON;
  for (const candidate of ["python", "python3"]) {
    const probe = spawnSync(candidate, ["--version"], { stdio: "ignore" });
    if (probe.status === 0) return candidate;
  }
  return "python";
}

const result = spawnSync(
  resolvePython(),
  [path.join(root, "public", "prepare-rag", "prepare_rag_data.py")],
  {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
  }
);

process.exit(result.status ?? 1);
