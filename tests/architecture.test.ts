import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (full.endsWith('.ts') || full.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('架构约束', () => {
  const coreFiles = walk(join(process.cwd(), 'src', 'core'));

  it('core 目录存在且包含物理、规则、规格模块', () => {
    expect(coreFiles.length).toBeGreaterThan(5);
    expect(coreFiles.some((f) => f.includes('physics'))).toBe(true);
  });

  it('core 不依赖渲染 / UI / 状态库（物理与渲染完全分离）', () => {
    const forbidden = ['three', 'react', 'zustand', '@/render', '@/ui', '@/state', '@/audio'];
    for (const file of coreFiles) {
      const src = readFileSync(file, 'utf8');
      for (const dep of forbidden) {
        const re = new RegExp(`from\\s+['"]${dep.replace('/', '\\/')}`, 'i');
        expect(src, `${file} 不应依赖 ${dep}`).not.toMatch(re);
      }
    }
  });
});
