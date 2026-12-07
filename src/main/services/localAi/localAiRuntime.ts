import { ChildProcess, spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import type {
  LocalAiGenerateRequest,
  LocalAiGenerateResponse,
  LocalAiStatus,
  LocalAiStreamChunk,
} from '../../../types/electron';
import {
  computeRecommendedThreads,
  detectLocalAiHardware,
  findLlamaServerExe,
  getInstalledLocalAiBytes,
  getLocalAiModelPath,
  getLocalAiRuntimeDir,
  LOCAL_AI_MODEL_NAME,
  type CpuProfile,
} from './localAiConfig';
import { LocalAiDownloader } from './localAiDownloader';
import { buildLocalAiMessages, stripThinkBlocks } from './localAiPrompts';

interface RuntimeOptions {
  autoUnloadMinutes?: number;
  cpuProfile?: CpuProfile;
  gpuMode?: 'auto' | 'cpu';
  contextSize?: 2048 | 4096;
}

class LocalAiHttpError extends Error {
  public readonly statusCode: number;
  public readonly errorType?: string;
  public readonly rawMessage?: string;

  constructor(statusCode: number, errorType?: string, rawMessage?: string) {
    super(`Motor IA retornou HTTP ${statusCode}${errorType ? ` (${errorType})` : ''}`);
    this.name = 'LocalAiHttpError';
    this.statusCode = statusCode;
    this.errorType = errorType;
    this.rawMessage = rawMessage;
  }
}

function isExceedContextError(err: unknown): boolean {
  if (err instanceof LocalAiHttpError) {
    if (err.errorType === 'exceed_context_size_error') return true;
    return String(err.rawMessage || '').includes('exceed_context_size_error');
  }
  return String((err as any)?.message || '').includes('exceed_context_size_error');
}

export function getLocalAiStatus(): LocalAiStatus {
  const runtimeDir = getLocalAiRuntimeDir();
  const exePath = findLlamaServerExe(runtimeDir);
  const modelPath = getLocalAiModelPath();
  const runtimeInstalled = Boolean(exePath);
  const modelInstalled = fs.existsSync(modelPath);
  return {
    installed: runtimeInstalled && modelInstalled,
    runtimeInstalled,
    modelInstalled,
    running: LocalAiRuntime.isRunning(),
    downloading: LocalAiDownloader.isDownloading(),
    activeBackend: LocalAiRuntime.getActiveBackend(),
    modelName: LOCAL_AI_MODEL_NAME,
    installedSizeBytes: getInstalledLocalAiBytes(),
    hardware: detectLocalAiHardware(),
    lastError: LocalAiRuntime.getLastError(),
  };
}

export class LocalAiRuntime {
  private static child: ChildProcess | null = null;
  private static port = 0;
  private static apiKey = '';
  private static activeConfigKey = '';
  private static activeContextSize = 4096;
  private static activeBackend: 'vulkan' | 'cpu' | undefined;
  private static lastError: string | undefined;
  private static unloadTimer: NodeJS.Timeout | null = null;
  private static startingPromise: Promise<void> | null = null;
  private static activeRequests = new Map<string, AbortController>();

  public static isRunning(): boolean {
    return Boolean(this.child && !this.child.killed && this.child.exitCode === null && this.port > 0);
  }

  public static getActiveBackend(): 'vulkan' | 'cpu' | undefined {
    return this.activeBackend;
  }

  public static getLastError(): string | undefined {
    return this.lastError;
  }

  public static stop(): void {
    if (this.unloadTimer) {
      clearTimeout(this.unloadTimer);
      this.unloadTimer = null;
    }
    for (const ac of this.activeRequests.values()) {
      try {
        ac.abort();
      } catch {
        // ignora
      }
    }
    this.activeRequests.clear();

    if (this.child) {
      try {
        this.child.kill();
      } catch {
        // ignora
      }
      this.child = null;
    }
    this.port = 0;
    this.apiKey = '';
    this.activeConfigKey = '';
  }

  public static cancelGenerate(requestId?: string): boolean {
    if (requestId) {
      const ac = this.activeRequests.get(requestId);
      if (!ac) return false;
      ac.abort();
      this.activeRequests.delete(requestId);
      return true;
    }
    if (this.activeRequests.size === 0) return false;
    for (const ac of this.activeRequests.values()) {
      ac.abort();
    }
    this.activeRequests.clear();
    return true;
  }

  private static scheduleAutoUnload(minutes?: number): void {
    if (this.unloadTimer) {
      clearTimeout(this.unloadTimer);
      this.unloadTimer = null;
    }
    const mins = typeof minutes === 'number' ? minutes : 5;
    if (mins <= 0) return;
    this.unloadTimer = setTimeout(() => {
      if (this.activeRequests.size === 0) {
        this.stop();
      } else {
        this.scheduleAutoUnload(mins);
      }
    }, mins * 60_000);
  }

  private static findFreeLoopbackPort(): Promise<number> {
    return new Promise((resolve, reject) => {
      const srv = net.createServer();
      srv.unref();
      srv.on('error', reject);
      srv.listen(0, '127.0.0.1', () => {
        const addr = srv.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        srv.close(() => {
          if (!port) reject(new Error('Não foi possível reservar porta local para a IA.'));
          else resolve(port);
        });
      });
    });
  }

  private static async ensureStarted(opts: RuntimeOptions): Promise<void> {
    const exePath = findLlamaServerExe();
    const modelPath = getLocalAiModelPath();
    if (!exePath || !fs.existsSync(modelPath)) {
      throw new Error('IA Local não instalada. Acesse Configurações -> IA Local para baixar.');
    }

    const hw = detectLocalAiHardware();
    const ctxSize = opts.contextSize || hw.defaultContextSize || 4096;
    const cpuProfile: CpuProfile = opts.cpuProfile || 'balanced';
    const gpuMode = opts.gpuMode || 'auto';
    const configKey = `${ctxSize}|${cpuProfile}|${gpuMode}`;

    if (this.isRunning() && this.activeConfigKey === configKey) {
      this.activeContextSize = ctxSize;
      this.scheduleAutoUnload(opts.autoUnloadMinutes);
      return;
    }

    if (this.startingPromise) {
      await this.startingPromise;
      if (this.isRunning() && this.activeConfigKey === configKey) {
        this.activeContextSize = ctxSize;
        this.scheduleAutoUnload(opts.autoUnloadMinutes);
        return;
      }
    }

    const startPromise = (async () => {
      this.stop();
      this.lastError = undefined;
      const threads = computeRecommendedThreads(hw.cpuCores, cpuProfile);
      try {
        await this.spawnAndWaitHealth(exePath, modelPath, ctxSize, threads, gpuMode === 'cpu' ? '0' : 'auto');
        this.activeBackend = gpuMode === 'cpu' ? 'cpu' : 'vulkan';
      } catch (err: any) {
        if (gpuMode === 'auto' && !String(err?.message || '').includes('bloqueado')) {
          // Fallback automático para CPU caso a GPU/Vulkan falhe em hardware corporativo
          this.stop();
          await this.spawnAndWaitHealth(exePath, modelPath, ctxSize, threads, '0');
          this.activeBackend = 'cpu';
        } else {
          this.lastError = err?.message || 'Erro ao iniciar IA Local.';
          throw err;
        }
      }
      this.activeConfigKey = configKey;
      this.activeContextSize = ctxSize;
      this.scheduleAutoUnload(opts.autoUnloadMinutes);
    })();

    this.startingPromise = startPromise;
    try {
      await startPromise;
    } finally {
      this.startingPromise = null;
    }
  }

  private static async spawnAndWaitHealth(
    exePath: string,
    modelPath: string,
    ctxSize: number,
    threads: number,
    gpuLayers: 'auto' | '0'
  ): Promise<void> {
    const port = await this.findFreeLoopbackPort();
    const apiKey = crypto.randomBytes(32).toString('hex');
    const args = [
      '-m',
      modelPath,
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--api-key',
      apiKey,
      '-c',
      String(ctxSize),
      '-t',
      String(threads),
      '-ngl',
      gpuLayers,
      '--no-webui',
    ];

    let spawnError: Error | null = null;
    let exitedEarly = false;
    let stderrTail = '';

    const child = spawn(exePath, args, {
      cwd: path.dirname(exePath),
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString('utf8')).slice(-1500);
    });

    child.on('error', (err: any) => {
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        spawnError = new Error('Execução do motor local bloqueada pelo antivírus ou política do Windows.');
      } else {
        spawnError = err;
      }
    });

    child.on('exit', () => {
      exitedEarly = true;
      if (this.child === child) {
        this.child = null;
        this.port = 0;
      }
    });

    this.child = child;
    this.port = port;
    this.apiKey = apiKey;

    const deadline = Date.now() + 35_000;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (exitedEarly) {
        throw new Error(stderrTail.trim() || 'O motor local encerrou antes de ficar pronto.');
      }
      const ok = await this.checkHealth(port, apiKey);
      if (ok) return;
      await new Promise((r) => setTimeout(r, 250));
    }

    this.stop();
    throw new Error('Tempo limite ao carregar o Qwen 3 na memória.');
  }

  private static checkHealth(port: number, apiKey: string): Promise<boolean> {
    return new Promise((resolve) => {
      const req = http.get(
        {
          hostname: '127.0.0.1',
          port,
          path: '/health',
          headers: { Authorization: `Bearer ${apiKey}` },
          timeout: 1200,
        },
        (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        }
      );
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    });
  }

  public static async generate(
    req: LocalAiGenerateRequest,
    onChunk?: (chunk: LocalAiStreamChunk) => void
  ): Promise<LocalAiGenerateResponse> {
    const startedAt = Date.now();
    const ac = new AbortController();
    this.activeRequests.set(req.requestId, ac);

    try {
      await this.ensureStarted({
        autoUnloadMinutes: req.options?.autoUnloadMinutes,
        cpuProfile: req.options?.cpuProfile,
        gpuMode: req.options?.gpuMode,
        contextSize: req.options?.contextSize,
      });

      const effectiveCtx = this.activeContextSize || req.options?.contextSize || 4096;
      const executePrompt = async (maxInputCharsOverride?: number): Promise<string> => {
        const prompt = buildLocalAiMessages(req, {
          contextSize: effectiveCtx,
          maxInputCharsOverride,
        });
        const bodyJson = JSON.stringify({
          model: 'qwen3-1.7b',
          stream: true,
          temperature: prompt.temperature,
          max_tokens: prompt.maxTokens,
          chat_template_kwargs: { enable_thinking: false },
          messages: [
            { role: 'system', content: prompt.system },
            { role: 'user', content: prompt.user },
          ],
        });
        return this.postChatStream(req.requestId, bodyJson, ac.signal, onChunk);
      };

      let rawText: string;
      try {
        rawText = await executePrompt();
      } catch (firstErr: any) {
        if (ac.signal.aborted || !isExceedContextError(firstErr)) {
          throw firstErr;
        }
        // Retry automático com orçamento mais restrito caso a tokenização ainda ultrapasse o n_ctx
        rawText = await executePrompt(1000);
      }

      const cleaned = stripThinkBlocks(rawText);
      this.scheduleAutoUnload(req.options?.autoUnloadMinutes);

      return {
        success: true,
        text: cleaned,
        durationMs: Date.now() - startedAt,
        backend: this.activeBackend,
      };
    } catch (err: any) {
      if (ac.signal.aborted) {
        return { success: false, cancelled: true, error: 'Geração cancelada pelo usuário.' };
      }
      if (isExceedContextError(err)) {
        this.lastError =
          'O conteúdo do e-mail excedeu o limite de contexto da IA Local mesmo após compactação. ' +
          'Tente encurtar o texto ou aumentar o contexto em Configurações -> IA Local.';
      } else if (err instanceof LocalAiHttpError) {
        this.lastError = `O motor da IA Local retornou um erro ao processar o pedido (HTTP ${err.statusCode}). Tente novamente.`;
      } else {
        this.lastError = err?.message || 'Falha ao gerar resposta com a IA Local.';
      }
      return { success: false, error: this.lastError };
    } finally {
      this.activeRequests.delete(req.requestId);
    }
  }

  private static postChatStream(
    requestId: string,
    bodyJson: string,
    signal: AbortSignal,
    onChunk?: (chunk: LocalAiStreamChunk) => void
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.port || !this.apiKey) {
        reject(new Error('Motor da IA Local não está ativo.'));
        return;
      }

      const httpReq = http.request(
        {
          hostname: '127.0.0.1',
          port: this.port,
          path: '/v1/chat/completions',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyJson),
            Authorization: `Bearer ${this.apiKey}`,
          },
        },
        (res) => {
          if ((res.statusCode || 0) >= 400) {
            let errBody = '';
            res.on('data', (d) => {
              if (errBody.length < 1000) {
                errBody += d.toString('utf8');
              }
            });
            res.on('end', () => {
              let errorType: string | undefined;
              let rawMessage: string | undefined;
              try {
                const parsed = JSON.parse(errBody);
                errorType = parsed?.error?.type;
                rawMessage = parsed?.error?.message;
              } catch {
                // body não era JSON
              }
              reject(
                new LocalAiHttpError(
                  res.statusCode || 500,
                  errorType,
                  rawMessage || errBody.slice(0, 300)
                )
              );
            });
            return;
          }

          let buffer = '';
          let fullRaw = '';
          let emittedLen = 0;

          const flushVisibleDelta = (done = false) => {
            // Oculta qualquer tag <think> caso apareça antes da resposta final
            const lowered = fullRaw.toLowerCase();
            if (lowered.includes('<think>') && !lowered.includes('</think>')) {
              return;
            }
            const cleanSoFar = stripThinkBlocks(fullRaw);
            if (cleanSoFar.length > emittedLen) {
              const delta = cleanSoFar.slice(emittedLen);
              emittedLen = cleanSoFar.length;
              onChunk?.({ requestId, delta, done });
            } else if (done) {
              onChunk?.({ requestId, delta: '', done: true });
            }
          };

          res.on('data', (chunk: Buffer) => {
            buffer += chunk.toString('utf8');
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (payload === '[DONE]') {
                flushVisibleDelta(true);
                continue;
              }
              try {
                const parsed = JSON.parse(payload);
                const delta = parsed?.choices?.[0]?.delta?.content;
                if (typeof delta === 'string' && delta.length > 0) {
                  fullRaw += delta;
                  flushVisibleDelta(false);
                }
              } catch {
                // ignora chunk JSON parcial
              }
            }
          });

          res.on('end', () => {
            flushVisibleDelta(true);
            resolve(fullRaw);
          });
          res.on('error', reject);
        }
      );

      const onAbort = () => {
        httpReq.destroy(new Error('Cancelado pelo usuário.'));
      };
      signal.addEventListener('abort', onAbort, { once: true });

      httpReq.setTimeout(45_000, () => {
        httpReq.destroy(new Error('Tempo limite (45s) excedido na geração da IA Local.'));
      });
      httpReq.on('error', (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      });
      httpReq.on('close', () => {
        signal.removeEventListener('abort', onAbort);
      });

      httpReq.write(bodyJson);
      httpReq.end();
    });
  }
}
