"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, HelpCircle, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const FAQS = [
  {
    q: "How do I pay for a charging slot?",
    a: "You can pay directly to the host's UPI ID (and enter your 12-digit UTR) or select 'Cash at Charger' to pay in person when you arrive.",
  },
  {
    q: "Can a regular user also host a charger?",
    a: "Yes! Any logged-in user can open the Provider Portal from the top navigation bar to list their home or shop charger and manage bookings.",
  },
  {
    q: "What are the minimum booking durations?",
    a: "Bookings start at 30 minutes and can be extended in 15-minute increments (30 min, 45 min, 60 min, 75 min, etc.).",
  },
  {
    q: "What if the charger is unavailable when I arrive?",
    a: "Use the 'Report an issue' button on your booking page or submit a support ticket below. Our team reviews disputes within 24 hours.",
  },
];

export function SupportContent() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSubmitted(true);
  }

  return (
    <div className="mt-8 grid gap-10 md:grid-cols-[1.1fr_0.9fr]">
      <section className="space-y-6">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <HelpCircle className="size-5 text-primary" strokeWidth={1.75} />
          Frequently Asked Questions
        </h2>
        <div className="space-y-4">
          {FAQS.map((item) => (
            <div key={item.q} className="rounded-xl border bg-card p-4 shadow-sm">
              <h3 className="font-semibold text-foreground">{item.q}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border bg-muted/40 p-5 text-sm space-y-2">
          <p className="font-semibold text-foreground">Direct Support Channels</p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <Mail className="size-4 text-primary" />
            <a href="mailto:support@plugoev.in" className="text-primary hover:underline underline-offset-4">
              support@plugoev.in
            </a>
          </p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <Phone className="size-4 text-primary" />
            <span>+91 80 4123 8910 (Mon–Sat, 9:00 AM – 7:00 PM IST)</span>
          </p>
        </div>
      </section>

      <section className="rounded-xl border bg-card p-6 shadow-sm h-fit">
        <h2 className="text-xl font-semibold">Submit a Support Ticket</h2>
        <p className="mt-1 text-sm text-muted-foreground">Need help with a booking, payment, or charger listing? Send us a message.</p>

        {submitted ? (
          <div className="mt-6 space-y-4 rounded-lg border border-primary/30 bg-accent p-4 text-sm text-accent-foreground">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-5 text-primary" />
              Ticket Received
            </div>
            <p>
              Thank you, <strong>{name}</strong>. Our Bengaluru support team has logged your request and will reply to{" "}
              <strong>{email}</strong> within 24 hours.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSubmitted(false);
                setMessage("");
                setReference("");
              }}
              className="h-10"
            >
              Submit another request
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="support-name">Full Name</Label>
              <Input
                id="support-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Asha Rao"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-email">Email Address</Label>
              <Input
                id="support-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-ref">Booking Reference (optional)</Label>
              <Input
                id="support-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. PLG-XXXXXX"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-msg">How can we help?</Label>
              <Textarea
                id="support-msg"
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your issue or question..."
              />
            </div>
            <Button type="submit" className="bg-brand-gradient h-11 w-full text-primary-foreground hover:opacity-95">
              Send Support Request
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
