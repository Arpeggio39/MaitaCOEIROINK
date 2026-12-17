import { createLimiter } from './parallel.mjs';
const schedule = createLimiter(1);
const idle: any[] = [];
const workers = new Set<any>();
export function compute(kind: any, data: any, transfer: any[] = []) {
  return schedule(() => new Promise((resolve, reject) => {
    const worker = idle.pop() || new Worker(new URL('./compute-worker.js', import.meta.url), { type: 'module' });
    workers.add(worker);
    worker.onmessage = ({ data }: any) => {
      worker.onmessage = worker.onerror = null;
      idle.push(worker);
      if (data.error) reject(new Error(data.error)); else resolve(data.value);
    };
    worker.onerror = (event: any) => {
      workers.delete(worker); worker.terminate(); reject(new Error(event.message || '音声処理に失敗しました。'));
    };
    worker.postMessage({ kind, data }, transfer);
  }));
}
window.addEventListener('beforeunload', () => { for (const worker of workers) worker.terminate(); });
