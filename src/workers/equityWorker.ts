import { computeEquity, type EquityRequest, type EquityResult } from '../domain/equity';

export type EquityWorkerRequestMessage =
  | {
      readonly type: 'COMPUTE';
      readonly jobId: number;
      readonly request: Omit<EquityRequest, 'shouldCancel'>;
    }
  | {
      readonly type: 'CANCEL';
      readonly jobId: number;
    };

export type EquityWorkerResponseMessage =
  | {
      readonly type: 'RESULT';
      readonly jobId: number;
      readonly result: EquityResult;
    }
  | {
      readonly type: 'ERROR';
      readonly jobId: number;
      readonly name: string;
      readonly code?: string;
      readonly message: string;
    };

const cancelledJobs = new Set<number>();

// Dedicated Web Worker message handler
self.onmessage = (event: MessageEvent<EquityWorkerRequestMessage>) => {
  const msg = event.data;
  if (msg.type === 'CANCEL') {
    cancelledJobs.add(msg.jobId);
    return;
  }

  if (msg.type === 'COMPUTE') {
    const { jobId, request } = msg;
    if (cancelledJobs.has(jobId)) {
      cancelledJobs.delete(jobId);
      return;
    }
    try {
      const result = computeEquity({
        ...request,
        shouldCancel: () => cancelledJobs.has(jobId),
      });
      cancelledJobs.delete(jobId);
      const response: EquityWorkerResponseMessage = {
        type: 'RESULT',
        jobId,
        result,
      };
      self.postMessage(response);
    } catch (err) {
      cancelledJobs.delete(jobId);
      const error = err as Error & { code?: string };
      const response: EquityWorkerResponseMessage = {
        type: 'ERROR',
        jobId,
        name: error.name || 'Error',
        code: error.code,
        message: error.message || String(err),
      };
      self.postMessage(response);
    }
  }
};
