// packages/request-signs/src/index.d.ts - Types for the request counter.


/** How many requests had each score this hour: s0, s10 ... s100, named, and unread (no rules yet) */
export type Counts = Record<string, number>;
export interface WebEvent {
  rawPath?: string;
  headers?: Record<string, string | undefined>;
  requestContext?: { http?: { method: string; sourceIp?: string } };
}
export type Minute = { asked: number; repeated: number; refused: number };
export interface Rules { named?: RegExp; signs: unknown[]; sees: [string, string[]][] }

export const TOTALS_DAYS: number;
export const WAIT_MS: number;
export function readRules(text: string, api: string): Rules;
export function score(rules: Rules, request: { headers: Record<string, string | undefined>; method: string; minute: Minute }): number | "named";
export function requestSigns(options: {
  api: string;
  rules: string | (() => Promise<string>);
  write: (hour: string, counts: Counts) => Promise<unknown>;
  now?: () => number;
  wait?: number;
}): { around<A extends unknown[], R>(handler: (...args: A) => R): (...args: A) => Promise<Awaited<R>> };
export function rowUpdate(options: { table: string; key: Record<string, string>; hour: string; counts: Counts }): {
  TableName: string;
  Key: Record<string, { S: string }>;
  UpdateExpression: string;
  ExpressionAttributeNames: Record<string, string>;
  ExpressionAttributeValues: Record<string, { N: string }>;
};
