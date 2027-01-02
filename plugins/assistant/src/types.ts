// What crosses between the three halves of the assistant plugin. Types only.

/** What the Preferences section shows. Never the key: it is copied by main, and only on a click. */
export interface AssistantNow {
  state: 'off' | 'on' | 'connected';
  port: number;
  /** Turn on by itself when the app starts. */
  atStart: boolean;
  /** The assistant may put a change before the person. Off until they allow it. */
  propose: boolean;
  /** The program that asked last, by the name it gives itself. Null: nobody, or it says none. */
  who: string | null;
  /** Why it could not be turned on. */
  trouble: string | null;
  /** This launch never opens the door (a broadcast, or headless): why. */
  barred: string | null;
}
export type AssistantAct = 'state' | 'on' | 'off' | 'new-key' | { port: number } | { atStart: boolean } | { propose: boolean };
export type AssistantCopy = 'address' | 'key' | 'json';

/** Main asks the editor window: the document is there, and so are the tools. */
export type AssistantAsk = { id: number; do: 'list' } | { id: number; do: 'call'; name: string; args: unknown };
export interface ToolShown { name: string; title: string; description: string; inputSchema: Record<string, unknown>; proposes?: boolean }
export type AssistantAnswer = { id: number; list: ToolShown[] } | { id: number; text: string; isError: boolean };
