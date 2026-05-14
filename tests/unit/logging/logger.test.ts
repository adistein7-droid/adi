import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../../../src/logging/logger.js';

async function makeTmpDir() {
  return mkdtemp(join(tmpdir(), 'adi_s-logger-test-'));
}

describe('Logger [Story 8.4, Decision 4 #1–#6]', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes info line to stdout', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.info('cli', 'test message');
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).toContain('[INFO]');
    expect(output).toContain('[cli]');
    expect(output).toContain('test message');
  });

  it('writes warn line with WARN level', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.warn('render', 'image skipped');
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).toContain('[WARN]');
    expect(output).toContain('[render]');
  });

  it('writes error line with ERROR level', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.error('cli', 'fatal issue');
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).toContain('[ERROR]');
  });

  it('includes meta key=value pairs in output', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.info('research', 'done', { model: 'gpt-4', candidates: '3' });
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).toContain('model=gpt-4');
    expect(output).toContain('candidates=3');
  });

  it('redacts secrets of length >= 8', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger(['sk-supersecret12345']);
    logger.info('cli', 'key is sk-supersecret12345 here');
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).not.toContain('sk-supersecret12345');
    expect(output).toContain('[REDACTED]');
  });

  it('does NOT redact short values (< 8 chars)', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger(['short']);
    logger.info('cli', 'short value short');
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).toContain('short');
  });

  it('writes to run_log.md after attachRunDir', async () => {
    const dir = await makeTmpDir();
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.attachRunDir(dir);
    logger.info('qa', 'passed with warnings');
    await new Promise((r) => setTimeout(r, 10)); // let sync write settle
    const logContent = await readFile(join(dir, 'run_log.md'), 'utf8');
    expect(logContent).toContain('[INFO]');
    expect(logContent).toContain('[qa]');
    expect(logContent).toContain('passed with warnings');
    await rm(dir, { recursive: true });
    write.mockRestore();
  });

  it('does NOT write to file before attachRunDir', async () => {
    const dir = await makeTmpDir();
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.info('cli', 'early log before run dir');
    // run_log.md should NOT exist
    const { access } = await import('node:fs/promises');
    await expect(access(join(dir, 'run_log.md'))).rejects.toThrow();
    await rm(dir, { recursive: true });
    write.mockRestore();
  });

  it('debug does NOT write to stdout when ADI_S_DEBUG is not set', () => {
    const orig = process.env['ADI_S_DEBUG'];
    delete process.env['ADI_S_DEBUG'];
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.debug('cli', 'debug message');
    expect(write).not.toHaveBeenCalled();
    process.env['ADI_S_DEBUG'] = orig ?? '';
    write.mockRestore();
  });

  it('debug writes to stdout when ADI_S_DEBUG=1', () => {
    process.env['ADI_S_DEBUG'] = '1';
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.debug('cli', 'debug message');
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    expect(output).toContain('debug message');
    delete process.env['ADI_S_DEBUG'];
    write.mockRestore();
  });

  it('line format starts with dash and timestamp', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logger = new Logger([]);
    logger.info('validate', 'check');
    const output = write.mock.calls.map((c) => String(c[0])).join('');
    // Matches: - HH:MM:SS [LEVEL] [stage] ...
    expect(output).toMatch(/^- \d{2}:\d{2}:\d{2} \[/);
    write.mockRestore();
  });
});
