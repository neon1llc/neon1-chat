# A security baseline for a small office (https://neon1.tech/knowledge/guides/security-baseline/)

Ten steps that stop most attacks on a small office, in the order to take them.

**Summary**

- Start with a second sign-in step on email and admin accounts, tested backups, automatic updates, and a call-back rule for payment changes.
- Then list your devices and accounts, close what nobody uses, and write down who to call. [See the ten steps](#the-ten-steps).
- To see what each step stops, [find out which doors are open](#which-doors-are-open) in your office.

Most attacks on small offices are not clever. They use a reused password, an unpatched laptop, or a convincing email about a payment. Ten steps close most of those doors.

## The ten steps

| # | Step | Why it matters | How |
|---|---|---|---|
| 1 | Turn on a second sign-in step for email, admin, banking, and remote access | Stolen passwords are one of the most common ways in | [Turning on MFA in a small office](https://neon1.tech/blog/mfa-in-a-small-office/) |
| 2 | Give everyone a password manager and their own account | Shared and reused passwords spread one leak everywhere | [A password manager for your family](https://neon1.tech/knowledge/guides/password-manager-for-family/) works the same way for a team |
| 3 | Back up, keep one copy offline, and test a restore | Ransomware and mistakes are survivable only with a working copy | [Backups you can trust](https://neon1.tech/knowledge/guides/backups-you-can-trust/) |
| 4 | Turn on automatic updates for computers, phones, browsers, and the router | Many attacks use flaws that already have a fix | Each device's settings, then check monthly |
| 5 | Call back on a known number before changing any bank details | Payment-change scams cause some of the largest losses the FBI sees | [Stop fake invoices and payment changes](https://neon1.tech/knowledge/guides/payment-fraud/) |
| 6 | Keep a list of devices, accounts, and who has admin rights | You can't protect or recover what nobody knows exists | [Own your domain, accounts, and records](https://neon1.tech/knowledge/guides/own-your-accounts/) |
| 7 | Set up and close accounts the same day people join or leave | Old accounts are open doors nobody watches | [When someone joins or leaves](https://neon1.tech/knowledge/guides/joiners-and-leavers/) |
| 8 | Protect your email domain with SPF, DKIM, and DMARC | Stops others sending email that looks like yours | [Stop others sending email as you](https://neon1.tech/knowledge/guides/email-authentication/) |
| 9 | Turn on alerts for new sign-ins, forwarding rules, and large payments | Early warning turns a disaster into a fix | Your email and bank's security settings |
| 10 | Write down who to call and what to do first | The first hour decides how bad it gets | [The first hour after something goes wrong](https://neon1.tech/knowledge/guides/first-hour/) |

## Which doors are open?

An attack needs several things to go its way. Each one is a door, and one of the ten steps shuts it. No door holds every time, so shut more than one.

### A stolen password

| What happens | What shuts the door |
|---|---|
| A password someone on your staff also used elsewhere leaks | Step 2: a password manager, so every account has its own |
| Someone signs in to your email with it | Step 1: a second sign-in step |
| They add a rule that hides replies, and read along for weeks | Step 9: an alert for new forwarding rules |
| They write as your supplier, with a new account to pay | Step 5: a call to a number you already had |

### A fake invoice

| What happens | What shuts the door |
|---|---|
| An email arrives that seems to come from your own address | Step 8: SPF, DKIM, and DMARC on your domain |
| It gives new bank details for a bill you expected | Step 5: a call to a number you already had |
| The payment goes out on a busy Friday | Step 9: an alert for large payments |
| The bank may still stop it, if you call right away | Step 10: who to call, written down |

### Ransomware

| What happens | What shuts the door |
|---|---|
| A laptop that missed its updates is broken into | Step 4: automatic updates |
| They sign in as an admin with a stolen password | Step 1: a second sign-in step |
| They lock your files, and every backup they can reach | Step 3: a copy kept offline, and a tested restore |
| Work stops, and nobody knows who to call first | Step 10: who to call, written down |

### A bad goodbye

| What happens | What shuts the door |
|---|---|
| Someone leaves, and their sign-in still works next week | Step 7: accounts closed the same day |
| They know the password everyone shares | Step 2: a password manager, and no shared sign-ins |
| Only they could get in to the website's account | Step 6: a list of accounts and who has admin rights |
| A forwarding rule still sends them your mail | Step 9: an alert for new forwarding rules |

## Check it monthly

- [ ] Backups ran, and one restore worked this quarter
- [ ] Every device shows recent updates
- [ ] Nobody has an account they no longer need
- [ ] Admin rights match the list
- [ ] Contact details for your bank, IT help, and insurer are current

## Where this comes from

These steps follow the [NIST Cybersecurity Framework 2.0](https://www.nist.gov/cyberframework) in plain terms: decide who owns security (Govern), know what you have (Identify), protect it (Protect), notice trouble (Detect), act on it (Respond), and get back to work (Recover). They match the first group of the CIS Critical Security Controls, written for organizations without security staff.

If a customer, insurer, or regulator is asking for proof, [security readiness](https://neon1.tech/knowledge/guides/use-case-security-readiness/) work turns these steps into evidence.

## Sources

- [NIST Cybersecurity Framework 2.0: Small Business Quick-Start Guide, SP 1300](https://csrc.nist.gov/pubs/sp/1300/final), NIST: the six functions for a small business.
- [CIS Controls Implementation Group 1](https://www.cisecurity.org/controls/implementation-groups/ig1), Center for Internet Security: the basic safeguards every organization should have.
- [Cyber Essentials](https://www.cisa.gov/cyber-essentials), US Cybersecurity and Infrastructure Security Agency: where a small organization should start.
- [Small Business Guide](https://www.ncsc.gov.uk/collection/small-business-guide), UK National Cyber Security Centre: backups, malware, devices, passwords, and phishing for small firms.
- [Cybersecurity for small business](https://www.ftc.gov/business-guidance/small-businesses/cybersecurity), US Federal Trade Commission: basics, common attacks, and vendor security.
