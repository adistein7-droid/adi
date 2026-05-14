import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Valid pipeline stage names. Flows through every log line so grep-by-stage works.
 * [Decision 4 #2]
 */
export type Stage =
  | 'validate'
  | 'research'
  | 'content'
  | 'qa'
  | 'executor'
  | 'render'
  | 'push'
  | 'cli';

/**
 * Dual-sink logger: writes to stdout + active run dir's `run_log.md`.
 *
 * - Line format: `- HH:MM:SS [LEVEL] [stage] message (key=val, key=val)` [Decision 4 #2]
 * - Secret redaction: any value ≥8 chars from loadedEnv is replaced with `[REDACTED]` [Decision 4 #4]
 * - `attachRunDir()` activates file sink; logs before activation go to stdout only [Decision 4 #5]
 * - `debug` writes to stdout only when `ADI_S_DEBUG=1` is set [Decision 4 #6]
 * [AR25–AR26, Story 8.4, FR44]
 */
export class Logger {
  private readonly redactionList: readonly string[];
  private runLogPath: string | null = null;

  constructor(redactionList: readonly string[]) {
    this.redactionList = redactionList.filter((v) => v.length >= 8);
  }

  /**
   * Activate the file sink. Call immediately after the run directory is created.
   * Writes a header line to run_log.md. [Decision 4 #5]
   */
  attachRunDir(runDirPath: string): void {
    this.runLogPath = join(runDirPath, 'run_log.md');
    // Write header synchronously so subsequent appends have a valid file
    const header = `# Run Log — ${runDirPath}\n\n`;
    try {
      appendFileSync(this.runLogPath, header, 'utf8');
    } catch {
      // Non-fatal — file-sink log failures never crash the pipeline
    }
  }

  info(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    this.emit('INFO', stage, message, meta);
  }

  warn(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    this.emit('WARN', stage, message, meta);
  }

  error(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    this.emit('ERROR', stage, message, meta);
  }

  debug(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    if (process.env['ADI_S_DEBUG'] !== '1') return;
    process.stdout.write(this.formatLine('DEBUG', stage, message, meta) + '\n');
  }

  private emit(
    level: 'INFO' | 'WARN' | 'ERROR',
    stage: Stage,
    message: string,
    meta?: Record<string, unknown>,
  ): void {
    const line = this.formatLine(level, stage, message, meta);
    process.stdout.write(line + '\n');
    if (this.runLogPath) {
      try {
        appendFileSync(this.runLogPath, line + '\n', 'utf8');
      } catch {
        // Non-fatal
      }
    }
  }

  private formatLine(
    level: string,
    stage: Stage,
    message: string,
    meta?: Record<string, unknown>,
  ): string {
    const ts = new Date().toISOString().slice(11, 19); // HH:MM:SS
    const metaStr =
      meta && Object.keys(meta).length > 0
        ? ' (' + Object.entries(meta).map(([k, v]) => `${k}=${String(v)}`).join(', ') + ')'
        : '';
    const raw = `- ${ts} [${level}] [${stage}] ${message}${metaStr}`;
    return this.redact(raw);
  }

  private redact(s: string): string {
    let result = s;
    for (const secret of this.redactionList) {
      // replaceAll with string literal — safe, no regex
      result = result.split(secret).join('[REDACTED]');
    }
    return result;
  }
}
