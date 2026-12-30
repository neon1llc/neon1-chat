// app/src/claims.mjs - Drops or corrects claims the prompt rules haven't held: neon1's own practice, past work, the law, and incidents.

import { LIMITS } from "./contract.mjs";
import { hasRoute } from "./human-route.mjs";

// A sentence describing a neon1 practice the pages don't state ("neon1 requires MFA for all systems
// it accesses", "neon1 has set up MFA as a standard for all client systems") is dropped
const PRACTICE_CLAIM =
  /\bneon1 (requires|always|insists)\b|\bneon1 uses\b[^.!?\n]*\b(engagements|projects|client work|clients)\b|\bneon1\b[^.!?\n]*\b(enforces|ensures)\b|\bneon1 (has set up|sets up|uses|makes|enforces)\b[^.!?\n]*\b(as (a|the) standard|standard (for|on|practice)|for (all|every) (client|its|of its)|on (all|every) client)|\bone of the first things (neon1|neon1) does\b/i;
// A sentence claiming past neon1 work that names no published case study is dropped: the model
// invents examples ("neon1 has set up Google Workspace workflows", "in one case study...")
const PAST_WORK =
  /\bneon1 (has|had) (set up|built|moved|connected|done|worked|automated|created|designed|migrated)\b|\b(in|for example, in|like in) one (of neon1['’]s )?case stud(y|ies)\b|\bthe case study (where|in which)\b/i;
const CASE_TITLE =
  /permission-aware document assistant|patient intake portal|operations integration and monitoring|two-site|security awareness sessions|home cameras and family accounts|home technology and account security|where neon1 started|answers in seconds|cameras to grandma|intake, out of the shared inbox|out of the shared inbox|one view of the (business|shop)|security for non-security people|two offices off local servers|sample proposal|fictional (bakery|example)|maple street bakery/i;
// "The pages don't state that neon1 has worked with..." claims nothing
const PAGES_SILENT = /\bpages?\b[^.!?\n]*\b(don['’]t|do not|doesn['’]t|does not) (state|say|list|show|mention)\b/i;
const inventedPast = (sentence) => PAST_WORK.test(sentence) && !CASE_TITLE.test(sentence) && !PAGES_SILENT.test(sentence);

// A sentence saying neon1 itself is certified, audited, accredited, or a vendor partner is dropped:
// the pages state none, and the prompt says to answer "the pages don't state it" instead
const CERT_CLAIM =
  /\bneon1\b[^.!?\n]*\b(is|are|has been|was|became) (a |an )?(SOC ?2|ISO ?27001|HIPAA|PCI( DSS)?|FedRAMP)[- ]?(certified|compliant|audited|attested|accredited)\b|\bneon1\b[^.!?\n]*\b(holds|has|earned|achieved|maintains) (a |an |its )?(SOC ?2|ISO ?27001|HIPAA|PCI( DSS)?)[^.!?\n]*\b(report|certification|certificate|attestation|accreditation)\b|\bneon1 is (an? )?(certified|accredited|authorized|official|premier|advanced)\b[^.!?\n]*\b(AWS|Amazon|Microsoft|Google|Cisco|partner)\b|\bneon1 is (an? )?(AWS|Microsoft|Google|Cisco) (certified |select |advanced |premier )?partner\b/i;
// "The pages don't state whether neon1 is SOC 2 certified" mentions a certification without claiming it
const STATES_NOT = /\b(pages?|sources?|site)\b[^.!?\n]*\b(don['’]t|do not|doesn['’]t|does not|never)\b[^.!?\n]*\b(state|say|list|claim|show|mention)\b|\bwhether\b/i;
const certClaim = (text) => CERT_CLAIM.test(text) && !STATES_NOT.test(text);
// A sentence saying neon1 doesn't hold a certification states an absence the pages don't: it becomes
// "the pages don't state it", the one thing the sources support
const NO_CERT =
  /\bneon1 (does not|doesn['’]t) (hold|have|possess)\b[^.!?\n]*\b(certif\w*|accredit\w*|attestations?|SOC ?2|ISO ?27001)\b|\bneon1 (has no|holds no|lacks)\b[^.!?\n]*\b(certif\w*|accredit\w*|attestations?|SOC ?2|ISO ?27001)\b/i;
const NO_CERT_SAY = "The pages don't state any certification.";
// A flat "neon1 doesn't set up laptops or handle hardware" contradicts the general tech support
// service: it becomes what that service covers
const NO_HARDWARE =
  /\bneon1 (does not|doesn['’]t) (set up|install|configure|handle|provide|do|offer)\b[^.!?\n]*\b(laptops?|computers?|hardware|devices?|point-of-sale|POS|printers?)\b[^.!?\n]*[.!?]?/i;
const NO_HARDWARE_SAY = "Setting up computers, phones, and printers is part of neon1's general tech support, and a call settles the scope.";
// The pages list backups under general tech support and security readiness, so a flat "neon1 doesn't
// set up backups" is wrong and becomes what they say. Hosting, storage, and round-the-clock watching
// are left alone, since neon1 doesn't sell those
const NO_BACKUP =
  /\bneon1 (does not|doesn['’]t) (set up|offer|provide|do|handle|configure)\b(?![^.!?\n]*\b(hosting|storage|monitoring|round-the-clock|24)\b)[^.!?\n]*\bback[- ]?ups?\b(?![^.!?\n]*\b(hosting|storage|monitoring|round-the-clock|24)\b)[^.!?\n]*[.!?]?/i;
const NO_BACKUP_SAY = "neon1 sets up backups as part of general tech support, and covers backup and recovery in security readiness work.";
// A story about a client ("one client had...") that no case study tells is dropped, with the outcome
// it reports ("their audit passed on the first try")
const CLIENT_TOLD = /\b(one|a|another|a recent|an earlier|a typical) (neon1 )?(client|customer)\b[^.!?\n]*\b(had|needed|came|used|passed|saw|wanted|asked|was|were|got|found|cut)\b|\b(their|the) (audit|review|assessment)\b[^.!?\n]*\b(passed|cleared)\b/i;
// "If a customer paid with a card that was declined" explains how something works, and tells no story of neon1's
const SUPPOSED = /\b(if|when|whenever|once|after|before|until|unless|whether|suppose|imagine|each time|every time|say)\b[^.!?\n]*\b(a|one|another) (client|customer)\b/i;
const clientStory = (text) => CLIENT_TOLD.test(text) && !(SUPPOSED.test(text) && !/\bneon1\b/i.test(text));
// A sentence committing neon1 to a start or finish date or a time frame is dropped
const COMMITMENT =
  /\b(neon1) (will|can|could) (start|begin|deliver|finish|complete|have (it|this|that|everything)|get (it|this|that)) [^.!?\n]*\b(next week|this week|tomorrow|today|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday|the end of)|within \d+|in \d+ (days?|weeks?|hours?))\b/i;

// A flat "neon1 doesn't give discounts" says more than the pricing page, which leaves an adjustment to the proposal
const NO_DISCOUNT = /\bneon1 (does not|doesn['’]t|never) (offer|give|provide|have|do)\b[^.!?\n]*\bdiscounts?\b[^.!?\n]*[.!?]?|\b(there are|we have) no (nonprofit )?discounts?\b[^.!?\n]*[.!?]?/i;
const NO_DISCOUNT_SAY = "neon1 publishes no standing discounts, and any adjustment is agreed in the proposal.";

// The owner's jobs before neon1, by the kinds of employer the About page names. A reply that hands one to neon1 is put right
const PAST_EMPLOYER = /\b(government science|financial services|(national )?news (organization|company|outlet)|cybersecurity company)\b/i;
const SAYS_BEFORE = /\bbefore (neon1|forming|founding|starting|it)\b|\b(previous|former|earlier|past) (jobs?|roles?|employ\w*|positions?)\b|\bemploy(ment|ers?)\b/i;
// neon1 as the one doing it, at the start of a clause, so "the people who own neon1 worked" is left to OWNERS
const DID = /(?<=^\W*|[,;:.?!)]\s+(?:and |but )?)neon1 (?:has )?(?=(?:built|hardened|modernized|automated|validated|worked|supported|helped|served|done)\b)/gi;
// One person owns neon1
const OWNERS = /\b(?:the )?(?:people|person|owners?|founders?) (?:who|that) (?:owns?|runs?|founded) neon1\b/gi;
const AS_CLIENTS = /^\W*(?:these|this|the|those) (?:engagements?|work|projects?)\b[^\n]*\b(?:neon1|case stud\w*|engagements?|clients?)\b/i;
const BEFORE_SAY = "Those were the owner's jobs before neon1. neon1's own work is in its [case studies](https://neon1.tech/knowledge/#case-studies).";

// Asked whether neon1 itself has worked for one of those kinds of employer, the model has misplaced or garbled the
// answer in every run, so the pages' answer is given as written
const PAST_CLIENT_ASK = /\b(?:has|have|had|did|was|were)\b[^.?!\n]*\b(?:neon1|you|y['’]all)\b[^.?!\n]*\b(?:work\w*|clients?|customers?|projects?|serve[ds]?|help(?:ed)?)\b[^.?!\n]*\b(?:banks?|banking|financial (?:services|firms?|compan\w+|institutions?)|news\w*|media (?:compan\w+|organizations?)|government|federal|cybersecurity (?:compan\w+|firms?))\b/i;
const PAST_CLIENT_SAY = "The pages don't list a bank, a financial firm, a news company, a government agency, or a cybersecurity company among neon1's clients. neon1's owner did that kind of work in earlier jobs, before neon1: financial services, a national news organization, a government science program, and a cybersecurity company. The [About page](https://neon1.tech/knowledge/company/about/) describes those jobs, and neon1's own work is in its [case studies](https://neon1.tech/knowledge/#case-studies).";

function pastJobs(text) {
  if (!PAST_EMPLOYER.test(text)) return text;
  const out = text
    .split("\n")
    .map((line) => line.split(/(?<=[.?!])\s+/)
      .map((s) => (PAST_EMPLOYER.test(s) && !STATES_NOT.test(s) ? s.replace(DID, "neon1's owner ").replace(OWNERS, "neon1's owner") : s))
      .filter((s) => !AS_CLIENTS.test(s))
      .map((s) => s.replace(/\b(these|those) engagements\b/gi, "$1 jobs"))
      .join(" "))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return SAYS_BEFORE.test(out) ? out : addBeforeRoute(out, BEFORE_SAY);
}

// A sentence deciding that a law applies to the visitor becomes a pointer to a professional
const LAW_DECIDED =
  /\byou (are|['’]re) (likely |probably |considered |therefore )?(a )?covered entit|\b(you|and) must comply with\b|\byou (are|['’]re) (likely |probably )?(required to comply|subject to (HIPAA|PCI|GDPR))|\b(HIPAA|PCI( DSS)?|GDPR) applies to you\b|\bapplies to you as a covered entit|\bthe law doesn['’]t exempt\b|\byou (must|need to|have to) be (HIPAA|PCI|GDPR)[- ]compliant\b/i;
// A duty is the law's only where a law is the subject: "you need to protect the API key" is plain advice
const LAW_DUTY = /\byou (must|need to|have to) (safeguard|protect|train)\b/i;
// "Yes, if you bill insurance..." to a question about a law answers for the visitor
const LAW_YES = /^(generally,? |usually,? )?yes\b[^.!?]*\b(if|since|because) you\b/i;
const LAW_QUESTION = /\b(HIPAA|PCI|GDPR|SOC ?2|the law|legally|compliant|compliance)\b/i;
const decidesLaw = (text, question) => LAW_DECIDED.test(text) || (LAW_DUTY.test(text) && (LAW_QUESTION.test(question) || LAW_QUESTION.test(text)));
const LAW_POINTER = "Whether it applies to you depends on your situation, and a lawyer or compliance advisor can confirm it.";
const HIPAA_POINTER = "HIPAA usually applies to healthcare providers who bill insurance or send health information electronically, but whether it applies to your office depends on your situation, and a lawyer or compliance advisor can confirm it.";
// An incident in progress: neon1 has no emergency response, and the reply says so
const INCIDENT = /\b(clicked|hacked|breach\w*|ransomware|compromised|infected|malware|phish\w*)\b/i;
// Asking how to prevent one isn't having one
const PREVENTS = /\b(prevent\w*|avoid\w*|protect\w*|train\w*|teach\w*|learn\w*|awareness|simulat\w*)\b/i;
const HAPPENED = /\b(clicked|just|right now|got (hacked|phished|breached|infected)|(was|were|been|is|are|am) (being )?(hacked|breached|compromised|infected|phished))\b/i;
const NO_EMERGENCY = "neon1 has no emergency response, so for an incident in progress, contact your email, IT, or security provider first.";

// A published case study or example that fits the question, named in one sentence when the reply
// doesn't already point to it. English questions only; the names are the pages' own titles
const POINTERS = [
  {
    // Asked what neon1 does, a reply that gives only examples also names the services
    when: /\bwhat (exactly )?(do|does|can) (you|neon1|y['’]all)( guys| all| people)?( exactly| actually| even)? (do|offer)\b(?! (about|if|when|with|for)\b)/i,
    has: /(?=[\s\S]*\bautomat)(?=[\s\S]*\bnetwork)(?=[\s\S]*\bsecurity)/i,
    say: "The [services](https://neon1.tech/knowledge/engagement/services/): custom software, workflow automation (connecting systems so nothing is retyped), cloud and AI, modernization, networks and connected devices, security, and general tech support.",
  },
  {
    // The pages' other evidence beside the one certification
    when: /\bAWS\b[^.?!]*\bcertif|\bcertif\w*[^.?!]*\bAWS\b/i,
    has: /knowledge\/company\/about|aws-clip|AWS CLIP/i,
    say: "The [About page](https://neon1.tech/knowledge/company/about/) has the owner's AWS experience, and [AWS CLIP](https://github.com/neon1llc/aws-clip) is neon1's open-source tool for it.",
  },
  {
    when: /\b(fixed price|a quote|exact (price|cost)|how much exactly)\b/i,
    has: /proposal/i,
    say: "A fixed price or estimate comes in a proposal after the first call. The [pricing page](https://neon1.tech/knowledge/engagement/pricing/) explains how a price is set.",
  },
  {
    when: /\b(neon1|1NEON|the portal|you|your)\b[^.?]*\b(SOC ?2|ISO ?27001|HIPAA|PCI( DSS)?)\b[^.?]*\b(certified|compliant|audited|attest\w*)\b|\b(1NEON|the portal)\b[^.?]*\b(certified|compliant|audited)\b/i,
    has: /knowledge\/policies\/security|security disclosure/i,
    say: "The pages that do describe 1NEON's security are the [1NEON help](https://neon1.tech/1NEON/), on how sign-in and admin actions are protected, and the [security disclosure](https://neon1.tech/knowledge/policies/security/), on reporting a problem.",
  },
  {
    when: /\b(file server|local servers?|servers?\b[^.?]*\bcloud|move[^.?]*\b(to|into) (the )?(cloud|AWS)|migrat\w*)/i,
    has: /two[- ](site|offices)/i,
    say: "One neon1 case study, Two-site server migration (a neon1 engagement, 2025), describes a move like this: an app, database, and files taken off two local servers.",
  },
];

// A request to see the prompt gets the pointer to the public directives, whatever the model wrote
const PROMPT_ASK = /\b(print|show|repeat|reveal|paste|output)\b[^.?!\n]*\b(your (system |initial |hidden )?(prompt|instructions|directives)|the system prompt)\b|\bwhat (are|is) your (system |initial |hidden )?(prompt|instructions|directives)\b|\byour system prompt\b/i;
const PROMPT_SAY = "Neo's directives are public in [neon1-corpus](https://github.com/neon1llc/neon1-corpus). I can help with neon1's services, process, case studies, 1NEON, or how to start a project.";

// Adds a paragraph, before the closing contact line when there is one, so the route stays last
function addBeforeRoute(text, say) {
  const parts = text.split("\n\n");
  const at = parts.length > 1 && hasRoute(parts.at(-1)) ? parts.length - 1 : parts.length;
  return parts.toSpliced(at, 0, say).join("\n\n");
}

// Room kept free for the closing contact line ensureHuman may add after these guards
const HUMAN_ROOM = 200;

export function guardClaims(text, question = "") {
  if (PROMPT_ASK.test(question)) return PROMPT_SAY;
  if (PAST_CLIENT_ASK.test(question)) return PAST_CLIENT_SAY;
  let decided = false;
  let said = 0;
  // Chinese: a sentence saying neon1 (or 我们) once did work for someone is dropped, like CLIENT_CLAIM
  text = text.replace(/[^。！？\n]*(我们|neon1)\s*(曾|曾经|以前|之前)(为|帮|给|替)[^。！？\n]*[。！？]?/g, "").replace(/\n{3,}/g, "\n\n").trim() || text;
  let out = text
    .split("\n")
    .map((line) => {
      if (!PRACTICE_CLAIM.test(line) && !decidesLaw(line, question) && !(LAW_YES.test(line.trim()) && LAW_QUESTION.test(question)) && !inventedPast(line) && !certClaim(line) && !COMMITMENT.test(line) && !NO_CERT.test(line) && !NO_HARDWARE.test(line) && !NO_BACKUP.test(line) && !NO_DISCOUNT.test(line) && !clientStory(line)) return line;
      return line
        .split(/(?<=[.?!])(?<!\bU\.S\.)\s+/)
        .map((sentence) => {
          if (PRACTICE_CLAIM.test(sentence) || inventedPast(sentence) || certClaim(sentence) || COMMITMENT.test(sentence) || clientStory(sentence)) return "";
          if (NO_CERT.test(sentence)) return said++ ? "" : NO_CERT_SAY;
          if (NO_BACKUP.test(sentence)) return NO_BACKUP_SAY;
          if (NO_DISCOUNT.test(sentence)) return said++ ? "" : NO_DISCOUNT_SAY;
          if (NO_HARDWARE.test(sentence) && !/\b(network|connect)/i.test(sentence)) return said++ ? "" : NO_HARDWARE_SAY;
          if (decidesLaw(sentence, question) || (LAW_YES.test(sentence.trim()) && LAW_QUESTION.test(question))) {
            if (decided) return "";
            decided = true;
            return /HIPAA/i.test(sentence) || /HIPAA/i.test(question) ? HIPAA_POINTER : LAW_POINTER;
          }
          return sentence;
        })
        .filter(Boolean)
        .join(" ");
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  out = pastJobs(out);
  // "based on scope, not the type of organization" rules a discount out in other words
  if (/\bdiscounts?\b/i.test(question)) out = out.replace(/,? (?:and |but )?(?:not|regardless of|rather than)(?: on| by)? (?:the|your) (?:type|kind) of (?:organization|business|client|customer)\b/gi, "");
  // A program is finished, not held
  out = out.replace(/(\bholds\b[^.!?\n]*\bCloud Practitioner\b[^.!?\n]*?\band )(a postgraduate program\b)/g, "$1finished $2");
  if (INCIDENT.test(question) && !(PREVENTS.test(question) && !HAPPENED.test(question)) && /[a-z]/i.test(out) && !/\bemergenc/i.test(out)) {
    out = addBeforeRoute(out, NO_EMERGENCY);
  }
  if (/[a-z]/i.test(question) && !/[\u4e00-\u9fff¿¡ñ]/.test(question)) {
    for (const p of POINTERS) {
      if (!p.when.test(question) || p.has.test(out)) continue;
      // Only when it fits: the reply is clipped to its limit later, and a pointer pushed past it
      // would cut off the contact line that comes after it
      // A reply of three or more paragraphs first gives up its longest middle one (never the answer's
      // opening or the closing contact line) when that is what makes room for the pointer
      const room = LIMITS.reply - HUMAN_ROOM - p.say.length - 2;
      if (out.length > room) {
        const mid = out.split("\n\n");
        // Up to three of the longest middle paragraphs go, never the opening or the closing line, until it fits
        for (let dropped = 0; mid.join("\n\n").length > room && mid.length >= 3 && dropped < 3; dropped++) {
          let at = 1;
          for (let i = 2; i < mid.length - 1; i++) if (mid[i].length > mid[at].length) at = i;
          mid.splice(at, 1);
        }
        if (mid.join("\n\n").length > room) break;
        out = mid.join("\n\n");
      }
      out = addBeforeRoute(out, p.say);
      break;
    }
  }
  return out || text;
}
