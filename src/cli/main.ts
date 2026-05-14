#!/usr/bin/env node
import { Command } from 'commander';
import { registerRunCommand } from './commands/run.js';
import { registerValidateCommand } from './commands/validate.js';
import { registerPushCommand } from './commands/push.js';
import { registerRenderCommand } from './commands/render.js';

const version = '0.1.0';

const program = new Command();

program
  .name('adi_s')
  .description('AI-powered artist onboarding and Shopify product listing generator for the Guzmmelier gallery')
  .version(version);

registerRunCommand(program);
registerValidateCommand(program);
registerPushCommand(program);
registerRenderCommand(program);

program.parse();
