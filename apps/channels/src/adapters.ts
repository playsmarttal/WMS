export type ChannelUpdate = {
  id: string;
  recipients: string;
  subject: string;
  body: string;
};

export type ChannelAdapter = {
  name: string;
  deliver(update: ChannelUpdate): Promise<{ status: "recorded" | "simulated"; detail: string }>;
};

function simulated(name: string): ChannelAdapter {
  return {
    name,
    async deliver(update) {
      return {
        status: "recorded",
        detail: `${name} adapter recorded ${update.subject}`,
      };
    },
  };
}

const adapters: Record<string, ChannelAdapter> = {
  website: simulated("website"),
  sales_agent: simulated("sales_agent"),
  bug: simulated("bug"),
  mirakl: simulated("mirakl"),
};

export function adapterFor(recipient: string): ChannelAdapter {
  const name = recipient.replace(/^channel:/, "").trim() || "website";
  return adapters[name] ?? simulated(name);
}
