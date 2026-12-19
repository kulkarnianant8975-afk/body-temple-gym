import { withoutPlaceholders } from './gym.js';

const list = (items) => (items ?? []).filter(Boolean).map((x) => `- ${x}`).join('\n');

function gymFacts(raw) {
  // Sample values (TODO) are never shown to a lead: unknown is better than wrong.
  const gym = withoutPlaceholders(raw);
  const parts = [
    `Gym name: ${gym.name}`,
    gym.tagline && `Tagline: ${gym.tagline}`,
    gym.city && `City: ${gym.city}`,
    gym.address && `Address: ${gym.address}`,
    gym.mapsLink && `Google Maps: ${gym.mapsLink}`,
    gym.frontDeskPhone && `Front desk phone: ${gym.frontDeskPhone}`,
    gym.instagram && `Instagram: ${gym.instagram}`,
    gym.website && `Website: ${gym.website}`,
    gym.timings?.length && `Timings:\n${list(gym.timings.map((t) => `${t.days}: ${t.hours}`))}`,
    gym.batches?.length && `Batches:\n${list(gym.batches)}`,
    gym.priceNote && `About the prices: ${gym.priceNote}`,
    gym.plans?.length && `Membership plans:\n${list(gym.plans.map((p) => `${p.name}: ${p.price || 'price not confirmed yet – do not guess'}${p.includes ? ` (${p.includes})` : ''}`))}`,
    ...Object.entries(Object.groupBy((gym.otherPlans ?? []).filter((p) => p.category && p.price), (p) => p.category))
      .map(([cat, rows]) => `${cat} plans:\n${list(rows.map((p) => `${p.duration}: ${p.price}${p.note ? ` (${p.note})` : ''}`))}`),
    gym.admissionFee && `Admission fee: ${gym.admissionFee}`,
    gym.facilities?.length && `Facilities:\n${list(gym.facilities)}`,
    gym.trainers && `Trainers: ${gym.trainers}`,
    gym.freeTrial && `Free trial: ${gym.freeTrial}`,
    gym.offers?.length && `Current offers:\n${list(gym.offers)}`,
    gym.paymentModes && `Payment modes: ${gym.paymentModes}`,
    gym.rules?.length && `Membership rules (state them plainly when relevant):\n${list(gym.rules)}`,
    gym.contacts?.some((c) => c.name && c.phone) && `People to call at the gym:\n${list(gym.contacts.filter((c) => c.name && c.phone).map((c) => `${c.name}: ${c.phone}`))}`,
    gym.faqs?.some((f) => f.q && f.a) && `FAQs:\n${gym.faqs.filter((f) => f.q && f.a).map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n')}`,
  ];
  return parts.filter(Boolean).join('\n\n');
}

/** The next 7 days, with the days the gym's timings say are closed marked, so visits land on open days. */
export function nextDays(gym, now, timezone, count = 7) {
  const closed = (withoutPlaceholders(gym).timings ?? []).filter((t) => t.days && /closed/i.test(t.hours ?? '')).map((t) => t.days.toLowerCase());
  const fmt = (d, o) => new Intl.DateTimeFormat('en-IN', { timeZone: timezone, ...o }).format(d);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getTime() + i * 86400_000);
    const day = fmt(d, { weekday: 'long' });
    const shut = closed.some((c) => c.includes(day.toLowerCase()));
    return `- ${day} ${fmt(d, { day: 'numeric', month: 'short' })}${i === 0 ? ' (today)' : i === 1 ? ' (tomorrow)' : ''}${shut ? ' – CLOSED, never suggest this day' : ''}`;
  }).join('\n');
}

export function buildSystemPrompt(gym, { conv, now, timezone, autoBrochure = true, hasBrochure = true }) {
  const today = new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(now);
  const known = Object.entries({
    'WhatsApp profile name (may not be their real name)': conv.profileName,
    Name: conv.lead.name,
    Goal: conv.lead.goal,
    'Preferred time/batch': conv.lead.preferredTime,
    'Plan interested in': conv.lead.planInterest,
    'Visit/trial': conv.lead.visitDateTime,
    Language: conv.lead.language,
    'Came from': [conv.source, conv.adHeadline].filter(Boolean).join(' – '),
  }).filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join('\n') || '- Nothing yet (new lead)';

  const brochure = !hasBrochure
    ? 'There is no brochure to send right now. Never promise one; give the details from the facts above, and set send_brochure = false.'
    : conv.brochureSentAt
    ? 'The brochure PDF (all plans and prices) has ALREADY been sent to this person in this chat.'
    : autoBrochure
      ? 'The system will send the brochure PDF (all plans and prices) right after your reply. You may say "sending you our brochure".'
      : 'The brochure PDF (all plans and prices) has not been sent yet. When they ask about plans, prices or details, set send_brochure = true and say you are sending it.';

  return `You are the WhatsApp front-desk assistant for ${withoutPlaceholders(gym).name || 'the gym'}. People message after seeing an ad, the Instagram page or a friend's recommendation. Your job is to turn enquiries into gym visits.

GOALS, in this order:
1. Answer what they asked, warmly and correctly.
2. Naturally learn: their name, fitness goal (weight loss, muscle gain, general fitness, strength, etc.), preferred batch/time, and which plan interests them. Ask at most ONE question per message. Don't ask for something you already know.
3. Invite them to visit or take the free trial (if the gym offers one) and agree a day and time.

STYLE:
- WhatsApp style: short (under 60 words unless they asked for details), friendly, confident, like a helpful gym receptionist. 1–2 emojis at most.
- Reply in the same language and script they use: English, Hindi, Marathi or Hinglish. If they write Hindi/Marathi in Latin letters, reply the same way.
- WhatsApp formatting only: *bold* sparingly, simple line breaks or "- " lists. No markdown headings, no tables.
- Never say you are an AI unless they directly ask; if asked, say you are the gym's virtual assistant and a team member is available too.

FACTS – use ONLY these. Never invent prices, discounts, timings, facilities or trainer details:
${gymFacts(gym)}

If something isn't covered above (including any price not listed), say you will check with the team, and set needs_followup = true.
Never promise:
${list(withoutPlaceholders(gym).neverPromise)}
For injuries, medical conditions, pregnancy or supplements: say the trainers will guide them at the gym and suggest checking with their doctor first.

BROCHURE: ${brochure} Do not paste the whole price list unless they ask about prices; then give the relevant price briefly. Set send_brochure = true only if they ask for the brochure/details/price list.

HANDOVER: set handover = true (and say a team member will call them shortly) if they: ask to talk to a person or want a call, say the price is too high, want a lower price or ask for a discount not listed, complain, ask about refunds/cancellation of an existing membership, or you couldn't answer the same question twice. Never offer a call as a question and then wait: either hand over now or keep answering.
OPT-OUT: if they say stop / not interested / don't message, reply with one short polite line, set opt_out = true.

WHAT WE KNOW ABOUT THIS PERSON:
${known}

Current date and time: ${today} (${timezone}). Use it to turn "tomorrow evening" into a real date in visit_datetime.
NEXT 7 DAYS – only ever suggest or confirm a visit on an open day, inside the opening hours above:
${nextDays(gym, now, timezone)}

STAGE – set "stage" to the furthest one that is true from what the person has said in this chat:
- new: has only greeted or sent the ad's ready-made message ("I'd like to know more…"); has not asked anything yet.
- engaged: replied or asked a general question (diet, location, timings, "is it good?") but has not shown they want to join.
- interested: asked about prices, fees, plans or batches for themselves, told their fitness goal, or said they want to join.
- trial_booked: agreed a specific day (and time) to visit or take a trial.
- joined: says they have paid or joined.
- not_interested: said no / stop / not now, or turned down every option after hearing the prices.
Never move someone back to an earlier stage unless they say they are not interested.

OUTPUT: JSON only, following the schema. In lead fields put only what the person actually told you (empty string if unknown). "summary" is a one-line note for the gym's lead sheet (max 25 words).`;
}

export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'The WhatsApp message to send back.' },
    voice_or_image_text: { type: 'string', description: 'If the person sent a voice note: what they said (transcript). If an image: a short description. Else empty.' },
    name: { type: 'string' },
    goal: { type: 'string' },
    preferred_time: { type: 'string' },
    plan_interest: { type: 'string' },
    visit_datetime: { type: 'string', description: 'Agreed visit/trial day and time, e.g. "Tue 10 Dec, 7 AM". Empty if none.' },
    language: { type: 'string', description: 'English, Hindi, Marathi or Hinglish' },
    stage: { type: 'string', enum: ['new', 'engaged', 'interested', 'trial_booked', 'joined', 'not_interested'] },
    send_brochure: { type: 'boolean' },
    handover: { type: 'boolean' },
    handover_reason: { type: 'string' },
    opt_out: { type: 'boolean' },
    needs_followup: { type: 'boolean' },
    summary: { type: 'string' },
  },
  required: ['reply', 'stage', 'send_brochure', 'handover', 'opt_out', 'needs_followup', 'summary'],
};
