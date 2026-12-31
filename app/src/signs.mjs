// app/src/signs.mjs - Counts every request by how automated it looks, in hourly totals in Neo's own table. Count only: nothing is
// refused, and an answer waits a tenth of a second at most. The rules are private, read from Parameter Store on the first request; with no
// setting naming them, nothing is counted. They are never a setting themselves, since this repository's plans are public.

import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { requestSigns, rowUpdate } from "./vendor/request-signs/index.js";

// One try each. The rules may take longer: the counter stops waiting by itself, and a copy paused in between needs the time
const quick = (limit = 1000) => ({ maxAttempts: 1, requestHandler: { connectionTimeout: limit, requestTimeout: limit, throwOnRequestTimeout: true } });

/** The handler, counted where a setting names the rules */
export function counted(handler, { REQUEST_SIGNS_PARAM: name, TABLE_NAME: table } = process.env) {
  if (!name || !table) return handler;
  const client = new DynamoDBClient(quick());
  // Loaded beside the first request, so a cold start doesn't wait for it
  const rules = async () => {
    const { GetParameterCommand, SSMClient } = await import("@aws-sdk/client-ssm");
    return (await new SSMClient(quick(10_000)).send(new GetParameterCommand({ Name: name }))).Parameter?.Value ?? "";
  };
  const write = (hour, counts) => client.send(new UpdateItemCommand(rowUpdate({ table, key: { pk: `SIGNS#${hour}` }, hour, counts })));
  return requestSigns({ api: "neo", rules, write }).around(handler);
}
