import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What personal data Travel Platform keeps, why, and how you can see or delete it.',
};

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What we keep',
    body: [
      'Account: name, email, a securely hashed password (never the password itself), your currency and email preferences.',
      'Bookings: passenger names and the details needed for the ticket or reservation, and the payment status. Card details stay with Stripe.',
      'Content: your posts, comments, reviews, itineraries and favourites.',
      'Security: sessions and an audit log of important actions (logins, bookings, admin actions).',
    ],
  },
  {
    title: 'Why',
    body: ['To run your account and bookings, send booking emails and notifications you asked for, and keep the platform safe.'],
  },
  {
    title: 'Cookies',
    body: [
      'We use two httpOnly login cookies (a 15-minute access cookie and a refresh cookie). They cannot be read by scripts and are not used for tracking. There are no advertising cookies.',
    ],
  },
  {
    title: 'Who can see it',
    body: [
      'Airlines and hotels see the bookings made with them. Administrators can see accounts and bookings to support users. Public content (published posts, public itineraries, reviews) is visible to everyone.',
    ],
  },
  {
    title: 'Your choices',
    body: [
      'You can edit your profile, switch email notifications off, make itineraries private, delete your content, or delete your account from your profile page.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold text-slate-900">Privacy policy</h1>
      <p className="mt-2 text-sm text-slate-500">Last updated 1 December 2026</p>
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
