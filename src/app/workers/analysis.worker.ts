/// <reference lib="webworker" />
// Must stay the first import: removes network APIs before the PDF library loads.
import './lock-network';

import { analyzePdf } from '../analysis/analyze-pdf';
import { AnalysisError } from '../analysis/model';
import type { WorkerRequest, WorkerResponse } from './analysis-messages';

addEventListener('message', async ({ data }: MessageEvent<WorkerRequest>) => {
  let response: WorkerResponse;
  try {
    const report = await analyzePdf(new Uint8Array(data.buffer), { fileName: data.fileName });
    response = { id: data.id, ok: true, report };
  } catch (error) {
    response =
      error instanceof AnalysisError
        ? { id: data.id, ok: false, code: error.code, message: error.message }
        : { id: data.id, ok: false, code: 'corrupted', message: `The PDF could not be analyzed: ${String(error)}` };
  }
  postMessage(response);
});
