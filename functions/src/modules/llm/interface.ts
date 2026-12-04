import type { z } from 'zod';
import type { LanguageCode } from '../../../../shared/src/languages';
import type { JudgeVerdict, OutputType } from '../../../../shared/src/schemas/judge';
import type { Evidence } from '../judge/interface';

export interface GenerateArgs<S extends z.ZodTypeAny> {
  task: string;
  outputType: OutputType;
  schema: S;
  system: string;
  prompt: string;
  language: LanguageCode;
  evidence: Evidence;
  requestId: string;
  /** Extra judge criteria for this output type (e.g. "mcqValidity"). */
  extraCriteria?: string[];
}

/** Output that has passed schema validation AND the judge — the only thing M1 ever returns. */
export interface Judged<T> {
  output: T;
  outputId: string;
  verdict: JudgeVerdict;
  attempts: number;
}

export interface LlmModule {
  generate<S extends z.ZodTypeAny>(args: GenerateArgs<S>): Promise<Judged<z.infer<S>>>;
}
