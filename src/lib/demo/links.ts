import type { Relationship } from "@/types";
import type { SampleAnswer } from "@/lib/ai/local/answer";

export interface SeedConnection {
  a: string;
  b: string;
  relationship: Relationship;
  concepts: string[];
  explanation: string;
  aQuote: string;
  bQuote: string;
  strength: number;
  status: "accepted" | "suggested";
}

/** Hand-written sample connections. A test checks that every quote exists in its note. */
export const SEED_CONNECTIONS: SeedConnection[] = [
  {
    a: "demo-rag", b: "demo-vectors", relationship: "extends", concepts: ["Semantic search", "Embeddings"], strength: 0.93, status: "accepted",
    explanation: "Retrieval depends on semantic search, and the vector database is where that search happens.",
    aQuote: "Semantic search finds paraphrases, and keyword search finds error codes and product names.",
    bQuote: "Vector databases store embeddings and enable semantic search.",
  },
  {
    a: "demo-architecture", b: "demo-rag", relationship: "extends", concepts: ["Retrieval-augmented generation", "Source citations"], strength: 0.9, status: "accepted",
    explanation: "The architecture is retrieval-augmented generation with a citation check added at the end.",
    aQuote: "The top passages go to the language model with instructions to answer only from them.",
    bQuote: "Every passage has an address, so citations come almost for free.",
  },
  {
    a: "demo-architecture", b: "demo-vectors", relationship: "shared_concept", concepts: ["Tenant isolation"], strength: 0.84, status: "accepted",
    explanation: "Both notes rely on the database to keep each customer's passages and vectors apart.",
    aQuote: "Row-level security in the database guarantees that one customer's passages can never be retrieved for another.",
    bQuote: "Keeping embeddings beside the documents means tenant isolation applies to vectors too.",
  },
  {
    a: "demo-vision", b: "demo-interviews", relationship: "supports", concepts: ["Customer trust", "Source citations"], strength: 0.91, status: "accepted",
    explanation: "The interviews back up the founding belief that people need the source before they trust the answer.",
    aQuote: "An answer without a source is a liability for a support team.",
    bQuote: "Five of six said they would open the source link before sending an answer to a customer.",
  },
  {
    a: "demo-vision", b: "demo-roadmap", relationship: "supports", concepts: ["Customer trust", "Automation"], strength: 0.86, status: "accepted",
    explanation: "The roadmap puts automation last because the vision says trust has to come first.",
    aQuote: "Our strategy is to win on trust first and automation second.",
    bQuote: "A team will only switch on automatic replies after weeks of seeing citations hold up.",
  },
  {
    a: "demo-market", b: "demo-pricing", relationship: "supports", concepts: ["Target market", "Pricing model"], strength: 0.68, status: "accepted",
    explanation: "Fear of wrong answers in the market explains why pricing charges only for answers that worked.",
    aQuote: "17 of 23 leaders said wrong answers are the main reason they have not adopted an AI assistant.",
    bQuote: "We only charge for answers that worked.",
  },
  {
    a: "demo-pricing", b: "demo-pitch", relationship: "supports", concepts: ["Pricing model", "Unit economics"], strength: 0.82, status: "accepted",
    explanation: "The pitch uses the per-resolution model that the pricing note argues for.",
    aQuote: "Charge per resolved question, with a monthly minimum.",
    bQuote: "We are paid per resolved question, so revenue grows with value and not with headcount.",
  },
  {
    a: "demo-interviews", b: "demo-feedback", relationship: "supports", concepts: ["Content freshness", "Source citations"], strength: 0.8, status: "accepted",
    explanation: "The stale-document worry raised in interviews showed up for real in the pilot.",
    aQuote: "Our refund policy changed in spring and half the articles still have the old one.",
    bQuote: "Citations sometimes point at an outdated article.",
  },
  {
    a: "demo-feedback", b: "demo-meeting", relationship: "extends", concepts: ["Latency", "Pilot programme"], strength: 0.85, status: "accepted",
    explanation: "The team's decision to fix latency first comes straight from the pilot complaints.",
    aQuote: "The first answer of the day is slow.",
    bQuote: "We decided to fix latency before building anything new.",
  },
  {
    a: "demo-meeting", b: "demo-launch", relationship: "extends", concepts: ["Data security", "Product launch"], strength: 0.79, status: "accepted",
    explanation: "The security review the team brought forward is one of the launch gates.",
    aQuote: "We agreed to start the security review this month instead of next quarter.",
    bQuote: "Security review finished and shareable",
  },
  {
    a: "demo-quality", b: "demo-rag", relationship: "shared_concept", concepts: ["Answer quality", "Retrieval-augmented generation"], strength: 0.77, status: "accepted",
    explanation: "Scoring retrieval on its own exists because most bad answers start as retrieval failures.",
    aQuote: "Was the right passage in the top five?",
    bQuote: "Most bad answers are retrieval failures, not model failures.",
  },
  {
    a: "demo-competitors", b: "demo-quality", relationship: "supports", concepts: ["Source citations", "Answer quality"], strength: 0.66, status: "accepted",
    explanation: "If incumbents add citations, measured answer quality becomes the remaining advantage.",
    aQuote: "If one of them ships citations, our advantage becomes the quality of retrieval and the gap reports.",
    bQuote: "Does every claim match its citation?",
  },
  // Left open so the reviewer can accept or dismiss them.
  {
    a: "demo-pricing", b: "demo-rag", relationship: "supports", concepts: ["Unit economics", "Retrieval-augmented generation"], strength: 0.74, status: "suggested",
    explanation: "Better retrieval lowers the cost of each answer, so it directly protects the margin.",
    aQuote: "Sending fewer, better passages to the model is the biggest lever on cost per answer.",
    bQuote: "It is cheaper than long prompts, since only the useful passages are sent.",
  },
  {
    a: "demo-market", b: "demo-meeting", relationship: "supports", concepts: ["Data security", "Target market"], strength: 0.71, status: "suggested",
    explanation: "The market research predicted the security objection that has now paused two prospects.",
    aQuote: "Buyers in the mid-market ask about data security in the first call, not the last one.",
    bQuote: "Two prospects paused because we have no security review to show them.",
  },
  {
    a: "demo-quality", b: "demo-interviews", relationship: "supports", concepts: ["Customer trust", "Answer quality"], strength: 0.69, status: "suggested",
    explanation: "The honesty score measures exactly the failure that interviewees said would end their use of the tool.",
    aQuote: "A hallucination on an unanswerable question is what breaks trust.",
    bQuote: "If it's wrong once in front of a customer, my team will never open it again.",
  },
];

export const SEED_INSIGHTS = [
  {
    id: "demo-i-1",
    concept: "Unit economics",
    noteIds: ["demo-rag", "demo-pricing", "demo-pitch"],
    text: "Retrieval quality is also a margin decision. Your pricing and retrieval notes both say that sending fewer, better passages lowers the cost of an answer, which is the figure investors will ask about.",
  },
  {
    id: "demo-i-2",
    concept: "Data security",
    noteIds: ["demo-market", "demo-meeting", "demo-launch"],
    text: "The security review appears in three notes as a blocker: the market raised it, two prospects paused over it, and launch depends on it.",
  },
];

/** How the demo answers Scene 5. Each claim is dropped if its quote no longer exists. */
export const SAMPLE_ANSWERS: SampleAnswer[] = [
  {
    match: /\b(architecture|technical|engineering)\b.*\b(business|strategy|commercial|pricing)\b|\b(business|strategy)\b.*\b(architecture|technical)\b/i,
    intro: "The strategy is to win on trust, and the architecture is built to make that trust checkable. Your notes connect the two in three places.",
    sections: [
      {
        heading: "Trust is enforced in the design",
        claims: [
          { text: "The business starts from the belief that an answer without a source is a liability.", noteId: "demo-vision", quote: "An answer without a source is a liability for a support team." },
          { text: "The request path removes any claim that does not cite a passage before a person sees it.", noteId: "demo-architecture", quote: "Unsupported claims are removed before anyone sees them." },
          { text: "That targets the market's main objection: 17 of 23 leaders named wrong answers as the reason they hold back.", noteId: "demo-market", quote: "17 of 23 leaders said wrong answers are the main reason they have not adopted an AI assistant." },
        ],
      },
      {
        heading: "Isolation opens the target segment",
        claims: [
          { text: "Mid-market buyers raise data security on the first call.", noteId: "demo-market", quote: "Buyers in the mid-market ask about data security in the first call, not the last one." },
          { text: "Row-level security keeps each customer's passages apart, and pgvector extends the same rule to embeddings.", noteId: "demo-vectors", quote: "Keeping embeddings beside the documents means tenant isolation applies to vectors too." },
        ],
      },
      {
        heading: "Retrieval protects the margin and the roadmap",
        claims: [
          { text: "Sending fewer, better passages is the largest lever on cost per answer, which the 80% margin target depends on.", noteId: "demo-pricing", quote: "Sending fewer, better passages to the model is the biggest lever on cost per answer." },
          { text: "The roadmap holds automation back until citations have proved themselves, so architecture quality sets the pace of the business.", noteId: "demo-roadmap", quote: "A team will only switch on automatic replies after weeks of seeing citations hold up." },
        ],
      },
    ],
    suggestion: "Put the grounding and honesty scores on the investor proof slide. They are the clearest evidence that the architecture delivers the strategy.",
  },
];

/** Used by the guided demo in Scene 2. */
export const GUIDE_NOTE = {
  title: "Brainstorm: self-improving help center",
  markdown: `Messy thoughts after the pilot call, writing fast.

What if Cairn didn't only answer questions but repaired the knowledge base? Every time retrieval finds nothing, that's a gap. We already log those. Cluster them and you get a ranked list of missing articles.

Embeddings make this easy. Similar unanswered questions sit close together, so semantic search over the gap log gives us topics for free.

Customers trust an answer more when they can see the citation. They'd trust a drafted article for the same reason, as long as it links to the tickets it came from.

Business angle: this could be a second price point. Per resolved question today, plus a fee for each published article that deflects tickets. It also makes us harder to copy.

Worries: stale content gets worse if we generate more of it. And a wrong article is a wrong answer at scale.

- Devon will prototype gap clustering by Friday
- We need to interview two pilot leads about who approves drafts
- Maya to update the investor pitch with the gap-data story

Who owns an article once Cairn has written it?`,
};

export const SAMPLE_TRANSCRIPT = `Maya: Thanks for joining. The goal today is to decide what goes into the private beta.
Devon: Latency is better. The first answer is under two seconds since we started caching embeddings.
Priya: Two pilot leads asked for the last-updated date on citations. It's the most requested change.
Maya: We agreed to ship the date on citations before the beta. It addresses the trust problem directly.
Devon: I'll add the last-updated date to the citation card by Thursday.
Priya: I will send the security questionnaire to both prospects tomorrow.
Tomás: What do we do when the source document has no date?
Maya: Good question. Let's show "date unknown" and count how often it happens.
Priya: We need to review the onboarding script before new customers join.
Maya: Decision: the beta opens with five customers, not ten.`;
