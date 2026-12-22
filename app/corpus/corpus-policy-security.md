# Security disclosure (https://neon1.tech/knowledge/policies/security/)

How to report a security problem in neon1.tech, the 1NEON portal, or a neon1 repository, and what happens after you do.

If you think you've found a security problem in neon1.tech, the 1NEON portal, Neo, or any [neon1llc repository](https://github.com/neon1llc), thank you. Report it privately so it can be fixed first.

## Secure in the open

neon1 publishes its standards, policies, and templates, and the code for neon1.tech, 1NEON, Neo, and the infrastructure under them. That works because no protection depends on how anything works staying secret. Auguste Kerckhoffs set the rule for military ciphers in [1883](https://www.petitcolas.net/kerckhoffs/): a system should stay safe even if the enemy knows everything about it except the key. Saltzer and Schroeder named it [open design](https://web.mit.edu/Saltzer/www/publications/protection/Basic.html) in 1975, and NIST's [server security guide](https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-123.pdf) says security "should not depend on the secrecy of the implementation."

So the secrets stay small: keys, passwords, sign-in codes, and your information. Everything else can be read and has to hold up when it is. Hiding a detail can slow an attacker, but it never counts as a control. A design that is safe only while hidden gets fixed. Anyone who finds a flaw can report it as below.

## How to report

Email [security@neon1.tech](mailto:security@neon1.tech) privately rather than opening a public issue. If that bounces, use [hello@neon1.tech](mailto:hello@neon1.tech). Helpful details:

- What you found and where, and steps to reproduce it
- What someone could do with it
- How you'd like to be credited, if at all

## What happens next

neon1 will acknowledge your report within a few days, keep you updated while it investigates and fixes it, and credit you publicly if you want. There's no bug bounty.

## Please don't

- Access, change, or delete other people's data, including 1NEON workspaces that aren't yours.
- Run automated scans that put real load on the site, Neo, or the portal.
- Try phishing, social engineering, or physical attacks.
- Share the problem publicly before it's fixed.

## In return

If you act in good faith and follow this policy, neon1 won't pursue legal action over your research and will work with you to fix the problem.

## Scope

In scope: neon1.tech and its subpaths, including the 1NEON portal and Neo's chat, and the public neon1llc repositories. Out of scope: third-party services neon1 uses, such as Amazon Web Services, GitHub, Google, and Calendly. Please report those to their owners.

## Sources

- [La cryptographie militaire](https://www.petitcolas.net/kerckhoffs/), Auguste Kerckhoffs (1883): a system must stay safe when everything but the key is known.
- [The protection of information in computer systems](https://web.mit.edu/Saltzer/www/publications/protection/Basic.html), Jerome Saltzer and Michael Schroeder (1975): open design among eight design principles.
- [Guide to general server security, SP 800-123](https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-123.pdf), NIST (2008): open design as a server security principle.
