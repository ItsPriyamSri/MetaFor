import type { LanguageCode } from '../../../../shared/src/languages';
import type { JudgeVerdict, OutputType } from '../../../../shared/src/schemas/judge';

/** Facts the judge checks an output against (doc digest, lesson text, topic objective, …). */
export interface Evidence {
  topic?: string;
  objective?: string;
  sources?: string[];
  notes?: string[];
}

export interface JudgeRequest {
  outputType: OutputType;
  outputId: string;
  output: unknown;
  evidence: Evidence;
  language: LanguageCode;
  extraCriteria?: string[];
  requestId: string;
  /** Use high thinking (evaluation and analogy checks, PRD §7.0.4). */
  strict?: boolean;
}

export interface JudgeModule {
  judge(req: JudgeRequest): Promise<JudgeVerdict>;
}
