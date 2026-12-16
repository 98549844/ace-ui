// #!/usr/bin/env node

import { runBuildConfig } from './buildConf.ts';
import chalk from 'chalk';

import pkg from '../../package.json' with { type: 'json' };

export const runBuild = async () => {
  try {
    const argvList = process.argv.splice(2);
    const modeIndex = argvList.indexOf('--mode');
    const mode = modeIndex > -1 && argvList[modeIndex + 1] ? argvList[modeIndex + 1] : 'production';

    // Generate configuration file
    if (!argvList.includes('disabled-config')) {
      await runBuildConfig(mode);
    }

    console.log(`✨ ${chalk.cyan(`[${pkg.name}]`)}` + ' - build successfully!');
  } catch (error) {
    console.log(chalk.red('vite build error:\n' + error));
    process.exit(1);
  }
};
runBuild();
