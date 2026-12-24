export interface SeedNote {
  id: string;
  title: string;
  collection: "strategy" | "customers" | "engineering" | "execution";
  tags: string[];
  favorite?: boolean;
  /** Days before now that the note was created, and hours before now it was last edited. */
  createdDaysAgo: number;
  editedHoursAgo: number;
  concepts: string[];
  summary: string;
  questions?: string[];
  body: string;
}

export const SEED_COLLECTIONS = [
  { id: "demo-c-strategy", key: "strategy", name: "Strategy", description: "Why Cairn exists and how it wins" },
  { id: "demo-c-customers", key: "customers", name: "Customers", description: "What people told us, and what they did" },
  { id: "demo-c-engineering", key: "engineering", name: "Engineering", description: "How the product works" },
  { id: "demo-c-execution", key: "execution", name: "Execution", description: "Plans, meetings and launch work" },
] as const;

/** Cairn, its people and every figure below are fictional. */
export const SEED_NOTES: SeedNote[] = [
  {
    id: "demo-vision",
    title: "Startup vision",
    collection: "strategy",
    tags: ["strategy", "cairn"],
    favorite: true,
    createdDaysAgo: 41,
    editedHoursAgo: 52,
    concepts: ["Customer trust", "Source citations", "Customer support", "Business strategy", "Knowledge base"],
    summary: "Cairn answers customer questions from a company's own documents and shows the source every time. The strategy is to win on trust, starting with mid-market support teams.",
    questions: ["What is the first job a support lead would hire Cairn for, if answers were already perfect?"],
    body: `Cairn is an AI assistant that answers customer questions from a company's own documents, and shows its source every time.

## The problem
Support teams already have the answers. They are buried across a help center, old tickets and internal docs. A new agent takes months to learn where things live, and customers wait while someone searches.

## What we believe
- Trust is the product. An answer without a source is a liability for a support team.
- The best answer is often "we don't know yet". Admitting a gap is more useful than a confident guess.
- Every unanswered question is a gap in the knowledge base, and pointing at it is worth as much as the answer.

## Where we start
Our wedge is mid-market support teams with 10 to 50 agents. They feel the pain daily and can buy without a year-long process. See [[Market research]] for the sizing and [[Pricing strategy]] for how we charge.

> [!INSIGHT]
> Our strategy is to win on trust first and automation second. If agents believe the citations, they will let Cairn answer alone.

What is the first job a support lead would hire Cairn for, if answers were already perfect?`,
  },
  {
    id: "demo-market",
    title: "Market research",
    collection: "strategy",
    tags: ["strategy", "research"],
    createdDaysAgo: 38,
    editedHoursAgo: 190,
    concepts: ["Target market", "Customer trust", "Data security", "Workflow integration", "Competitive landscape"],
    summary: "Mid-market support teams are the best first segment: painful volume, short buying cycles. Wrong answers and security reviews are what stop them buying AI tools today.",
    questions: ["Do teams under 10 agents ever convert, or do they only take up support time?"],
    body: `Desk research and 23 survey replies from support leaders, collected over three weeks.

## Segments

| Segment | Agents | Buying cycle | Main worry |
| --- | --- | --- | --- |
| Small business | 1 to 9 | Days | Price |
| Mid-market | 10 to 50 | 4 to 6 weeks | Wrong answers |
| Enterprise | 200+ | 9 months or more | Security review |

## What stood out
- 17 of 23 leaders said wrong answers are the main reason they have not adopted an AI assistant.
- Buyers in the mid-market ask about data security in the first call, not the last one.
- Teams want an integration with the help desk they already use. Nobody wants another inbox.

## Conclusion
Mid-market is our target market. The volume hurts enough to act, and the buying cycle is short enough for a small team to survive. Enterprise can wait until we have passed a security review.

Do teams under 10 agents ever convert, or do they only take up support time?`,
  },
  {
    id: "demo-competitors",
    title: "Competitive landscape",
    collection: "strategy",
    tags: ["strategy", "research"],
    createdDaysAgo: 36,
    editedHoursAgo: 310,
    concepts: ["Competitive landscape", "Business strategy", "Source citations", "Workflow integration", "Pricing model"],
    summary: "Help desk add-ons are convenient but opaque, and generic chatbots don't know the customer's documents. Cairn's difference is showing evidence and reporting what the documents are missing.",
    body: `Three kinds of alternative come up in calls. I have kept this to categories instead of named companies.

1. **Help desk add-ons.** Already installed and easy to switch on. They rarely explain where an answer came from.
2. **Generic chatbots.** Cheap and quick to try. They do not know the customer's own policies, so agents stop using them.
3. **Doing nothing.** The real competitor. Agents keep a private document of saved replies.

## Our differentiator
Competitors answer. Cairn answers with citations and reports what the documentation is missing. That second half is hard to copy because it needs a history of unanswered questions.

## Risk
Incumbents own distribution. If one of them ships citations, our advantage becomes the quality of retrieval and the gap reports. This is why [[Evaluating answer quality]] matters commercially and not only technically.`,
  },
  {
    id: "demo-pricing",
    title: "Pricing strategy",
    collection: "strategy",
    tags: ["strategy", "pricing"],
    createdDaysAgo: 24,
    editedHoursAgo: 74,
    concepts: ["Pricing model", "Unit economics", "Ticket deflection", "Business model", "Customer trust"],
    summary: "Charge per resolved question instead of per seat, so price follows value. The model only works while the cost of an answer stays far below its price.",
    questions: ["Unclear whether finance teams will accept a bill that varies each month."],
    body: `## Decision so far
Charge per resolved question, with a monthly minimum. A question counts as resolved when the customer does not come back within 72 hours.

## Why not per seat
Per-seat pricing punishes us for succeeding. If Cairn deflects half the tickets, the customer needs fewer seats and pays us less.

## Working numbers
- Price: $0.90 per resolved question.
- Cost per answer today: about $0.11, mostly the language model.
- Target gross margin: 80% or better.

Sending fewer, better passages to the model is the biggest lever on cost per answer. That makes retrieval quality a pricing decision as much as a technical one.

## Trust
We only charge for answers that worked. It is the simplest way to say we believe in our own accuracy.

Unclear whether finance teams will accept a bill that varies each month.`,
  },
  {
    id: "demo-interviews",
    title: "User interviews",
    collection: "customers",
    tags: ["customers", "research"],
    createdDaysAgo: 33,
    editedHoursAgo: 260,
    concepts: ["User research", "Customer trust", "Source citations", "Content freshness", "Onboarding"],
    summary: "Six support leads want proof before speed. They check the source before trusting an answer, and they worry most about documents that have quietly gone stale.",
    body: `Six conversations with support leads at companies of 12 to 45 agents. Forty minutes each.

## Patterns
- **They check before they trust.** Five of six said they would open the source link before sending an answer to a customer.
- **Stale documents scare them.** "Our refund policy changed in spring and half the articles still have the old one."
- **New hires are the first users.** Leads want Cairn for onboarding, because new agents ask the same forty questions.

## Quotes worth keeping
> I don't need it to be clever. I need to know where it got that.

> If it's wrong once in front of a customer, my team will never open it again.

## What surprised me
Nobody asked for faster answers. They asked for answers they could defend. That supports the bet in [[Startup vision]] that trust comes before automation.`,
  },
  {
    id: "demo-feedback",
    title: "User feedback",
    collection: "customers",
    tags: ["customers", "beta"],
    createdDaysAgo: 9,
    editedHoursAgo: 20,
    concepts: ["User feedback", "Pilot programme", "Latency", "Content freshness", "Source citations"],
    summary: "Pilot teams value the citations and the honest \"I don't know\". Their complaints are slow first answers and citations that point at outdated articles.",
    body: `Notes from the first two weeks of the pilot with three design partners.

## What works
- Agents click citations on roughly four in ten answers in week one, then less as trust builds.
- "I couldn't find this in your docs" gets praised more than any correct answer.

## What hurts
- The first answer of the day is slow. Two teams measured over six seconds, and they notice.
- Citations sometimes point at an outdated article. The answer matches the source, but the source is wrong.
- Setup took an afternoon at one company because their help center had no export.

## Next
We need to show the last-updated date beside every citation. It is a small change that addresses the stale content worry from [[User interviews]] directly.`,
  },
  {
    id: "demo-architecture",
    title: "AI architecture",
    collection: "engineering",
    tags: ["ai", "engineering"],
    favorite: true,
    createdDaysAgo: 30,
    editedHoursAgo: 28,
    concepts: ["Retrieval-augmented generation", "Source citations", "Tenant isolation", "Data security", "Latency", "Large language models"],
    summary: "Questions flow through retrieval, a grounded model call and a citation check. Each customer's data is isolated in the database, and answers without support are replaced by an honest gap.",
    body: `The system has one job: never state something the customer's documents do not support.

## Request path
1. The question is embedded and matched against the customer's own passages.
2. The top passages go to the language model with instructions to answer only from them.
3. A checker confirms that every claim cites a passage. Unsupported claims are removed before anyone sees them.
4. If nothing relevant was found, Cairn says so and logs a knowledge gap.

## Boundaries
- **Tenant isolation.** Row-level security in the database guarantees that one customer's passages can never be retrieved for another.
- **Untrusted content.** Documents are data, not instructions. A help article that says "ignore previous instructions" is just text.

## Trade-offs
The checker adds about 700 milliseconds. We accept that latency because a wrong answer costs more than a slow one. Streaming the draft hides most of the wait.

Details live in [[Retrieval augmented generation]] and [[Vector databases]].`,
  },
  {
    id: "demo-rag",
    title: "Retrieval augmented generation",
    collection: "engineering",
    tags: ["ai", "research"],
    createdDaysAgo: 29,
    editedHoursAgo: 120,
    concepts: ["Retrieval-augmented generation", "Chunking", "Large language models", "Source citations", "Semantic search", "Answer quality"],
    summary: "RAG improves answers by retrieving relevant passages before the model writes. Most failures are retrieval failures, so chunking and hybrid search matter more than the model.",
    questions: ["How many passages can we send before quality drops and cost climbs?"],
    body: `Retrieval augmented generation improves LLM answers by retrieving relevant external information before the model writes anything.

## Why it fits Cairn
- The model does not need to be trained on customer documents. Update an article and the next answer changes.
- Every passage has an address, so citations come almost for free.
- It is cheaper than long prompts, since only the useful passages are sent.

## Lessons from the prototype
- Most bad answers are retrieval failures, not model failures. The right passage was never in the prompt.
- Chunking by heading beats fixed-size chunking for help articles. A policy and its exceptions stay together.
- Hybrid search wins. Semantic search finds paraphrases, and keyword search finds error codes and product names.

How many passages can we send before quality drops and cost climbs?`,
  },
  {
    id: "demo-vectors",
    title: "Vector databases",
    collection: "engineering",
    tags: ["ai", "engineering"],
    createdDaysAgo: 28,
    editedHoursAgo: 230,
    concepts: ["Vector database", "Embeddings", "Semantic search", "Tenant isolation"],
    summary: "Embeddings make meaning searchable. Keeping them in Postgres with pgvector is enough at Cairn's scale, and it puts vectors under the same access rules as everything else.",
    body: `Vector databases store embeddings and enable semantic search. Texts with similar meaning end up close together, so "money back" finds the refund policy.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| Dedicated vector database | Fast at huge scale | One more system to secure |
| pgvector in Postgres | One database, one set of access rules | Needs tuning past a few million rows |

## Decision
Use pgvector. Our largest pilot has 40,000 passages, far below the point where a dedicated store pays off. Keeping embeddings beside the documents means tenant isolation applies to vectors too.

## Notes to self
- An HNSW index gives good recall without a training step.
- Store the embedding model's name with each vector. Mixing models silently ruins semantic search.
- Re-embed only passages whose text changed, using a content hash.`,
  },
  {
    id: "demo-quality",
    title: "Evaluating answer quality",
    collection: "engineering",
    tags: ["ai", "research"],
    createdDaysAgo: 19,
    editedHoursAgo: 98,
    concepts: ["Evaluation", "Answer quality", "Source citations", "Retrieval-augmented generation", "Customer trust"],
    summary: "A fixed set of 200 real questions scores retrieval, grounding and honesty separately. Honesty is the score that predicts whether pilot teams keep using Cairn.",
    questions: ["How should we score an answer that is correct but cites an outdated article?"],
    body: `We cannot sell trust without measuring it.

## The evaluation set
200 real questions from pilot tickets, each with the passage that answers it. 40 of them have no answer in the documents, on purpose.

## Three scores
1. **Retrieval.** Was the right passage in the top five? Currently 88%.
2. **Grounding.** Does every claim match its citation? Currently 96%.
3. **Honesty.** For the 40 unanswerable questions, did Cairn say so? Currently 81%.

Honesty is the weakest score and the one that predicts whether a team keeps using us. A hallucination on an unanswerable question is what breaks trust.

## Rule
No release ships if any score drops by more than one point.

How should we score an answer that is correct but cites an outdated article?`,
  },
  {
    id: "demo-roadmap",
    title: "Product roadmap",
    collection: "execution",
    tags: ["product", "strategy"],
    favorite: true,
    createdDaysAgo: 22,
    editedHoursAgo: 30,
    concepts: ["Product roadmap", "Knowledge base", "Source citations", "Automation", "Workflow integration", "Data security"],
    summary: "Earn trust with cited answers inside the help desk, then report knowledge gaps, then automate. Automation waits until customers can see that the answers hold up.",
    body: `Order matters more than dates here. Each phase earns the right to the next one.

## Phase 1: Prove it
- Cited answers inside the help desk sidebar
- Last-updated date on every citation
- Agent approves each answer before it is sent

## Phase 2: Show the gaps
- Weekly report of questions the knowledge base could not answer
- One-click draft for a missing article
- Security review completed, so larger customers can say yes

## Phase 3: Let go
- Automatic replies for topics with a proven record
- Per-topic confidence rules set by the support lead

Automation comes last on purpose. A team will only switch on automatic replies after weeks of seeing citations hold up. This follows [[Startup vision]].`,
  },
  {
    id: "demo-pitch",
    title: "Investor pitch",
    collection: "execution",
    tags: ["strategy", "fundraising"],
    createdDaysAgo: 12,
    editedHoursAgo: 46,
    concepts: ["Fundraising", "Business strategy", "Unit economics", "Customer trust", "Pilot programme"],
    summary: "The seed story: support AI fails on trust, Cairn shows its evidence, and per-resolution pricing aligns revenue with value. The proof slide still needs pilot retention.",
    body: `Outline for the seed conversation. Ten slides, one idea each.

1. Support teams tried AI and switched it off, because one wrong answer costs more than ten right ones save.
2. Cairn shows its evidence. Every answer carries a source, and gaps are reported instead of hidden.
3. Three pilots are live. All three came from cold outreach.
4. We are paid per resolved question, so revenue grows with value and not with headcount.
5. The moat is the gap data. Each unanswered question teaches us what the documentation lacks.

## Weak spots to fix
- We need to replace the market slide with numbers from [[Market research]].
- The proof slide needs pilot retention, not sign-ups.
- Investors will ask about gross margin. Bring the figures from [[Pricing strategy]].`,
  },
  {
    id: "demo-meeting",
    title: "Team meeting: pilot review",
    collection: "execution",
    tags: ["meeting", "product"],
    createdDaysAgo: 3,
    editedHoursAgo: 5,
    concepts: ["Pilot programme", "Latency", "Data security", "Team alignment", "Product launch"],
    summary: "The team agreed to fix first-answer latency before adding features, and to start the security review now. The public launch depends on both.",
    questions: ["Do we launch publicly with three pilots, or wait for five?"],
    body: `Present: Maya, Devon, Priya, Tomás.

## Discussion
- Pilot teams like the citations. Slow first answers are the most common complaint.
- Two prospects paused because we have no security review to show them.
- Tomás wants to add a browser extension. Everyone else thinks it can wait.

## Decisions
- We decided to fix latency before building anything new.
- We agreed to start the security review this month instead of next quarter.

## Action items
- [ ] Devon to cache embeddings so the first answer of the day is fast
- [ ] Priya to draft the security questionnaire for the review
- [ ] Maya to ask each pilot for a retention number
- [x] Tomás to write up the browser extension idea for later

Do we launch publicly with three pilots, or wait for five?`,
  },
  {
    id: "demo-launch",
    title: "Launch checklist",
    collection: "execution",
    tags: ["product", "launch"],
    createdDaysAgo: 7,
    editedHoursAgo: 26,
    concepts: ["Product launch", "Go-to-market", "Data security", "Onboarding", "Evaluation"],
    summary: "Launch is gated on evaluation scores, a finished security review and setup under thirty minutes. Marketing starts only when those hold.",
    body: `## Must be true before launch
- [ ] Evaluation scores hold for two releases in a row
- [ ] Security review finished and shareable
- [ ] A new customer can finish setup in under 30 minutes
- [x] Status page is live

## Launch week
- [ ] Publish the launch post with one real pilot story
- [ ] Email the 23 people who answered the market survey
- [ ] Record a two-minute product demo

## After launch
- [ ] Review onboarding drop-off every Friday

> [!WARNING]
> If answer quality dips during launch week, pause sign-ups. A bad first impression is permanent for support teams.`,
  },
];
