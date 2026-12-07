import fs from 'fs';
import os from 'os';
import path from 'path';
import type { LocalAiHardwareInfo } from '../../../types/electron';

export interface LocalAiAssetSpec {
  id: string;
  fileName: string;
  url: string;
  expectedBytes: number;
  sha256: string;
}

export const LOCAL_AI_MODEL_NAME = 'Qwen 3 1.7B (Q4_K_M)';

export const LOCAL_AI_MODEL_SPEC: LocalAiAssetSpec = {
  id: 'qwen3-1.7b-q4_k_m',
  fileName: 'Qwen3-1.7B-Q4_K_M.gguf',
  url: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf?download=true',
  expectedBytes: 1107409472,
  sha256: 'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897',
};

export const LOCAL_AI_RUNTIME_SPECS: Record<'vulkan' | 'cpu', LocalAiAssetSpec> = {
  vulkan: {
    id: 'llama-b13045-vulkan-win-x64',
    fileName: 'llama-b13045-bin-win-vulkan-x64.zip',
    url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13045/llama-b13045-bin-win-vulkan-x64.zip',
    expectedBytes: 38685391,
    sha256: '23aa569bf57261b23feeb1f921d437e812c26136181fbecfe57ba709f5f8be31',
  },
  cpu: {
    id: 'llama-b13045-cpu-win-x64',
    fileName: 'llama-b13045-bin-win-cpu-x64.zip',
    url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13045/llama-b13045-bin-win-cpu-x64.zip',
    expectedBytes: 25634548,
    sha256: '02c73a47eb518f9ccb4b1f6bff6e37114da92013d7397df17fc2ab4c9b5145b6',
  },
};

export type CpuProfile = 'eco' | 'balanced' | 'max';

/**
 * Resolve o diretório local do usuário (nunca pasta de rede UNC, pois `llama-server.exe`
 * e o arquivo `.gguf` carregado via `mmap` exigem disco local).
 */
export function resolveLocalUserDataDir(): string {
  try {
    // Carregamento sob demanda evita erro ao rodar funções puras fora do Electron (ex.: Vitest)
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electronMod = require('electron');
    if (electronMod?.app && typeof electronMod.app.getPath === 'function') {
      return electronMod.app.getPath('userData');
    }
  } catch {
    // fallback fora do Electron
  }
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'allomail');
}

export function getLocalAiBaseDir(): string {
  return path.join(resolveLocalUserDataDir(), 'ai-local');
}

export function getLocalAiRuntimeDir(): string {
  return path.join(getLocalAiBaseDir(), 'runtime');
}

export function getLocalAiModelsDir(): string {
  return path.join(getLocalAiBaseDir(), 'models');
}

export function getLocalAiModelPath(): string {
  return path.join(getLocalAiModelsDir(), LOCAL_AI_MODEL_SPEC.fileName);
}

/**
 * Localiza o executável `llama-server.exe` dentro da pasta de runtime (raiz ou 1 subnível).
 */
export function findLlamaServerExe(runtimeDir: string = getLocalAiRuntimeDir()): string | null {
  if (!runtimeDir || !fs.existsSync(runtimeDir)) return null;
  const direct = path.join(runtimeDir, 'llama-server.exe');
  if (fs.existsSync(direct)) return direct;

  try {
    const entries = fs.readdirSync(runtimeDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const nested = path.join(runtimeDir, entry.name, 'llama-server.exe');
        if (fs.existsSync(nested)) return nested;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Permite downloads apenas de origens HTTPS oficiais e confiáveis (Hugging Face e GitHub).
 */
export function isAllowedDownloadHost(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return (
    host === 'huggingface.co' ||
    host.endsWith('.hf.co') ||
    host.endsWith('.huggingface.co') ||
    host === 'github.com' ||
    host.endsWith('.githubusercontent.com')
  );
}

/**
 * Calcula quantas threads de CPU dedicar ao motor para manter o sistema responsivo.
 */
export function computeRecommendedThreads(cpuCores: number, profile: CpuProfile): number {
  const cores = Math.max(1, Math.floor(cpuCores || 4));
  if (profile === 'eco') {
    return Math.max(1, Math.floor(cores * 0.25));
  }
  if (profile === 'max') {
    return Math.max(2, cores - 1);
  }
  return Math.max(2, Math.floor(cores * 0.5));
}

function measureDirBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += measureDirBytes(full);
      } else if (entry.isFile()) {
        try {
          total += fs.statSync(full).size;
        } catch {
          // ignora arquivo em uso
        }
      }
    }
  } catch {
    return total;
  }
  return total;
}

export function getInstalledLocalAiBytes(): number {
  return measureDirBytes(getLocalAiRuntimeDir()) + measureDirBytes(getLocalAiModelsDir());
}

export function detectLocalAiHardware(): LocalAiHardwareInfo {
  const totalRamGb = Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10;
  const freeRamGb = Math.round((os.freemem() / (1024 ** 3)) * 10) / 10;
  const cpuCores = Math.max(1, os.cpus()?.length || 4);
  const storageDir = getLocalAiBaseDir();

  let freeDiskGb = 0;
  try {
    const probePath = fs.existsSync(storageDir) ? storageDir : resolveLocalUserDataDir();
    fs.mkdirSync(probePath, { recursive: true });
    const stat = fs.statfsSync(probePath);
    freeDiskGb = Math.round(((stat.bavail * stat.bsize) / (1024 ** 3)) * 10) / 10;
  } catch {
    freeDiskGb = 0;
  }

  const recommended = totalRamGb >= 7.5;
  let warning: string | undefined;
  if (!recommended) {
    warning = `Este computador possui ${totalRamGb} GB de RAM. A IA Local funciona melhor com 8 GB ou mais.`;
  } else if (freeDiskGb > 0 && freeDiskGb < 2.0 && !fs.existsSync(getLocalAiModelPath())) {
    warning = `Espaço livre baixo (${freeDiskGb} GB). É necessário pelo menos 2,0 GB livres no disco local.`;
  }

  return {
    totalRamGb,
    freeRamGb,
    cpuCores,
    freeDiskGb,
    storageDir,
    recommended,
    warning,
    defaultContextSize: totalRamGb >= 14 ? 4096 : 2048,
  };
}
