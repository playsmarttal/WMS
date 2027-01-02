import { claudeKey, codeBotToken } from "@/modules/agent/config";

export const TRIAL_URL = "https://playsmart-wms-trial.onrender.com";
export const REPO = "playsmarttal/wms";

/** 1: trial site. 2: also staging. 3: also decides what stays for the release. */
export const LEVELS = { trial: 1, staging: 2, keep: 3 } as const;

/** Changes work only when all three are set. Before that, the bot only says that it is off. */
export function codeBotConfig(env: NodeJS.ProcessEnv = process.env) {
  const botToken = codeBotToken(env);
  const apiKey = claudeKey(env);
  const githubToken = env.GITHUB_TASKS_TOKEN?.trim();
  return botToken && apiKey && githubToken ? { botToken, apiKey, githubToken } : null;
}

export type CodeBotConfig = NonNullable<ReturnType<typeof codeBotConfig>>;
