export const LEGAL_VERSION = "2026-10-11";
export const TERMS_SECTIONS = [
  [
    "Agreement",
    "These Terms govern the website, software, dashboards, financial analysis, reports and related services provided by ClearCFO LLC (ClearCFO, we, us). By accepting these Terms or using the Service, you agree to them. If acting for a business, you represent that you have authority to bind that business."
  ],
  [
    "Accounts",
    "You must be at least 18, provide accurate information, protect your credentials and notify us of unauthorized use. You are responsible for activity under your account."
  ],
  [
    "Service and financial disclaimer",
    "ClearCFO helps users understand financial information and identify areas for attention. It is software and decision support, not a CPA firm, accountant, auditor, tax adviser, lawyer, investment adviser or fiduciary. AI-generated explanations and recommendations can contain errors or omissions. Verify material conclusions against source records and consult qualified professionals when appropriate. We do not guarantee financial or business results."
  ],
  [
    "Customer data",
    "You retain your rights in data you submit or connect. You grant ClearCFO the limited rights to receive, process, analyze, transmit and display that data as needed to provide the Service. You are responsible for having permission to provide it and for its accuracy, completeness and timeliness. Our Privacy Policy describes information handling."
  ],
  [
    "Subscriptions, trial and renewal",
    "Prices and billing intervals are shown before purchase. The standard 14-day free trial requires no payment method and ends automatically without a charge. To continue, choose a paid plan and enter a payment method. If you previously started a trial that required a payment method, the terms shown at that checkout still apply. Paid subscriptions renew automatically unless canceled. Monthly subscriptions renew monthly; annual subscriptions renew annually and are charged for the full year. Applicable taxes are disclosed at checkout. Signing up for an account alone does not start a paid subscription."
  ],
  [
    "Cancellation and refunds",
    "Cancel through Manage billing in your account before the next renewal to avoid the next charge. If you started a trial that required a payment method, cancel before that trial ends to avoid the first charge. Cancellation stops future renewal; paid access continues through the paid period. Fees already paid are nonrefundable except where required by law. If you cannot access billing management, contact support@theclearcfo.com promptly."
  ],
  [
    "Acceptable use",
    "Do not use the Service unlawfully, infringe rights, upload malicious code, attempt unauthorized access, interfere with operation, circumvent usage limits, or reverse engineer except where law permits. Do not submit data you lack authority to share."
  ],
  [
    "Intellectual property and feedback",
    "ClearCFO and its licensors retain rights in the software, design, branding and underlying technology. You receive a limited right to use the Service for your internal business purposes during authorized access. We may use feedback to improve the Service without compensation, without disclosing confidential customer data through that feedback."
  ],
  [
    "Third-party services",
    "The Service relies on providers for hosting, authentication, payments, email and AI processing. Connected services may have separate terms. We cannot guarantee their availability. Features may change, and maintenance or interruptions may occur."
  ],
  [
    "Suspension and termination",
    "We may suspend or terminate access for material violations, nonpayment, security risks or unlawful use. You may stop using the Service at any time; cancel your subscription separately to stop renewal. Provisions concerning intellectual property, disclaimers, liability and disputes survive termination."
  ],
  [
    "Warranties and liability",
    "To the extent permitted by law, the Service is provided as is and as available, without implied warranties of merchantability, fitness for a particular purpose or noninfringement. To the extent permitted by law, ClearCFO is not liable for indirect, incidental, special, consequential or punitive damages, or lost profits, revenues, data, goodwill or business opportunities. Nothing in these Terms excludes liability or rights that applicable law does not allow to be excluded."
  ],
  [
    "Disputes and changes",
    "Contact support@theclearcfo.com so we can attempt to resolve a dispute. Applicable law and courts with lawful jurisdiction govern disputes; these Terms do not impose mandatory arbitration or waive rights that cannot lawfully be waived. We may update these Terms and will provide notice of material changes. Where required, we will obtain renewed acceptance. The effective date identifies the applicable version."
  ],
  [
    "Contact",
    "ClearCFO LLC. Questions and legal notices: support@theclearcfo.com. Website: https://theclearcfo.com."
  ]
] as const;
export const PRIVACY_SECTIONS = [
  [
    "Scope",
    "This Policy describes how ClearCFO LLC collects, uses and shares information when you use our website and financial-analysis Service."
  ],
  [
    "Information we collect",
    "We collect account and contact details, company profile information, signup acceptance records, subscription and transaction metadata, support messages, and technical information needed to operate and secure the Service. When you connect QuickBooks or provide Excel data, we process financial information including revenue, expenses, balances, receivables, payables and customer or vendor information present in those records."
  ],
  [
    "Excel and connected financial data",
    "Excel workbooks are read in your browser to produce derived financial briefings. The original workbook is not sent to the AI provider through this workflow. Derived briefing information is sent to our servers for requested AI analysis. QuickBooks data is retrieved through authorized connections and processed by our servers. Connection credentials, company relationships, derived financial briefings, analysis records and operational metadata may be stored to provide synchronization, access control, alerts and reports."
  ],
  [
    "AI processing",
    "ClearCFO sends derived financial briefing information to OpenAI through its API to generate explanations and recommendations. This can include financial figures and customer or vendor labels contained in the briefing. Requests use store: false. This setting does not mean there is no provider retention: OpenAI may retain information under its own API policies, including security and abuse monitoring. Do not submit unnecessary sensitive information."
  ],
  [
    "How we use information",
    "We use information to provide requested analysis, synchronize connected accounts, authenticate users, manage subscriptions, send service emails and configured alerts, respond to support, maintain and troubleshoot the Service, prevent abuse and comply with legal obligations."
  ],
  [
    "Providers and sharing",
    "We use Render for hosting, Supabase for authentication and database services, Stripe for payments, OpenAI for AI processing and Resend for service email. Information is shared with these providers as needed for their functions. We may disclose information when legally required, to protect rights and security, or in a merger or business transfer subject to applicable protections. We do not sell customer financial data."
  ],
  [
    "Payments",
    "Stripe collects and processes payment-card details. ClearCFO stores limited customer, subscription and billing metadata; it does not directly store full card numbers or card security codes. Stripe handles information under its own privacy policy."
  ],
  [
    "Cookies and browser storage",
    "We use authentication cookies and browser local storage for preferences, onboarding state and cached financial briefings and AI results. Cached financial information may remain on your device until cleared. Use a trusted device and clear site data on a shared device. This Policy does not represent that all browser caches are automatically deleted on logout."
  ],
  [
    "Retention and deletion",
    "We retain account information, connection information, derived briefings and operational records as needed to provide the Service and meet legal, security and dispute-resolution needs. Disconnecting QuickBooks stops future authorized access but does not by itself delete all previously derived records. Contact support@theclearcfo.com to request account or data deletion. Some records may be retained where required or permitted by law, and backup copies may remain until replaced through normal backup cycles. We do not promise an automatic deletion schedule that the Service does not currently enforce."
  ],
  [
    "Security",
    "We use safeguards intended to protect information, including authenticated access and controls limiting access to company data. No service, transmission or storage system can be guaranteed completely secure."
  ],
  [
    "Your choices and rights",
    "You can update account information, disconnect QuickBooks, adjust available notification settings, cancel billing and clear browser site data. Contact support@theclearcfo.com to request access, correction, deletion or information about your data. We may verify identity and authority before acting. Rights and available remedies depend on applicable law; we will respond as required by that law."
  ],
  [
    "Business data and children",
    "Business customers are responsible for permissions and notices needed to provide other people\u2019s information. The Service is for adult business users and is not directed to children under 18. Contact us if you believe a child has provided personal information."
  ],
  [
    "International processing and changes",
    "Our providers may process information in the United States and other countries under applicable law. We will update this Policy as practices change and provide notice of material changes as required."
  ],
  [
    "Contact",
    "Privacy questions and requests: support@theclearcfo.com. ClearCFO LLC, https://theclearcfo.com."
  ]
] as const;
export function legalAcceptance(body: Record<string, unknown>) {
  if (body.acceptTerms !== true || body.legalVersion !== LEGAL_VERSION) return null;
  return { termsVersion: LEGAL_VERSION, privacyVersion: LEGAL_VERSION, acceptedAt: new Date().toISOString() };
}
