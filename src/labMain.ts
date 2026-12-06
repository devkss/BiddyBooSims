import { APP_VERSION } from './config/version';
import { BioRegistry } from './dialogue/BioRegistry';
import { ConversationGenerator } from './dialogue/ConversationGen';
import type {
  DialogueActivity,
  DialogueContext,
  DialogueRoom,
  GeneratedConversation,
  TimeOfDay,
  WeatherKind,
} from './dialogue/types';

const versionEl = document.getElementById('app-version');
if (versionEl) versionEl.textContent = APP_VERSION;

const registry = new BioRegistry();
const generator = new ConversationGenerator(registry);

const speakerChipsHost = document.getElementById('speaker-chips') as HTMLDivElement;
const roomSelect = document.getElementById('ctx-room') as HTMLSelectElement;
const weatherSelect = document.getElementById('ctx-weather') as HTMLSelectElement;
const timeSelect = document.getElementById('ctx-time') as HTMLSelectElement;
const activitySelect = document.getElementById('ctx-activity') as HTMLSelectElement;
const petSelect = document.getElementById('ctx-pet') as HTMLSelectElement;

const genOneBtn = document.getElementById('btn-gen-one') as HTMLButtonElement;
const genBatchBtn = document.getElementById('btn-gen-batch') as HTMLButtonElement;
const resetBagBtn = document.getElementById('btn-reset-bag') as HTMLButtonElement;

const bioSelect = document.getElementById('bio-editor-select') as HTMLSelectElement;
const bioEditor = document.getElementById('bio-editor') as HTMLTextAreaElement;
const applyBioBtn = document.getElementById('btn-apply-bio') as HTMLButtonElement;
const editorStatus = document.getElementById('bio-editor-status') as HTMLSpanElement;

const feedHost = document.getElementById('conversation-feed') as HTMLDivElement;
const validatorBadge = document.getElementById('validator-badge') as HTMLDivElement;

let selectedSpeakers: string[] = ['kandy', 'rani'];

function getContext(): DialogueContext {
  return {
    room: roomSelect.value as DialogueRoom,
    weather: weatherSelect.value as WeatherKind,
    timeOfDay: timeSelect.value as TimeOfDay,
    activity: activitySelect.value as DialogueActivity,
    nearbyPetId: petSelect.value || undefined,
  };
}

function renderSpeakerChips(): void {
  speakerChipsHost.innerHTML = '';
  for (const bio of registry.getAll()) {
    const btn = document.createElement('button');
    btn.className = 'speaker-chip';
    if (selectedSpeakers.includes(bio.id)) btn.classList.add('selected');
    btn.textContent = `${bio.emoji} ${bio.displayName}`;
    btn.addEventListener('click', () => {
      if (selectedSpeakers.includes(bio.id)) {
        if (selectedSpeakers.length > 2) {
          selectedSpeakers = selectedSpeakers.filter((id) => id !== bio.id);
        }
      } else {
        if (selectedSpeakers.length >= 3) {
          selectedSpeakers.shift();
        }
        selectedSpeakers.push(bio.id);
      }
      renderSpeakerChips();
      runGeneration(1);
    });
    speakerChipsHost.appendChild(btn);
  }
}

function populateBioEditorSelect(): void {
  bioSelect.innerHTML = '';
  for (const bio of registry.getAll()) {
    const opt = document.createElement('option');
    opt.value = bio.id;
    opt.textContent = `${bio.emoji} ${bio.displayName} (${bio.species})`;
    bioSelect.appendChild(opt);
  }
  loadBioIntoEditor(bioSelect.value);
}

function loadBioIntoEditor(id: string): void {
  const bio = registry.get(id);
  if (!bio) return;
  bioEditor.value = JSON.stringify(bio, null, 2);
  editorStatus.textContent = '';
}

function renderConversationCard(conv: GeneratedConversation): HTMLElement {
  const card = document.createElement('article');
  card.className = 'conv-card';

  const meta = document.createElement('div');
  meta.className = 'conv-meta';
  const topicSpan = document.createElement('span');
  topicSpan.className = 'conv-topic';
  topicSpan.textContent = conv.topicTitle;
  const sourceSpan = document.createElement('span');
  sourceSpan.textContent = `Source: ${
    conv.source === 'topic_pack' ? 'Curated Topic Pack' : 'Dynamic Bio Synthesizer'
  } • ${conv.beats.length} beats`;
  meta.append(topicSpan, sourceSpan);
  card.appendChild(meta);

  const list = document.createElement('div');
  list.className = 'beat-list';
  for (const beat of conv.beats) {
    const row = document.createElement('div');
    row.className = 'beat-row';

    const badge = document.createElement('div');
    badge.className = 'beat-speaker';
    badge.style.border = `1.5px solid ${beat.accentColor}`;
    badge.style.color = '#fff';
    badge.textContent = `${beat.speakerEmoji} ${beat.speakerName}`;

    const textCol = document.createElement('div');
    textCol.className = 'beat-text';
    const wordLabel = beat.wordCount === 1 ? 'word' : 'words';
    const textLine = document.createElement('div');
    textLine.textContent = beat.text;
    const wordsLine = document.createElement('div');
    wordsLine.className = 'beat-words';
    wordsLine.textContent = `${beat.wordCount} ${wordLabel} • ${beat.durationSec.toFixed(1)}s`;
    textCol.append(textLine, wordsLine);

    row.append(badge, textCol);
    list.appendChild(row);
  }
  card.appendChild(list);

  if (conv.issues.length > 0) {
    for (const issue of conv.issues) {
      const note = document.createElement('div');
      note.style.marginTop = '8px';
      note.style.fontSize = '12px';
      note.style.color = issue.severity === 'error' ? '#fda4af' : '#fde68a';
      note.textContent = `${issue.severity === 'error' ? '❌' : '⚠️'} ${issue.message}`;
      card.appendChild(note);
    }
  }

  const traces = document.createElement('div');
  traces.className = 'trace-tags';
  for (const tag of conv.traceTags) {
    const span = document.createElement('span');
    span.className = 'trace-tag';
    span.textContent = tag;
    traces.appendChild(span);
  }
  card.appendChild(traces);

  return card;
}

function runGeneration(count: number): void {
  feedHost.innerHTML = '';
  const ctx = getContext();
  let totalErrors = 0;
  let totalWarnings = 0;

  for (let i = 0; i < count; i++) {
    const conv = generator.generate(selectedSpeakers, ctx);
    totalErrors += conv.issues.filter((x) => x.severity === 'error').length;
    totalWarnings += conv.issues.filter((x) => x.severity === 'warning').length;
    feedHost.appendChild(renderConversationCard(conv));
  }

  if (totalErrors > 0) {
    validatorBadge.className = 'validator-badge warn';
    validatorBadge.textContent = `❌ ${totalErrors} Canon Rule Violation(s)`;
  } else if (totalWarnings > 0) {
    validatorBadge.className = 'validator-badge warn';
    validatorBadge.textContent = `⚠️ Passed with ${totalWarnings} Canon Note(s)`;
  } else {
    validatorBadge.className = 'validator-badge';
    validatorBadge.textContent = '✅ All Beats Passed Canon Validator';
  }
}

genOneBtn.addEventListener('click', () => runGeneration(1));
genBatchBtn.addEventListener('click', () => runGeneration(5));
resetBagBtn.addEventListener('click', () => {
  generator.resetMemory();
  runGeneration(1);
});

[roomSelect, weatherSelect, timeSelect, activitySelect, petSelect].forEach((sel) => {
  sel.addEventListener('change', () => runGeneration(1));
});

bioSelect.addEventListener('change', () => loadBioIntoEditor(bioSelect.value));
applyBioBtn.addEventListener('click', () => {
  const res = registry.importBioJson(bioEditor.value);
  if (!res.ok) {
    editorStatus.style.color = '#fb7185';
    editorStatus.textContent = `Error: ${res.error}`;
    return;
  }
  editorStatus.style.color = '#34d399';
  editorStatus.textContent = `Updated ${res.bio!.displayName}!`;
  generator.resetMemory();
  renderSpeakerChips();
  runGeneration(1);
});

// Initial render
renderSpeakerChips();
populateBioEditorSelect();
runGeneration(3);
