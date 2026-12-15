import { drizzle } from "drizzle-orm/postgres-js";
import postgresJs from "postgres";
import * as schema from "./schema";

const postgres =
  typeof postgresJs === "function"
    ? postgresJs
    : (postgresJs as { default: typeof postgresJs }).default;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn("DATABASE_URL is not set — DB calls will fail until configured.");
}

const client = postgres(connectionString ?? "postgresql://localhost:5432/wms", {
  prepare: false,
  max: 10,
});

export const db = drizzle(client, { schema });
