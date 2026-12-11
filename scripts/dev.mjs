import { spawn, spawnSync } from "node:child_process";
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

const python = resolvePython();
const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");

const backend = spawn(
  python,
  ["-m", "uvicorn", "server.local_app:app", "--host", "127.0.0.1", "--port", "8000"],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      RAG_DOMAIN_MODE: process.env.RAG_DOMAIN_MODE || "local",
      VITE_RUNTIME: "local",
      PYTHONIOENCODING: "utf-8",
      PYTHONUTF8: "1",
    },
  }
);

const frontend = spawn(process.execPath, [viteBin], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, VITE_RUNTIME: "local" },
});

let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  backend.kill();
  frontend.kill();
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
backend.on("exit", (code) => shutdown(code ?? 0));
frontend.on("exit", (code) => shutdown(code ?? 0));
