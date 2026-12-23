import { Component, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CampaignService } from '../../core/services/campaign.service';
import { AccessService } from '../../core/services/access.service';
import { FormsAdminService } from '../../core/services/forms-admin.service';
import { StatesService } from '../../core/services/states.service';
import { SmsTemplateService } from '../../core/services/sms-template.service';
import { FormMetadata } from '../../core/models/admin-form.models';
import { LanguageOption, StateOption, TataSmsTemplate, TataSmsTemplateList } from '../../core/models/sms-template.models';
import { PagedResult } from '../../core/models/paged-result';
import {
  CAMPAIGN_CHANNELS,
  CAMPAIGN_STATUSES,
  CampaignQuery,
  CampaignSummary,
  DialerCampaignList,
  DialerCampaignOption,
  LAWFUL_BASES,
  MESSAGE_CLASSES,
} from '../../core/models/campaign.models';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';

/** One language of an SMS campaign in the form, with Tata Tele's templates in it. */
interface SmsTab {
  code: string;
  name: string;
  usable: TataSmsTemplate[];
  /** Approved, but cannot be filled in here (see their problem). */
  unusable: TataSmsTemplate[];
  picked: TataSmsTemplate | null;
}

@Component({
  selector: 'app-campaign-list',
  imports: [ReactiveFormsModule, FormsModule, DatePipe, DecimalPipe, RouterLink, PortalNav],
  templateUrl: './campaign-list.html',
  styleUrl: './campaign-list.scss',
})
export class CampaignList {
  private readonly fb = inject(FormBuilder);
  protected readonly access = inject(AccessService);
  private readonly api = inject(CampaignService);
  private readonly formsApi = inject(FormsAdminService);
  private readonly statesApi = inject(StatesService);
  private readonly templatesApi = inject(SmsTemplateService);

  /**
   * A new campaign is created on the channel its form link is delivered
   * over — SMS, WhatsApp, or AgentAssisted. IVRS and the older link-only Form campaigns
   * can no longer be chosen, but stay filterable so existing ones remain reachable.
   */
  protected readonly channels = CAMPAIGN_CHANNELS.filter((c) => c === 'SMS' || c === 'WhatsApp' || c === 'AgentAssisted');

  /**
   * Channels offered in the list filter: the same three a campaign can be created
   * on. Legacy IVRS / Form campaigns still appear under "All" — they just aren't
   * a filter choice any more.
   */
  protected readonly filterChannels = this.channels;

  /** Channel of the campaign being edited, when it is one no longer selectable. */
  private readonly legacyChannel = signal<string | null>(null);

  /**
   * Channels offered in the create/edit panel: SMS and WhatsApp, plus the edited
   * campaign's own channel when it predates the narrowing — so opening an older
   * campaign shows its real channel instead of an empty select, and saving it
   * unchanged is accepted by the API.
   */
  protected readonly channelOptions = computed<string[]>(() => {
    const legacy = this.legacyChannel();
    const selectable = [...this.channels] as string[];
    return legacy && !selectable.includes(legacy) ? [...selectable, legacy] : selectable;
  });
  protected readonly statuses = CAMPAIGN_STATUSES;
  protected readonly forms = signal<FormMetadata[]>([]);
  protected readonly states = signal<StateOption[]>([]);
  protected readonly languages = signal<LanguageOption[]>([]);

  protected readonly query: CampaignQuery = {
    page: 1,
    pageSize: 10,
    search: '',
    status: '',
    channel: '',
    sortBy: 'createdDate',
    sortDescending: true,
  };
  protected readonly result = signal<PagedResult<CampaignSummary> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly rowBusy = signal<number | null>(null);

  // Create / edit panel
  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly form = this.fb.nonNullable.group({
    campaignName: ['', [Validators.required, Validators.maxLength(200)]],
    channel: ['SMS', [Validators.required]],
    // Every campaign delivers a form link, so the form is mandatory on both channels.
    formId: [null as number | null, [Validators.required]],
    smsTemplateId: [null as number | null],
    stateIds: [[] as number[]],
    languageCodes: [[] as string[]],
    dialerCampaignName: ['', [Validators.maxLength(200)]],
    // Follow-up: blank source = a standalone campaign, and the audience controls
    // below are meaningless without one.
    sourceCampaignId: [null as number | null],
    audienceMode: ['NonResponders'],
    includeNewCandidates: [true],
    // Why this campaign may contact people, and what kind of message it is (INV-04, PUR-06).
    lawfulBasis: ['NotStated'],
    messageClass: ['Service'],
    purpose: ['', [Validators.maxLength(300)]],
  });

  protected readonly lawfulBases = LAWFUL_BASES;
  protected readonly messageClasses = MESSAGE_CLASSES;

  /** The one rule: marketing needs consent. The API enforces it; this tells the person before they press Save. */
  protected readonly basisProblem = toSignal(
    this.form.valueChanges.pipe(map(() => this.basisProblemNow())),
    { initialValue: null as string | null },
  );

  private basisProblemNow(): string | null {
    const v = this.form.getRawValue();
    return v.channel !== 'AgentAssisted' && v.messageClass === 'Marketing' && v.lawfulBasis !== 'Consent'
      ? 'A marketing campaign needs consent as its lawful basis. Choose "Consent of the person", or set the message class to Service.'
      : null;
  }

  protected basisLabel(value: string | undefined): string {
    return LAWFUL_BASES.find((b) => b.value === (value ?? 'NotStated'))?.label ?? (value ?? '');
  }

  /** The chosen channel, tracked reactively so the form shows channel-specific fields. */
  protected readonly channel = toSignal(this.form.controls.channel.valueChanges, {
    initialValue: this.form.controls.channel.value,
  });

  /** Agent-assisted: called from the dialer, so the dialer campaign ID applies and the message class does not. */
  protected readonly isAgentCall = computed(() => this.channel() === 'AgentAssisted');

  // --- SMS: a template from Tata Tele for each language ------------------------------
  // The languages come from what is ticked under Target candidates: the languages themselves, or the languages of the
  // ticked states. Each gets a preview tab with its approved template, and each person one SMS, in their language.

  protected readonly isSms = computed(() => this.channel() === 'SMS');

  /** Tata Tele's list; null until first asked for (only when an SMS form is open). */
  protected readonly smsList = signal<TataSmsTemplateList | null>(null);
  protected readonly smsListLoading = signal(false);

  /** The template picked for a language: needed only where Tata Tele has several. */
  private readonly smsPicks = signal<Record<string, number>>({});
  private readonly smsTabCode = signal<string | null>(null);
  /** An SMS campaign from before templates were kept per language: it can be saved without them, but not sent. */
  private readonly olderSms = signal(false);

  protected readonly smsTabs = computed<SmsTab[]>(() => {
    const codes = this.targetBy() === 'language'
      ? this.selectedLanguageCodes().map((c) => c.toLowerCase())
      : this.states().filter((s) => this.isStateSelected(s.stateId)).map((s) => (s.languageCode || 'en').trim().toLowerCase());
    const all = this.smsList()?.templates ?? [];
    return [...new Set(codes)]
      .map((code) => {
        const own = all.filter((t) => t.language.toLowerCase() === code);
        const usable = own.filter((t) => !t.problem);
        const picked = usable.find((t) => t.templateId === this.smsPicks()[code]) ?? (usable.length === 1 ? usable[0] : null);
        return { code, name: this.languageName(code), usable, unusable: own.filter((t) => t.problem), picked };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  /** Tata Tele's templates whose name does not end in a language; they belong to no tab. */
  protected readonly smsWithoutLanguage = computed(() => (this.smsList()?.templates ?? []).filter((t) => !t.language));

  /** The tab on screen: the one chosen, else the first. */
  protected readonly smsTab = computed<SmsTab | null>(() => this.smsTabs().find((t) => t.code === this.smsTabCode()) ?? this.smsTabs()[0] ?? null);

  private readonly loadSmsWhenNeeded = effect(() => {
    if (this.formOpen() && this.isSms() && this.smsList() === null) {
      untracked(() => this.loadSmsTemplates(false));
    }
  });

  protected loadSmsTemplates(refresh: boolean): void {
    if (this.smsListLoading()) return;
    this.smsListLoading.set(true);
    const done = (list: TataSmsTemplateList) => {
      this.smsList.set(list);
      this.smsListLoading.set(false);
    };
    this.templatesApi.getTataTemplates(refresh).subscribe({
      next: (res) => done(res.data ?? { available: false, reason: res.message || null, templates: [] }),
      error: () => done({ available: false, reason: 'The SMS templates could not be loaded.', templates: [] }),
    });
  }

  protected showSmsTab(code: string): void {
    this.smsTabCode.set(code);
  }

  protected pickSmsTemplate(code: string, templateId: number): void {
    this.smsPicks.update((picks) => ({ ...picks, [code]: templateId }));
  }

  /** The text as a person will get it, with the place of their own link marked. */
  protected smsText(t: TataSmsTemplate): string {
    return t.text.replace('{{FormLink}}', '[form link]');
  }

  /** What an SMS campaign still needs before it can be saved. The API checks the same. */
  private smsProblemNow(): string | null {
    if (this.form.controls.channel.value !== 'SMS') return null;
    const tabs = this.smsTabs();
    if (tabs.length === 0) return this.targetBy() === 'state' ? 'Choose at least one state.' : 'Choose at least one language.';
    const open = tabs.find((t) => !t.picked);
    if (!open) return null;
    if (this.smsListLoading()) return 'The SMS templates are still loading. Please try again in a moment.';
    this.smsTabCode.set(open.code);
    return open.usable.length > 1
      ? `Choose the SMS template for ${open.name}.`
      : `There is no approved SMS template in ${open.name}. Remove ${this.targetBy() === 'state' ? `the ${open.name} states` : open.name} to save.`;
  }

  // --- Smartflo dialer campaign picker ---------------------------------------

  /** The list from Smartflo; null until first asked for (only when an agent-assisted form is open). */
  protected readonly dialerList = signal<DialerCampaignList | null>(null);
  protected readonly dialerLoading = signal(false);

  /** The chosen dialer campaign ID, tracked so a saved ID missing from the list can still be shown. */
  protected readonly dialerValue = toSignal(this.form.controls.dialerCampaignName.valueChanges, {
    initialValue: this.form.controls.dialerCampaignName.value,
  });

  /** The options for the dropdown, or null to fall back to typing the ID (Smartflo not set up, not answering, or no campaigns). */
  protected readonly dialerOptions = computed<DialerCampaignOption[] | null>(() => {
    const list = this.dialerList();
    return list?.available && list.campaigns.length > 0 ? list.campaigns : null;
  });

  /** A saved ID that Smartflo no longer lists (deleted in the portal): kept as an option so editing does not silently clear it. */
  protected readonly dialerMissing = computed(() => {
    const value = (this.dialerValue() ?? '').trim();
    const options = this.dialerOptions();
    return !!value && !!options && !options.some((o) => o.id === value);
  });

  private readonly loadDialerWhenNeeded = effect(() => {
    if (this.formOpen() && this.isAgentCall() && this.dialerList() === null) {
      untracked(() => this.loadDialerCampaigns(false));
    }
  });

  protected loadDialerCampaigns(refresh: boolean): void {
    if (this.dialerLoading()) return;
    this.dialerLoading.set(true);
    this.api.getDialerCampaigns(refresh).subscribe({
      next: (res) => {
        this.dialerList.set(res.data ?? { available: false, reason: res.message || null, campaigns: [] });
        this.dialerLoading.set(false);
      },
      error: () => {
        this.dialerList.set({ available: false, reason: 'The list could not be loaded.', campaigns: [] });
        this.dialerLoading.set(false);
      },
    });
  }

  // --- Follow-up ----------------------------------------------------------

  /** Campaigns that can be followed up — anything already created. */
  protected readonly sourceCampaigns = signal<CampaignSummary[]>([]);

  /** The picked source campaign; null means this is a standalone campaign. */
  protected readonly sourceCampaignId = toSignal(this.form.controls.sourceCampaignId.valueChanges, {
    initialValue: this.form.controls.sourceCampaignId.value,
  });

  /** True once a campaign is being followed up — the audience controls only apply then. */
  protected readonly isFollowUp = computed(() => this.sourceCampaignId() != null);

  /** Whether the audience rule can still be changed (frozen after the first push). */
  protected readonly audienceLocked = signal(false);

  /** The campaign picked last (from a search, or the one being edited follows), when it is not in the loaded list. */
  private readonly pickedSource = signal<CampaignSummary | null>(null);

  /** The source campaign's own row, for the picker and the "follows up X (SMS)" hint. */
  protected readonly selectedSource = computed(() => {
    const id = this.sourceCampaignId();
    if (id == null) return null;
    const picked = this.pickedSource();
    return this.sourceCampaigns().find((c) => c.campaignId === id) ?? (picked?.campaignId === id ? picked : null);
  });

  // --- Searchable follow-up picker -----------------------------------------
  protected readonly sourceOpen = signal(false);
  protected readonly sourceSearch = signal('');
  protected readonly sourceSearching = signal(false);
  /** Server matches for the search term; null = no search, show the newest campaigns. */
  private readonly sourceMatches = signal<CampaignSummary[] | null>(null);
  private sourceSearchTimer: ReturnType<typeof setTimeout> | null = null;

  /** What the picker lists: the search's matches (the loaded ones at once, then every match from the server). */
  protected readonly sourceOptions = computed(() => {
    const editing = this.editingId();
    const term = this.sourceSearch().trim().toLowerCase();
    const list = !term
      ? this.sourceCampaigns()
      : (this.sourceMatches() ?? this.sourceCampaigns().filter((c) => c.campaignName.toLowerCase().includes(term)));
    return list.filter((c) => c.campaignId !== editing);
  });

  protected openSourcePicker(): void {
    if (this.audienceLocked()) return;
    this.sourceSearch.set('');
    this.sourceMatches.set(null);
    this.sourceOpen.set(true);
    setTimeout(() => document.getElementById('csource-search')?.focus());
  }

  protected onSourceSearch(term: string): void {
    this.sourceSearch.set(term);
    this.sourceMatches.set(null);
    if (this.sourceSearchTimer) clearTimeout(this.sourceSearchTimer);
    const wanted = term.trim();
    if (!wanted) {
      this.sourceSearching.set(false);
      return;
    }
    this.sourceSearching.set(true);
    this.sourceSearchTimer = setTimeout(() => {
      this.api
        .getCampaigns({ page: 1, pageSize: 50, search: wanted, sortBy: 'createdDate', sortDescending: true })
        .subscribe({
          next: (res) => {
            if (this.sourceSearch().trim() !== wanted) return;
            this.sourceMatches.set(res.data?.items ?? []);
            this.sourceSearching.set(false);
          },
          error: () => this.sourceSearching.set(false),
        });
    }, 300);
  }

  protected pickSource(c: CampaignSummary | null): void {
    this.pickedSource.set(c);
    this.form.controls.sourceCampaignId.setValue(c?.campaignId ?? null);
    this.form.controls.sourceCampaignId.markAsDirty();
    this.sourceOpen.set(false);
  }

  // --- Target-states searchable multi-select ------------------------------
  protected readonly stateSearch = signal('');

  /** Selected state ids, mirrored from the form control so the UI reacts to changes. */
  protected readonly selectedStateIds = toSignal(this.form.controls.stateIds.valueChanges, {
    initialValue: this.form.controls.stateIds.value,
  });

  /** States matching the current search term. */
  protected readonly filteredStates = computed(() => {
    const term = this.stateSearch().trim().toLowerCase();
    const all = this.states();
    if (!term) return all;
    return all.filter(
      (s) =>
        s.stateName.toLowerCase().includes(term)
        || (s.languageCode ?? '').toLowerCase().includes(term)
        || this.languageName(s.languageCode).toLowerCase().includes(term),
    );
  });

  protected isStateSelected(id: number): boolean {
    return (this.selectedStateIds() ?? []).includes(id);
  }

  protected toggleState(id: number): void {
    const current = this.form.controls.stateIds.value ?? [];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    if (!current.includes(id)) this.smsTabCode.set((this.states().find((s) => s.stateId === id)?.languageCode || 'en').trim().toLowerCase());
    this.form.controls.stateIds.setValue(next);
  }

  protected clearStates(): void {
    this.form.controls.stateIds.setValue([]);
  }

  protected stateName(id: number): string {
    return this.states().find((s) => s.stateId === id)?.stateName ?? String(id);
  }

  // --- Target languages ---------------------------------------------------
  /** Selected language codes, mirrored from the form control so the UI reacts to changes. */
  /** Candidates are chosen by state or by language; only the chosen list is saved. */
  protected readonly targetBy = signal<'state' | 'language'>('state');

  protected readonly selectedLanguageCodes = toSignal(this.form.controls.languageCodes.valueChanges, {
    initialValue: this.form.controls.languageCodes.value,
  });

  protected isLanguageSelected(code: string): boolean {
    return (this.selectedLanguageCodes() ?? []).includes(code);
  }

  protected toggleLanguage(code: string): void {
    const current = this.form.controls.languageCodes.value ?? [];
    const next = current.includes(code) ? current.filter((c) => c !== code) : [...current, code];
    if (!current.includes(code)) this.smsTabCode.set(code.toLowerCase());
    this.form.controls.languageCodes.setValue(next);
  }

  protected clearLanguages(): void {
    this.form.controls.languageCodes.setValue([]);
  }

  /** "Hindi" for "hi"; the code itself when the list has no name for it. */
  protected languageName(code: string | null | undefined): string {
    if (!code) return '';
    return this.languages().find((l) => l.code === code.toLowerCase())?.name ?? code;
  }

  constructor() {
    afterNextRender(() => {
      this.load();
      this.formsApi.getForms().subscribe({
        next: (res) => this.forms.set((res.data ?? []).filter((f) => f.isActive)),
        error: () => this.forms.set([]),
      });
      this.statesApi.getStates().subscribe({
        next: (res) => this.states.set(res.data ?? []),
        error: () => this.states.set([]),
      });
      this.statesApi.getLanguages().subscribe({
        next: (res) => this.languages.set(res.data ?? []),
        error: () => this.languages.set([]),
      });
      this.loadSourceCampaigns();
    });
  }

  /** Campaigns available to follow up, newest first. */
  private loadSourceCampaigns(): void {
    this.api
      .getCampaigns({ page: 1, pageSize: 100, sortBy: 'createdDate', sortDescending: true })
      .subscribe({
        next: (res) => this.sourceCampaigns.set(res.data?.items ?? []),
        error: () => this.sourceCampaigns.set([]),
      });
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getCampaigns(this.query).subscribe({
      next: (res) => {
        this.result.set(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load campaigns.');
        this.loading.set(false);
      },
    });
  }

  protected applyFilters(): void {
    this.query.page = 1;
    this.load();
  }

  protected sortBy(column: string): void {
    if (this.query.sortBy === column) {
      this.query.sortDescending = !this.query.sortDescending;
    } else {
      this.query.sortBy = column;
      this.query.sortDescending = true;
    }
    this.load();
  }

  protected goToPage(page: number): void {
    const total = this.result()?.totalPages ?? 1;
    if (page < 1 || page > total) return;
    this.query.page = page;
    this.load();
  }

  // --- Create / edit ------------------------------------------------------
  protected openCreate(): void {
    this.sourceOpen.set(false);
    this.pickedSource.set(null);
    this.targetBy.set('state');
    this.editingId.set(null);
    this.legacyChannel.set(null);
    this.audienceLocked.set(false);
    this.stateSearch.set('');
    this.smsPicks.set({});
    this.smsTabCode.set(null);
    this.olderSms.set(false);
    this.form.reset({
      campaignName: '',
      channel: 'SMS',
      formId: null,
      smsTemplateId: null,
      stateIds: [],
      languageCodes: [],
      dialerCampaignName: '',
      sourceCampaignId: null,
      audienceMode: 'NonResponders',
      includeNewCandidates: true,
      lawfulBasis: 'NotStated',
      messageClass: 'Service',
      purpose: '',
    });
    this.form.controls.sourceCampaignId.enable();
    this.form.controls.audienceMode.enable();
    this.form.controls.includeNewCandidates.enable();
    this.formOpen.set(true);
  }

  protected openEdit(c: CampaignSummary): void {
    this.sourceOpen.set(false);
    // The campaign it follows may be older than the newest 100 loaded: keep its name for the picker.
    this.pickedSource.set(
      c.sourceCampaignId != null
        ? ({ campaignId: c.sourceCampaignId, campaignName: c.sourceCampaignName ?? `Campaign #${c.sourceCampaignId}`, channel: '' } as CampaignSummary)
        : null,
    );
    this.targetBy.set('state');
    this.editingId.set(c.campaignId);
    this.legacyChannel.set(c.channel);
    this.stateSearch.set('');
    this.smsPicks.set({});
    this.smsTabCode.set(null);
    this.olderSms.set(false);
    this.audienceLocked.set(false);
    this.form.reset({
      campaignName: c.campaignName,
      channel: c.channel,
      formId: c.formId,
      smsTemplateId: null,
      stateIds: [],
      languageCodes: [],
      dialerCampaignName: '',
      sourceCampaignId: c.sourceCampaignId ?? null,
      audienceMode: c.audienceMode ?? 'NonResponders',
      includeNewCandidates: true,
      lawfulBasis: c.lawfulBasis ?? 'NotStated',
      messageClass: c.messageClass ?? 'Service',
      purpose: c.purpose ?? '',
    });
    this.formOpen.set(true);
    // Load full detail for the template, targeted states, dialer campaign ID
    // and the follow-up rule.
    this.api.getCampaign(c.campaignId).subscribe({
      next: (res) => {
        if (!res.data) return;
        this.form.patchValue({
          smsTemplateId: res.data.smsTemplateId,
          stateIds: res.data.stateIds ?? [],
          languageCodes: res.data.languageCodes ?? [],
          dialerCampaignName: res.data.dialerCampaignName ?? '',
          sourceCampaignId: res.data.sourceCampaignId ?? null,
          audienceMode: res.data.audienceMode ?? 'NonResponders',
          includeNewCandidates: res.data.includeNewCandidates,
          lawfulBasis: res.data.lawfulBasis ?? 'NotStated',
          messageClass: res.data.messageClass ?? 'Service',
          purpose: res.data.purpose ?? '',
        });
        this.smsPicks.set(Object.fromEntries((res.data.smsTemplates ?? []).map((t) => [t.language.toLowerCase(), t.templateId])));
        this.olderSms.set(res.data.channel === 'SMS' && (res.data.smsTemplates ?? []).length === 0);
        // A campaign saved with languages (and no states) opens on its language list.
        if ((res.data.languageCodes ?? []).length > 0 && (res.data.stateIds ?? []).length === 0) {
          this.targetBy.set('language');
        }

        // Once the campaign has pushed, its recipient list was built from this
        // rule and the series funnel is read back through it — so it is frozen.
        const locked = res.data.canEditAudience === false;
        this.audienceLocked.set(locked);
        const controls = [
          this.form.controls.sourceCampaignId,
          this.form.controls.audienceMode,
          this.form.controls.includeNewCandidates,
        ];
        controls.forEach((ctrl) => (locked ? ctrl.disable() : ctrl.enable()));
      },
    });
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.basisProblemNow()) {
      this.flash(this.basisProblemNow()!, true);
      return;
    }
    const smsProblem = this.smsProblemNow();
    const keepOlder = this.olderSms() && !!smsProblem;
    if (smsProblem && !keepOlder) {
      this.flash(smsProblem, true);
      return;
    }
    this.saving.set(true);
    const value = {
      ...this.form.getRawValue(),
      smsTemplates: this.isSms() && !keepOlder ? this.smsTabs().map((t) => ({ language: t.code, templateId: t.picked!.templateId })) : null,
    };
    // An SMS template only applies to SMS campaigns; never send it for other channels.
    if (value.channel !== 'SMS') {
      value.smsTemplateId = null;
    }
    // An agent call sends no message, so it has no message class to choose; it is stored as Service.
    if (value.channel === 'AgentAssisted') {
      value.messageClass = 'Service';
    }
    // Without a campaign to follow up there is no series, so the audience rule
    // must not travel — the API rejects a filter with nothing to filter against.
    if (value.sourceCampaignId == null) {
      value.sourceCampaignId = null;
      value.audienceMode = 'All';
      value.includeNewCandidates = false;
    }
    // Only the list on screen applies; the other is saved empty (picks made there before switching are dropped).
    // An older SMS campaign saved without templates keeps the states and languages it was made with.
    if (!keepOlder) {
      if (this.targetBy() === 'state') value.languageCodes = [];
      else value.stateIds = [];
    }
    const id = this.editingId();
    const request$ = id == null ? this.api.create(value) : this.api.update(id, value);
    request$.subscribe({
      next: (res) => {
        this.saving.set(false);
        if (res.success) {
          this.formOpen.set(false);
          this.flash(id == null ? 'Campaign created.' : 'Campaign updated.');
          this.load();
          // A new campaign is itself followable from now on.
          this.loadSourceCampaigns();
        } else {
          this.flash(res.message || 'Save failed.', true);
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.flash(err?.error?.message || 'Save failed.', true);
      },
    });
  }

  protected remove(id: number): void {
    this.rowBusy.set(id);
    this.api.delete(id).subscribe({
      next: (res) => {
        this.rowBusy.set(null);
        if (res.success) {
          this.flash('Campaign deleted.');
          this.load();
        } else {
          this.flash(res.message || 'Delete failed.', true);
        }
      },
      error: (err) => {
        this.rowBusy.set(null);
        this.flash(err?.error?.message || 'Delete failed.', true);
      },
    });
  }

  // --- Status rules (mirror the backend state machine) --------------------
  protected canEdit = (s: string) => ['Draft', 'Scheduled', 'Stopped'].includes(s);
  protected canDelete = (s: string) => ['Draft', 'Cancelled', 'Failed'].includes(s);

  /**
   * Why a campaign can't be deleted, or null when it can. Mirrors the backend's two
   * delete guards: a deletable status (Draft/Cancelled/Failed) AND no recipients/
   * activity. Used to keep the Delete button always visible but disabled-with-reason.
   */
  protected deleteBlockedReason(c: CampaignSummary): string | null {
    if (!this.canDelete(c.status)) {
      return 'Only Draft, Cancelled or Failed campaigns can be deleted.';
    }
    if (c.recipientCount > 0) {
      return 'This campaign has recipients or activity and cannot be deleted.';
    }
    return null;
  }

  protected statusClass(status: string): string {
    const s = (status ?? '').toLowerCase();
    if (['running'].includes(s)) return 'text-bg-success';
    if (['completed'].includes(s)) return 'text-bg-primary';
    if (['failed', 'cancelled'].includes(s)) return 'text-bg-danger';
    if (['scheduled'].includes(s)) return 'text-bg-info';
    if (['stopped'].includes(s)) return 'text-bg-warning';
    return 'text-bg-secondary';
  }

  private flash(text: string, isError = false): void {
    this.notice.set((isError ? '⚠ ' : '✓ ') + text);
    setTimeout(() => this.notice.set(null), 4000);
  }
}
