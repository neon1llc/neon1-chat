# A security baseline for a small office (https://neon1.tech/knowledge/guides/security-baseline/)

The ten steps that stop most attacks on a small office, in the order to take them, with a link to the how-to for each.

**The short version**

- Start with a second sign-in step on email and admin accounts, tested backups, automatic updates, and a call-back rule for payment changes.
- Then list your devices and accounts, close what nobody uses, and write down who to call. [See the ten steps](#the-ten-steps).

Most attacks on small offices are not clever. They use a reused password, an unpatched laptop, or a convincing email about a payment. Ten steps close most of those doors.

## The ten steps

| # | Step | Why it matters | How |
|---|---|---|---|
| 1 | Turn on a second sign-in step for email, admin, banking, and remote access | Stolen passwords are one of the most common ways in | [Turning on MFA in a small office](https://neon1.tech/blog/mfa-in-a-small-office/) |
| 2 | Give everyone a password manager and their own account | Shared and reused passwords spread one leak everywhere | [A password manager for your family](password-manager-for-family.md) works the same way for a team |
| 3 | Back up, keep one copy offline, and test a restore | Ransomware and mistakes are survivable only with a working copy | [Backups you can trust](backups-you-can-trust.md) |
| 4 | Turn on automatic updates for computers, phones, browsers, and the router | Many attacks use flaws that already have a fix | Each device's settings, then check monthly |
| 5 | Call back on a known number before changing any bank details | Payment-change scams cause some of the largest losses the FBI sees | [Stop fake invoices and payment changes](payment-fraud.md) |
| 6 | Keep a list of devices, accounts, and who has admin rights | You can't protect or recover what nobody knows exists | [Own your domain, accounts, and records](own-your-accounts.md) |
| 7 | Set up and close accounts the same day people join or leave | Old accounts are open doors nobody watches | [When someone joins or leaves](joiners-and-leavers.md) |
| 8 | Protect your email domain with SPF, DKIM, and DMARC | Stops others sending email that looks like yours | [Stop others sending email as you](email-authentication.md) |
| 9 | Turn on alerts for new sign-ins, forwarding rules, and large payments | Early warning turns a disaster into a fix | Your email and bank's security settings |
| 10 | Write down who to call and what to do first | The first hour decides how bad it gets | [The first hour after something goes wrong](first-hour.md) |

## Check it monthly

- [ ] Backups ran, and one restore worked this quarter
- [ ] Every device shows recent updates
- [ ] Nobody has an account they no longer need
- [ ] Admin rights match the list
- [ ] Contact details for your bank, IT help, and insurer are current

## Where this comes from

These steps follow the [NIST Cybersecurity Framework 2.0](https://www.nist.gov/cyberframework) in plain terms: decide who owns security (Govern), know what you have (Identify), protect it (Protect), notice trouble (Detect), act on it (Respond), and get back to work (Recover). They match the first group of the CIS Critical Security Controls, written for organizations without security staff.

If a customer, insurer, or regulator is asking for proof, [security readiness](use-case-security-readiness.md) work turns these steps into evidence.

## Sources

- [NIST Cybersecurity Framework 2.0: Small Business Quick-Start Guide, SP 1300](https://csrc.nist.gov/pubs/sp/1300/final), NIST: the six functions for a small business.
- [CIS Controls Implementation Group 1](https://www.cisecurity.org/controls/implementation-groups/ig1), Center for Internet Security: the basic safeguards every organization should have.
- [Cyber Essentials](https://www.cisa.gov/cyber-essentials), US Cybersecurity and Infrastructure Security Agency: where a small organization should start.
- [Small Business Guide](https://www.ncsc.gov.uk/collection/small-business-guide), UK National Cyber Security Centre: backups, malware, devices, passwords, and phishing for small firms.
- [Cybersecurity for small business](https://www.ftc.gov/business-guidance/small-businesses/cybersecurity), US Federal Trade Commission: basics, common attacks, and vendor security.
