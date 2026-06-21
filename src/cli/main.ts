#!/usr/bin/env node

/**
 * Load .env before anything else so credentials are available
 * to all commands. Defaults to .env in the current working directory.
 * Override with: adi_s --env-file /path/to/.env <command>
 * [Story 1.5, FR47, AR3]
 */
import { loadEnvFile } from '../config/load-env-file.js';

// Parse --env-file early, before Commander takes over, so the env is
// populated before any command's action handler runs.
const envFileIdx = process.argv.indexOf('--env-file');
const envFilePath = envFileIdx !== -1 ? process.argv[envFileIdx + 1] : undefined;
loadEnvFile(envFilePath);

import { Command } from 'commander';
import { registerRunCommand } from './commands/run.js';
import { registerValidateCommand } from './commands/validate.js';
import { registerPushCommand } from './commands/push.js';
import { registerRenderCommand } from './commands/render.js';
import { registerEnhanceCommand } from './commands/enhance.js';
import { registerDoctorCommand } from './commands/doctor.js';
import { registerJunCommand } from './commands/jun.js';
import { registerDashboardCommand } from './commands/dashboard.js';

const version = '0.1.0';

const program = new Command();

program
  .name('adi_s')
  .description('AI-powered artist onboarding and Shopify product listing generator for the Guzmmelier gallery')
  .version(version)
  .option(
    '--env-file <path>',
    'Path to .env file (default: .env in current directory)',
    '.env',
  );

registerRunCommand(program);
registerValidateCommand(program);
registerPushCommand(program);
registerRenderCommand(program);
registerEnhanceCommand(program);
registerDoctorCommand(program);
registerJunCommand(program);
registerDashboardCommand(program);

program.parse();
