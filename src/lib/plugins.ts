import type { PluginManifest } from "../types";

export const PERMISSIONS = ["shared-context:read", "messages:send"];

/** Manifest = data only. Unknown fields are dropped; nothing is ever executed. */
export function validatePlugin(value: unknown): PluginManifest {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Plugin file must contain a JSON object.");
  const v = value as Record<string, unknown>;
  for (const key of ["id", "name", "version", "provider", "description"]) {
    const s = v[key];
    if (typeof s !== "string" || !s.trim() || s.length > 500) throw new Error(`Missing or invalid field: ${key}`);
  }
  if (v.schemaVersion !== 1) throw new Error("Unsupported plugin schemaVersion. This installer accepts version 1 only.");
  if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(v.id as string)) throw new Error("Plugin id must be 2–64 lowercase letters, numbers, dots, underscores or hyphens.");
  if (!Array.isArray(v.capabilities) || v.capabilities.length > 12 || !v.capabilities.every(x => typeof x === "string" && x.length <= 60)) throw new Error("capabilities must be an array of up to 12 short text values.");
  const permissions = v.permissions ?? [];
  if (!Array.isArray(permissions) || !permissions.every(p => PERMISSIONS.includes(p as string))) throw new Error(`Unsupported permission. Allowed: ${PERMISSIONS.join(", ")}`);
  return {
    schemaVersion: 1, id: v.id as string, name: (v.name as string).trim(), version: (v.version as string).trim(),
    provider: (v.provider as string).trim(), description: (v.description as string).trim(),
    capabilities: v.capabilities as string[], permissions: permissions as string[]
  };
}
