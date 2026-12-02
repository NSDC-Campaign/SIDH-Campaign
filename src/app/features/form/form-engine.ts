// Generic engine that interprets data-* attributes on server-supplied form HTML.
// Pure DOM helpers — invoked only in the browser after the template is injected.

export interface ValidationError {
  field: string;
  message: string;
}

const FALSY_VALUES = ['', 'no', 'false', '0', 'none', 'na'];

// --- Localisation (data-i18n-<lang>) ------------------------------------------
// Authors add translations inline, e.g. <label data-i18n-hi="लिंग">Gender</label>
// and <option value="Male" data-i18n-hi="पुरुष">Male</option>. Only the visible
// text is swapped; `name` attributes and option `value`s stay stable so submitted
// data is identical across languages.
const I18N_PREFIX = 'data-i18n-';
const I18N_DEFAULT = 'data-i18n-default';

/** Distinct language codes that appear as data-i18n-<lang> attributes in the form. */
export function availableLanguages(host: HTMLElement): string[] {
  const langs = new Set<string>();
  host.querySelectorAll<HTMLElement>('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.startsWith(I18N_PREFIX)) {
        const lang = attr.name.slice(I18N_PREFIX.length);
        if (lang && lang !== 'default') langs.add(lang);
      }
    }
  });
  return [...langs];
}

/**
 * Switches every translatable element's visible text to `lang`, falling back to
 * the original (English) text captured on first run. Pass '' or 'en' for default.
 */
export function applyLanguage(host: HTMLElement, lang: string | null): void {
  const target = (lang ?? '').trim().toLowerCase();
  host.querySelectorAll<HTMLElement>('*').forEach((el) => {
    const hasTranslations = Array.from(el.attributes).some((a) => a.name.startsWith(I18N_PREFIX) && a.name !== I18N_DEFAULT);
    if (!hasTranslations) return;

    // Capture the authored default once so language switches are reversible.
    if (!el.hasAttribute(I18N_DEFAULT)) {
      el.setAttribute(I18N_DEFAULT, (el.textContent ?? '').trim());
    }
    const fallback = el.getAttribute(I18N_DEFAULT) ?? '';
    const translated = target ? el.getAttribute(I18N_PREFIX + target) : null;
    el.textContent = translated ?? fallback;
  });
}

// --- Text tokens ({{CandidateName}}) -----------------------------------------
// Some questions have to read the candidate's details back to them — "Am I
// speaking with Kapil Sharma?" — where the value belongs in the sentence rather
// than in a control. Authors write {{CandidateName}} in the text (and in each
// data-i18n-<lang> translation of it); the same prefill values that populate
// controls are substituted here.
const TOKEN_PATTERN = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/**
 * Replaces {{Token}} occurrences in visible text with prefill values. Unknown
 * tokens collapse to nothing rather than exposing braces to the candidate — a
 * missing name should read "Am I speaking with ?", not "{{CandidateName}}".
 *
 * Must run AFTER applyLanguage, which rewrites textContent from the authored
 * source and would otherwise restore the raw tokens.
 */
export function applyTextTokens(host: HTMLElement, values: Record<string, string> | null | undefined): void {
  host.querySelectorAll<HTMLElement>('[data-tokens]').forEach((el) => {
    // Read the live text rather than caching it: applyLanguage has just restored
    // this element to the authored (still tokenised) text for the chosen
    // language, and that — not a copy taken in whatever language happened to
    // load first — is what must be substituted. Re-running without a language
    // change is harmless: the tokens are already gone, so nothing matches.
    const source = el.textContent ?? '';
    el.textContent = source.replace(TOKEN_PATTERN, (_match, token: string) =>
      (values?.[token] ?? '').toString().trim(),
    );
  });
}

/**
 * Pre-fills form controls from known candidate values (keyed by the field `name`).
 * Only fills empty controls, matches select options / radios by value, and skips
 * checkboxes — so it never fabricates a consent or overrides a real answer.
 */
export function prefill(host: HTMLElement, values: Record<string, string> | null | undefined): void {
  if (!values) return;

  for (const [name, raw] of Object.entries(values)) {
    const value = (raw ?? '').toString().trim();
    if (!value) continue;

    const nodes = Array.from(host.querySelectorAll<HTMLElement>(`[name="${cssEscape(name)}"]`));
    if (nodes.length === 0) continue;

    // Radio group → check the option whose value matches.
    const radios = nodes.filter((n) => (n as HTMLInputElement).type === 'radio') as HTMLInputElement[];
    if (radios.length > 0) {
      if (radios.some((r) => r.value === value)) {
        radios.forEach((r) => (r.checked = r.value === value));
      }
      continue;
    }

    const el = nodes[0];
    const tag = el.tagName.toLowerCase();
    if (tag === 'select') {
      const select = el as HTMLSelectElement;
      if (!select.value && Array.from(select.options).some((o) => o.value === value)) {
        select.value = value;
      }
    } else if (tag === 'textarea') {
      const area = el as HTMLTextAreaElement;
      if (!area.value) area.value = value;
    } else if (tag === 'input') {
      const input = el as HTMLInputElement;
      if (input.type !== 'checkbox' && input.type !== 'radio' && !input.value) {
        input.value = value;
      }
    }
  }
}

/** Applies data-readonly and data-maxlength as real attributes. */
export function applyStaticAttributes(host: HTMLElement): void {
  host.querySelectorAll<HTMLElement>('[data-readonly="true"]').forEach((el) => {
    (el as HTMLInputElement).readOnly = true;
    el.setAttribute('readonly', 'readonly');
  });
  host.querySelectorAll<HTMLElement>('[data-maxlength]').forEach((el) => {
    const max = el.getAttribute('data-maxlength');
    if (max) el.setAttribute('maxlength', max);
  });
}

/** Wires data-show / data-hide conditional visibility and evaluates the initial state. */
export function wireVisibility(host: HTMLElement): void {
  host.querySelectorAll<HTMLElement>('[data-show],[data-hide]').forEach((el) => {
    const evaluate = (): void => {
      const truthy = isControlTruthy(el, host);
      toggleTargets(host, el.getAttribute('data-show'), truthy);
      const hideSel = el.getAttribute('data-hide');
      if (hideSel) toggleTargets(host, hideSel, !truthy);
    };

    el.addEventListener('change', evaluate);
    el.addEventListener('input', evaluate);

    const input = el as HTMLInputElement;
    if ((input.type || '').toLowerCase() === 'radio' && input.name) {
      host
        .querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${cssEscape(input.name)}"]`)
        .forEach((radio) => radio.addEventListener('change', evaluate));
    }

    evaluate();
  });
}

// --- Stepped disclosure (data-step / data-branch / data-end) ------------------
// An instrument that branches — like the clause 7 post-training survey — is
// authored as sections carrying data-step="N". Only step 1 shows at first;
// answering a step reveals the next. Answered sections STAY visible, so an agent
// on a call can look back and correct an earlier answer.
//
//   data-step="N"      section container; N is the reveal order
//   data-branch="#id"  on an option — reveals that target when the option is
//                      chosen and hides the targets its siblings name. Works
//                      both for a whole step (Q4 picks one of Modules 4A-4E)
//                      and for a block inside a step (Q3's job-role box).
//   data-end="Code"    on an option — ends the interaction: nothing further is
//                      revealed and Code is submitted as the disposition.
//
// Note this is deliberately NOT data-show: data-show reveals on a TRUTHY value,
// and FALSY_VALUES contains 'no', so it can never reveal something on an answer
// of "No". data-branch matches the specific option instead, which is what a
// branching instrument needs.

export interface StepsSnapshot {
  /** 1-based position of the furthest revealed step. */
  current: number;
  /** How many steps the form declares. */
  total: number;
  /** Disposition code from a chosen data-end option, else null. */
  disposition: string | null;
  /** True once the survey is finished, or has been ended by a data-end answer. */
  canSubmit: boolean;
}

/**
 * Wires stepped disclosure and reports the state after every answer. Forms with
 * no data-step sections are left exactly as they are and report a single
 * always-submittable step, so existing templates are unaffected.
 */
export function wireSteps(host: HTMLElement, onUpdate: (state: StepsSnapshot) => void): void {
  const sections = Array.from(host.querySelectorAll<HTMLElement>('[data-step]'));
  if (sections.length === 0) {
    onUpdate({ current: 1, total: 1, disposition: null, canSubmit: true });
    return;
  }

  const stepOf = (el: HTMLElement): number => Number(el.getAttribute('data-step')) || 0;
  const order = [...new Set(sections.map(stepOf))].sort((a, b) => a - b);

  // Every element any option can reveal. Hidden unless its option is chosen.
  const branchTargets = new Map<string, HTMLElement[]>();
  host.querySelectorAll<HTMLElement>('[data-branch]').forEach((option) => {
    const selector = option.getAttribute('data-branch');
    if (!selector || branchTargets.has(selector)) return;
    branchTargets.set(selector, Array.from(host.querySelectorAll<HTMLElement>(selector)));
  });

  const evaluate = (): void => {
    const chosen = chosenOptions(host);

    const chosenBranches = new Set(
      chosen.map((o) => o.getAttribute('data-branch')).filter((s): s is string => !!s),
    );

    // The step an end-answer was given in — everything after it stays hidden.
    let endedAt = Number.POSITIVE_INFINITY;
    let disposition: string | null = null;
    for (const option of chosen) {
      const code = option.getAttribute('data-end');
      if (!code) continue;
      disposition = code;
      endedAt = Math.min(endedAt, stepOf(option.closest<HTMLElement>('[data-step]') ?? host));
    }

    // A section is in play when it is not a branch target, or its option is chosen.
    const inPlay = (el: HTMLElement): boolean =>
      ![...branchTargets.keys()].some((sel) => el.matches(sel)) ||
      [...chosenBranches].some((sel) => el.matches(sel));

    let revealedThrough = order[0];
    for (const step of order) {
      if (step > endedAt) break;
      const live = sections.filter((s) => stepOf(s) === step && inPlay(s));
      revealedThrough = step;
      if (live.length === 0 || !isAnswered(live, host)) break;
    }

    sections.forEach((section) => {
      const step = stepOf(section);
      const visible = step <= revealedThrough && step <= endedAt && inPlay(section);
      section.classList.toggle('d-none', !visible);
    });

    // Branch targets that are not themselves steps (a reveal inside a step).
    branchTargets.forEach((targets, selector) => {
      targets
        .filter((t) => !t.hasAttribute('data-step'))
        .forEach((t) => t.classList.toggle('d-none', !chosenBranches.has(selector)));
    });

    const last = order[order.length - 1];
    const finished = revealedThrough === last &&
      isAnswered(sections.filter((s) => stepOf(s) === last && inPlay(s)), host);

    onUpdate({
      current: order.indexOf(revealedThrough) + 1,
      total: order.length,
      disposition,
      canSubmit: disposition !== null || finished,
    });
  };

  host.addEventListener('change', evaluate);
  host.addEventListener('input', evaluate);
  evaluate();
}

/** Every option the user has actually chosen: checked radios and picked select options. */
function chosenOptions(host: HTMLElement): HTMLElement[] {
  const chosen: HTMLElement[] = Array.from(
    host.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked, input[type="checkbox"]:checked'),
  );
  host.querySelectorAll<HTMLSelectElement>('select').forEach((select) => {
    const option = select.selectedOptions?.[0];
    if (option && option.value) chosen.push(option);
  });
  return chosen;
}

/** True when every required control inside these sections has a value. */
function isAnswered(sections: HTMLElement[], host: HTMLElement): boolean {
  if (sections.length === 0) return false;
  return sections.every((section) =>
    Array.from(section.querySelectorAll<HTMLElement>('[data-required="true"]'))
      // A control hidden by data-show inside the step was never asked, so it
      // cannot be what holds the step open. Tested by the class the engine
      // itself toggles rather than by layout, so this is correct before the
      // browser has laid anything out.
      .filter((el) => !isCollapsed(el, section))
      .every((el) => hasValue(el, host)),
  );
}

/** True when the element, or an ancestor up to `stopAt`, is hidden with d-none. */
function isCollapsed(el: HTMLElement, stopAt: HTMLElement): boolean {
  let node: HTMLElement | null = el;
  while (node && node !== stopAt) {
    if (node.classList.contains('d-none')) return true;
    node = node.parentElement;
  }
  return false;
}

/**
 * Serializes every named control into a flat name → value map.
 *
 * A control hidden by the engine (d-none on it or an ancestor, from data-show,
 * data-branch or a step that is no longer in play) is sent as an empty value.
 * Otherwise an answer given and then abandoned would still be submitted: pick
 * "Others", type a reason, switch to "Wage Employment", and the reason would be
 * stored against a candidate who never gave it. The key is kept, so every
 * response from a form has the same set of fields.
 */
export function serialize(host: HTMLElement): Record<string, string> {
  const values: Record<string, string> = {};
  const checkboxSeen = new Set<string>();

  host.querySelectorAll<HTMLElement>('input[name], select[name], textarea[name]').forEach((node) => {
    const name = node.getAttribute('name');
    if (!name) return;

    if (isCollapsed(node, host)) {
      if (!(name in values)) values[name] = '';
      if (node.tagName.toLowerCase() === 'input' && (node as HTMLInputElement).type.toLowerCase() === 'checkbox') {
        checkboxSeen.add(name);
      }
      return;
    }

    if (node.tagName.toLowerCase() === 'input') {
      const input = node as HTMLInputElement;
      const type = (input.type || 'text').toLowerCase();

      if (type === 'checkbox') {
        if (!checkboxSeen.has(name)) {
          values[name] = '';
          checkboxSeen.add(name);
        }
        if (input.checked) {
          const v = input.value && input.value !== 'on' ? input.value : 'true';
          values[name] = values[name] ? `${values[name]}, ${v}` : v;
        }
      } else if (type === 'radio') {
        if (input.checked) values[name] = input.value;
        else if (!(name in values)) values[name] = '';
      } else if (type === 'file') {
        values[name] = Array.from(input.files ?? []).map((f) => f.name).join(', ');
      } else {
        values[name] = input.value;
      }
    } else {
      values[name] = (node as HTMLInputElement | HTMLSelectElement).value;
    }
  });

  return values;
}

/** Validates data-required / data-pattern / data-maxlength on visible controls. */
export function validate(host: HTMLElement): ValidationError[] {
  const errors: ValidationError[] = [];
  host.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));

  host.querySelectorAll<HTMLElement>('[data-required="true"]').forEach((el) => {
    if (!isVisible(el)) return;
    if (!hasValue(el, host)) {
      errors.push(error(host, el, 'is required'));
      markInvalid(host, el);
    }
  });

  host.querySelectorAll<HTMLElement>('[data-pattern]').forEach((el) => {
    if (!isVisible(el)) return;
    const value = (el as HTMLInputElement).value ?? '';
    const pattern = el.getAttribute('data-pattern');
    if (!value || !pattern) return;

    let regex: RegExp | null = null;
    try {
      regex = new RegExp(pattern);
    } catch {
      regex = null;
    }
    if (regex && !regex.test(value)) {
      errors.push(error(host, el, 'is not in the expected format'));
      markInvalid(host, el);
    }
  });

  host.querySelectorAll<HTMLElement>('[data-maxlength]').forEach((el) => {
    if (!isVisible(el)) return;
    const value = (el as HTMLInputElement).value ?? '';
    const max = Number(el.getAttribute('data-maxlength'));
    if (max > 0 && value.length > max) {
      errors.push(error(host, el, `exceeds ${max} characters`));
      markInvalid(host, el);
    }
  });

  return errors;
}

// --------------------------------------------------------------- internals

function toggleTargets(host: HTMLElement, selector: string | null, visible: boolean): void {
  if (!selector) return;
  host.querySelectorAll<HTMLElement>(selector).forEach((target) => target.classList.toggle('d-none', !visible));
}

function isControlTruthy(el: HTMLElement, host: HTMLElement): boolean {
  const input = el as HTMLInputElement;
  const type = (input.type || '').toLowerCase();
  if (type === 'checkbox') return input.checked;
  if (type === 'radio') {
    const checked = host.querySelector<HTMLInputElement>(`input[name="${cssEscape(input.name)}"]:checked`);
    return !!checked && isValueTruthy(checked.value);
  }
  return isValueTruthy((el as HTMLInputElement | HTMLSelectElement).value);
}

function isValueTruthy(value: string): boolean {
  return !FALSY_VALUES.includes((value || '').trim().toLowerCase());
}

function hasValue(el: HTMLElement, host: HTMLElement): boolean {
  const input = el as HTMLInputElement;
  const type = (input.type || '').toLowerCase();
  if (type === 'checkbox') return input.checked;
  if (type === 'radio') return !!host.querySelector(`input[name="${cssEscape(input.name)}"]:checked`);
  return !!(el as HTMLInputElement | HTMLSelectElement).value?.trim();
}

function markInvalid(host: HTMLElement, el: HTMLElement): void {
  const input = el as HTMLInputElement;
  if ((input.type || '').toLowerCase() === 'radio' && input.name) {
    host
      .querySelectorAll<HTMLElement>(`input[name="${cssEscape(input.name)}"]`)
      .forEach((radio) => radio.classList.add('is-invalid'));
  } else {
    el.classList.add('is-invalid');
  }
}

function error(host: HTMLElement, el: HTMLElement, suffix: string): ValidationError {
  const label = labelFor(host, el);
  return { field: label, message: `${label} ${suffix}.` };
}

function labelFor(host: HTMLElement, el: HTMLElement): string {
  const id = el.getAttribute('id');
  if (id) {
    const label = host.querySelector(`label[for="${cssEscape(id)}"]`);
    if (label?.textContent) return label.textContent.trim();
  }
  return el.getAttribute('name') || 'This field';
}

function isVisible(el: HTMLElement): boolean {
  return el.offsetParent !== null;
}

function cssEscape(value: string): string {
  const cssApi = (globalThis as { CSS?: { escape?: (v: string) => string } }).CSS;
  return cssApi?.escape ? cssApi.escape(value) : value.replace(/["\\]/g, '\\$&');
}
