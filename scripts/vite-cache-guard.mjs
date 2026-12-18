/**
 * dev 启动前检查 vite 依赖预打包缓存(node_modules/.vite).
 *
 * 背景：只要依赖被重装 / 升级 / 换 node_modules, 预打包产物的文件名哈希就变了, 
 * 而浏览器页面里还留着旧哈希的模块地址, 打开后每个模块 504 (Outdated Optimize Dep), 
 * 页面就永远停在加载动画上.这里在启动前做一次很小的判断：
 *
 *   缓存目录比依赖清单旧  ->  判定过期 -> 先停 vite(若在跑)再删缓存, 让 vite 重新预打包
 *
 * 只删 node_modules/.vite(纯缓存, 可重建), 不碰源码和 node_modules 本体.
 */
import { rmSync, statSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const cacheDir = join(root, 'node_modules', '.vite');
const metadata = join(cacheDir, 'deps', '_metadata.json');

// 依赖清单：任何一个比缓存新, 就说明依赖动过(pnpm 每次安装都会重写这些文件)
const markers = ['pnpm-lock.yaml', join('node_modules', '.modules.yaml')];

if (!existsSync(metadata)) {
  // 没有缓存, vite 自己会建, 不用管
  process.exit(0);
}

const cacheTime = statSync(metadata).mtimeMs;
const newer = markers.filter((m) => {
  const p = join(root, m);
  return existsSync(p) && statSync(p).mtimeMs > cacheTime;
});

if (newer.length === 0) {
  process.exit(0);
}

// 有 vite dev 在跑(lock 里有活着的 pid)就先别删, 删了会把正在跑的实例弄崩
function devServerPid() {
  const lockDir = join(cacheDir, 'lock');
  if (!existsSync(lockDir)) return null;
  for (const f of readdirSync(lockDir)) {
    if (!f.endsWith('.json')) continue;
    try {
      const { pid, command } = JSON.parse(readFileSync(join(lockDir, f), 'utf8'));
      if (command !== 'dev' || !pid) continue;
      process.kill(pid, 0);
      return pid;
    } catch {
      // pid 已退出或文件不是 lock, 忽略
    }
  }
  return null;
}

const running = devServerPid();
if (running) {
  console.log(
    `\n[vite-cache-guard] 依赖清单比 vite 缓存新(${newer.join(', ')}), 但 dev server (PID ${running}) 还在跑.\n` +
      `  先停掉它(Ctrl+C / 关窗口), 再重新 pnpm dev, 本脚本会自动清理缓存.\n`
  );
  process.exit(0);
}

rmSync(cacheDir, { recursive: true, force: true });
console.log(
  `\n[vite-cache-guard] 依赖有变化(${newer.join(', ')}), 已清理 node_modules/.vite, vite 将重新预打包依赖.\n`
);
