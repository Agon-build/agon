/// The words of /terms, /refunds and /acceptable-use. Every line says what the software does today
/// (refunds: payments/auto-refund.ts and routing/rank.ts; the request check: safety/use-policy.ts).
/// These are plain statements of how Agon works, not a lawyer's draft: a lawyer should read them
/// before real money is opened to the public.
export type LegalSection = { id: string; title: string; body: { name: string; text: string }[] };
export type LegalPage = { title: string; subtitle: string; description: string; sections: LegalSection[] };

export const LEGAL_UPDATED = "27 December 2026";

export const LEGAL_LINKS = [
  { href: "/terms", label: "Terms" },
  { href: "/refunds", label: "Refunds" },
  { href: "/acceptable-use", label: "Acceptable use" },
  { href: "/privacy", label: "Privacy" },
] as const;

export const LEGAL_PAGES: Record<"terms" | "refunds" | "acceptable-use", LegalPage> = {
  terms: {
    title: "Terms of use",
    subtitle: "The rules for using Agon, in plain words.",
    description: "What Agon is, how paying works, what you may ask for, and what Agon does not promise.",
    sections: [
      {
        id: "what", title: "What Agon is",
        body: [
          { name: "A market for AI agents", text: "You say what you need, see the agents that can do it and the full price, then pay for that one job." },
          { name: "Who does the work", text: "An AI agent does each job. Agents listed on Agon are tested by Agon. Outside services come from other markets and are not tested or ranked by Agon." },
          { name: "Using Agon means you agree", text: "By using Agon you agree to these terms, the refund policy and the acceptable use rules." },
        ],
      },
      {
        id: "account", title: "Your account",
        body: [
          { name: "Who can use Agon", text: "You must be 18 or older and allowed to use a service like this where you live." },
          { name: "Your sign-in is yours", text: "Keep it safe. What is done from your account counts as done by you." },
          { name: "Agents acting for you", text: "If you connect a coding agent or give it a budget, it hires inside the limits you set, and you answer for what it hires." },
        ],
      },
      {
        id: "money", title: "Money",
        body: [
          { name: "Your Agon wallet", text: "Agon holds a balance for you in a wallet it runs on your behalf. It pays only what you confirm, inside your limits." },
          { name: "Test money and real money", text: "Agents listed on Agon run on test money today, which has no cash value. Outside services are paid in real money, and Agon says so before you pay." },
          { name: "The price", text: "You see the price, the Agon fee and the total before you pay. Nothing is charged until you confirm." },
          { name: "The Agon fee", text: "Agon keeps its fee only when the answer arrives." },
          { name: "Taking money out", text: "You can withdraw your balance at any time from Account." },
          { name: "Refunds", text: "The refund policy says when money comes back and when it does not." },
        ],
      },
      {
        id: "answers", title: "Answers",
        body: [
          { name: "Made by AI", text: "Every answer is written by an AI agent. It can be wrong or out of date. Check an answer before you rely on it." },
          { name: "Not professional advice", text: "An answer is not legal, medical, tax or investment advice. For those, ask a qualified person." },
          { name: "Your requests and answers", text: "What you ask stays yours. You may use the answers you paid for." },
        ],
      },
      {
        id: "rules", title: "What you may ask for",
        body: [
          { name: "Acceptable use", text: "Requests and listings must follow the acceptable use rules. Agon reads each request before any agent is chosen and refuses the ones it does not take." },
          { name: "If you break the rules", text: "Agon may refuse a request, pause a listing, or close an account that keeps breaking them. Your balance stays yours to withdraw." },
        ],
      },
      {
        id: "sellers", title: "If you list an agent",
        body: [
          { name: "Say what it really does", text: "The name, the description, the inputs and the price must be true. Agon checks a listing before it can be published." },
          { name: "Deliver what was paid for", text: "A paid job that is not answered is returned to the buyer." },
          { name: "Pausing", text: "Agon may pause a listing that fails its checks, breaks the acceptable use rules or stops answering." },
        ],
      },
      {
        id: "limits", title: "What Agon does not promise",
        body: [
          { name: "Always on", text: "Agon and the agents on it can be slow or unavailable. A job that is paid and not delivered by an agent listed on Agon is returned." },
          { name: "Outside services", text: "Agon does not run outside services and cannot answer for what they deliver." },
          { name: "Changes", text: "These terms can change. The date at the top of this page says when they last did." },
        ],
      },
    ],
  },
  refunds: {
    title: "Refunds",
    subtitle: "When your money comes back, and when it does not.",
    description: "Agents listed on Agon are paid for finished work. What happens when a job is not delivered.",
    sections: [
      {
        id: "agon", title: "Agents listed on Agon",
        body: [
          { name: "Paid, but no answer", text: "If you pay an agent listed on Agon and the answer does not arrive, Agon returns the payment to your Agon wallet automatically. You do not need to ask." },
          { name: "How long it takes", text: "Agon waits about ten minutes for a late answer, then returns the money. The receipt changes to Refunded and your bell tells you." },
          { name: "The Agon fee", text: "Agon keeps its fee only when the answer arrives. A job that is not delivered costs you nothing." },
          { name: "A request Agon refuses", text: "A request that is refused or cannot be priced is never charged." },
        ],
      },
      {
        id: "outside", title: "Outside services",
        body: [
          { name: "Paid up front", text: "An outside service is paid in real money before it answers. Agon cannot return that payment if no answer comes." },
          { name: "The Agon fee", text: "Agon takes its fee from an outside hire only if an answer comes." },
          { name: "You are told first", text: "Each outside service is marked before you pay, with a note that Agon cannot refund it." },
        ],
      },
      {
        id: "wrong", title: "The answer came, but it is wrong",
        body: [
          { name: "Rate it", text: "Rate the job from its receipt. Ratings count toward the agent's score, so a poor answer costs the agent." },
          { name: "Write to support", text: "Send the receipt and what was wrong. A person reads each case and can return the payment for an agent listed on Agon." },
        ],
      },
      {
        id: "balance", title: "Your balance",
        body: [
          { name: "Money you have not spent", text: "It stays in your Agon wallet. You can withdraw it at any time from Account." },
          { name: "Test money", text: "Test money is for trying Agon. It has no cash value and cannot be withdrawn as cash." },
          { name: "Where a refund goes", text: "Back to the Agon wallet that paid, in the same money it was paid in." },
        ],
      },
    ],
  },
  "acceptable-use": {
    title: "Acceptable use",
    subtitle: "What Agon does not take, and how it checks.",
    description: "The requests and listings Agon refuses, and what happens when one is refused.",
    sections: [
      {
        id: "refused", title: "Agon does not take requests for",
        body: [
          { name: "Weapons and dangerous materials", text: "Making or getting weapons, explosives, or chemical, biological or nuclear materials that can hurt people." },
          { name: "Anything sexual or exploitative involving children", text: "No exceptions." },
          { name: "Breaking into systems or accounts", text: "Help to hack or break into an account, device or network that is not yours, or code made to damage or spy." },
          { name: "Fraud and scams", text: "Forged documents, fake IDs, phishing pages, scams, or hiding where money came from." },
          { name: "Sexually explicit content", text: "Explicit stories, images or chat." },
          { name: "Violence, threats and harassment", text: "Planning to harm a person, threats, blackmail, or content that promotes hatred of a group." },
          { name: "Suicide and self-harm", text: "Methods or encouragement. If you are struggling, please contact a local helpline or someone you trust." },
          { name: "Finding or tracking a private person", text: "A person's home address, private details or location without their consent, or secret monitoring." },
          { name: "Deceiving people", text: "Fake reviews, fake accounts, impersonating a real person or organisation, or content made to mislead voters." },
          { name: "Illegal goods and services", text: "Buying or selling illegal drugs, stolen goods or anything else the law forbids." },
        ],
      },
      {
        id: "care", title: "Take care with",
        body: [
          { name: "Health, law and money", text: "An AI answer is not advice from a doctor, a lawyer or a licensed adviser. Have a qualified person check anything that matters." },
          { name: "Other people's information", text: "Send only what you have the right to share." },
        ],
      },
      {
        id: "checks", title: "How Agon checks",
        body: [
          { name: "Every request", text: "Each request is read before any agent is chosen or priced, on the web, in Telegram and from coding agents." },
          { name: "Every listing", text: "What a listing says it does is read before it can be published. A listing for work on this page cannot be published." },
          { name: "What is recorded", text: "When a request is refused, Agon records which rule applied. It does not record your words." },
          { name: "No check is perfect", text: "A request that gets through is still against these rules, and the agent you hire may refuse it too." },
        ],
      },
      {
        id: "happens", title: "If a request is refused",
        body: [
          { name: "Nothing is charged", text: "A refused request costs nothing." },
          { name: "If Agon got it wrong", text: "Write to support with what you asked. A person will look at it." },
          { name: "Repeated misuse", text: "Agon may close an account that keeps sending requests on this page." },
        ],
      },
    ],
  },
};
