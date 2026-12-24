import type { Concept } from "@/types";

export interface LexiconEntry extends Concept {
  aliases: string[];
  /** Neighbouring ideas, used to widen a query the way an embedding would. */
  related: string[];
}

const e = (name: string, description: string, aliases = "", related = ""): LexiconEntry => ({
  name,
  description,
  aliases: [name, ...aliases.split("|").filter(Boolean)],
  related: related.split("|").filter(Boolean),
});

/** The vocabulary the on-device engine recognises. Live mode does not use it. */
export const LEXICON: LexiconEntry[] = [
  e("Retrieval-augmented generation", "Fetching relevant passages first, then generating an answer from them.", "rag|retrieval augmented|retrieval-augmented|retrieval pipeline|retrieval", "Semantic search|Embeddings|Source citations|Vector database"),
  e("Vector database", "A store that indexes embeddings so nearby meanings can be found quickly.", "vector databases|vector store|vector index|pgvector|hnsw", "Embeddings|Semantic search|Tenant isolation"),
  e("Embeddings", "Numeric representations of text in which similar meanings sit close together.", "embedding|embedding model", "Semantic search|Vector database"),
  e("Semantic search", "Finding text by meaning rather than exact keywords.", "meaning-based search|similarity search|hybrid search|nearest neighbour|nearest neighbor", "Embeddings|Vector database|Retrieval-augmented generation"),
  e("Chunking", "Splitting documents into passages small enough to retrieve precisely.", "chunk|chunks|passages", "Retrieval-augmented generation"),
  e("Large language models", "Models that generate and reason over natural language.", "llm|llms|language model|language models|large language model", "Retrieval-augmented generation|AI assistant"),
  e("Contextual AI", "Assistants whose answers depend on supplying the right context.", "contextual information|contextual ai|reliable context", "Retrieval-augmented generation|AI assistant"),
  e("Source citations", "Links from an answer back to the passage that supports it.", "citation|citations|cited|cites|cite the source|source link", "Customer trust|Retrieval-augmented generation"),
  e("AI assistant", "Software that answers questions or completes work in natural language.", "ai assistants|assistant|chatbot|copilot", "Large language models"),
  e("Answer quality", "How often answers are correct, complete and supported by evidence.", "answer accuracy|accuracy|hallucination|hallucinations|wrong answer|wrong answers|groundedness", "Evaluation|Source citations|Customer trust"),
  e("Evaluation", "Measuring system quality against a fixed set of examples.", "eval|evals|evaluation set|benchmark|golden set|test set", "Answer quality"),
  e("Machine learning", "Algorithms that learn patterns from data instead of explicit rules.", "neural network|neural networks|deep learning|supervised learning|training data", "Large language models"),
  e("Prompt injection", "Hostile text in a document that tries to give an AI new instructions.", "untrusted content|injected instructions", "Data security"),
  e("Knowledge base", "The body of documents a team relies on for answers.", "help center|help centre|documentation|internal docs|knowledge bases", "Content freshness"),
  e("Knowledge management", "How people capture, organise and reuse what they know.", "note-taking|second brain|knowledge work", "Knowledge base"),
  e("Content freshness", "Keeping source documents, and answers built on them, up to date.", "stale|outdated|out of date|freshness", "Knowledge base"),
  e("Tenant isolation", "Guaranteeing one customer's data is never visible to another.", "workspace isolation|row-level security|row level security|multi-tenant|data isolation|isolation", "Data security|Vector database"),
  e("Data security", "Protecting data from loss, leakage and misuse.", "security|security review|soc 2|encryption|compliance", "Tenant isolation|Customer trust"),
  e("Data privacy", "Respecting what people agreed to when they shared their data.", "privacy|gdpr|personal data|consent", "Data security"),
  e("Latency", "How long someone waits for a response.", "response time|slow answers|time to first token", "User experience"),
  e("Customer trust", "Whether customers believe the product enough to rely on it.", "trust|trustworthy|credibility", "Source citations|Answer quality|Data security"),
  e("Customer support", "Helping customers resolve questions and problems.", "support team|support teams|support agent|support agents|support lead|support leads|tickets|help desk", "Ticket deflection|Onboarding"),
  e("Ticket deflection", "Questions resolved without a human agent.", "deflection|self-serve|self-service|resolved questions|resolved question", "Customer support|Unit economics"),
  e("Pricing model", "How a product charges, and what it charges for.", "pricing|price|usage-based|per-seat|per resolved question|subscription", "Unit economics|Business strategy"),
  e("Unit economics", "Revenue and cost for a single customer or transaction.", "gross margin|margin|cost per answer|cost per resolution|cac|payback", "Pricing model|Business model"),
  e("Business model", "How an organisation creates and captures value.", "revenue model|monetisation|monetization|revenue|arr", "Pricing model|Business strategy"),
  e("Business strategy", "The choices that decide where and how a company competes.", "strategy|positioning|wedge|moat|differentiation|differentiator", "Target market|Pricing model|Product roadmap|Go-to-market"),
  e("Competitive landscape", "The alternatives customers can choose instead.", "competitor|competitors|competition|incumbent|incumbents", "Business strategy"),
  e("Target market", "The specific group a product is built for.", "mid-market|market size|segment|ideal customer|beachhead|market research", "Business strategy|Go-to-market"),
  e("Go-to-market", "The plan for reaching and winning customers.", "gtm|distribution|sales motion|launch plan|acquisition|marketing", "Target market|Product launch"),
  e("Product roadmap", "The sequence of what gets built, and why.", "roadmap|milestone|milestones|next quarter", "Business strategy|Product launch"),
  e("Product launch", "Releasing a product to the people it is for.", "launch|launching|release|beta|private beta|public beta", "Go-to-market|Product roadmap"),
  e("Pilot programme", "A limited rollout with early customers to prove value.", "pilot|pilots|pilot program|design partner|design partners|early access", "Product launch|Customer trust"),
  e("Fundraising", "Raising money from investors.", "seed round|investor|investors|pitch|pitch deck|runway", "Business strategy|Unit economics"),
  e("User research", "Learning what people need by observing and asking them.", "user interview|user interviews|interviews|usability|research participants", "User feedback"),
  e("User feedback", "What people say after using the product.", "feedback|complaints|feature request|feature requests", "User research|User experience"),
  e("User experience", "How it feels to use a product.", "ux|usability test|friction|confusing", "Onboarding"),
  e("Onboarding", "Getting a new customer to their first useful result.", "setup time|time to value|first-run|activation|setup", "User experience"),
  e("Product metrics", "The numbers a team watches to judge progress.", "kpi|kpis|north star|metric|metrics|retention|churn", "Evaluation"),
  e("Workflow integration", "Fitting into the tools people already use.", "integration|integrations|slack|browser extension|zendesk", "Customer support"),
  e("Feedback loop", "Using outcomes to improve the next round of work.", "learning loop|improvement loop|flywheel", "Evaluation|Content freshness"),
  e("Team alignment", "Shared understanding of goals, decisions and owners.", "decision log|weekly sync|stand-up|standup|retrospective", "Product roadmap"),
  e("Hiring", "Finding and bringing in new team members.", "recruiting|candidate|candidates|job description", ""),
  e("Climate technology", "Technology that reduces or adapts to climate change.", "climate|carbon|emissions|renewable|decarbonisation|decarbonization", "Sustainability"),
  e("Sustainability", "Meeting present needs without exhausting future ones.", "sustainable|circular economy|life cycle", "Climate technology"),
  e("Spaced repetition", "Reviewing material at growing intervals to remember it longer.", "spacing effect|review schedule", "Active recall"),
  e("Active recall", "Strengthening memory by retrieving an answer before seeing it.", "retrieval practice|self-testing", "Spaced repetition"),
  e("Research method", "How evidence is gathered and tested.", "hypothesis|methodology|experiment|experiments|sample size|control group", "Evaluation"),
  e("Accessibility", "Making a product usable by people of all abilities.", "screen reader|wcag|keyboard navigation|a11y", "User experience"),
  e("Automation", "Letting software carry out repeatable work.", "automate|automated|automatically", "Workflow integration"),
  e("Risk management", "Finding what could go wrong and reducing it.", "risk|risks|mitigation|contingency", "Data security"),
  e("Budget", "The money planned for a piece of work.", "budgets|spend|cost estimate|expenses", "Unit economics"),
];
