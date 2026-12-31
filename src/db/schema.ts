import { pgTable, text, integer, bigint, timestamp, boolean, primaryKey, unique } from "drizzle-orm/pg-core";

const ts = (n: string) => timestamp(n, { withTimezone: true });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();

export const user = pgTable("user", { id: text("id").primaryKey(), name: text("name").notNull(), email: text("email").notNull().unique(), emailVerified: boolean("email_verified").notNull().default(false), image: text("image"), createdAt: created(), updatedAt: updated() });
const userId = () => text("user_id").notNull().references(() => user.id, { onDelete: "cascade" });
export const session = pgTable("session", { id: text("id").primaryKey(), userId: userId(), token: text("token").notNull().unique(), expiresAt: ts("expires_at").notNull(), ipAddress: text("ip_address"), userAgent: text("user_agent"), createdAt: created(), updatedAt: updated() });
export const account = pgTable("account", { id: text("id").primaryKey(), userId: userId(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(), accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"), accessTokenExpiresAt: ts("access_token_expires_at"), refreshTokenExpiresAt: ts("refresh_token_expires_at"), scope: text("scope"), password: text("password"), createdAt: created(), updatedAt: updated() });
export const verification = pgTable("verification", { id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(), expiresAt: ts("expires_at").notNull(), createdAt: created(), updatedAt: updated() });

export const files = pgTable("files", {
  id: text("id").primaryKey(),
  ownerId: userId(),
  name: text("name").notNull(),
  mimeType: text("mime_type").notNull().default("application/octet-stream"),
  size: bigint("size", { mode: "number" }).notNull(),
  partSize: integer("part_size").notNull(),
  fingerprint: text("fingerprint"), // set only while uploading
  uploadId: text("upload_id").notNull(),
  status: text("status", { enum: ["uploading", "ready"] }).notNull().default("uploading"),
  codeHash: text("code_hash").unique(),
  codeExpiresAt: ts("code_expires_at"),
  maxDownloads: integer("max_downloads").notNull().default(5),
  downloadCount: integer("download_count").notNull().default(0),
  createdAt: created(),
}, (t) => [unique().on(t.ownerId, t.fingerprint)]);

export const parts = pgTable("parts", {
  fileId: text("file_id").notNull().references(() => files.id, { onDelete: "cascade" }),
  partNumber: integer("part_number").notNull(),
  sha256: text("sha256").notNull(),
}, (t) => [primaryKey({ columns: [t.fileId, t.partNumber] })]);

export const downloads = pgTable("downloads", {
  fileId: text("file_id").notNull().references(() => files.id, { onDelete: "cascade" }),
  userId: userId(),
  createdAt: created(),
}, (t) => [primaryKey({ columns: [t.fileId, t.userId] })]);
