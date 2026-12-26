import type { Plugin } from 'vite';

interface ChunkInfo {
  type: 'chunk' | 'asset';
  isEntry?: boolean;
  imports?: string[];
  code?: string;
}

export function initialJavaScriptBytes(
  bundle: Record<string, ChunkInfo>,
): number {
  const seen = new Set<string>();
  const visit = (fileName: string) => {
    const chunk = bundle[fileName];
    if (seen.has(fileName) || chunk?.type !== 'chunk') {
      return;
    }
    seen.add(fileName);
    chunk.imports?.forEach(visit);
  };
  Object.entries(bundle)
    .filter(([, chunk]) => chunk.type === 'chunk' && chunk.isEntry)
    .forEach(([fileName]) => visit(fileName));
  return [...seen].reduce(
    (total, fileName) =>
      total + Buffer.byteLength(bundle[fileName]?.code ?? ''),
    0,
  );
}

interface Budget {
  warningBytes: number;
  errorBytes: number;
}

export function initialBundleBudget({
  warningBytes,
  errorBytes,
}: Budget): Plugin {
  return {
    name: 'initial-bundle-budget',
    apply: 'build',
    generateBundle(_, bundle) {
      const bytes = initialJavaScriptBytes(bundle);
      const kilobytes = (value: number) => `${(value / 1000).toFixed(1)} kB`;
      const message = `Initial JavaScript is ${kilobytes(bytes)}`;
      if (bytes > errorBytes) {
        this.error(
          `${message}, over the ${kilobytes(errorBytes)} error budget.`,
        );
      }
      if (bytes > warningBytes) {
        this.warn(
          `${message}, over the ${kilobytes(warningBytes)} warning budget.`,
        );
        return;
      }
      this.info(
        `${message}, within the ${kilobytes(warningBytes)} warning budget.`,
      );
    },
  };
}
