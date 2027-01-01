// "Ask the coach" box for the drills. Needs Claude, so it only appears where the page can reach it.
import { h } from './ui.js';

const claude = window.claude?.use?.('sample') ?? Promise.resolve(null);

const RULES = `You are a friendly poker coach inside a Texas Hold'em training app.
The player is intermediate, is not good with poker terms, and learns best visually.
Answer in plain English in under 120 words. Explain any poker word you use.
Where it helps, draw a tiny picture with plain text and emoji (rows of 🟢⚪, simple bars, short step lists).
Do not use markdown: no asterisks, headings or tables.
The facts below were calculated by the app. Use those numbers and do not invent others.
If the player has not answered yet, give a hint that helps them work it out, and do not say which choice is right, even if asked; tell them to pick one first.`;

const STARTERS = [['Give me a hint', 'Explain it another way'], ['What should I look at first?', 'Why is that the answer?']];

// facts() is read at the time of each question, so the coach knows whether it has been answered.
export function coachBox(facts) {
  const box = h('div', { class: 'coach', hidden: true });
  const log = h('div', { class: 'chat', 'aria-live': 'polite' });
  const input = h('input', { type: 'text', 'aria-label': 'Your question', placeholder: 'Ask about this question…', maxlength: 300 });
  const send = h('button', { type: 'submit', class: 'primary' }, 'Ask');
  const stop = h('button', { type: 'button', hidden: true, onclick: () => ctl?.abort() }, 'Stop');
  const turns = [];
  let sample = null, ctl = null;

  async function ask(question) {
    if (!question || ctl || !sample) return;
    ctl = new AbortController();
    send.disabled = true; stop.hidden = false; input.value = '';
    const reply = h('div', { class: 'bubble' }, 'Thinking…');
    log.append(h('div', { class: 'bubble me' }, question), reply);
    try {
      const { text } = await sample(
        [{ role: 'user', content: `${RULES}\n\nFACTS\n${facts()}` }, ...turns.slice(-8), { role: 'user', content: question }],
        { cache: false, signal: ctl.signal, onText: u => { reply.textContent = u.text; } });
      reply.textContent = text;
      turns.push({ role: 'user', content: question }, { role: 'assistant', content: text });
    } catch (e) {
      if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled'].includes(e.code)) {
        reply.textContent = 'The coach isn’t allowed to use Claude here. Reload the page if you want to try again.';
        form.hidden = chips.hidden = true;
      } else {
        reply.textContent = e.text || (e.code === 'cancelled' ? 'Stopped.'
          : e.code === 'rate_limited' ? 'Too many questions for now, or you’ve reached your Claude limit. Try again later.'
          : 'The coach couldn’t answer. Try asking again.');
      }
    }
    ctl = null; send.disabled = false; stop.hidden = true;
  }

  const form = h('form', { class: 'row', onsubmit: e => { e.preventDefault(); ask(input.value.trim()); } }, input, send, stop);
  const chips = h('div', { class: 'row' });
  const setChips = answered => chips.replaceChildren(...STARTERS.map(s => s[answered ? 1 : 0]).map(q =>
    h('button', { type: 'button', class: 'small', onclick: () => ask(q) }, q)));
  setChips(false);
  box.append(h('h3', {}, '💬 Ask the coach'), log, chips, form,
    h('p', { class: 'muted' }, 'Answers come from Claude and use your Claude usage. It can make mistakes; the app’s own numbers are the ones to trust.'));
  claude.then(s => { sample = s; box.hidden = !s; });
  return { el: box, answered: () => setChips(true), close: () => ctl?.abort() };
}
