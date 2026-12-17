import TrialLine from "./TrialLine";
import ScrollReveal from "./ScrollReveal";
import HomepageBriefingPreview from "./HomepageBriefingPreview";

export default function Hero() {
  return (
    <section className="relative overflow-hidden px-5 pb-16 pt-14 sm:px-8 sm:pt-20 lg:pb-24 lg:pt-24">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-blue-100/50 blur-3xl" />
      <ScrollReveal className="relative mx-auto max-w-5xl text-center" y={16}>
        <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">
          <span className="h-2 w-2 rounded-full bg-blue-600" /> AI-powered financial intelligence
        </div>
        <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
          Your Business Has the Data.<br />
          <span className="text-blue-600">ClearCFO</span> Has the Answers.
        </h1>
        <p className="mx-auto mt-7 max-w-3xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
          ClearCFO turns financial data into clear insights, prioritized actions, and better decisions — without hiring a full-time CFO.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <a href="/signup" className="rounded-xl bg-blue-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-blue-600/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30">Start free trial</a>
          <a href="/demo" className="rounded-xl border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-slate-50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30">See a sample briefing</a>
        </div>
        <p className="mt-3 text-sm text-slate-500"><TrialLine /></p>
        <p className="mt-4 text-base text-slate-600">
          Not sure where your numbers stand?{" "}
          <a href="/quiz" className="font-bold text-blue-700 underline-offset-4 hover:underline">Take the 1-minute money check →</a>
        </p>
      </ScrollReveal>

      <ScrollReveal className="relative mx-auto mt-14 max-w-6xl sm:mt-16" delay={120} y={28}>
        <HomepageBriefingPreview />
      </ScrollReveal>
    </section>
  );
}
