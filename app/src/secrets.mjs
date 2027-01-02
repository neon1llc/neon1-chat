// app/src/secrets.mjs - Neo's keys, read from Parameter Store where SECRETS_PATH names them.
//
// Where the settings hold the keys instead (no SECRETS_PATH), nothing here runs. Otherwise each copy of the function
// reads them once into the environment the rest of the code looks in, and looks again, at most once a minute, when a
// request's edge header doesn't match, so replacing a key needs no restart.

export const LOOK_AGAIN_MS = 60_000;
const DAY_MS = 86_400_000;

// One GetParameter per name, which is all the function's role allows
async function fromStore(name) {
  const { GetParameterCommand, SSMClient } = await import("@aws-sdk/client-ssm");
  const client = new SSMClient({ maxAttempts: 2, requestHandler: { connectionTimeout: 2000, requestTimeout: 3000, throwOnRequestTimeout: true } });
  return (await client.send(new GetParameterCommand({ Name: name, WithDecryption: true }))).Parameter;
}

export function secretsFrom({ env = process.env, read = fromStore, now = Date.now } = {}) {
  let loading, readAt = 0;

  const value = async (name) => {
    const found = await read(name);
    if (!found?.Value) throw new Error("a key is missing");
    return found;
  };

  // The edge header's value, and for a day after it changes, the one before, which CloudFront may still be sending
  async function origin() {
    const name = `${env.SECRETS_PATH}/origin_secret`;
    const found = await value(name);
    let before = env.ORIGIN_SECRET !== found.Value ? env.ORIGIN_SECRET : env.ORIGIN_SECRET_PREVIOUS;
    if (found.Version > 1 && now() - new Date(found.LastModifiedDate).getTime() < DAY_MS) before = (await value(`${name}:${found.Version - 1}`)).Value;
    else if (env.ORIGIN_SECRET === undefined) before = undefined;
    env.ORIGIN_SECRET = found.Value;
    if (before) env.ORIGIN_SECRET_PREVIOUS = before;
    readAt = now();
  }

  async function load() {
    const [salt, turnstile] = await Promise.all([
      value(`${env.SECRETS_PATH}/hash_salt`),
      env.TURNSTILE_SITE_KEY ? value(`${env.SECRETS_PATH}/turnstile_secret`) : undefined,
      origin(),
    ]);
    env.HASH_SALT = salt.Value;
    if (turnstile) env.TURNSTILE_SECRET = turnstile.Value;
  }

  return {
    // Nothing to wait for where the settings hold the keys. Else resolves once they are in place, and a failed read
    // is tried again by the next request
    ready() {
      if (!env.SECRETS_PATH) return undefined;
      return (loading ??= load().catch((error) => { loading = undefined; throw error; }));
    },
    // True if the edge value was just read again
    async again() {
      if (!env.SECRETS_PATH || now() - readAt < LOOK_AGAIN_MS) return false;
      readAt = now();
      await origin();
      return true;
    },
  };
}
