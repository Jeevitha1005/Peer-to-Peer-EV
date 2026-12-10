"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, ChevronDown, HelpCircle, Mail, Phone, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";

type TicketDto = {
  id: string;
  userRoleContext: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
};

const DRIVER_FAQS = [
  {
    q: "How does Cash on Arrival work?",
    a: "Select 'Cash on Arrival' when booking a slot. Your slot is confirmed and locked immediately. Pay the exact amount in cash to the host at the charging location and show your booking reference.",
  },
  {
    q: "What if the host or charger is unavailable when I arrive?",
    a: "Use the 'Report an issue' button on your booking page or call our emergency helpline. Our team reviews disputes within 24 hours.",
  },
  {
    q: "What are the cancellation rules?",
    a: "Unpaid UPI bookings expire automatically after 15 minutes. Confirmed bookings can be cancelled prior to the slot start time from 'My bookings'.",
  },
];

const HOST_FAQS = [
  {
    q: "How do I confirm a Cash on Arrival payment?",
    a: "Once the driver pays you in cash at your charger, open your Host Dashboard (/provider) and click 'Confirm Cash Received' next to their booking.",
  },
  {
    q: "How do I list a new charger?",
    a: "Open Host Mode (/provider), go to Listings → Add Listing, enter your socket types, wattage, hourly rate (₹3–₹10/h), exact map pin, and upload building + charger photos.",
  },
  {
    q: "What if a driver overstays their booked slot?",
    a: "Contact the driver using their booking details or submit a support ticket below with the booking reference so our team can assist.",
  },
];

const CATEGORIES = [
  "Payment / Cash Issue",
  "Charger Not Working",
  "Booking Cancellation",
  "Account / Login Help",
  "General Inquiry",
];

export function SupportContent() {
  const [faqRole, setFaqRole] = useState<"Driver" | "Host">("Driver");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [roleContext, setRoleContext] = useState<"Driver" | "Host">("Driver");
  const [category, setCategory] = useState(CATEGORIES[0]!);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [tickets, setTickets] = useState<TicketDto[] | null>(null);

  useEffect(() => {
    api<TicketDto[]>("/api/support")
      .then(setTickets)
      .catch(() => setTickets(null));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || message.trim().length < 10) {
      toast.error("Please enter a subject and at least 10 characters describing your issue.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await api<TicketDto>("/api/support", {
        body: {
          userRoleContext: roleContext,
          category,
          subject: subject.trim(),
          message: message.trim(),
        },
      });
      setSubmitted(true);
      setSubject("");
      setMessage("");
      toast.success("Support ticket submitted.");
      if (tickets) {
        setTickets([created, ...tickets]);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not submit ticket. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const faqs = faqRole === "Driver" ? DRIVER_FAQS : HOST_FAQS;

  return (
    <div className="mt-8 space-y-10">
      {/* Emergency Helpline Banner */}
      <section className="rounded-xl border border-primary/25 bg-accent/60 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
              <ShieldAlert className="size-5 text-primary" strokeWidth={1.75} />
              Emergency Charging &amp; Payment Helpline
            </h2>
            <p className="text-sm text-muted-foreground">
              Stuck at a charger or facing an urgent payment dispute? Reach our Bengaluru support desk directly.
            </p>
          </div>
          <div className="flex flex-col gap-1.5 text-sm sm:text-right">
            <p className="flex items-center gap-2 font-semibold text-foreground sm:justify-end">
              <Phone className="size-4 text-primary" /> +91 80 4123 8910
            </p>
            <p className="flex items-center gap-2 text-muted-foreground sm:justify-end">
              <Mail className="size-4 text-primary" />
              <a href="mailto:support@plugoev.in" className="text-primary hover:underline underline-offset-4">
                support@plugoev.in
              </a>
            </p>
            <p className="text-xs text-muted-foreground">Mon–Sat, 9:00 AM – 7:00 PM IST</p>
          </div>
        </div>
      </section>

      <div className="grid gap-10 md:grid-cols-[1.1fr_0.9fr]">
        {/* Role-Based FAQ Accordion */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <HelpCircle className="size-5 text-primary" strokeWidth={1.75} />
              Frequently Asked Questions
            </h2>
            <div className="inline-flex rounded-lg border bg-muted/40 p-1" role="tablist" aria-label="FAQ role">
              {(["Driver", "Host"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={faqRole === r}
                  onClick={() => {
                    setFaqRole(r);
                    setOpenFaq(0);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    faqRole === r ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r}s
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="rounded-xl border bg-card shadow-sm">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left font-semibold text-foreground"
                  >
                    <span>{item.q}</span>
                    <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  {isOpen && <p className="border-t px-4 py-3 text-sm leading-relaxed text-muted-foreground">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </section>

        {/* Ask Us / Raise a Ticket Form */}
        <section className="h-fit rounded-xl border bg-card p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Raise a Support Ticket</h2>
          <p className="mt-1 text-sm text-muted-foreground">Select your role and category, and our team will respond promptly.</p>

          {submitted ? (
            <div className="mt-6 space-y-4 rounded-lg border border-primary/30 bg-accent p-4 text-sm text-accent-foreground">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="size-5 text-primary" />
                Ticket Submitted
              </div>
              <p>Your support request has been logged with status <strong>OPEN</strong>. Our team will review it shortly.</p>
              <Button type="button" variant="outline" onClick={() => setSubmitted(false)} className="h-10">
                Submit another request
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label>I am a</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["Driver", "Host"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleContext(r)}
                      className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                        roleContext === r ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="support-category">Category</Label>
                <select
                  id="support-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="support-subject">Subject</Label>
                <Input
                  id="support-subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your issue"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="support-msg">Message</Label>
                <Textarea
                  id="support-msg"
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your issue or question in detail..."
                />
              </div>

              <Button type="submit" disabled={submitting} className="bg-brand-gradient h-11 w-full text-primary-foreground hover:opacity-95">
                {submitting ? "Submitting…" : "Submit Support Ticket"}
              </Button>
            </form>
          )}
        </section>
      </div>

      {/* My Support Requests (for logged-in users) */}
      {tickets && tickets.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">My Support Requests</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {tickets.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium text-foreground">{t.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.userRoleContext} · {t.category} · {new Date(t.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
                  {t.status}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
