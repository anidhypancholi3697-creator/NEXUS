export type AgentStatus = "online" | "paused";
export type Agent = {
  id: string;
  name: string;
  provider: string;
  role: string;
  status: AgentStatus;
  color: string;
  isBuiltIn?: boolean;
};

export type ChatMessage = {
  id: string;
  author: "you" | "system" | string;
  text: string;
  time: string;
  visibility?: "shared" | "direct";
  recipients?: string[];
};

export type PluginManifest = {
  schemaVersion: 1;
  id: string;
  name: string;
  version: string;
  provider: string;
  description: string;
  capabilities: string[];
  permissions?: string[];
};

export type InstalledPlugin = PluginManifest & { enabled: boolean; installedAt: string };
