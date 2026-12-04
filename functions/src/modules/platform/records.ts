import { FieldValue } from 'firebase-admin/firestore';
import type { JudgeVerdict } from '../../../../shared/src/schemas/judge';
import type { LlmCallRecord } from '../model/interface';
import { firestore } from './firebase';

// Persistence for observability records (PRD §11). Failures here never break a learner request.

export async function recordLlmCall(record: LlmCallRecord): Promise<void> {
  await firestore()
    .collection('llmCalls')
    .add({ ...record, ts: FieldValue.serverTimestamp() })
    .catch(() => undefined);
}

export async function recordVerdict(
  verdict: JudgeVerdict,
  meta: { requestId: string; attempt: number; action: 'served' | 'repaired' | 'rejected' },
): Promise<void> {
  await firestore()
    .collection('judgeVerdicts')
    .doc(verdict.outputId)
    .set({ ...verdict, ...meta, ts: FieldValue.serverTimestamp() })
    .catch(() => undefined);
}
