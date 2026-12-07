import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import https from 'https';
import http from 'http';
import path from 'path';
import type { LocalAiDownloadProgress } from '../../../types/electron';
import {
  detectLocalAiHardware,
  findLlamaServerExe,
  getLocalAiBaseDir,
  getLocalAiModelPath,
  getLocalAiModelsDir,
  getLocalAiRuntimeDir,
  isAllowedDownloadHost,
  LOCAL_AI_MODEL_SPEC,
  LOCAL_AI_RUNTIME_SPECS,
  type LocalAiAssetSpec,
} from './localAiConfig';

export class LocalAiDownloader {
  private static activeDownload: Promise<{ success: boolean; error?: string; cancelled?: boolean }> | null = null;
  private static cancelled = false;
  private static activeReq: http.ClientRequest | null = null;

  public static isDownloading(): boolean {
    return this.activeDownload !== null;
  }

  public static cancel(): boolean {
    if (!this.activeDownload) return false;
    this.cancelled = true;
    try {
      this.activeReq?.destroy(new Error('Download cancelado pelo usuário.'));
    } catch {
      // ignora
    }
    this.activeReq = null;
    return true;
  }

  public static async downloadAll(
    gpuMode: 'auto' | 'cpu',
    onProgress: (p: LocalAiDownloadProgress) => void
  ): Promise<{ success: boolean; error?: string; cancelled?: boolean }> {
    if (this.activeDownload) {
      return { success: false, error: 'Já existe um download em andamento.' };
    }

    this.cancelled = false;
    const run = (async () => {
      try {
        const hw = detectLocalAiHardware();
        const modelExists = fs.existsSync(getLocalAiModelPath());
        if (!modelExists && hw.freeDiskGb > 0 && hw.freeDiskGb < 1.8) {
          return {
            success: false,
            error: `Espaço em disco insuficiente (${hw.freeDiskGb} GB livres). Libere pelo menos 2,0 GB no disco local.`,
          };
        }

        const runtimeDir = getLocalAiRuntimeDir();
        const modelsDir = getLocalAiModelsDir();
        fs.mkdirSync(runtimeDir, { recursive: true });
        fs.mkdirSync(modelsDir, { recursive: true });

        // 1. Runtime (llama-server.exe Windows x64)
        const runtimeSpec = LOCAL_AI_RUNTIME_SPECS[gpuMode === 'cpu' ? 'cpu' : 'vulkan'];
        const existingExe = findLlamaServerExe(runtimeDir);
        if (!existingExe) {
          const zipPath = path.join(getLocalAiBaseDir(), runtimeSpec.fileName);
          await this.downloadFileWithResume(runtimeSpec, zipPath, 'runtime', 'Baixando motor local (llama.cpp)...', onProgress);
          if (this.cancelled) return { success: false, cancelled: true };

          onProgress({
            stage: 'verifying',
            downloadedBytes: runtimeSpec.expectedBytes,
            totalBytes: runtimeSpec.expectedBytes,
            percent: 100,
            message: 'Verificando integridade SHA-256 do motor...',
          });
          await this.verifySha256OrThrow(zipPath, runtimeSpec.sha256, runtimeSpec.fileName);

          onProgress({
            stage: 'extracting',
            downloadedBytes: runtimeSpec.expectedBytes,
            totalBytes: runtimeSpec.expectedBytes,
            percent: 100,
            message: 'Extraindo arquivos do motor local...',
          });
          await this.extractZipSafe(zipPath, runtimeDir);
          try {
            fs.unlinkSync(zipPath);
          } catch {
            // ignora se já removido
          }

          if (!findLlamaServerExe(runtimeDir)) {
            throw new Error('O arquivo baixado não contém llama-server.exe.');
          }
        }

        // 2. Modelo GGUF (Qwen 3 1.7B Q4_K_M)
        const modelPath = getLocalAiModelPath();
        if (!fs.existsSync(modelPath)) {
          await this.downloadFileWithResume(
            LOCAL_AI_MODEL_SPEC,
            modelPath,
            'model',
            'Baixando Qwen 3 1.7B offline...',
            onProgress
          );
          if (this.cancelled) return { success: false, cancelled: true };
        }

        onProgress({
          stage: 'done',
          downloadedBytes: LOCAL_AI_MODEL_SPEC.expectedBytes,
          totalBytes: LOCAL_AI_MODEL_SPEC.expectedBytes,
          percent: 100,
          message: 'IA Local instalada e verificada com sucesso.',
        });
        return { success: true };
      } catch (err: any) {
        if (this.cancelled) {
          onProgress({
            stage: 'cancelled',
            downloadedBytes: 0,
            totalBytes: 0,
            percent: 0,
            message: 'Download cancelado. Você pode retomar depois.',
          });
          return { success: false, cancelled: true };
        }
        const message = err?.message || 'Falha ao baixar a IA Local.';
        onProgress({
          stage: 'error',
          downloadedBytes: 0,
          totalBytes: 0,
          percent: 0,
          message,
        });
        return { success: false, error: message };
      } finally {
        this.activeReq = null;
        this.activeDownload = null;
      }
    })();

    this.activeDownload = run;
    return run;
  }

  public static uninstall(): { success: boolean; error?: string } {
    if (this.activeDownload) {
      this.cancel();
    }
    try {
      const baseDir = getLocalAiBaseDir();
      if (fs.existsSync(baseDir)) {
        fs.rmSync(baseDir, { recursive: true, force: true });
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Não foi possível remover os arquivos da IA Local.' };
    }
  }

  private static async downloadFileWithResume(
    spec: LocalAiAssetSpec,
    destPath: string,
    stage: 'runtime' | 'model',
    label: string,
    onProgress: (p: LocalAiDownloadProgress) => void
  ): Promise<void> {
    const partPath = `${destPath}.part`;
    let existingBytes = fs.existsSync(partPath) ? fs.statSync(partPath).size : 0;
    if (existingBytes > spec.expectedBytes) {
      fs.unlinkSync(partPath);
      existingBytes = 0;
    }

    await this.fetchWithRedirects(spec.url, partPath, existingBytes, spec.expectedBytes, stage, label, onProgress, 0);
    if (this.cancelled) return;

    onProgress({
      stage: 'verifying',
      downloadedBytes: spec.expectedBytes,
      totalBytes: spec.expectedBytes,
      percent: 100,
      message: `Validando SHA-256 (${spec.fileName})...`,
    });

    await this.verifySha256OrThrow(partPath, spec.sha256, spec.fileName);
    if (fs.existsSync(destPath)) {
      fs.unlinkSync(destPath);
    }
    fs.renameSync(partPath, destPath);
  }

  private static async fetchWithRedirects(
    rawUrl: string,
    partPath: string,
    resumeOffset: number,
    expectedBytes: number,
    stage: 'runtime' | 'model',
    label: string,
    onProgress: (p: LocalAiDownloadProgress) => void,
    redirectCount: number
  ): Promise<void> {
    if (this.cancelled) return;
    if (redirectCount > 8) {
      throw new Error('Excesso de redirecionamentos durante o download.');
    }
    if (!isAllowedDownloadHost(rawUrl)) {
      throw new Error(`Origem de download não autorizada: ${rawUrl}`);
    }

    const parsed = new URL(rawUrl);
    const transport = parsed.protocol === 'https:' ? https : http;

    return new Promise<void>((resolve, reject) => {
      const headers: Record<string, string> = {
        'User-Agent': 'alloMail-Desktop/1.0',
      };
      if (resumeOffset > 0) {
        headers.Range = `bytes=${resumeOffset}-`;
      }

      const req = transport.get(parsed, { headers }, (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).href;
          this.fetchWithRedirects(
            nextUrl,
            partPath,
            resumeOffset,
            expectedBytes,
            stage,
            label,
            onProgress,
            redirectCount + 1
          )
            .then(resolve)
            .catch(reject);
          return;
        }

        if (status === 416) {
          // Já baixado por completo no .part
          res.resume();
          resolve();
          return;
        }

        if (status !== 200 && status !== 206) {
          res.resume();
          reject(new Error(`Servidor retornou HTTP ${status} ao baixar ${path.basename(partPath)}.`));
          return;
        }

        // Se o servidor ignorar Range e responder 200, recomeça do zero para nunca corromper o .part
        const appending = status === 206 && resumeOffset > 0;
        let downloaded = appending ? resumeOffset : 0;
        const contentLen = Number(res.headers['content-length'] || 0);
        const total = appending && contentLen > 0
          ? resumeOffset + contentLen
          : contentLen > 0
          ? contentLen
          : expectedBytes;

        const outStream = fs.createWriteStream(partPath, { flags: appending ? 'a' : 'w' });
        let lastEmitAt = 0;
        let lastBytes = downloaded;
        let speedBps = 0;

        const emitProgress = (force = false) => {
          const now = Date.now();
          if (!force && now - lastEmitAt < 250) return;
          const elapsedSec = Math.max(0.1, (now - lastEmitAt) / 1000);
          if (lastEmitAt > 0) {
            speedBps = Math.max(0, Math.round((downloaded - lastBytes) / elapsedSec));
          }
          lastEmitAt = now;
          lastBytes = downloaded;
          const percent = total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 0;
          onProgress({
            stage,
            downloadedBytes: downloaded,
            totalBytes: total,
            percent,
            speedBytesPerSec: speedBps,
            message: label,
          });
        };

        res.on('data', (chunk: Buffer) => {
          if (this.cancelled) {
            res.destroy();
            return;
          }
          downloaded += chunk.length;
          emitProgress(false);
        });

        res.on('error', (err) => {
          outStream.close();
          reject(err);
        });

        outStream.on('error', (err) => {
          res.destroy();
          reject(err);
        });

        outStream.on('finish', () => {
          if (this.cancelled) {
            resolve();
            return;
          }
          emitProgress(true);
          resolve();
        });

        res.pipe(outStream);
      });

      this.activeReq = req;
      req.setTimeout(30_000, () => {
        req.destroy(new Error('Tempo limite de conexão atingido durante o download.'));
      });
      req.on('error', (err) => {
        reject(err);
      });
    });
  }

  private static verifySha256OrThrow(filePath: string, expectedSha256: string, label: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('error', reject);
      stream.on('end', () => {
        const actual = hash.digest('hex').toLowerCase();
        if (actual !== expectedSha256.toLowerCase()) {
          try {
            fs.unlinkSync(filePath);
          } catch {
            // ignora
          }
          reject(new Error(`Assinatura SHA-256 inválida para ${label}. O arquivo foi descartado por segurança.`));
          return;
        }
        resolve();
      });
    });
  }

  private static extractZipSafe(zipPath: string, destDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (process.platform === 'win32') {
        execFile(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Expand-Archive -LiteralPath $env:ALLOMAIL_AI_ZIP -DestinationPath $env:ALLOMAIL_AI_DEST -Force',
          ],
          {
            env: {
              ...process.env,
              ALLOMAIL_AI_ZIP: zipPath,
              ALLOMAIL_AI_DEST: destDir,
            },
            windowsHide: true,
          },
          (err, _stdout, stderr) => {
            if (err) {
              reject(new Error(stderr?.trim() || err.message || 'Falha ao extrair motor local.'));
              return;
            }
            resolve();
          }
        );
        return;
      }

      execFile('unzip', ['-o', zipPath, '-d', destDir], (err, _stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message || 'Falha ao extrair motor local.'));
          return;
        }
        resolve();
      });
    });
  }
}
