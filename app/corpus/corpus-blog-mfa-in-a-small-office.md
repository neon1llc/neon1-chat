# Turning on multi-factor authentication in a small office (https://neon1.tech/blog/mfa-in-a-small-office/)

What the FBI's newest numbers on email compromise mean for a small office, which accounts to protect first, and how to roll out MFA without locking anyone out.

**The short version**

- Put a second sign-in step on email and admin accounts first, then client data, remote access, and money.
- Use security keys or passkeys for owners and admins, and an authenticator app for everyone else. [See the steps](#rolling-it-out).

24,768. That's how many business email compromise complaints the FBI received in 2025, according to its [2025 Internet Crime Report](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf). Reported losses came to $3,046,598,558.

That's about 68 complaints a day, averaging roughly $123,000 each. It counts only the ones someone reported.

Here's how one can go. The office manager at a four-person tax office, invented for this example, gets a page that looks exactly like the Microsoft 365 sign-in and types the password. Nothing seems wrong. For three weeks, someone else quietly reads the office mailbox. Then a client gets an email from the office's real address asking them to send their balance to a new bank account. It looks like every other email the office sends, because it came from the same mailbox.

A second proof at sign-in, called multi-factor authentication or MFA, makes a stolen password useless on its own. The strongest kinds would have refused the fake page outright. The FBI recommends MFA for webmail and remote access, and for tax and accounting offices the [FTC Safeguards Rule requires it](https://www.ecfr.gov/current/title-16/section-314.4), or an equally strong control approved in writing, for anyone who signs in to a system with client information. Filing season usually opens in late January, so the quiet weeks before it are the time to set this up.

## Which accounts first

1. **Email.** Whoever controls your email can reset the password on almost everything else.
2. **Admin accounts** for Microsoft 365 or Google Workspace, your domain registrar, and your website host.
3. **Client data:** tax or practice software, the client portal, and cloud storage.
4. **Remote access:** a VPN or remote desktop tool.
5. **Money:** banking, payroll, and payment processors.

## Which kind of second factor

[CISA ranks the options](https://www.cisa.gov/sites/default/files/publications/fact-sheet-implementing-phishing-resistant-mfa-508c.pdf), and the order matters:

- **Security keys or passkeys** are strongest. They won't answer a fake sign-in page, which is why CISA calls them phishing-resistant.
- **An authenticator app** is good for most staff, especially with number matching, where you type the number shown on the screen. A plain push prompt is a step weaker, because people can be worn down into tapping Approve. A fake page can still relay an app's code or approval, so this isn't phishing-resistant.
- **Text message codes** are the last resort. Phone numbers can be hijacked, and [NIST's standard](https://pages.nist.gov/800-63-4/sp800-63b.html) restricts them for that reason.

My default for a small office is security keys or passkeys on the owner and admin accounts, and an authenticator app with number matching for everyone else.

## Rolling it out

- [ ] Tell staff a week ahead what's changing and why, in two sentences.
- [ ] Turn it on for yourself and the admin accounts first, and live with it for a few days.
- [ ] Give every admin account a second way in, like a spare key in a safe, and keep recovery codes offline.
- [ ] Sit with each person for ten minutes while they set it up. It saves support calls later.
- [ ] Make MFA required, not optional. In Microsoft 365 that's [security defaults](https://learn.microsoft.com/en-us/entra/fundamentals/security-defaults); in Google Workspace, [enforced 2-Step Verification](https://support.google.com/a/answer/9176657).
- [ ] Write down what to do when someone gets a new phone or loses theirs.

Teach one habit with it: never approve a sign-in you didn't start. A stream of prompts you didn't ask for means someone already has the password. Change it that day, and tell whoever looks after your accounts.

Plan an afternoon to set it up and about a week to get used to it.

[Ready, Secure, Go](../products/ready-secure-go.md) is free on GitHub and lists the first five steps for a small office, MFA included. If you'd rather have someone sit with your staff, I do this work for small offices, and the first [30-minute call](https://calendly.com/book-neon1/initial) is free.

## Sources

- [2025 Internet Crime Report](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf), FBI Internet Crime Complaint Center: 24,768 business email compromise complaints and $3,046,598,558 in reported losses in 2025, and the recommendation to use MFA for webmail and remote access.
- [Implementing phishing-resistant MFA](https://www.cisa.gov/sites/default/files/publications/fact-sheet-implementing-phishing-resistant-mfa-508c.pdf), Cybersecurity and Infrastructure Security Agency: the kinds of MFA ranked.
- [Digital Identity Guidelines, SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html), NIST: the federal standard for authenticators, including the limits on text messages.
- [16 CFR 314.4](https://www.ecfr.gov/current/title-16/section-314.4), eCFR: the Safeguards Rule's MFA requirement for financial institutions, including tax preparers.
- [Security defaults in Microsoft Entra ID](https://learn.microsoft.com/en-us/entra/fundamentals/security-defaults), Microsoft: requiring MFA across a Microsoft 365 tenant.
- [Deploy 2-Step Verification](https://support.google.com/a/answer/9176657), Google Workspace Admin Help: enforcing 2-Step Verification for an organization.
