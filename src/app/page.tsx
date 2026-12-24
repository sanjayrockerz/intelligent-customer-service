"use client";

import Link from "next/link";
import { useState } from "react";
import { classify, prioritize, analyzeSignals } from "@/lib/intelligence";

const examples = [
  { label: "Duplicate payment", subject: "My payment was deducted twice. I need a refund urgently.", name: "Payment deducted twice", initials: "JM" },
  { label: "Login failure", subject: "I can’t sign in after resetting my password and verification failed.", name: "Unable to access account", initials: "AL" },
  { label: "Delivery status", subject: "Can you check the tracking for my package? It has not been dispatched.", name: "Where is my package?", initials: "SK" },
];

export default function Home() {
  const [selected, setSelected] = useState(0);
  const sample = examples[selected];
  const result = classify(sample.subject);
  const priority = prioritize(sample.subject, result.category);
  const signals = analyzeSignals(sample.subject);
  const channel = ["EMAIL", "WHATSAPP", "WEB"][selected];
  return <main>
    <nav className="nav wrap">
      <Link className="brand" href="/" aria-label="ResolveOS home"><span className="brand-mark">r<span>.</span></span><span>resolve<span className="brand-os">os</span></span></Link>
      <div className="nav-links"><a href="#platform">Platform</a><a href="#how">How it works</a><Link href="/workspace">Workspace</Link><Link href="/portal">Customer portal</Link></div>
      <Link href="/workspace" className="button button-dark nav-cta">Launch workspace <span>↗</span></Link>
    </nav>

    <section className="hero wrap">
      <div className="hero-copy">
        <div className="eyebrow"><span className="live-dot"/> INTELLIGENT CUSTOMER SERVICE OPERATIONS</div>
        <h1>Every customer query.<br/><em>Intelligently</em> resolved.</h1>
        <p className="hero-text">Classify, prioritize and route support requests through one calm, accountable workspace built for faster resolution.</p>
        <div className="hero-actions"><Link href="/workspace" className="button button-green">Launch workspace <span>↗</span></Link><Link href="/portal" className="button button-light"><span className="play">↗</span> Try customer portal</Link></div>
        <div className="hero-note"><span className="avatar-stack"><i>R</i><i>M</i><i>A</i></span><span>Clear decisions. Thoughtful service.</span></div>
      </div>
      <div className="preview-wrap">
        <div className="preview-orbit orbit-one"/><div className="preview-orbit orbit-two"/>
        <div className="ticket-preview">
          <div className="preview-top"><span className="tiny-label"><span className="live-dot"/> LOCAL SCENARIO · <b>{channel}</b></span><span className="more">···</span></div>
          <div className="sample-tabs" role="tablist" aria-label="Sample requests">{examples.map((item, i) => <button key={item.label} role="tab" aria-selected={selected === i} className={selected === i ? "sample-tab active" : "sample-tab"} onClick={() => setSelected(i)}>{item.label}</button>)}</div>
          <div className="incoming-card"><div className="incoming-meta"><span>INCOMING REQUEST</span><span className="inbox-dot"/></div><div className="quote">“{sample.subject}”</div><div className="customer-line"><div className="customer-avatar">{sample.initials}</div><div><b>{sample.name}</b><small>Customer portal · just now</small></div><span className="new-tag">NEW</span></div></div>
          <div className="flow-line"><span/><span/><span/></div>
          <div className="decision-row"><div className="decision-icon green-icon">⌘</div><div className="decision-copy"><small>CLASSIFIED AS</small><b>{result.category[0].toUpperCase()+result.category.slice(1)}</b><span>{result.matchedSignals.slice(0,3).join(" · ") || "General request"}</span></div><span className="confidence">{Math.round(result.confidence*100)}%<small>rule confidence</small></span></div>
          <div className="decision-row"><div className="decision-icon amber-icon">↗</div><div className="decision-copy"><small>PRIORITY</small><b className="priority">{priority.priority} <span>{priority.priority === "P1" ? "Critical" : priority.priority === "P2" ? "High" : priority.priority === "P3" ? "Normal" : "Low"}</span></b><span>{priority.reasons[0]}</span></div><span className="sla">SLA<br/><b>{priority.responseSlaMinutes < 60 ? `${priority.responseSlaMinutes} min` : `${priority.responseSlaMinutes/60} hr`}</b></span></div>
          <div className="decision-row"><div className="decision-icon green-icon">!</div><div className="decision-copy"><small>SENTIMENT · URGENCY</small><b>{signals.sentiment} · {signals.urgency}</b><span>{signals.urgencyReasons[0] ?? "No explicit urgency"}</span></div></div><div className="assignment"><div className="assigned-avatar">B</div><div><small>ROUTED TO</small><b>{result.category === "general" ? "Available support" : `${result.category[0].toUpperCase()+result.category.slice(1)} team`}</b></div><span className="assignment-check">✓</span></div>
          <div className="preview-footer"><span><i/> Rules engine active</span><span>Explainable by design</span></div>
        </div>
        <div className="float-note"><span className="float-check">✓</span><div><b>Right person, sooner.</b><small>Skills matched · capacity checked</small></div></div>
      </div>
    </section>
    <section className="trust-strip"><div className="wrap strip-inner"><span>ONE WORKSPACE FOR THE WHOLE JOURNEY</span><div><b>Intake</b><i>→</i><b>Understanding</b><i>→</i><b>Routing</b><i>→</i><b>Resolution</b></div></div></section>
    <section className="section wrap" id="how"><div className="section-heading"><div><div className="eyebrow">A BETTER WAY TO SUPPORT</div><h2>Less handoff.<br/><em>More follow-through.</em></h2></div><p>Every request gets the attention it needs, with a clear reason behind every decision and a complete record from first message to resolution.</p></div>
      <div className="steps-grid"><article className="step-card"><span className="step-no">01 / RECEIVE</span><div className="step-icon">↙</div><h3>One clear front door</h3><p>Customers share the issue in a focused portal. Their request lands directly in your team’s live queue.</p><span className="step-tail">Customer portal <b>↗</b></span></article><article className="step-card"><span className="step-no">02 / UNDERSTAND</span><div className="step-icon step-icon-lime">⌘</div><h3>Context that travels</h3><p>Rules classify intent and explain the signals they matched. Priority reflects urgency and impact.</p><span className="step-tail">Explainable rules <b>↗</b></span></article><article className="step-card"><span className="step-no">03 / ROUTE</span><div className="step-icon step-icon-warm">◎</div><h3>A thoughtful handoff</h3><p>Skill match and available capacity guide assignment, so the right teammate can pick up the thread.</p><span className="step-tail">Balanced workload <b>↗</b></span></article><article className="step-card"><span className="step-no">04 / RESOLVE</span><div className="step-icon step-icon-sky">✓</div><h3>Nothing gets lost</h3><p>Replies, status changes and decisions build a durable timeline your team can trust.</p><span className="step-tail">Complete history <b>↗</b></span></article></div>
    </section>
    <section className="workspace-show" id="platform"><div className="wrap workspace-inner"><div className="workspace-copy"><div className="eyebrow">YOUR OPERATIONS, IN FOCUS</div><h2>A queue with<br/><em>room to think.</em></h2><p>Spot what needs attention, understand why it was prioritized, and move each conversation forward from a single view.</p><ul><li><span>✓</span> Priority and SLA, at a glance</li><li><span>✓</span> Clear ownership and next steps</li><li><span>✓</span> A timeline for every decision</li></ul><Link href="/workspace/tickets" className="text-link">Explore the workspace <span>↗</span></Link></div><div className="mock-window"><div className="mock-bar"><span className="mock-dots">•••</span><span>RESOLVEOS / INBOX</span><span>⌕</span></div><div className="mock-content"><div className="mock-sidebar"><span>◫</span><span className="selected">▤</span><span>◎</span><span>◷</span></div><div className="mock-list"><div className="mock-title">Priority inbox <small>12</small></div>{[["JM","Payment deducted twice","P1","Billing"],["SK","Package not moving","P2","Delivery"],["AL","Can’t access my account","P3","Account"],["TR","App keeps timing out","P2","Technical"]].map((t,i)=><div className={i===0?"mock-ticket mock-selected":"mock-ticket"} key={t[1]}><span className="mock-person">{t[0]}</span><span className="mock-summary"><b>{t[1]}</b><small>{t[3]} · {i+2}m ago</small></span><span className={`mini-priority mini-${t[2].toLowerCase()}`}>{t[2]}</span></div>)}</div><div className="mock-detail"><div className="mock-detail-tag">OPEN · BILLING</div><h4>Payment deducted twice</h4><p>I only completed one order but I can see two charges on my statement. Could you help me get one refunded?</p><div className="mock-reason"><small>WHY THIS PRIORITY</small><b>Duplicate charge · Time-sensitive</b></div><div className="mock-agent"><span>B</span><div><small>ASSIGNED TO</small><b>Billing team</b></div><span className="ml-auto">↗</span></div></div></div></div></div></section>
    <section className="routing-section wrap"><div className="routing-visual"><div className="route-node route-customer">JM</div><div className="route-path"><span/><span/><span/></div><div className="route-hub">✳</div><div className="route-branches"><i/><i/><i/></div><div className="route-agents"><span className="route-agent route-active">B</span><span className="route-agent">T</span><span className="route-agent">D</span></div><div className="route-caption">SKILL MATCH <b>+ CAPACITY</b></div></div><div className="routing-copy"><div className="eyebrow">GOOD WORK, FAIRLY PLACED</div><h2>Make the next<br/><em>handoff count.</em></h2><p>ResolveOS checks what an agent knows and how much they’re carrying before it makes a recommendation. When the fit isn’t there, the ticket stays visible and unassigned.</p><div className="route-facts"><div><b>01</b><span>Match the request to a skill</span></div><div><b>02</b><span>Check live assigned workload</span></div><div><b>03</b><span>Choose the lowest utilization</span></div></div></div></section>
    <section className="closing"><div className="closing-inner wrap"><div className="eyebrow">SERVICE THAT MOVES FORWARD</div><h2>Make every next step<br/><em>feel clear.</em></h2><p>Bring your customer conversations into one thoughtful operations flow.</p><div className="hero-actions"><Link href="/workspace" className="button button-dark">Launch workspace <span>↗</span></Link><Link href="/portal" className="button button-outline">Submit a request <span>↗</span></Link></div></div></section>
    <footer className="footer wrap"><Link className="brand" href="/"><span className="brand-mark">r<span>.</span></span><span>resolve<span className="brand-os">os</span></span></Link><span>Intelligent customer service operations</span><span>Built for the moments that matter.</span></footer>
  </main>;
}
