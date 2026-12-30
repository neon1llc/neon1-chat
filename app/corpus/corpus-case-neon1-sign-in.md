# Sign-in without passwords (https://neon1.tech/knowledge/case-studies/neon1-sign-in/)

One account for 1NEON and bright, and no password to steal.

*neon1 · identity*

neon1 as its own client, 2026

**0 passwords** · one account for 1NEON and bright

| | In short |
|---|---|
| **Needs** | Let people sign in without a password. |
| **Execute** | An emailed code or a passkey, with one account for 1NEON and bright. |
| **Observe** | Live on 1NEON and bright. |
| **Normalize** | Changes are tried on dev first. |

A project in [how neon1 runs itself](https://neon1.tech/knowledge/case-studies/neon1-runs-itself/). neon1 is the client.

## Needs

- No passwords to keep or lose.
- One account for [1NEON](https://neon1.tech/1NEON/) and [bright](https://neon1.tech/knowledge/products/bright/).
- A sign-in choice that resists phishing.
- Sign-in tokens that page scripts can't read.

## Execute

neon1 built [sign-in on Amazon Cognito](https://neon1.tech/knowledge/company/architecture/#signing-in-to-1neon), behind its own API.

- Anyone with an account can sign in with a code sent to their email.
- A passkey uses the device's face, fingerprint, or PIN instead, and works only on the real site.
- An authenticator app can add a second step.
- Under **Your devices**, a person signs out one device or all of them.

## Observe

Sign-in is live on [1NEON](https://neon1.tech/1NEON/) and [bright](https://neon1.tech/bright/). A short walkthrough [shows passkeys](https://neon1.tech/1NEON/live?play=passkey).

## Normalize

A change is [tried on dev](https://neon1.tech/knowledge/company/architecture/#trying-a-change-on-dev-first) before it ships. The steps for people are in [1NEON help](https://neon1.tech/1NEON/).
