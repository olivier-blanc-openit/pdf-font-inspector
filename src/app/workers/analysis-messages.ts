import type { AnalysisErrorCode, FontReport } from '../analysis/model';

export interface WorkerRequest {
  readonly id: number;
  /** Transferred, not copied. */
  readonly buffer: ArrayBuffer;
  readonly fileName: string;
}

export type WorkerResponse =
  | { readonly id: number; readonly ok: true; readonly report: FontReport }
  | { readonly id: number; readonly ok: false; readonly code: AnalysisErrorCode; readonly message: string };
