export interface Tool {
  id: string;
  label: string;
  input: "selection.chapters" | "selection.summary" | "selection.tags";
  output: "timeline" | "list" | "table";
  placement: "item.detail" | "item.results";
}
export interface Source {
  scope: string;
  start: string;
  items: string;
  next?: string;
  mediaScope?: string;
  fields: {
    id: string;
    title: string;
    url: string;
    text?: string;
    media?: string;
    sha256?: string;
  };
}
export interface Plugin {
  schema: "yodx-plugin-v1";
  apiVersion: "1";
  id: string;
  version: string;
  name: string;
  publisher: string;
  description: string;
  contributes: { actions?: Tool[]; views?: Tool[]; source?: Source; connector?: "obsidian-v1" };
}
export interface Entry {
  id: string;
  title: string;
  url: string;
  text: string;
  media?: string;
  sha256?: string;
}
export function definePlugin<const T extends Plugin>(value: T): T;
export function parsePlugin(value: unknown): Plugin;
export function permissions(plugin: Plugin): string[];
export function matches(url: string, scope: string): boolean;
export function readPage(
  source: Source,
  data: unknown,
  single?: boolean,
): { items: Entry[]; next: string | null };
