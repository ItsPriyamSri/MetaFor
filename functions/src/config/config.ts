import { getRemoteConfig } from 'firebase-admin/remote-config';
import { firestore } from '../modules/platform/firebase';
import { DEFAULTS, resolveConfig, type AppConfig } from './defaults';

const CACHE_MS = 60_000;
let cached: { value: AppConfig; at: number } | undefined;

/**
 * L1 parameters from the Remote Config server template, clamped by L0 limits.
 * Falls back to code defaults if Remote Config is unreachable (TC0.2.5).
 */
export async function getAppConfig(nowMs = Date.now()): Promise<AppConfig> {
  if (cached && nowMs - cached.at < CACHE_MS) return cached.value;
  let value: AppConfig;
  try {
    firestore(); // ensures the admin app is initialised
    const template = await getRemoteConfig().getServerTemplate({ defaultConfig: { ...DEFAULTS } });
    const evaluated = template.evaluate();
    value = resolveConfig({
      model: evaluated.getString('model'),
      fallbackModel: evaluated.getString('fallbackModel'),
      judgePassMin: evaluated.getNumber('judgePassMin'),
      passThreshold: evaluated.getNumber('passThreshold'),
      dailyTokenBudget: evaluated.getNumber('dailyTokenBudget'),
    });
  } catch {
    value = resolveConfig({});
  }
  cached = { value, at: nowMs };
  return value;
}
