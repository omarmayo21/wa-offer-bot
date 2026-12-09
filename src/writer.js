// Writes the client-facing Arabic message. LLM when configured (natural, in the owner's voice),
// pinned phrasing per project if set, deterministic template as fallback. Output is validated.
import { fold } from './text.js';

const TITLE = /^(ا?ستاذ|استاذه|دكتور|دكتوره|د\.|م\.|مهندس|مهندسه|باشمهندس|حاج|الحاج|حاجه|مستر|mr|mrs|ms|dr|eng)\b/;
export const greetingName = (name) => (TITLE.test(fold(name.trim())) ? name.trim() : `أستاذ ${name.trim()}`);

export function fillPlaceholders(tpl, v) {
  return tpl
    .replace(/\{name\}/g, v.name || '')
    .replace(/\{project\}/g, v.project)
    .replace(/\{details\}/g, v.details || '')
    .replace(/\{price\}/g, v.price)
    .replace(/\{location\}/g, v.location)
    .replace(/\{deadline\}/g, v.deadline)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function templateDraft(v, customTemplate = null) {
  if (customTemplate) return fillPlaceholders(customTemplate, v);
  return [
    v.name ? `أهلاً ${greetingName(v.name)}،` : 'أهلاً بحضرتك،',
    `عندنا عرض ${v.project}.`,
    v.details || null,
    `السعر: ${v.price}`,
    `الموقع: ${v.location}`,
    `العرض ساري لحد ${v.deadline}.`,
    'لو حابب تفاصيل أكتر أو نحدد معاد، قولي وأنا تحت أمرك.',
  ].filter(Boolean).join('\n');
}

const digitsOf = (s) => (fold(s).match(/\d+/g) || []);

// The AI text must keep price/location/deadline exactly and must not invent numbers.
export function validateDraft(text, v) {
  if (!text || text.length < 20 || text.length > 1000) return false;
  const norm = (s) => fold(s).replace(/\s+/g, ' ');
  const t = norm(text);
  for (const k of ['price', 'location', 'deadline']) if (!t.includes(norm(v[k]))) return false;
  if (v.name && !t.includes(norm(v.name))) return false;
  const allowed = new Set(digitsOf([v.price, v.location, v.deadline, v.details, v.project, v.name, v.instruction || ''].join(' ')));
  for (const d of digitsOf(text)) if (!allowed.has(d)) return false;
  if (/https?:\/\//.test(text)) return false;
  return true;
}

const WRITER_SYSTEM = `You write a WhatsApp message that the owner (an Egyptian salesman/broker) sends to one of his clients about an offer. Write it exactly as the owner would: natural, warm, polite Egyptian Arabic (عامية مصرية مهذبة), 3 to 6 short lines, no marketing hype, at most one emoji, no hashtags, no links.
Hard rules: start with a greeting that uses the client's name as given ("أهلاً أستاذ <name>" style unless the name already has a title). Include the price, the location and the deadline EXACTLY as given (copy the text character for character). Use only facts provided. Never add numbers, discounts, promises or details that are not given. End with a short, low-pressure invitation to reply. Output only the message text.`;

export function createWriter({ llm, store, onError = () => {} }) {
  return {
    // v: {name, project, details, price, location, deadline, phrasing?, instruction?, previous?}
    async write(v) {
      if (v.phrasing) return { text: fillPlaceholders(v.phrasing, v), how: 'pinned' };
      if (llm) {
        const voice = store.voice();
        const samples = store.samples();
        const user = JSON.stringify({
          client_name: v.name || undefined, no_client_name_use_a_generic_greeting: v.name ? undefined : true, project: v.project, details: v.details || '', price: v.price, location: v.location, deadline: v.deadline,
          owner_style_notes: voice || undefined,
          owner_recent_approved_messages: samples.length ? samples : undefined,
          previous_draft: v.previous || undefined,
          change_requested_by_owner: v.instruction || undefined,
        });
        for (let i = 0; i < 2; i++) {
          try {
            const text = await llm.text(WRITER_SYSTEM, user, 0.7);
            if (validateDraft(text, v)) return { text, how: 'ai' };
          } catch (e) { onError(e); break; }
        }
      }
      return { text: templateDraft(v, store.template()), how: 'template' };
    },
  };
}
