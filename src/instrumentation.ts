export async function register() {
  const origin = process.env.RENDER_EXTERNAL_URL?.trim();
  if (process.env.NEXT_RUNTIME !== "nodejs" || !origin) return;
  const { connectCodeBot } = await import("@/modules/code-bot");
  // Not awaited: the system must start even when Telegram does not answer.
  connectCodeBot(origin).catch((error) => {
    console.error("claude bot was not connected", error instanceof Error ? error.message : error);
  });
}
