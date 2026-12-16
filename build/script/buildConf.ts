/**
 * Generate additional configuration files when used for packaging. The file can be configured with some global variables, so that it can be changed directly externally without repackaging
 */
import { GLOB_CONFIG_FILE_NAME, OUTPUT_DIR } from '../constant.ts';
// build/ 按 ESM 加载（build/package.json 的 type=module），fs-extra 是 CJS，
// 只能用默认导入再解构，具名导入在 ESM 下拿不到（cjs-module-lexer 识别不到 writeFileSync）
import fs from 'fs-extra';
const { writeFileSync } = fs;
import chalk from 'chalk';

import { getRootPath, getEnvConfig } from '../utils.ts';
import { getConfigFileName } from '../getConfigFileName.ts';

import pkg from '../../package.json' with { type: 'json' };

function createConfig(
  {
    configName,
    config,
    configFileName = GLOB_CONFIG_FILE_NAME,
  }: { configName: string; config: any; configFileName?: string } = { configName: '', config: {} }
) {
  try {
    const windowConf = `window.${configName}`;
    // Ensure that the variable will not be modified
    const configStr = `${windowConf}=${JSON.stringify(config)};
      Object.freeze(${windowConf});
      Object.defineProperty(window, "${configName}", {
        configurable: false,
        writable: false,
      });
    `.replace(/\s/g, '');
    fs.mkdirp(getRootPath(OUTPUT_DIR));
    writeFileSync(getRootPath(`${OUTPUT_DIR}/${configFileName}`), configStr);

    console.log(chalk.cyan(`✨ [${pkg.name}]`) + ` - configuration file is build successfully:`);
    console.log(chalk.gray(OUTPUT_DIR + '/' + chalk.green(configFileName)) + '\n');
  } catch (error) {
    console.log(chalk.red('configuration file configuration file failed to package:\n' + error));
  }
}

export function runBuildConfig(mode = 'production') {
  // 与 vite 的 mode 对齐：production 读 .env.production，其它 mode 读 .env.[mode]
  const confFiles = ['.env', mode === 'production' ? '.env.production' : `.env.${mode}`];
  const config = getEnvConfig('VITE_GLOB_', confFiles);
  const configFileName = getConfigFileName(config);
  createConfig({ config, configName: configFileName });
}
