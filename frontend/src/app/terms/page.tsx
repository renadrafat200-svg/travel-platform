import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'The rules for using Travel Platform: accounts, bookings, payments, cancellations and content.',
};

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. Your account',
    body: [
      'You must give true information when you register and keep your password private. You are responsible for what happens under your account.',
      'After 5 wrong passwords in a row the account is locked for 15 minutes. A session ends after 30 minutes without activity.',
      'An administrator may suspend an account that breaks these terms. You can delete your own account at any time, unless you still have upcoming bookings.',
    ],
  },
  {
    title: '2. Bookings',
    body: [
      'When you start a flight or hotel booking, the seats or rooms are held for you for 15 minutes. If you do not pay in that time, the hold ends and they become free again.',
      'A booking is confirmed only after the payment succeeds. You receive a booking reference and, for flights, an e-ticket.',
      'Prices are shown and charged in US dollars. Itinerary budgets may be shown in other currencies using the exchange rates of the day.',
    ],
  },
  {
    title: '3. Payments and refunds',
    body: [
      'Payments are processed by Stripe. We never see or store your full card number.',
      'If you cancel, the refund follows the cancellation policy of the airline or hotel shown before you pay. Refunds go back to the card that paid.',
      'If an airline cancels a flight or a hotel cancels a stay, you get a full refund.',
    ],
  },
  {
    title: '4. Content you publish',
    body: [
      'Blog posts, comments, reviews and public itineraries must be your own, true and respectful. No spam, hate, personal data of others or illegal content.',
      'Anyone can report content. Administrators may hide content that breaks these rules.',
      'You keep the rights to what you write, and allow us to show it on the platform while it is published.',
    ],
  },
  {
    title: '5. Airlines and hotels',
    body: [
      'Flights and hotels are managed by their moderators, who are responsible for the accuracy of schedules, rooms, prices and policies.',
    ],
  },
  {
    title: '6. Changes',
    body: ['We may update these terms. The date at the top of this page shows the latest version.'],
  },
];

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold text-slate-900">Terms of use</h1>
      <p className="mt-2 text-sm text-slate-500">Last updated 1 December 2026 · GIU Software Project I (a student project, not a real travel agency)</p>
      {SECTIONS.map((s) => (
        <section key={s.title} className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p} className="mt-2 leading-relaxed text-slate-700">{p}</p>
          ))}
        </section>
      ))}
    </article>
  );
}
