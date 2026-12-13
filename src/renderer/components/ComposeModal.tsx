import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Send,
  Paperclip,
  AlertCircle,
  FileText,
  Download,
  AlertTriangle,
  Plus,
  Rocket,
  Zap,
  Clock,
  CheckCheck,
  Smile,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link2,
  Image as ImageIcon,
  Table as TableIcon,
  Quote,
  RemoveFormatting,
  Undo2,
  Redo2,
  Minus,
  Highlighter,
  Palette,
  Trash2,
  Sparkles,
  Lock,
  ShieldCheck,
  Award,
  UsersRound,
  ChevronDown,
  ChevronUp,
  MailOpen,
  ExternalLink,
  Cpu,
  Loader2,
  Languages,
} from 'lucide-react';
import { useHelp } from '../help/HelpContext';
import { SEND_ERROR_HELP } from '../help/helpTargets';
import { PriorityLevel } from '@/types/email';
import { adaptHtmlForLight, isSimpleEmailHtml } from '../utils/smartDarkEmail';
import {
  AccountSettings,
  EmailSignature,
  ConfirmationSettings,
  DEFAULT_CONFIRMATION_SETTINGS,
  LocalAiSettings,
} from '@/types/settings';
import { RecentFileItem } from '../../types/electron';
import { EmailSending } from './animated-icons';
import { NotifierMascot } from './NotifierMascot';
import { CorporateContact } from './ContactsView';
import { RecipientInput, type GroupInsertInfo } from './RecipientInput';
import { countRecipients, moveVisibleIntoBcc, type MassSendConfig } from '../utils/massSend';
import { limitWindows, planBatchTimes, type SendUsageInfo } from '../utils/sendLimits';
import {
  addAddressesToField,
  groupMemberEmails,
  resolveGroupRecipients,
  sortGroups,
  splitRecipientTokens,
  type ContactGroup,
} from '../utils/contactGroups';
import {
  OutgoingAnimationType,
  compileToInlineHtml,
} from '../services/stationeryCompiler';
import { QuickRepliesService, QuickSnippetItem } from '../services/quickRepliesService';
import {
  buildEmailSafeTableHtml,
  fileToOptimizedDataUrl,
  hasRichBodyContent,
  htmlToPlainText,
  plainTextToEditorHtml,
  sanitizePastedHtml,
  sanitizeRichEditorHtml,
} from '../utils/richTextUtils';
import {
  AiComposeAction,
  applyTemplateVariables,
  composeAssistLocal,
} from '../utils/triageAndTemplates';
import { findOwnKeyByEmail, findPublicKeysForRecipients } from '../utils/pgpKeyring';
import { findOwnSmimeCertByEmail, findSmimeCertsForRecipients } from '../utils/smimeStore';
import { FloatingWindowShell } from './FloatingWindowShell';
import { FilledForward, FilledReply, FilledReplyAll } from './ActionIcons';
import {
  ComposeReplyMode,
  ReplyQuoteContext,
  computeComposeFieldsForMode,
  sanitizeQuotedEmailHtml,
  buildQuotedHtmlForSend,
  buildQuotedPlainTextForSend,
} from '../utils/replyQuoteUtils';
import {
  generateDraftId,
  shouldPersistComposeDraft,
  type AutoFilledBaseline,
} from '../utils/composeDraftUtils';

const EMOJI_CATEGORIES: Array<{ id: string; label: string; icon: string; emojis: string[] }> = [
  {
    id: 'faces',
    label: 'Expressões',
    icon: '😀',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
      '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘',
      '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭',
      '🤔', '😐', '😑', '😶', '😏', '😒', '🙄', '😬',
      '😌', '😔', '😪', '😴', '😷', '🤒', '🤕', '🤢',
      '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '😎',
      '🤓', '🧐', '😕', '😟', '🙁', '😮', '😯', '😲',
      '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢',
      '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫',
      '😤', '😡', '😠', '🤬', '😈', '💀', '👻', '🤖',
    ],
  },
  {
    id: 'gestures',
    label: 'Gestos',
    icon: '👍',
    emojis: [
      '👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙',
      '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️',
      '🖖', '👋', '🤝', '🙏', '✍️', '💪', '👏', '🙌',
      '👐', '🤲', '🫶', '❤️‍🔥', '👀', '🧠', '🗣️', '👤',
    ],
  },
  {
    id: 'work',
    label: 'Trabalho',
    icon: '💼',
    emojis: [
      '💼', '📁', '📂', '📄', '📝', '📌', '📍', '📎',
      '📅', '📆', '⏰', '⏳', '📧', '📨', '📩', '📤',
      '📊', '📈', '📉', '💻', '🖥️', '📱', '☎️', '🔒',
      '🔑', '🛠️', '⚙️', '💡', '🔍', '🎯', '🏆', '🚀',
    ],
  },
  {
    id: 'symbols',
    label: 'Símbolos',
    icon: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
      '✅', '☑️', '✔️', '❌', '⚠️', '❗', '❓', '💯',
      '🔥', '⭐', '🌟', '✨', '🎉', '🎊', '👏', '🔔',
      '➡️', '⬅️', '⬆️', '⬇️', '🔄', '➕', '➖', '💬',
    ],
  },
];

interface ComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (email: {
    recipient: string;
    cc?: string;
    bcc?: string;
    subject: string;
    body: string;
    html?: string;
    editorHtml?: string;
    signature?: string;
    stationery?: string;
    priority: PriorityLevel;
    fromAccountId?: string;
    attachments?: Array<{ name: string; path: string; size: number }>;
    scheduledAt?: number;
    trackingEnabled?: boolean;
    requestReadReceipt?: boolean;
    inReplyTo?: string;
    references?: string[];
    /** Envio em massa: dividir os destinatários em lotes (escolhido no aviso antes de enviar). */
    massBatch?: { batchSize: number; intervalSeconds: number };
  }) => Promise<void>;
  defaultRecipient?: string;
  defaultCc?: string;
  defaultBcc?: string;
  defaultSubject?: string;
  defaultBody?: string;
  defaultBodyHtml?: string;
  defaultInReplyTo?: string;
  defaultReferences?: string[];
  accounts?: AccountSettings[];
  activeAccountId?: string;
  signatures?: EmailSignature[];
  contacts?: CorporateContact[];
  /** Grupos de Contatos: aparecem nas sugestões de Para/Cc/CCO e viram os endereços do grupo. */
  contactGroups?: ContactGroup[];
  /** Envio em massa: aviso a partir de N destinatários e tamanho/intervalo dos lotes. */
  massSend?: MassSendConfig;
  /** Uso e limite de envio da conta (últimas 24 h / última hora). */
  getSendUsage?: (accountId?: string) => SendUsageInfo | null;
  /** Salvamento automático do rascunho (local). */
  draftAutoSaveEnabled?: boolean;
  draftAutoSaveMinutes?: number;
  spellCheckEnabled?: boolean;
  outgoingAnimation?: OutgoingAnimationType;
  /** Id do rascunho em edição (se foi aberto da pasta Rascunhos). */
  draftId?: string;
  draftAttachments?: Array<{ name: string; path: string; size: number }>;
  onSaveDraft?: (draft: {
    id: string;
    recipient: string;
    cc?: string;
    bcc?: string;
    subject: string;
    body: string;
    bodyHtml?: string;
    priority: PriorityLevel;
    fromAccountId?: string;
    attachments: Array<{ name: string; path: string; size: number }>;
  }) => void;
  onDiscardDraft?: (id: string) => void;
  confirmations?: ConfirmationSettings;
  isMinimized?: boolean;
  onMinimizedChange?: (minimized: boolean) => void;
  onFocus?: () => void;
  zIndex?: number;
  minimizedOffsetRight?: number;
  replyContext?: ReplyQuoteContext;
  defaultReplyMode?: ComposeReplyMode;
  localAiSettings?: LocalAiSettings;
}

const DRAFT_STORAGE_KEY = 'anectta-compose-draft-v1';

interface StoredDraft {
  recipient: string;
  cc?: string;
  bcc?: string;
  subject: string;
  body: string;
  bodyHtml?: string;
  priority: PriorityLevel;
  fromAccountId?: string;
  attachments: Array<{ name: string; path: string; size: number }>;
  savedAt: number;
}

const FONT_FAMILIES = [
  'Inter',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Courier New',
];

const FONT_SIZES: Array<{ label: string; cmdValue: string }> = [
  { label: '10', cmdValue: '1' },
  { label: '12', cmdValue: '2' },
  { label: '14', cmdValue: '3' },
  { label: '16', cmdValue: '4' },
  { label: '18', cmdValue: '5' },
  { label: '24', cmdValue: '6' },
];

const TEXT_COLOR_PALETTE = [
  '#e2e8f0',
  '#0f172a',
  '#475569',
  '#2563eb',
  '#0284c7',
  '#16a34a',
  '#ca8a04',
  '#ea580c',
  '#dc2626',
  '#9333ea',
  '#db2777',
  '#0d9488',
];

const HIGHLIGHT_COLOR_PALETTE = [
  '#fef08a',
  '#bbf7d0',
  '#bae6fd',
  '#fed7aa',
  '#fbcfe8',
  '#ddd6fe',
];

function appendRecipientToken(currentValue: string, addressToAdd: string): string {
  const cleanAdd = addressToAdd.trim();
  if (!cleanAdd) return currentValue;
  const tokens = currentValue
    .split(/[;,]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const exists = tokens.some((t) => {
    const match = t.match(/<([^>]+)>/);
    const addr = (match ? match[1] : t).trim().toLowerCase();
    return addr === cleanAdd.toLowerCase();
  });
  if (exists) return currentValue;
  return tokens.length > 0 ? `${tokens.join(', ')}, ${cleanAdd}` : cleanAdd;
}

const clearStoredDraft = () => {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch { }
};

const hasVisibleSignatureContent = (html?: string): boolean => {
  if (!html) return false;
  if (/<img\b/i.test(html)) return true;
  const plain = html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return plain.length > 0;
};

const resolveDefaultSignatureId = (
  accountId: string,
  accounts: AccountSettings[],
  signatures: EmailSignature[]
): string => {
  const byAccount = signatures.find(
    (s) => s.defaultAccountId === accountId && hasVisibleSignatureContent(s.html)
  );
  if (byAccount) return byAccount.id;

  const account = accounts.find((a) => a.id === accountId) || accounts[0];
  if (hasVisibleSignatureContent(account?.signature)) {
    return '__account__';
  }

  const nonEmptySignatures = signatures.filter((s) => hasVisibleSignatureContent(s.html));
  if (nonEmptySignatures.length === 1 && !nonEmptySignatures[0].defaultAccountId) {
    return nonEmptySignatures[0].id;
  }

  return 'none';
};

// Avisos de campo faltando ao enviar/agendar (somem quando a pessoa preenche).
const ERROR_NO_RECIPIENT = 'Por favor, preencha ao menos um destinatário antes de enviar.';
const ERROR_NO_CONTENT = 'Por favor, escreva o conteúdo da mensagem antes de enviar.';
const ERROR_SCHEDULE_FIELDS = 'Por favor, preencha destinatário, assunto e mensagem antes de agendar.';
const FILL_IN_ERRORS = new Set([ERROR_NO_RECIPIENT, ERROR_NO_CONTENT, ERROR_SCHEDULE_FIELDS]);

export const ComposeModal: React.FC<ComposeModalProps> = ({
  isOpen,
  onClose,
  onSend,
  defaultRecipient = '',
  defaultCc = '',
  defaultBcc = '',
  spellCheckEnabled = true,
  defaultSubject = '',
  defaultBody = '',
  defaultBodyHtml = '',
  defaultInReplyTo,
  defaultReferences,
  accounts = [],
  activeAccountId = '',
  signatures = [],
  contacts = [],
  contactGroups = [],
  massSend,
  getSendUsage,
  draftAutoSaveEnabled = true,
  draftAutoSaveMinutes = 3,
  outgoingAnimation = 'airplane',
  draftId,
  draftAttachments,
  onSaveDraft,
  onDiscardDraft,
  confirmations,
  isMinimized,
  onMinimizedChange,
  onFocus,
  zIndex = 52,
  minimizedOffsetRight = 16,
  replyContext,
  defaultReplyMode,
  localAiSettings,
}) => {
  const [internalMinimized, setInternalMinimized] = useState(false);
  const resolvedMinimized = isMinimized !== undefined ? isMinimized : internalMinimized;
  const handleMinimizedChange = (next: boolean) => {
    if (onMinimizedChange) onMinimizedChange(next);
    else setInternalMinimized(next);
  };
  const effectiveConfirmations: ConfirmationSettings = {
    ...DEFAULT_CONFIRMATION_SETTINGS,
    ...(confirmations || {}),
  };
  const [recipient, setRecipient] = useState(defaultRecipient);
  const [cc, setCc] = useState(defaultCc);
  const [bcc, setBcc] = useState(defaultBcc);
  const [showCc, setShowCc] = useState(Boolean(defaultCc?.trim()));
  const [showBcc, setShowBcc] = useState(Boolean(defaultBcc?.trim()));
  const [subject, setSubject] = useState(defaultSubject);
  const [replyMode, setReplyMode] = useState<ComposeReplyMode>(defaultReplyMode || 'reply');
  const [activeInReplyTo, setActiveInReplyTo] = useState<string | undefined>(defaultInReplyTo);
  const [activeReferences, setActiveReferences] = useState<string[] | undefined>(defaultReferences);
  const recipientWrapperRef = useRef<HTMLDivElement | null>(null);
  const [body, setBody] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [fromAccountId, setFromAccountId] = useState<string>(activeAccountId);
  const [selectedSignatureId, setSelectedSignatureId] = useState<string>('none');
  const [attachments, setAttachments] = useState<Array<{ name: string; path: string; size: number }>>([]);
  const [recentDownloads, setRecentDownloads] = useState<RecentFileItem[]>([]);
  const [showMissingAttachmentAlert, setShowMissingAttachmentAlert] = useState(false);

  // Emojis & Rich-Text Editor
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [activeEmojiCategory, setActiveEmojiCategory] = useState<string>('faces');
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const inlineImageInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const lastInitDraftIdRef = useRef<string | undefined>(undefined);
  const lastInitReplyKeyRef = useRef<string | undefined>(undefined);
  const signaturePreviewRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [isDispatching, setIsDispatching] = useState(false);
  const [isOriginalExpanded, setIsOriginalExpanded] = useState(true);
  const [includeOriginalInSend, setIncludeOriginalInSend] = useState(true);

  // Popovers e estados do Editor Rich-Text
  const [isLinkPopoverOpen, setIsLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [isTablePopoverOpen, setIsTablePopoverOpen] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [isTextColorOpen, setIsTextColorOpen] = useState(false);
  const [isHighlightColorOpen, setIsHighlightColorOpen] = useState(false);
  const [selectedFontFamily, setSelectedFontFamily] = useState('Inter');
  const [selectedFontSize, setSelectedFontSize] = useState('3');
  const [selectedInlineImg, setSelectedInlineImg] = useState<HTMLImageElement | null>(null);
  const [isDragOverEditor, setIsDragOverEditor] = useState(false);
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    insertUnorderedList: false,
    insertOrderedList: false,
    justifyLeft: false,
    justifyCenter: false,
    justifyRight: false,
  });

  // Movimento e alinhamento da logo / imagem inserida na assinatura dentro da composição
  // A assinatura flutua integrada à área de escrita e pode ser arrastada livremente
  const composeCanvasRef = useRef<HTMLDivElement | null>(null);
  const [signaturePos, setSignaturePos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingSignature, setIsDraggingSignature] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  /** Última falha de envio (SMTP): só ela ganha o link "Como resolver". */
  const [sendFailureMessage, setSendFailureMessage] = useState('');
  const { openHelp } = useHelp();

  // Snippets de Resposta Rápida (sincronizados com Personalização de Respostas Rápidas)
  const [snippets, setSnippets] = useState<QuickSnippetItem[]>(() =>
    QuickRepliesService.getSnippets()
  );
  const [isSnippetPickerOpen, setIsSnippetPickerOpen] = useState(false);

  // Agendamento de Envio (Send Later)
  const [isSchedulePickerOpen, setIsSchedulePickerOpen] = useState(false);
  const [templateCompanyVar, setTemplateCompanyVar] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [isAiAssistOpen, setIsAiAssistOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [localAiInstalled, setLocalAiInstalled] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiPreviewText, setAiPreviewText] = useState('');
  const [aiErrorText, setAiErrorText] = useState<string | null>(null);
  const [aiToneOverride, setAiToneOverride] = useState<NonNullable<LocalAiSettings['defaultTone']>>(
    localAiSettings?.defaultTone || 'corporate'
  );
  const [aiTranslateTarget, setAiTranslateTarget] = useState<'en' | 'es' | 'pt'>('en');
  const aiRequestIdRef = useRef<string | null>(null);
  const [pgpEncryptEnabled, setPgpEncryptEnabled] = useState(false);

  const canUseQwenCompose = Boolean(
    localAiInstalled && localAiSettings?.enabled && (localAiSettings?.useInCompose ?? true)
  );

  useEffect(() => {
    if (!isOpen || !localAiSettings?.enabled) {
      setLocalAiInstalled(false);
      return;
    }
    let cancelled = false;
    window.electronAPI?.localAiStatus?.().then((st) => {
      if (!cancelled) setLocalAiInstalled(Boolean(st?.installed));
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, localAiSettings?.enabled]);

  useEffect(() => {
    const off = window.electronAPI?.onLocalAiStreamChunk?.((chunk) => {
      if (!chunk || chunk.requestId !== aiRequestIdRef.current) return;
      if (chunk.delta) {
        setAiPreviewText((prev) => prev + chunk.delta);
      }
    });
    return () => off?.();
  }, []);

  const runLocalAiCompose = async (params: {
    task: 'compose_draft' | 'compose_rewrite' | 'translate';
    prompt?: string;
    rewriteMode?: 'grammar' | 'formal' | 'friendly' | 'concise';
    targetLang?: string;
    fallbackAction?: AiComposeAction;
  }) => {
    const live = getLiveEditorContent();
    setAiErrorText(null);
    setAiPreviewText('');

    if (!canUseQwenCompose || !window.electronAPI?.localAiGenerate) {
      // Fallback imediato local sem LLM
      if (params.fallbackAction) {
        const res = composeAssistLocal({
          action: params.fallbackAction,
          currentText: live.text,
          subject,
          recipient,
          prompt: params.prompt,
        });
        if (res.suggestedSubject && !subject.trim()) setSubject(res.suggestedSubject);
        setAiPreviewText(res.text);
      } else {
        setAiErrorText('Ative e baixe a IA Local em Configurações -> IA Local para usar esta função.');
      }
      return;
    }

    const requestId = `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    aiRequestIdRef.current = requestId;
    setAiGenerating(true);

    try {
      const res = await window.electronAPI.localAiGenerate({
        requestId,
        task: params.task,
        prompt: params.prompt,
        subject,
        content:
          params.task === 'compose_draft'
            ? ((replyContext?.body || '').trim() ||
                (replyContext?.bodyHtml ? htmlToPlainText(replyContext.bodyHtml) : ''))
            : live.text,
        rewriteMode: params.rewriteMode,
        targetLang: params.targetLang,
        tone: aiToneOverride,
        length: localAiSettings?.defaultLength || 'short',
        options: {
          autoUnloadMinutes: localAiSettings?.autoUnloadMinutes,
          cpuProfile: localAiSettings?.cpuProfile,
          gpuMode: localAiSettings?.gpuMode,
          contextSize: localAiSettings?.contextSize,
        },
      });
      if (res.success && res.text) {
        setAiPreviewText(res.text);
      } else if (!res.cancelled) {
        setAiErrorText(res.error || 'Falha ao gerar texto com a IA Local.');
      }
    } finally {
      setAiGenerating(false);
      aiRequestIdRef.current = null;
    }
  };

  const applyAiPreview = (mode: 'insert' | 'replace') => {
    const clean = aiPreviewText.trim();
    if (!clean) return;
    if (mode === 'insert') {
      handleInsertSnippet(clean);
    } else {
      const html = plainTextToEditorHtml(clean);
      if (editorRef.current) {
        editorRef.current.innerHTML = html;
        syncEditorFromDom();
      } else {
        setBody(clean);
        setBodyHtml(html);
      }
    }
    setAiPreviewText('');
    setAiPrompt('');
    setIsAiAssistOpen(false);
  };
  const [pgpSignEnabled, setPgpSignEnabled] = useState(false);
  const [pgpPassphraseInput, setPgpPassphraseInput] = useState('');
  const [smimeMode, setSmimeMode] = useState<'none' | 'sign' | 'encrypt'>('none');
  const [scheduledDateTime, setScheduledDateTime] = useState('');

  // Confirmação de Leitura & Monitoramento de Abertura por Destinatário (desmarcado por padrão)
  const [trackingEnabled, setTrackingEnabled] = useState<boolean>(false);

  // Salvamento automático do rascunho
  const [draftNotice, setDraftNotice] = useState('');
  const draftRef = useRef<StoredDraft | null>(null);
  draftRef.current = {
    recipient,
    cc,
    bcc,
    subject,
    body,
    bodyHtml,
    priority,
    fromAccountId,
    attachments,
    savedAt: Date.now(),
  };
  const sentRef = useRef(false);
  const draftIdRef = useRef<string>('');
  const autoFillBaselineRef = useRef<AutoFilledBaseline | null>(null);
  const onSaveDraftRef = useRef(onSaveDraft);
  onSaveDraftRef.current = onSaveDraft;

  const getLiveEditorContent = (): { html: string; text: string } => {
    const rawHtml = editorRef.current ? editorRef.current.innerHTML : (draftRef.current?.bodyHtml ?? bodyHtml);
    const text = rawHtml ? htmlToPlainText(rawHtml) : (draftRef.current?.body ?? body);
    const hasRich = hasRichBodyContent(rawHtml, text);
    return {
      html: hasRich ? rawHtml : '',
      text,
    };
  };

  const saveDraftNow = (silent = false, auto = false): boolean => {
    const d = draftRef.current;
    if (sentRef.current || !d || !onSaveDraftRef.current) return false;
    const live = getLiveEditorContent();
    const hasRich = hasRichBodyContent(live.html, live.text);
    if (
      !shouldPersistComposeDraft({
        snapshot: {
          recipient: d.recipient,
          cc: d.cc,
          bcc: d.bcc,
          subject: d.subject,
          bodyText: live.text,
          bodyHtml: live.html,
          hasRichBody: hasRich,
          attachmentsCount: d.attachments.length,
        },
        existingDraftId: draftIdRef.current || undefined,
        baseline: autoFillBaselineRef.current,
        auto,
      })
    ) {
      return false;
    }
    if (!draftIdRef.current) draftIdRef.current = generateDraftId();
    onSaveDraftRef.current({
      id: draftIdRef.current,
      recipient: d.recipient,
      cc: d.cc?.trim() || undefined,
      bcc: d.bcc?.trim() || undefined,
      subject: d.subject,
      body: live.text,
      bodyHtml: live.html || undefined,
      priority: d.priority,
      fromAccountId: d.fromAccountId,
      attachments: d.attachments,
    });
    if (!silent) {
      setDraftNotice(
        `Rascunho salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
      );
    }
    return true;
  };
  const saveDraftNowRef = useRef(saveDraftNow);
  saveDraftNowRef.current = saveDraftNow;

  // Ao abrir: define o id do rascunho; ao fechar sem enviar: salva em Rascunhos
  useEffect(() => {
    if (!isOpen) return;
    sentRef.current = false;
    draftIdRef.current = draftId || '';
    return () => {
      saveDraftNowRef.current(true, true);
    };
  }, [isOpen]);

  // Salvamento automático periódico
  useEffect(() => {
    if (!isOpen || !draftAutoSaveEnabled) return;
    const minutes = Math.min(60, Math.max(1, Number(draftAutoSaveMinutes) || 3));
    const timer = setInterval(() => saveDraftNowRef.current(false, true), minutes * 60 * 1000);
    return () => clearInterval(timer);
  }, [isOpen, draftAutoSaveEnabled, draftAutoSaveMinutes]);


  useEffect(() => {
    const syncSnippets = () => setSnippets(QuickRepliesService.getSnippets());
    if (isOpen) {
      syncSnippets();
    }
    window.addEventListener('anectta:snippets-updated', syncSnippets);
    window.addEventListener('anectta:quick-replies-updated', syncSnippets);
    return () => {
      window.removeEventListener('anectta:snippets-updated', syncSnippets);
      window.removeEventListener('anectta:quick-replies-updated', syncSnippets);
    };
  }, [isOpen]);

  const currentAccount =
    (fromAccountId && accounts.find((a) => a.id === fromAccountId)) || accounts[0];

  const baseSignatureHtml = (() => {
    if (selectedSignatureId === 'none') return '';
    if (selectedSignatureId === '__account__') return currentAccount?.signature || '';
    const found = signatures.find((s) => s.id === selectedSignatureId);
    return found && hasVisibleSignatureContent(found.html) ? found.html : '';
  })();

  const signatureDisplayHtml = /<[a-z][\s\S]*>/i.test(baseSignatureHtml)
    ? baseSignatureHtml
    : baseSignatureHtml.replace(/\n/g, '<br/>');

  // No e-mail enviado, preserva o deslocamento horizontal escolhido pelo usuário
  const activeSignatureHtml =
    baseSignatureHtml && signaturePos && signaturePos.x > 0
      ? `<div style="margin-left:${Math.round(signaturePos.x)}px">${signatureDisplayHtml}</div>`
      : baseSignatureHtml;

  useEffect(() => {
    setSignaturePos(null);
  }, [selectedSignatureId, fromAccountId, isOpen]);

  const startDragSignature = (e: React.MouseEvent<HTMLDivElement>) => {
    const canvas = composeCanvasRef.current;
    const sigEl = signaturePreviewRef.current;
    if (!canvas || !sigEl || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const canvasRect = canvas.getBoundingClientRect();
    const sigRect = sigEl.getBoundingClientRect();
    const offsetX = e.clientX - sigRect.left;
    const offsetY = e.clientY - sigRect.top;
    setIsDraggingSignature(true);

    const onMove = (ev: MouseEvent) => {
      const maxX = Math.max(0, canvasRect.width - sigRect.width);
      const maxY = Math.max(0, canvasRect.height - sigRect.height);
      const x = Math.min(maxX, Math.max(0, ev.clientX - canvasRect.left - offsetX));
      const y = Math.min(maxY, Math.max(0, ev.clientY - canvasRect.top - offsetY));
      setSignaturePos({ x, y });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setIsDraggingSignature(false);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = (placeAtEndIfMissing = true) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (savedSelectionRef.current && editor.contains(savedSelectionRef.current.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedSelectionRef.current);
      return;
    }
    if (placeAtEndIfMissing) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      savedSelectionRef.current = range.cloneRange();
    }
  };

  const updateActiveFormats = () => {
    const editor = editorRef.current;
    const sel = window.getSelection();
    if (!editor || !sel || !sel.rangeCount || !editor.contains(sel.anchorNode)) return;
    try {
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strikeThrough: document.queryCommandState('strikeThrough'),
        insertUnorderedList: document.queryCommandState('insertUnorderedList'),
        insertOrderedList: document.queryCommandState('insertOrderedList'),
        justifyLeft: document.queryCommandState('justifyLeft'),
        justifyCenter: document.queryCommandState('justifyCenter'),
        justifyRight: document.queryCommandState('justifyRight'),
      });
    } catch {
      // ignore queryCommandState errors
    }
  };

  const syncEditorFromDom = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const rawHtml = editor.innerHTML;
    const plain = htmlToPlainText(rawHtml);
    const hasContent = hasRichBodyContent(rawHtml, plain);
    setBody(plain);
    setBodyHtml(hasContent ? rawHtml : '');
    if (selectedInlineImg && !editor.contains(selectedInlineImg)) {
      setSelectedInlineImg(null);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onSelectionChange = () => {
      const editor = editorRef.current;
      const sel = window.getSelection();
      if (editor && sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
        savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
        updateActiveFormats();
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [isOpen]);

  const sanitizedReplyHtml = useMemo(() => {
    if (!replyContext?.bodyHtml) return '';
    const clean = sanitizeQuotedEmailHtml(replyContext.bodyHtml);
    return isSimpleEmailHtml(clean) ? adaptHtmlForLight(clean) : clean;
  }, [replyContext?.bodyHtml]);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      lastInitDraftIdRef.current = undefined;
      lastInitReplyKeyRef.current = undefined;
      autoFillBaselineRef.current = null;
      return;
    }

    const replyKey = replyContext
      ? `${replyContext.id || ''}|${replyContext.subject}|${replyContext.dateLabel}|${defaultReplyMode || ''}`
      : undefined;
    const shouldInit =
      !wasOpenRef.current ||
      draftId !== lastInitDraftIdRef.current ||
      replyKey !== lastInitReplyKeyRef.current;
    if (!shouldInit) return;

    // Se a janela já estava aberta com outra mensagem, preserva o rascunho anterior antes de trocar
    if (wasOpenRef.current) {
      saveDraftNowRef.current(true, true);
    }
    sentRef.current = false;
    draftIdRef.current = draftId || '';

    wasOpenRef.current = true;
    lastInitDraftIdRef.current = draftId;
    lastInitReplyKeyRef.current = replyKey;
    setIsOriginalExpanded(true);
    setIncludeOriginalInSend(true);
    setReplyMode(defaultReplyMode || 'reply');
    setActiveInReplyTo(defaultInReplyTo);
    setActiveReferences(defaultReferences);

    const targetAccountId = activeAccountId || accounts[0]?.id || '';
    const initialHtml = defaultBodyHtml
      ? sanitizeRichEditorHtml(defaultBodyHtml)
      : plainTextToEditorHtml(defaultBody || '');
    const initialPlain = defaultBody || (initialHtml ? htmlToPlainText(initialHtml) : '');
    autoFillBaselineRef.current =
      replyContext && !draftId
        ? {
            recipient: (defaultRecipient || '').trim(),
            cc: (defaultCc || '').trim(),
            bcc: (defaultBcc || '').trim(),
            subject: (defaultSubject || '').trim(),
            bodyText: initialPlain.trim(),
            bodyHtml: initialHtml.trim(),
          }
        : null;

    setRecipient(defaultRecipient);
    setCc(defaultCc);
    setBcc(defaultBcc);
    setShowCc(Boolean(defaultCc?.trim()));
    setShowBcc(Boolean(defaultBcc?.trim()));
    setSubject(defaultSubject);
    setBody(initialPlain);
    setBodyHtml(initialHtml);
    setFromAccountId(targetAccountId);
    setSelectedSignatureId(resolveDefaultSignatureId(targetAccountId, accounts, signatures));
    setAttachments(draftAttachments || []);
    setErrorMessage('');
    setShowMissingAttachmentAlert(false);
    setIsDispatching(false);
    setIsSending(false);
    setIsEmojiPickerOpen(false);
    setIsSnippetPickerOpen(false);
    setIsSchedulePickerOpen(false);
    setIsLinkPopoverOpen(false);
    setIsTablePopoverOpen(false);
    setIsTextColorOpen(false);
    setIsHighlightColorOpen(false);
    setSelectedInlineImg(null);
    setIsDragOverEditor(false);
    setScheduledDateTime('');
    setTrackingEnabled(false);
    setDraftNotice(draftId ? 'Rascunho carregado' : '');
    savedSelectionRef.current = null;

    requestAnimationFrame(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = initialHtml;
      }
    });

    if (window.electronAPI?.getRecentDownloads) {
      window.electronAPI
        .getRecentDownloads()
        .then((files) => setRecentDownloads(files || []))
        .catch(() => { });
    }
  }, [
    isOpen,
    draftId,
    defaultRecipient,
    defaultCc,
    defaultBcc,
    defaultSubject,
    defaultBody,
    defaultBodyHtml,
    defaultInReplyTo,
    defaultReferences,
    defaultReplyMode,
    replyContext,
    activeAccountId,
    accounts,
    signatures,
    draftAttachments,
  ]);

  const handleSwitchReplyMode = (nextMode: ComposeReplyMode) => {
    if (!replyContext || nextMode === replyMode) return;
    const senderEmail =
      accounts.find((a) => a.id === fromAccountId)?.email || accounts[0]?.email || '';
    const next = computeComposeFieldsForMode(replyContext, nextMode, senderEmail);
    if (autoFillBaselineRef.current && !draftIdRef.current) {
      const live = getLiveEditorContent();
      if (!hasRichBodyContent(live.html, live.text) && attachments.length === 0) {
        autoFillBaselineRef.current = {
          recipient: (next.recipient || '').trim(),
          cc: (next.cc || '').trim(),
          bcc: (bcc || '').trim(),
          subject: (next.subject || '').trim(),
          bodyText: '',
          bodyHtml: '',
        };
      }
    }
    setReplyMode(nextMode);
    setRecipient(next.recipient);
    setCc(next.cc);
    setShowCc(Boolean(next.cc.trim()));
    setSubject(next.subject);
    setActiveInReplyTo(next.inReplyTo);
    setActiveReferences(next.references);
    if (nextMode === 'forward') {
      setIncludeOriginalInSend(true);
      requestAnimationFrame(() => {
        recipientWrapperRef.current?.querySelector('input')?.focus();
      });
    }
  };

  // Aviso de "falta destinatário/conteúdo" some assim que a pessoa corrige o que faltava.
  useEffect(() => {
    setErrorMessage((prev) => (FILL_IN_ERRORS.has(prev) ? '' : prev));
  }, [recipient, cc, bcc, body, bodyHtml, includeOriginalInSend, attachments.length]);

  if (!isOpen) return null;

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const handlePickFiles = async () => {
    if (!window.electronAPI?.openFileDialog) return;
    try {
      const selected = await window.electronAPI.openFileDialog();
      if (selected && selected.length > 0) {
        setAttachments((prev) => {
          const existingPaths = new Set(prev.map((a) => a.path));
          const newOnes = selected.filter((s) => !existingPaths.has(s.path));
          return [...prev, ...newOnes];
        });
      }
    } catch (err: any) {
      console.warn('Erro ao abrir diálogo de arquivos:', err);
    }
  };

  const handleAddRecentDownload = (file: RecentFileItem) => {
    setAttachments((prev) => {
      if (prev.some((a) => a.path === file.path)) return prev;
      return [...prev, { name: file.name, path: file.path, size: file.size }];
    });
  };

  const handleRemoveAttachment = (filePath: string) => {
    if (effectiveConfirmations.askBeforeDeleteAttachment) {
      if (!window.confirm('Deseja realmente remover este anexo da mensagem?')) {
        return;
      }
    }
    setAttachments((prev) => prev.filter((a) => a.path !== filePath));
  };

  const handleOpenAttachment = async (att: { name: string; path: string }) => {
    const opener = window.electronAPI?.openComposeAttachment || window.electronAPI?.openAttachment;
    if (!opener) return;
    try {
      const res = await opener(att.path);
      if (!res?.success && res?.error) {
        setErrorMessage(res.error);
      } else if (errorMessage) {
        setErrorMessage('');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || `Não foi possível abrir "${att.name}".`);
    }
  };

  const closeRichPopovers = () => {
    setIsLinkPopoverOpen(false);
    setIsTablePopoverOpen(false);
    setIsTextColorOpen(false);
    setIsHighlightColorOpen(false);
  };

  const execRichCommand = (command: string, value?: string) => {
    restoreSelection(true);
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // ignore unsupported styleWithCSS
    }
    document.execCommand(command, false, value);
    saveSelection();
    updateActiveFormats();
    syncEditorFromDom();
  };

  const isImageFile = (file: File | Blob) =>
    Boolean(file.type && file.type.startsWith('image/')) ||
    ('name' in file && /\.(png|jpe?g|gif|webp|bmp)$/i.test(String(file.name || '')));

  const insertInlineImageDataUrl = (dataUrl: string, alt = 'Imagem inline') => {
    const editor = editorRef.current;
    if (!editor || !dataUrl) return;
    const safeAlt = String(alt || 'Imagem inline').replace(/["<>]/g, '');
    restoreSelection(true);

    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = safeAlt;
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    img.style.display = 'inline-block';
    img.style.margin = '6px 0';
    img.style.borderRadius = '4px';

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(img);
      const after = document.createRange();
      after.setStartAfter(img);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
    } else {
      editor.appendChild(img);
      const after = document.createRange();
      after.setStartAfter(img);
      after.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(after);
    }
    saveSelection();
    syncEditorFromDom();
  };

  const attachDroppedOrPastedFiles = (regularFiles: File[]) => {
    if (regularFiles.length === 0) return false;
    const attachable = regularFiles
      .map((f) => {
        const filePath = window.electronAPI?.getPathForFile?.(f) || (f as any).path;
        return filePath ? { name: f.name, path: String(filePath), size: f.size } : null;
      })
      .filter((x): x is { name: string; path: string; size: number } => Boolean(x));

    if (attachable.length > 0) {
      setAttachments((prev) => {
        const existingPaths = new Set(prev.map((a) => a.path));
        return [...prev, ...attachable.filter((a) => !existingPaths.has(a.path))];
      });
      return true;
    }
    return false;
  };

  const insertInlineImages = async (files: Array<File | Blob>) => {
    const validImages = files.filter((f) => isImageFile(f));
    if (validImages.length === 0) return;

    restoreSelection(true);
    for (const file of validImages) {
      try {
        const dataUrl = await fileToOptimizedDataUrl(file);
        if (!dataUrl) continue;
        const alt = 'name' in file && file.name ? String(file.name) : 'Imagem inline';
        insertInlineImageDataUrl(dataUrl, alt);
      } catch (err) {
        console.warn('Falha ao inserir imagem inline:', err);
      }
    }
  };

  const handleInlineImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length > 0) {
      await insertInlineImages(files);
    }
  };

  const handleInsertLink = () => {
    const rawUrl = linkUrl.trim();
    if (!rawUrl) return;
    const href =
      /^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('mailto:')
        ? rawUrl
        : `https://${rawUrl}`;
    const escapeHtml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const safeHref = escapeHtml(href);
    const label = escapeHtml(linkText.trim() || rawUrl);
    restoreSelection(true);
    document.execCommand(
      'insertHTML',
      false,
      `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;">${label}</a>`
    );
    saveSelection();
    syncEditorFromDom();
    setLinkUrl('');
    setLinkText('');
    setIsLinkPopoverOpen(false);
  };

  const handleInsertTable = (rows: number, cols: number) => {
    restoreSelection(true);
    document.execCommand('insertHTML', false, buildEmailSafeTableHtml(rows, cols));
    saveSelection();
    syncEditorFromDom();
    setIsTablePopoverOpen(false);
  };

  const updateSelectedInlineImageWidth = (widthPercent: string) => {
    if (!selectedInlineImg || !editorRef.current?.contains(selectedInlineImg)) return;
    selectedInlineImg.style.width = widthPercent;
    selectedInlineImg.style.maxWidth = '100%';
    selectedInlineImg.style.height = 'auto';
    syncEditorFromDom();
  };

  const alignSelectedInlineImage = (align: 'left' | 'center' | 'right') => {
    if (!selectedInlineImg || !editorRef.current?.contains(selectedInlineImg)) return;
    selectedInlineImg.style.display = 'block';
    if (align === 'left') {
      selectedInlineImg.style.marginLeft = '0';
      selectedInlineImg.style.marginRight = 'auto';
    } else if (align === 'center') {
      selectedInlineImg.style.marginLeft = 'auto';
      selectedInlineImg.style.marginRight = 'auto';
    } else {
      selectedInlineImg.style.marginLeft = 'auto';
      selectedInlineImg.style.marginRight = '0';
    }
    syncEditorFromDom();
  };

  const removeSelectedInlineImage = () => {
    if (!selectedInlineImg || !editorRef.current?.contains(selectedInlineImg)) return;
    selectedInlineImg.remove();
    setSelectedInlineImg(null);
    syncEditorFromDom();
  };

  const handleEditorPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const itemFiles = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    const directFiles = Array.from(e.clipboardData?.files || []);
    const allFiles = itemFiles.length > 0 ? itemFiles : directFiles;

    const imageFiles = allFiles.filter((f) => isImageFile(f));
    const regularFiles = allFiles.filter((f) => !isImageFile(f));

    if (imageFiles.length > 0 || regularFiles.length > 0) {
      e.preventDefault();
      if (imageFiles.length > 0) {
        await insertInlineImages(imageFiles);
      }
      if (regularFiles.length > 0) {
        attachDroppedOrPastedFiles(regularFiles);
      }
      return;
    }

    const htmlData = e.clipboardData?.getData('text/html');
    const plainData = e.clipboardData?.getData('text/plain');

    if (htmlData && htmlData.trim()) {
      e.preventDefault();
      const cleaned = sanitizePastedHtml(htmlData);
      if (cleaned) {
        restoreSelection(true);
        document.execCommand('insertHTML', false, cleaned);
        saveSelection();
        syncEditorFromDom();
      }
      return;
    }

    if (!plainData && window.electronAPI?.readClipboardImage) {
      e.preventDefault();
      try {
        const nativeDataUrl = await window.electronAPI.readClipboardImage();
        if (nativeDataUrl) {
          insertInlineImageDataUrl(nativeDataUrl, 'Imagem colada');
        }
      } catch (err) {
        console.warn('Falha ao ler imagem da área de transferência:', err);
      }
    }
  };

  const handleEditorDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverEditor(false);

    let files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0 && e.dataTransfer?.items) {
      files = Array.from(e.dataTransfer.items)
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile())
        .filter((f): f is File => Boolean(f));
    }
    if (files.length === 0) return;

    const imageFiles = files.filter((f) => isImageFile(f));
    const regularFiles = files.filter((f) => !isImageFile(f));

    if (imageFiles.length > 0) {
      await insertInlineImages(imageFiles);
    }

    if (regularFiles.length > 0) {
      attachDroppedOrPastedFiles(regularFiles);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    restoreSelection(true);
    document.execCommand('insertText', false, emoji);
    saveSelection();
    syncEditorFromDom();
    // Um emoji por vez: fecha o painel (para outro, é só abrir de novo)
    setIsEmojiPickerOpen(false);
  };

  const executeSend = async (scheduledAt?: number, opts?: { batch?: boolean }) => {
    // Dispara animação de saída escolhida antes do fechamento
    setIsDispatching(true);
    setIsSending(true);
    setErrorMessage('');

    const live = getLiveEditorContent();
    const sanitizedEditorHtml = live.html ? sanitizeRichEditorHtml(live.html) : '';

    // Grupos digitados pelo nome (sem escolher na lista) viram os endereços do grupo, sem repetir ninguém
    const resolvedRecipients = resolveGroupRecipients({ to: recipient, cc, bcc }, contactGroups, contacts);
    const toField = splitRecipientTokens(resolvedRecipients.to).join(', ');
    const ccField = splitRecipientTokens(resolvedRecipients.cc).join(', ');
    const bccField = splitRecipientTokens(resolvedRecipients.bcc).join(', ');
    if (resolvedRecipients.changed) {
      setRecipient(toField);
      setCc(ccField);
      setBcc(bccField);
    }
    if (!toField && !ccField && !bccField) {
      setIsDispatching(false);
      setIsSending(false);
      setErrorMessage('O grupo escolhido não tem contatos com e-mail. Inclua contatos no grupo ou escreva os destinatários.');
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    let finalBody = live.text;
    let finalHtml: string | undefined;

    // Criptografia / Assinatura OpenPGP opcional
    if (pgpEncryptEnabled || pgpSignEnabled) {
      const ownKey = findOwnKeyByEmail(currentAccount?.email);
      if (pgpEncryptEnabled) {
        if (!window.electronAPI?.pgpEncrypt) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage('Criptografia OpenPGP disponível apenas no aplicativo desktop.');
          return;
        }
        const { foundKeys, missingEmails } = findPublicKeysForRecipients(
          [toField, ccField, bccField].filter(Boolean).join(', ')
        );
        if (missingEmails.length > 0 || foundKeys.length === 0) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(
            `Chave pública OpenPGP ausente para: ${missingEmails.join(', ') || 'destinatário'}. Importe o arquivo .asc em Configurações → Privacidade → OpenPGP.`
          );
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const allEncryptionKeys = ownKey
          ? Array.from(new Set([...foundKeys, ownKey.publicKey]))
          : foundKeys;

        const encRes = await window.electronAPI.pgpEncrypt({
          text: live.text,
          recipientPublicKeys: allEncryptionKeys,
          senderPrivateKey: pgpSignEnabled && ownKey ? ownKey.privateKey : undefined,
          senderPassphrase: pgpSignEnabled ? pgpPassphraseInput || undefined : undefined,
        });
        if (!encRes.success || !encRes.armored) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(encRes.error || 'Falha ao criptografar mensagem com OpenPGP.');
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        finalBody = encRes.armored;
        finalHtml = `<pre style="font-family:monospace;white-space:pre-wrap;font-size:12px;">${encRes.armored
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre>`;
      } else if (pgpSignEnabled) {
        if (!window.electronAPI?.pgpSign || !ownKey) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(
            'Nenhuma chave privada OpenPGP encontrada para assinar. Gere seu par de chaves em Configurações → Privacidade → OpenPGP.'
          );
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const signRes = await window.electronAPI.pgpSign({
          text: live.text,
          senderPrivateKey: ownKey.privateKey,
          senderPassphrase: pgpPassphraseInput || undefined,
        });
        if (!signRes.success || !signRes.armored) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(signRes.error || 'Falha ao assinar mensagem com OpenPGP.');
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        finalBody = signRes.armored;
        finalHtml = `<pre style="font-family:monospace;white-space:pre-wrap;font-size:12px;">${signRes.armored
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre>`;
      }
    } else if (smimeMode !== 'none') {
      const ownCert = findOwnSmimeCertByEmail(currentAccount?.email);
      if (smimeMode === 'encrypt') {
        if (!window.electronAPI?.smimeEncrypt) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage('S/MIME disponível apenas no aplicativo desktop.');
          return;
        }
        const { foundCerts, missingEmails } = findSmimeCertsForRecipients(
          [toField, ccField, bccField].filter(Boolean).join(', ')
        );
        if (missingEmails.length > 0 || foundCerts.length === 0) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(
            `Certificado público X.509 ausente para: ${missingEmails.join(', ') || 'destinatário'}. Importe em Configurações → Privacidade → S/MIME.`
          );
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const allCerts = ownCert ? Array.from(new Set([...foundCerts, ownCert.certPem])) : foundCerts;
        const encRes = await window.electronAPI.smimeEncrypt({
          text: live.text,
          recipientCertPems: allCerts,
        });
        if (!encRes.success || !encRes.pkcs7Pem) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(encRes.error || 'Falha ao criptografar com S/MIME.');
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        finalBody = encRes.pkcs7Pem;
        finalHtml = `<pre style="font-family:monospace;white-space:pre-wrap;font-size:12px;">${encRes.pkcs7Pem
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre>`;
      } else if (smimeMode === 'sign') {
        if (!window.electronAPI?.smimeSign || !ownCert) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(
            'Nenhum certificado digital .p12/.pfx encontrado. Importe em Configurações → Privacidade → S/MIME.'
          );
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const signRes = await window.electronAPI.smimeSign({
          text: live.text,
          certPem: ownCert.certPem,
          privateKeyPem: ownCert.privateKeyPem,
        });
        if (!signRes.success || !signRes.pkcs7Pem) {
          setIsDispatching(false);
          setIsSending(false);
          setErrorMessage(signRes.error || 'Falha ao assinar com S/MIME.');
          formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        finalBody = signRes.pkcs7Pem;
        finalHtml = `<pre style="font-family:monospace;white-space:pre-wrap;font-size:12px;">${signRes.pkcs7Pem
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre>`;
      }
    }

    const shouldQuoteOriginal = Boolean(replyContext && includeOriginalInSend && !finalHtml);
    const bodyToSend =
      shouldQuoteOriginal && replyContext
        ? `${finalBody}${buildQuotedPlainTextForSend(replyContext, replyMode)}`
        : finalBody;
    const quotedHtmlForSend =
      shouldQuoteOriginal && replyContext ? buildQuotedHtmlForSend(replyContext, replyMode) : undefined;

    // Compilação do HTML com CSS 100% Inline garantido para clientes de correio
    const compiledHtml =
      finalHtml ||
      compileToInlineHtml({
        text: live.text,
        bodyHtml: sanitizedEditorHtml || undefined,
        stationeryId: 'clean',
        senderName: currentAccount?.displayName || currentAccount?.email || 'Anectta User',
        senderEmail: currentAccount?.email || '',
        signature: activeSignatureHtml || undefined,
        subject,
        quotedHtml: quotedHtmlForSend,
      });

    try {
      // Pequeno delay suave para a animação cinematográfica decolar
      // O Astro Entregador precisa de um pouco mais para sair voando até o fim
      const animationDelay =
        scheduledAt || outgoingAnimation === 'instant' ? 150 : outgoingAnimation === 'astro' ? 2000 : 900;
      await new Promise((res) => setTimeout(res, animationDelay));

      await onSend({
        recipient: toField,
        cc: ccField || undefined,
        bcc: bccField || undefined,
        subject,
        body: bodyToSend,
        html: compiledHtml,
        editorHtml: sanitizedEditorHtml || undefined,
        signature: activeSignatureHtml,
        priority,
        fromAccountId,
        attachments,
        scheduledAt,
        trackingEnabled,
        requestReadReceipt: trackingEnabled,
        inReplyTo: activeInReplyTo,
        references: activeReferences,
        massBatch:
          opts?.batch && massSend
            ? { batchSize: massSendPlan().batchSize, intervalSeconds: massSend.intervalSeconds }
            : undefined,
      });
      sentRef.current = true;
      clearStoredDraft();
      if (draftIdRef.current) onDiscardDraft?.(draftIdRef.current);
      onClose();
    } catch (err: any) {
      setIsDispatching(false);
      const sendFailure = err?.message || 'Erro ao enviar mensagem. Verifique as configurações do servidor SMTP.';
      setErrorMessage(sendFailure);
      setSendFailureMessage(sendFailure);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSending(false);
    }
  };

  const handleInsertSnippet = (content: string) => {
    const escaped = content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\r?\n/g, '<br/>');
    restoreSelection(true);
    document.execCommand('insertHTML', false, escaped);
    saveSelection();
    syncEditorFromDom();
    setIsSnippetPickerOpen(false);
  };

  // ---- Destinatários: grupos de contatos (sugestões, listas "Contatos..." e aviso ao incluir)
  const [groupNotice, setGroupNotice] = useState<string | null>(null);
  const groupNoticeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(groupNoticeTimer.current), []);
  const announceGroup = (field: 'Para' | 'Cc' | 'CCO', info: GroupInsertInfo) => {
    let text =
      info.added > 0
        ? `Grupo "${info.name}": ${info.added} ${info.added === 1 ? 'endereço incluído' : 'endereços incluídos'} em ${field}`
        : `Grupo "${info.name}": todos os endereços já estavam na mensagem`;
    if (info.added > 0 && info.skipped > 0) text += ` · ${info.skipped} já ${info.skipped === 1 ? 'estava' : 'estavam'} na mensagem`;
    text += '.';
    if (field === 'Para' && info.added > 1) text += ' Dica: para envio em massa, use CCO — assim ninguém vê os endereços dos outros.';
    setGroupNotice(text);
    window.clearTimeout(groupNoticeTimer.current);
    groupNoticeTimer.current = window.setTimeout(() => setGroupNotice(null), 9000);
  };
  const groupsWithEmails = useMemo(
    () =>
      sortGroups(contactGroups)
        .map((group) => ({ group, emails: groupMemberEmails(group, contacts) }))
        .filter((x) => x.emails.length > 0),
    [contactGroups, contacts]
  );
  const pickFromList = (field: 'to' | 'cc' | 'bcc', value: string) => {
    if (!value) return;
    const setters = { to: setRecipient, cc: setCc, bcc: setBcc };
    const values = { to: recipient, cc, bcc };
    if (value.startsWith('group:')) {
      const entry = groupsWithEmails.find((x) => x.group.id === value.slice(6));
      if (!entry) return;
      const others = (['to', 'cc', 'bcc'] as const).filter((k) => k !== field).map((k) => values[k]);
      const r = addAddressesToField(values[field], entry.emails, others);
      setters[field](r.value);
      announceGroup(field === 'to' ? 'Para' : field === 'cc' ? 'Cc' : 'CCO', { name: entry.group.name, added: r.added, skipped: r.skipped });
    } else {
      setters[field]((prev) => appendRecipientToken(prev, value));
    }
  };
  const listOptions = (prefix: string) => (
    <>
      {groupsWithEmails.length > 0 && (
        <optgroup label="Grupos">
          {groupsWithEmails.map(({ group, emails }) => (
            <option key={`${prefix}-g-${group.id}`} value={`group:${group.id}`} className="bg-slate-900 text-slate-100">
              {group.name} ({emails.length})
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Contatos">
        {contacts.map((c) => (
          <option key={`${prefix}-${c.id || c.email}`} value={c.email} className="bg-slate-900 text-slate-100">
            {c.name ? `${c.name} (${c.email})` : c.email}
          </option>
        ))}
      </optgroup>
    </>
  );
  const recipientPlaceholder = (fallback: string) =>
    contactGroups.length > 0 || contacts.length > 0 ? 'Digite um nome, e-mail ou grupo (separe com vírgula)' : fallback;
  const recipientInputClass = 'w-full bg-transparent text-xs text-slate-100 placeholder-slate-600 focus:outline-none font-mono';

  // ---- Envio em massa: aviso antes de enviar para muitos destinatários (opção de lotes)
  const [massPrompt, setMassPrompt] = useState<{ scheduledAt?: number } | null>(null);
  const liveRecipientCounts = () =>
    countRecipients(resolveGroupRecipients({ to: recipient, cc, bcc }, contactGroups, contacts));
  /** Contagem, uso da conta, tamanho dos lotes e horários previstos (respeitando o limite da conta). */
  const massSendPlan = () => {
    const counts = liveRecipientCounts();
    const usage = getSendUsage?.(fromAccountId) ?? null;
    const limitsOn = Boolean(usage?.limitsEnabled);
    const perMessage = usage?.perMessage;
    const batchSize = Math.max(1, Math.min(massSend?.batchSize ?? 50, perMessage ?? Number.MAX_SAFE_INTEGER));
    const batches = Math.max(1, Math.ceil(counts.total / batchSize));
    const exceedsDay = Boolean(usage && limitsOn && usage.lastDay + counts.total > usage.perDay);
    const exceedsHour = Boolean(usage && limitsOn && usage.perHour !== undefined && usage.lastHour + counts.total > usage.perHour);
    const exceedsMessage = perMessage !== undefined && counts.total > perMessage;
    const sizes = Array.from({ length: batches }, (_, i) => Math.min(batchSize, counts.total - i * batchSize));
    const times = planBatchTimes(
      sizes,
      Date.now(),
      (massSend?.intervalSeconds ?? 60) * 1000,
      usage?.entries ?? [],
      usage && limitsOn ? limitWindows(usage) : []
    );
    return { counts, usage, limitsOn, batchSize, batches, exceedsDay, exceedsHour, exceedsMessage, firstAt: times[0], lastAt: times[times.length - 1] };
  };

  /** Envia, ou mostra o aviso de envio em massa (muitos destinatários ou acima do limite da conta). */
  const proceedToSend = async (scheduledAt?: number) => {
    const plan = massSendPlan();
    const overThreshold = Boolean(massSend?.warnEnabled) && plan.counts.total > (massSend?.warnThreshold ?? Number.MAX_SAFE_INTEGER);
    if (overThreshold || plan.exceedsDay || plan.exceedsHour || plan.exceedsMessage) {
      setMassPrompt({ scheduledAt });
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    await executeSend(scheduledAt);
  };

  const hasAnyRecipient = Boolean(recipient.trim() || cc.trim() || bcc.trim());

  /**
   * Há o que enviar? Ao encaminhar, a mensagem original (ou um anexo) já é o conteúdo:
   * o texto próprio fica opcional.
   */
  const hasSendableContent = (live: { html: string; text: string }): boolean =>
    hasRichBodyContent(live.html, live.text) ||
    (replyMode === 'forward' && Boolean(replyContext) && (includeOriginalInSend || attachments.length > 0));

  const handleScheduleSend = async (timestampMs: number) => {
    const live = getLiveEditorContent();
    if (!hasAnyRecipient || !subject.trim() || !hasSendableContent(live)) {
      setErrorMessage(ERROR_SCHEDULE_FIELDS);
      setIsSchedulePickerOpen(false);
      return;
    }
    if (timestampMs <= Date.now()) {
      setErrorMessage('Escolha uma data e hora futura para o agendamento.');
      return;
    }
    setIsSchedulePickerOpen(false);
    await proceedToSend(timestampMs);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const live = getLiveEditorContent();
    if (!hasAnyRecipient) {
      setErrorMessage(ERROR_NO_RECIPIENT);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!hasSendableContent(live)) {
      setErrorMessage(ERROR_NO_CONTENT);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Aviso de assunto em branco
    if (!subject.trim()) {
      if (effectiveConfirmations.warnIfBlankSubjectOnSend) {
        if (!window.confirm('O assunto desta mensagem está em branco. Deseja enviá-la mesmo assim?')) {
          return;
        }
      }
    }

    // Aviso de tamanho máximo da mensagem
    if (effectiveConfirmations.warnOnSendMessageLargerThanEnabled) {
      const limitMb = Math.max(1, Number(effectiveConfirmations.warnOnSendMessageLargerThanMb) || 10);
      const totalBytes =
        new Blob([live.html || live.text || '']).size +
        attachments.reduce((acc, item) => acc + (Number(item.size) || 0), 0);
      const totalMb = totalBytes / (1024 * 1024);
      if (totalMb > limitMb) {
        if (
          !window.confirm(
            `Esta mensagem possui aproximadamente ${totalMb.toFixed(1)} MB, ultrapassando o limite configurado de ${limitMb} MB. Deseja enviar mesmo assim?`
          )
        ) {
          return;
        }
      }
    }

    // Detector de anexo esquecido
    if (effectiveConfirmations.warnOnMissingAttachmentKeyword) {
      const mentionsAttachment = /(anexo|anexei|anexado|segue anexo|em anexo|anexando|anexos)/i.test(live.text);
      if (mentionsAttachment && attachments.length === 0) {
        setShowMissingAttachmentAlert(true);
        formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    await proceedToSend();
  };

  const dispatchOverlay = isDispatching ? (
    <div className="absolute inset-0 z-50 bg-slate-950/90 backdrop-blur-lg flex flex-col items-center justify-center animate-in fade-in duration-200">
      {outgoingAnimation === 'airplane' && (
        <div className="flex flex-col items-center space-y-4 animate-in zoom-in-95">
          <EmailSending size={88} primaryColor="#60a5fa" secondaryColor="#38bdf8" />
          <span className="text-sm font-bold text-white tracking-wide">
            Dobrando envelope e decolando...
          </span>
        </div>
      )}

      {outgoingAnimation === 'rocket' && (
        <div className="flex flex-col items-center space-y-4 animate-in zoom-in-95">
          <div className="w-20 h-20 rounded-full bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center animate-bounce">
            <Rocket className="w-10 h-10 text-cyan-400" />
          </div>
          <span className="text-sm font-bold text-white tracking-wide">
            Disparo Warp Speed ativado!
          </span>
        </div>
      )}

      {outgoingAnimation === 'astro' && (
        <div className="flex flex-col items-center space-y-4 w-full">
          <style>{`
            .astro-delivery { animation: astroFly 1.35s cubic-bezier(.55,0,.75,.4) .55s forwards; }
            .astro-delivery-bot { animation: astroArrive .45s ease-out both; }
            .astro-delivery-trail { transform: scaleX(0); transform-origin: right center; opacity: 0;
              animation: astroTrail 1.35s ease-in .55s forwards; }
            @keyframes astroArrive { from { transform: translateY(14px) scale(.85); opacity: 0; } to { transform: none; opacity: 1; } }
            @keyframes astroFly {
              0% { transform: translateX(0) rotate(0); }
              15% { transform: translateX(-14px) rotate(-6deg); }
              100% { transform: translateX(720px) translateY(-40px) rotate(8deg); }
            }
            @keyframes astroTrail {
              0% { transform: scaleX(0); opacity: 0; }
              25% { opacity: 1; }
              100% { transform: scaleX(1); opacity: .9; }
            }
            @media (prefers-reduced-motion: reduce) {
              .astro-delivery, .astro-delivery-trail { animation: none; }
            }
          `}</style>
          <div className="relative h-[100px] w-full flex items-center justify-center">
            <div className="astro-delivery relative">
              <div
                aria-hidden="true"
                className="astro-delivery-trail absolute right-[70%] top-1/2 -translate-y-1/2 h-4 w-[420px] rounded-full"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(56,189,248,0) 0%, rgba(56,189,248,.35) 55%, rgba(125,211,252,.95) 100%)',
                  filter: 'blur(3px)',
                  boxShadow: '0 0 18px rgba(56,189,248,.55)',
                }}
              />
              <div className="astro-delivery-bot relative">
                <NotifierMascot size={92} />
              </div>
            </div>
          </div>
          <span className="text-sm font-bold text-sky-200 tracking-wide">
            O Astro está levando sua mensagem...
          </span>
        </div>
      )}

      {outgoingAnimation === 'instant' && (
        <div className="flex flex-col items-center space-y-3">
          <Zap className="w-10 h-10 text-emerald-400 animate-pulse" />
          <span className="text-sm font-bold text-white tracking-wide">
            Despacho instantâneo concluído...
          </span>
        </div>
      )}
    </div>
  ) : undefined;

  return (
    <FloatingWindowShell
      isOpen={isOpen}
      isMinimized={resolvedMinimized}
      onMinimizedChange={handleMinimizedChange}
      onClose={onClose}
      onFocus={onFocus}
      zIndex={zIndex}
      minimizedOffsetRight={minimizedOffsetRight}
      defaultWidth={1020}
      defaultHeight={720}
      cascadeIndex={1}
      icon={<span className="w-2.5 h-2.5 rounded-full bg-current opacity-90 shrink-0" />}
      title={
        <span className="floating-win-title text-xs font-bold tracking-wide uppercase">
          Nova Mensagem
        </span>
      }
      minimizedTitle={
        subject.trim() ? `Nova Mensagem — ${subject.trim()}` : 'Nova Mensagem'
      }
      overlay={dispatchOverlay}
      headerActions={
        onSaveDraft ? (
          <button
            type="button"
            onClick={() => {
              if (saveDraftNow()) onClose();
              else setErrorMessage('Nada para salvar: preencha ao menos um campo.');
            }}
            className="floating-win-ghost px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer"
          >
            Salvar em Rascunhos
          </button>
        ) : undefined
      }
    >
      {/* Form Body */}
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="p-5 space-y-3 overflow-y-auto custom-scroll flex-1">
        {draftNotice && !errorMessage && (
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>{draftNotice}</span>
            <button
              type="button"
              onClick={() => {
                clearStoredDraft();
                if (draftIdRef.current) onDiscardDraft?.(draftIdRef.current);
                draftIdRef.current = '';
                autoFillBaselineRef.current = null;
                setRecipient('');
                setCc('');
                setBcc('');
                setShowCc(false);
                setShowBcc(false);
                setSubject('');
                setBody('');
                setBodyHtml('');
                setSelectedInlineImg(null);
                if (editorRef.current) editorRef.current.innerHTML = '';
                setAttachments([]);
                setDraftNotice('Rascunho descartado');
              }}
              className="text-rose-400 hover:text-rose-300 underline"
            >
              Descartar
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="break-words flex-1">{errorMessage}</span>
            {errorMessage === sendFailureMessage && (
              <button
                type="button"
                onClick={() => openHelp(SEND_ERROR_HELP)}
                className="shrink-0 font-semibold underline underline-offset-2 hover:text-rose-300"
              >
                Como resolver
              </button>
            )}
          </div>
        )}

        {/* Missing Attachment Alert Banner */}
        {showMissingAttachmentAlert && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex flex-col space-y-2 animate-in fade-in">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-semibold text-amber-300">
                Detector Inteligente: Você mencionou anexos na mensagem!
              </span>
            </div>
            <p className="text-[11px] text-amber-200/90">
              O corpo do e-mail contém termos como "anexo", porém nenhum arquivo foi anexado. Deseja selecionar um arquivo agora ou enviar mesmo assim?
            </p>
            <div className="flex items-center space-x-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowMissingAttachmentAlert(false);
                  handlePickFiles();
                }}
                className="px-3 py-1 bg-amber-500/30 hover:bg-amber-500/40 border border-amber-500/50 rounded-lg text-amber-100 font-medium text-xs transition-colors flex items-center space-x-1"
              >
                <Paperclip className="w-3 h-3" />
                <span>Anexar Arquivo Agora</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMissingAttachmentAlert(false);
                  void proceedToSend();
                }}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition-colors"
              >
                Enviar Sem Anexo
              </button>
            </div>
          </div>
        )}

        {/* Envio em massa: muitos destinatários ou acima do limite da conta (lotes, CCO ou tudo de uma vez) */}
        {massPrompt && massSend && (() => {
          const p = massSendPlan();
          const { counts, usage } = p;
          const every =
            massSend.intervalSeconds >= 120
              ? `${Math.round(massSend.intervalSeconds / 60)} minutos`
              : `${massSend.intervalSeconds} segundos`;
          // "às 15:15" (hoje) ou "em 03/12, às 09:00"; curto: "15:15" ou "03/12 09:00"
          const parts = (t: number) => {
            const d = new Date(t);
            const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            const day = d.toDateString() === new Date().toDateString() ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
            return { time, day };
          };
          const when = (t: number) => {
            const { time, day } = parts(t);
            return day ? `em ${day}, às ${time}` : `às ${time}`;
          };
          const whenShort = (t: number) => {
            const { time, day } = parts(t);
            return day ? `${day} ${time}` : time;
          };
          const delayed = p.firstAt > Date.now() + 1000;
          const offerBatches = p.batches > 1 || delayed;
          const visible = counts.to + counts.cc;
          return (
            <div
              className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/40 text-sky-100 text-xs flex flex-col space-y-2 animate-in fade-in"
              role="alertdialog"
              aria-label="Envio para muitos destinatários"
            >
              <div className="flex items-center space-x-2">
                <UsersRound className="w-4 h-4 text-sky-300 shrink-0" />
                <span className="font-semibold text-sky-200">
                  Esta mensagem vai para {counts.total} {counts.total === 1 ? 'destinatário' : 'destinatários'}
                  <span className="font-normal text-sky-100/80">
                    {` (Para: ${counts.to} · Cc: ${counts.cc} · CCO: ${counts.bcc})`}
                  </span>
                </span>
              </div>
              {usage ? (
                <div className="space-y-0.5">
                  <p className="text-[11px] text-sky-100/90">
                    Conta {usage.accountLabel} ({usage.providerLabel}): nas últimas 24 h, {usage.lastDay} de {usage.perDay} destinatários
                    {usage.perHour !== undefined ? `; na última hora, ${usage.lastHour} de ${usage.perHour}` : ''}. Esta mensagem: +{counts.total}.
                  </p>
                  <p className="text-[10.5px] text-sky-100/65">
                    {usage.includesServer
                      ? 'A contagem inclui o que saiu pelo webmail, celular ou outro computador (pasta Enviados do servidor).'
                      : 'Conta POP3: a contagem só inclui o que foi enviado por este app, neste computador.'}
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-sky-100/90">
                  Os provedores limitam quantos destinatários uma mensagem pode ter e quantos e-mails a conta envia por dia.
                  Acima do limite, o envio é recusado ou a conta fica bloqueada por um tempo.
                </p>
              )}
              {(p.exceedsDay || p.exceedsHour) && (
                <p className="text-[11px] text-amber-200/90 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  <span>
                    Enviando tudo agora, a conta passaria do limite {p.exceedsHour ? 'por hora' : 'do dia'} e pode ser bloqueada pelo
                    provedor. Em lotes, o que não couber espera a vez na Caixa de Saída.
                  </span>
                </p>
              )}
              {p.exceedsMessage && usage && (
                <p className="text-[11px] text-amber-200/90 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  <span>
                    {usage.providerLabel} aceita até {usage.perMessage} destinatários por mensagem: enviando tudo de uma vez, o
                    servidor deve recusar. Envie em lotes.
                  </span>
                </p>
              )}
              {visible > 1 && (
                <p className="text-[11px] text-amber-200/90 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  <span>Quem está em Para e Cc vê os endereços dos outros. Em envio em massa, prefira CCO.</span>
                </p>
              )}
              {offerBatches && (
                <p className="text-[11px] text-sky-100/90">
                  {p.batches > 1
                    ? `Em lotes: ${p.batches} mensagens separadas de até ${p.batchSize} destinatários, uma a cada ${every}${p.limitsOn ? ', respeitando o limite da conta' : ''
                    }. ${delayed ? `O primeiro lote sai ${when(p.firstAt)}, e o último ` : 'O último lote sai '}${when(p.lastAt)}.`
                    : `A mensagem espera na Caixa de Saída e sai ${when(p.firstAt)}, quando couber no limite da conta.`}
                  {p.batches > 1 ? ' Cada pessoa recebe uma vez só; os lotes ficam na Caixa de Saída.' : ''}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {offerBatches && (
                  <button
                    type="button"
                    onClick={() => {
                      const at = massPrompt.scheduledAt;
                      setMassPrompt(null);
                      void executeSend(at, { batch: true });
                    }}
                    className="px-3 py-1 bg-sky-600 hover:bg-sky-500 rounded-lg text-white font-semibold text-xs transition-colors flex items-center space-x-1"
                  >
                    <Send className="w-3 h-3" />
                    <span>{p.batches > 1 ? `Enviar em ${p.batches} lotes` : `Enviar quando couber (${whenShort(p.firstAt)})`}</span>
                  </button>
                )}
                {visible > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const moved = moveVisibleIntoBcc({ to: recipient, cc, bcc });
                      setRecipient(moved.to);
                      setCc(moved.cc);
                      setBcc(moved.bcc);
                      setShowBcc(true);
                    }}
                    className="px-3 py-1 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 rounded-lg text-sky-100 font-medium text-xs transition-colors"
                    title="Move os endereços de Para e Cc para CCO: ninguém vê os endereços dos outros"
                  >
                    Passar Para e Cc para CCO
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const at = massPrompt.scheduledAt;
                    setMassPrompt(null);
                    void executeSend(at);
                  }}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition-colors"
                >
                  Enviar tudo de uma vez
                </button>
                <button
                  type="button"
                  onClick={() => setMassPrompt(null)}
                  className="px-3 py-1 text-slate-400 hover:text-slate-200 rounded-lg text-xs transition-colors"
                >
                  Voltar e revisar
                </button>
              </div>
            </div>
          );
        })()}

        {/* Barra rápida: Responder / Responder a todos / Encaminhar */}
        {replyContext && !draftId && (
          <div
            className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2.5"
            role="group"
            aria-label="Tipo de resposta ou encaminhamento"
          >
            {(
              [
                {
                  id: 'reply' as ComposeReplyMode,
                  label: 'Responder',
                  icon: <FilledReply className="w-4 h-4 text-teal-500 shrink-0" />,
                },
                {
                  id: 'replyAll' as ComposeReplyMode,
                  label: 'Responder a todos',
                  icon: <FilledReplyAll className="w-4 h-4 text-blue-500 shrink-0" />,
                },
                {
                  id: 'forward' as ComposeReplyMode,
                  label: 'Encaminhar',
                  icon: <FilledForward className="w-4 h-4 text-violet-500 shrink-0" />,
                },
              ] as const
            ).map((item) => {
              const active = replyMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSwitchReplyMode(item.id)}
                  className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition-all cursor-pointer ${
                    active
                      ? 'bg-slate-800 border-brand-500/60 text-slate-100 font-semibold shadow-sm'
                      : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200 font-medium'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
            {/* Atalho para enviar no alto (o botão de baixo continua no mesmo lugar) */}
            <button
              type="submit"
              disabled={isSending}
              className="ml-auto flex items-center space-x-2 px-5 py-2 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-medium text-xs rounded-xl shadow-lg shadow-brand-600/30 transition-all disabled:opacity-50 active:scale-98"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Despachando...' : 'Enviar E-mail'}</span>
            </button>
          </div>
        )}

        {/* From Account Selector */}
        {accounts.length > 0 && (
          <div className="flex items-center border-b border-slate-800 pb-2">
            <span className="w-16 text-xs text-slate-400 font-medium">De:</span>
            <select
              value={fromAccountId}
              onChange={(e) => {
                const nextId = e.target.value;
                setFromAccountId(nextId);
                setSelectedSignatureId(resolveDefaultSignatureId(nextId, accounts, signatures));
              }}
              className="flex-1 bg-slate-900 text-xs text-slate-100 focus:outline-none font-mono cursor-pointer"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id} className="bg-slate-900 text-slate-100">
                  {acc.displayName ? `${acc.displayName} <${acc.email}>` : acc.email} (
                  {(acc.incomingServer?.protocol || 'imap').toUpperCase()})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Recipient (Para + toggles Cc/CCO) — sugestões de contatos e grupos ao digitar */}
        <div ref={recipientWrapperRef} className="flex items-center border-b border-slate-800 pb-2 gap-2">
          <span className="w-16 text-xs text-slate-400 font-medium shrink-0">Para:</span>
          <RecipientInput
            value={recipient}
            onChange={setRecipient}
            contacts={contacts}
            groups={contactGroups}
            otherValues={[cc, bcc]}
            onGroupInserted={(info) => announceGroup('Para', info)}
            ariaLabel="Para"
            placeholder={recipientPlaceholder('destinatario@empresa.com (separe múltiplos com vírgula ou ;)')}
            className={recipientInputClass}
          />
          {contacts.length > 0 && (
            <select
              value=""
              onChange={(e) => pickFromList('to', e.target.value)}
              title="Adicionar contato ou grupo salvo em Para"
              className="bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 border border-slate-700 rounded px-2 py-1 focus:outline-none focus:border-brand-500 cursor-pointer max-w-[150px]"
            >
              <option value="" disabled>
                Contatos...
              </option>
              {listOptions('to')}
            </select>
          )}
          <div className="flex items-center space-x-1 shrink-0">

            <button

              type="button"

              onClick={() => setShowCc((v) => !v)}

              className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${showCc || cc.trim()

                  ? 'bg-brand-500/20 text-brand-300 border-brand-500/40'

                  : 'bg-slate-800/70 text-slate-400 hover:text-slate-200 border-slate-700/70'

                }`}

              title="Exibir/ocultar campo Com Cópia (Cc)"

            >

              Cc

            </button>

            <button

              type="button"

              onClick={() => setShowBcc((v) => !v)}

              className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${showBcc || bcc.trim()

                  ? 'bg-brand-500/20 text-brand-300 border-brand-500/40'

                  : 'bg-slate-800/70 text-slate-400 hover:text-slate-200 border-slate-700/70'

                }`}

              title="Exibir/ocultar campo Cópia Oculta (CCO)"

            >

              CCO

            </button>

          </div>
        </div>

        {/* CC */}
        {(showCc || cc.trim()) && (
          <div className="flex items-center border-b border-slate-800 pb-2 gap-2 animate-in fade-in duration-100">
            <span className="w-16 text-xs text-slate-400 font-medium shrink-0">Cc:</span>
            <RecipientInput
              value={cc}
              onChange={setCc}
              contacts={contacts}
              groups={contactGroups}
              otherValues={[recipient, bcc]}
              onGroupInserted={(info) => announceGroup('Cc', info)}
              ariaLabel="Cc"
              placeholder={recipientPlaceholder('copia@empresa.com (separe múltiplos com vírgula ou ;)')}
              className={recipientInputClass}
            />
            {contacts.length > 0 && (
              <select
                value=""
                onChange={(e) => pickFromList('cc', e.target.value)}
                title="Adicionar contato ou grupo salvo em Cc"
                className="bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 border border-slate-700 rounded px-2 py-1 focus:outline-none focus:border-brand-500 cursor-pointer max-w-[140px]"
              >
                <option value="" disabled>
                  + Cc...
                </option>
                {listOptions('cc')}
              </select>
            )}
            <button
              type="button"
              onClick={() => {
                setCc('');
                setShowCc(false);
              }}
              className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="Limpar e ocultar Cc"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* BCC / CCO */}
        {(showBcc || bcc.trim()) && (
          <div className="flex items-center border-b border-slate-800 pb-2 gap-2 animate-in fade-in duration-100">
            <span className="w-16 text-xs text-slate-400 font-medium shrink-0">CCO:</span>
            <RecipientInput
              value={bcc}
              onChange={setBcc}
              contacts={contacts}
              groups={contactGroups}
              otherValues={[recipient, cc]}
              onGroupInserted={(info) => announceGroup('CCO', info)}
              ariaLabel="CCO"
              placeholder={recipientPlaceholder('copia.oculta@empresa.com (invisível para os demais destinatários)')}
              className={recipientInputClass}
            />
            {contacts.length > 0 && (
              <select
                value=""
                onChange={(e) => pickFromList('bcc', e.target.value)}
                title="Adicionar contato ou grupo salvo em CCO"
                className="bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 border border-slate-700 rounded px-2 py-1 focus:outline-none focus:border-brand-500 cursor-pointer max-w-[140px]"
              >
                <option value="" disabled>
                  + CCO...
                </option>
                {listOptions('bcc')}
              </select>
            )}
            <button
              type="button"
              onClick={() => {
                setBcc('');
                setShowBcc(false);
              }}
              className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="Limpar e ocultar CCO"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Aviso ao incluir um grupo (quantos endereços entraram) */}
        {groupNotice && (
          <div className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-200 animate-in fade-in duration-150" role="status">
            <UsersRound className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span className="flex-1">{groupNotice}</span>
            <button type="button" onClick={() => setGroupNotice(null)} className="text-emerald-300/80 hover:text-white" aria-label="Fechar aviso">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Subject */}
        <div className="flex items-center border-b border-slate-800 pb-2">
          <span className="w-16 text-xs text-slate-400 font-medium">Assunto:</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Assunto do e-mail..."
            className="flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-600 focus:outline-none"
          />
        </div>

        {/* Barra de Recursos da Mensagem */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-slate-950/70 border border-slate-800/80">
          <div className="flex items-center space-x-2 flex-wrap gap-y-1.5">
            {/* Emojis */}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => {
                closeRichPopovers();
                setIsEmojiPickerOpen(!isEmojiPickerOpen);
                setIsSnippetPickerOpen(false);
              }}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${isEmojiPickerOpen
                  ? 'bg-brand-600 text-white border-brand-500 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                }`}
              title="Inserir emoji na mensagem"
            >
              <Smile className="w-3.5 h-3.5 text-amber-400" />
              <span>Emojis</span>
            </button>

            {/* Snippets de Resposta Rápida */}
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => {
                closeRichPopovers();
                setIsSnippetPickerOpen(!isSnippetPickerOpen);
                setIsEmojiPickerOpen(false);
              }}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${isSnippetPickerOpen
                  ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                }`}
              title="Inserir uma resposta rápida ou criar um novo modelo de texto"
            >
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              <span>Respostas rápidas ({snippets.length})</span>
            </button>

            {canUseQwenCompose && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveSelection();
                }}
                onClick={() => {
                  closeRichPopovers();
                  setIsSnippetPickerOpen(false);
                  setIsEmojiPickerOpen(false);
                  setIsAiAssistOpen((v) => !v);
                }}
                className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                  isAiAssistOpen
                    ? 'bg-brand-600 text-white border-brand-500 shadow-sm'
                    : 'bg-slate-900 text-slate-200 hover:text-white border-slate-800 hover:border-brand-500/50'
                }`}
                title="IA Local (Qwen 3 offline): gerar rascunho, revisar ou traduzir"
              >
                <Cpu className="w-3.5 h-3.5 text-brand-400" />
                <span>IA Local</span>
              </button>
            )}

            {/* Solicitação de Confirmação de Leitura (desmarcado por padrão) */}
            <button
              type="button"
              onClick={() => setTrackingEnabled((v) => !v)}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${trackingEnabled
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 shadow-sm'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border-slate-800 hover:border-slate-700'
                }`}
              title="Solicitar confirmação de leitura ao destinatário"
            >
              <CheckCheck className={`w-3.5 h-3.5 ${trackingEnabled ? 'text-sky-400' : 'text-slate-500'}`} />
              <span>Solicitar confirmação de Leitura</span>
            </button>

            {/* Anexar Arquivo */}
            <button
              type="button"
              onClick={handlePickFiles}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer ${attachments.length > 0
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                }`}
              title="Procurar arquivo no computador"
            >
              <Paperclip className={`w-3.5 h-3.5 ${attachments.length > 0 ? 'text-sky-400' : 'text-slate-300'}`} />
              <span>{attachments.length > 0 ? `Anexar Arquivo (${attachments.length})` : 'Anexar Arquivo...'}</span>
            </button>
          </div>

          {/* Priority Selector */}
          <div className="flex items-center space-x-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Prioridade:</span>
            {(['low', 'medium', 'high'] as PriorityLevel[]).map((lvl) => (
              <button
                type="button"
                key={lvl}
                onClick={() => setPriority(lvl)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-all border ${priority === lvl
                    ? lvl === 'high'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : lvl === 'medium'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-brand-500/20 text-brand-300 border-brand-500/40'
                    : 'bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300'
                  }`}
              >
                {lvl === 'high' ? 'Alta' : lvl === 'medium' ? 'Média' : 'Baixa'}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Attachments List */}
        {attachments.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-400 font-medium">
              Arquivos Anexados ({attachments.length}):
            </span>
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.path}
                  className="flex items-center space-x-1 px-2 py-1 bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 hover:border-brand-500/60 rounded-lg text-xs text-slate-200 shadow-sm transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void handleOpenAttachment(att)}
                    title={`Abrir "${att.name}" para conferir`}
                    className="flex items-center space-x-1.5 min-w-0 text-left cursor-pointer hover:text-white transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-brand-400 shrink-0" />
                    <span className="truncate max-w-[180px] font-mono text-[11px]">{att.name}</span>
                    <span className="text-[10px] text-slate-400 shrink-0">({formatFileSize(att.size)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenAttachment(att)}
                    className="ml-1 text-brand-400 hover:text-white hover:bg-brand-600/30 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                    title={`Abrir / visualizar "${att.name}"`}
                    aria-label={`Abrir / visualizar "${att.name}"`}
                  >
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.path)}
                    className="text-slate-400 hover:text-rose-400 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                    title="Remover anexo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Barra de Formatação Rich-Text WYSIWYG */}
        <div className="compose-rich-toolbar relative flex flex-nowrap items-center gap-0.5 px-1.5 py-1 rounded-xl bg-slate-950/80 border border-slate-800/90">
          <input
            ref={inlineImageInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleInlineImageFileChange}
            className="hidden"
          />

          {/* Desfazer / Refazer */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('undo')}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Desfazer (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('redo')}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Refazer (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-slate-800 mx-0.5" />

          {/* Fonte e Tamanho */}
          <select
            value={selectedFontFamily}
            onChange={(e) => {
              setSelectedFontFamily(e.target.value);
              execRichCommand('fontName', e.target.value);
            }}
            title="Família da fonte"
            className="bg-slate-900 border border-slate-800 rounded-md px-1 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-brand-500 cursor-pointer max-w-[84px] shrink-0"
          >
            {FONT_FAMILIES.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
          <select
            value={selectedFontSize}
            onChange={(e) => {
              setSelectedFontSize(e.target.value);
              execRichCommand('fontSize', e.target.value);
            }}
            title="Tamanho do texto"
            className="bg-slate-900 border border-slate-800 rounded-md px-1 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-brand-500 cursor-pointer w-[56px] shrink-0"
          >
            {FONT_SIZES.map((sz) => (
              <option key={sz.cmdValue} value={sz.cmdValue}>
                {sz.label}px
              </option>
            ))}
          </select>

          <span className="h-4 w-px bg-slate-800 mx-0.5" />

          {/* Estilos básicos */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('bold')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.bold
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Negrito (Ctrl+B)"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('italic')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.italic
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Itálico (Ctrl+I)"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('underline')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.underline
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Sublinhado (Ctrl+U)"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('strikeThrough')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.strikeThrough
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Tachado"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-slate-800 mx-0.5" />

          {/* Cor do texto */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => {
                const next = !isTextColorOpen;
                closeRichPopovers();
                setIsTextColorOpen(next);
              }}
              className={`p-1.5 rounded-lg transition-colors ${isTextColorOpen
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              title="Cor do texto"
            >
              <Palette className="w-3.5 h-3.5" />
            </button>
            {isTextColorOpen && (
              <div className="absolute left-0 top-full mt-1.5 p-2.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-40 w-44 space-y-2 animate-in fade-in">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Cor do texto
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {TEXT_COLOR_PALETTE.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        execRichCommand('foreColor', color);
                        setIsTextColorOpen(false);
                      }}
                      style={{ backgroundColor: color }}
                      className="w-5 h-5 rounded-md border border-slate-600 hover:scale-110 transition-transform"
                      title={color}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Marca-texto / Destaque */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => {
                const next = !isHighlightColorOpen;
                closeRichPopovers();
                setIsHighlightColorOpen(next);
              }}
              className={`p-1.5 rounded-lg transition-colors ${isHighlightColorOpen
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              title="Cor de destaque (marca-texto)"
            >
              <Highlighter className="w-3.5 h-3.5" />
            </button>
            {isHighlightColorOpen && (
              <div className="absolute left-0 top-full mt-1.5 p-2.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-40 w-44 space-y-2 animate-in fade-in">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Destaque
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {HIGHLIGHT_COLOR_PALETTE.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        execRichCommand('hiliteColor', color);
                        setIsHighlightColorOpen(false);
                      }}
                      style={{ backgroundColor: color }}
                      className="w-5 h-5 rounded-md border border-slate-600 hover:scale-110 transition-transform"
                      title={color}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    execRichCommand('hiliteColor', 'transparent');
                    setIsHighlightColorOpen(false);
                  }}
                  className="w-full py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 transition-colors"
                >
                  Sem destaque
                </button>
              </div>
            )}
          </div>

          <span className="h-4 w-px bg-slate-800 mx-0.5" />

          {/* Alinhamento */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('justifyLeft')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.justifyLeft
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Alinhar à esquerda"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('justifyCenter')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.justifyCenter
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Centralizar"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('justifyRight')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.justifyRight
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Alinhar à direita"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-slate-800 mx-0.5" />

          {/* Listas & Citação */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('insertUnorderedList')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.insertUnorderedList
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Lista com marcadores"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('insertOrderedList')}
            className={`p-1.5 rounded-lg transition-colors ${activeFormats.insertOrderedList
                ? 'bg-brand-600 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Lista numerada"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('formatBlock', 'BLOCKQUOTE')}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Bloco de citação"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-slate-800 mx-0.5" />

          {/* Link */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => {
                const next = !isLinkPopoverOpen;
                closeRichPopovers();
                if (next) {
                  const selText = window.getSelection()?.toString() || '';
                  setLinkText(selText);
                  setLinkUrl('');
                }
                setIsLinkPopoverOpen(next);
              }}
              className={`p-1.5 rounded-lg transition-colors ${isLinkPopoverOpen
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              title="Inserir link (URL)"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
            {isLinkPopoverOpen && (
              <div className="absolute left-0 top-full mt-1.5 p-3 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-40 w-64 space-y-2 animate-in fade-in">
                <div className="text-[11px] font-semibold text-slate-200">Inserir Hiperlink</div>
                <input
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="Texto do link (opcional)"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
                />
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInsertLink();
                    }
                  }}
                  placeholder="https://exemplo.com.br"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
                />
                <div className="flex justify-end space-x-1.5">
                  <button
                    type="button"
                    onClick={() => setIsLinkPopoverOpen(false)}
                    className="px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertLink}
                    className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-[11px] font-semibold"
                  >
                    Inserir
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Imagem Inline */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              closeRichPopovers();
              inlineImageInputRef.current?.click();
            }}
            className="p-1.5 rounded-lg text-sky-300 hover:text-white bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 transition-colors shrink-0"
            title="Inserir imagem inline no corpo do e-mail (ou cole com Ctrl+V / arraste)"
          >
            <ImageIcon className="w-3.5 h-3.5" />
          </button>

          {/* Tabela */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => {
                const next = !isTablePopoverOpen;
                closeRichPopovers();
                setIsTablePopoverOpen(next);
              }}
              className={`p-1.5 rounded-lg transition-colors ${isTablePopoverOpen
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              title="Inserir tabela"
            >
              <TableIcon className="w-3.5 h-3.5" />
            </button>
            {isTablePopoverOpen && (
              <div className="absolute right-0 top-full mt-1.5 p-3 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-40 w-56 space-y-2.5 animate-in fade-in">
                <div className="text-[11px] font-semibold text-slate-200">Inserir Tabela</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    [2, 2],
                    [3, 3],
                    [4, 3],
                    [4, 4],
                  ].map(([r, c]) => (
                    <button
                      key={`${r}x${c}`}
                      type="button"
                      onClick={() => handleInsertTable(r, c)}
                      className="py-1 rounded bg-slate-800 hover:bg-brand-600 text-[11px] text-slate-200 hover:text-white font-mono transition-colors"
                    >
                      {r}x{c}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <label className="flex-1 text-slate-400">
                    Linhas
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={tableRows}
                      onChange={(e) => setTableRows(Number(e.target.value) || 2)}
                      className="mt-0.5 w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
                    />
                  </label>
                  <label className="flex-1 text-slate-400">
                    Colunas
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={tableCols}
                      onChange={(e) => setTableCols(Number(e.target.value) || 2)}
                      className="mt-0.5 w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => handleInsertTable(tableRows, tableCols)}
                  className="w-full py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-[11px] font-semibold"
                >
                  Inserir {tableRows}x{tableCols}
                </button>
              </div>
            )}
          </div>

          {/* Linha Divisória & Limpar Formatação */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('insertHorizontalRule')}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Inserir linha divisória"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execRichCommand('removeFormat')}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Limpar formatação"
          >
            <RemoveFormatting className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Emoji Picker Popover Drawer */}
        {isEmojiPickerOpen && (
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 animate-in fade-in">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div className="flex items-center gap-1 flex-wrap">
                {EMOJI_CATEGORIES.map((cat) => (
                  <button
                    type="button"
                    key={cat.id}
                    onClick={() => setActiveEmojiCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-all ${activeEmojiCategory === cat.id
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setIsEmojiPickerOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800"
                title="Fechar painel de emojis"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-8 sm:grid-cols-12 gap-1 max-h-44 overflow-y-auto custom-scroll pr-1">
              {(EMOJI_CATEGORIES.find((c) => c.id === activeEmojiCategory) || EMOJI_CATEGORIES[0]).emojis.map(
                (emoji, idx) => (
                  <button
                    type="button"
                    key={`${activeEmojiCategory}-${idx}`}
                    onClick={() => handleInsertEmoji(emoji)}
                    className="h-8 rounded-lg hover:bg-slate-800 active:scale-95 flex items-center justify-center text-lg transition-transform cursor-pointer"
                    title={emoji}
                  >
                    {emoji}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {/* Respostas Rápidas & Templates Unificados (Topo em grade larga) */}
        {isSnippetPickerOpen && (
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 animate-in fade-in">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-1.5">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                <span>Respostas Rápidas & Templates (1 clique para inserir)</span>
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={templateCompanyVar}
                  onChange={(e) => setTemplateCompanyVar(e.target.value)}
                  placeholder="Variável {{empresa}} (opcional)"
                  className="w-44 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setIsSnippetPickerOpen(false)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Fechar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto custom-scroll">
              {snippets.map((snip) => (
                <div
                  key={snip.id}
                  className="group relative p-2.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-900/80 transition-all text-left flex flex-col justify-start gap-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const firstRec = recipient.split(/[,;]/)[0]?.trim() || '';
                      const inferredName = firstRec
                        ? (firstRec.match(/^([^<@]+)/)?.[1] || firstRec.split('@')[0])
                          .replace(/["']/g, '')
                          .trim()
                        : '';
                      const inferredCompany =
                        templateCompanyVar.trim() ||
                        (firstRec.includes('@')
                          ? firstRec.split('@')[1].replace(/>.*/, '').split('.')[0]
                          : '');
                      const vars = {
                        nome: inferredName,
                        empresa: inferredCompany,
                        email: firstRec,
                      };
                      const appliedText = applyTemplateVariables(snip.content, vars);
                      if (!subject.trim() && snip.subject) {
                        setSubject(applyTemplateVariables(snip.subject, vars));
                      }
                      handleInsertSnippet(appliedText);
                    }}
                    className="text-left flex flex-col gap-1 w-full pr-4"
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs font-semibold text-emerald-300 truncate">
                        {snip.title}
                      </span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold shrink-0">
                        {snip.category || 'Rápida'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-2">
                      {snip.content}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const saved = QuickRepliesService.saveSnippets(
                        snippets.filter((x) => x.id !== snip.id)
                      );
                      setSnippets(saved);
                    }}
                    className="absolute top-2 right-1.5 p-1 text-slate-500 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Remover resposta rápida / modelo"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-800/90 flex items-center gap-2">
              <input
                type="text"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Salvar texto atual em Respostas Rápidas (suporta {{nome}}, {{empresa}}, {{data}})..."
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                disabled={!newTemplateName.trim()}
                onClick={() => {
                  const live = getLiveEditorContent();
                  if (!live.text.trim()) return;
                  const created: QuickSnippetItem = {
                    id: `snip-${Date.now()}`,
                    title: newTemplateName.trim(),
                    category: 'Meu modelo',
                    subject: subject.trim() || undefined,
                    content: live.text.trim(),
                  };
                  const saved = QuickRepliesService.saveSnippets([created, ...snippets]);
                  setSnippets(saved);
                  setNewTemplateName('');
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold transition-colors"
              >
                Salvar modelo
              </button>
            </div>
          </div>
        )}

        {/* Editor Rich-Text + Assinatura Unificada no Corpo da Mensagem (Cor de fundo sempre fiel ao skin escolhido) */}
        <div
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
          ref={composeCanvasRef}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.dataTransfer) {
              e.dataTransfer.dropEffect = 'copy';
            }
            if (!isDragOverEditor) setIsDragOverEditor(true);
          }}
          onDragLeave={(e) => {
            if (!composeCanvasRef.current?.contains(e.relatedTarget as Node)) {
              setIsDragOverEditor(false);
            }
          }}
          onDrop={handleEditorDrop}
          onClick={(e) => {
            if (e.target === composeCanvasRef.current) {
              restoreSelection(true);
            }
          }}
          className={`compose-message-canvas relative rounded-xl p-3 border transition-all flex flex-col justify-start min-h-[256px] ${isDragOverEditor ? 'ring-2 ring-brand-500/70' : ''
            }`}
        >
          {/* Barra contextual para Imagem Inline selecionada */}
          {selectedInlineImg && (
            <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-slate-900/95 border border-brand-500/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200 z-20">
              <span className="font-semibold text-brand-300">Imagem selecionada:</span>
              <div className="flex flex-wrap items-center gap-1">
                {(['25%', '50%', '75%', '100%'] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => updateSelectedInlineImageWidth(pct)}
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-brand-600 text-slate-200 hover:text-white transition-colors"
                  >
                    {pct}
                  </button>
                ))}
                <span className="h-3.5 w-px bg-slate-700 mx-0.5" />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => alignSelectedInlineImage('left')}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700"
                  title="Alinhar imagem à esquerda"
                >
                  <AlignLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => alignSelectedInlineImage('center')}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700"
                  title="Centralizar imagem"
                >
                  <AlignCenter className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => alignSelectedInlineImage('right')}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700"
                  title="Alinhar imagem à direita"
                >
                  <AlignRight className="w-3 h-3" />
                </button>
                <span className="h-3.5 w-px bg-slate-700 mx-0.5" />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={removeSelectedInlineImage}
                  className="flex items-center space-x-1 px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/40 text-rose-300"
                  title="Remover imagem"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remover</span>
                </button>
              </div>
            </div>
          )}

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Corpo da mensagem"
            data-placeholder="Escreva sua mensagem... (cole imagens com Ctrl+V ou arraste arquivos aqui)"
            spellCheck={spellCheckEnabled}
            onInput={syncEditorFromDom}
            onClick={(e) => {
              saveSelection();
              updateActiveFormats();
              const target = e.target as HTMLElement | null;
              if (target && target.tagName === 'IMG') {
                setSelectedInlineImg(target as HTMLImageElement);
              } else {
                setSelectedInlineImg(null);
              }
            }}
            onKeyUp={() => {
              saveSelection();
              updateActiveFormats();
            }}
            onMouseUp={() => {
              saveSelection();
              updateActiveFormats();
            }}
            onPaste={handleEditorPaste}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                if (effectiveConfirmations.askBeforeSendOnCtrlEnter) {
                  if (!window.confirm('Deseja enviar esta mensagem agora (Ctrl+Enter)?')) {
                    return;
                  }
                }
                void handleSubmit(e as unknown as React.FormEvent);
                return;
              }
              if (e.key === 'Tab') {
                const sel = window.getSelection();
                const anchorNode = sel?.anchorNode;
                const anchorEl =
                  anchorNode instanceof HTMLElement ? anchorNode : anchorNode?.parentElement;
                const cell = anchorEl?.closest('td, th') as HTMLTableCellElement | null;
                const table = cell?.closest('table');
                if (cell && table) {
                  e.preventDefault();
                  const cells = Array.from(table.querySelectorAll('th, td'));
                  const idx = cells.indexOf(cell);
                  const nextCell = cells[e.shiftKey ? idx - 1 : idx + 1] as HTMLElement | undefined;
                  if (nextCell) {
                    const range = document.createRange();
                    range.selectNodeContents(nextCell);
                    range.collapse(false);
                    sel?.removeAllRanges();
                    sel?.addRange(range);
                  }
                  return;
                }
                e.preventDefault();
                document.execCommand('insertText', false, '    ');
                syncEditorFromDom();
              }
            }}
            style={{
              backgroundColor: 'transparent',
              color: 'var(--text-primary)',
            }}
            className={`compose-message-field compose-rich-editor w-full bg-transparent border-0 text-xs focus:outline-none font-sans leading-relaxed ${signatureDisplayHtml ? 'min-h-[24px]' : 'flex-1 min-h-[225px]'
              }`}
          />

          {signatureDisplayHtml && (
            <div
              ref={signaturePreviewRef}
              onMouseDown={signaturePos ? startDragSignature : undefined}
              onDragStart={(e) => e.preventDefault()}
              style={{
                color: 'var(--text-primary)',
                ...(signaturePos
                  ? { position: 'absolute', left: signaturePos.x, top: signaturePos.y, cursor: isDraggingSignature ? 'grabbing' : 'grab' }
                  : {}),
              }}
              className="mt-1.5 text-xs select-none max-w-full shrink-0 z-10 [&_img]:pointer-events-none"
              dangerouslySetInnerHTML={{ __html: signatureDisplayHtml }}
            />
          )}
          {isDraggingSignature && <div className="fixed inset-0 z-50 cursor-grabbing" />}
        </div>

        {/* Mensagem Recebida (visível para consulta e citação durante Responder / Responder a Todos) */}
        {replyContext && (
          <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 overflow-hidden shrink-0">
            <div className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-900/70 border-b border-slate-800/80">
              <button
                type="button"
                onClick={() => setIsOriginalExpanded((v) => !v)}
                className="flex items-center space-x-2 min-w-0 text-left text-xs text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                {isOriginalExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <MailOpen className="w-3.5 h-3.5 text-brand-400 shrink-0" />
                <span className="font-semibold shrink-0">
                  {replyMode === 'forward' ? 'Mensagem original' : 'Mensagem recebida'}
                </span>
                <span className="text-[11px] text-slate-400 truncate">
                  — {replyContext.sender}
                  {replyContext.dateLabel ? ` (${replyContext.dateLabel})` : ''}
                </span>
              </button>

              <label
                onClick={(e) => e.stopPropagation()}
                className="flex items-center space-x-1.5 text-[11px] text-slate-300 cursor-pointer shrink-0 select-none"
              >
                <input
                  type="checkbox"
                  checked={includeOriginalInSend}
                  onChange={(e) => setIncludeOriginalInSend(e.target.checked)}
                  className="rounded border-slate-600 accent-brand-500 cursor-pointer"
                />
                <span>
                  {replyMode === 'forward' ? 'Incluir mensagem encaminhada' : 'Incluir na resposta'}
                </span>
              </label>
            </div>

            {isOriginalExpanded && (
              <div>
                <div className="px-3 py-2 text-[11px] text-slate-400 border-b border-slate-800/60 space-y-0.5 bg-slate-950/40 select-text">
                  <div className="truncate">
                    <span className="text-slate-500">De:</span>{' '}
                    <span className="text-slate-300 font-medium">
                      {replyContext.sender}
                      {replyContext.senderEmail &&
                      replyContext.senderEmail.toLowerCase() !== replyContext.sender.toLowerCase()
                        ? ` <${replyContext.senderEmail}>`
                        : ''}
                    </span>
                  </div>
                  {replyContext.recipient && (
                    <div className="truncate">
                      <span className="text-slate-500">Para:</span>{' '}
                      <span className="text-slate-300">{replyContext.recipient}</span>
                    </div>
                  )}
                  {replyContext.cc && (
                    <div className="truncate">
                      <span className="text-slate-500">Cc:</span>{' '}
                      <span className="text-slate-300">{replyContext.cc}</span>
                    </div>
                  )}
                  <div className="truncate">
                    <span className="text-slate-500">Assunto:</span>{' '}
                    <span className="text-slate-300">{replyContext.subject}</span>
                    {replyContext.dateLabel && (
                      <>
                        {' '}
                        <span className="text-slate-600">•</span>{' '}
                        <span className="text-slate-500">Data:</span>{' '}
                        <span className="text-slate-300">{replyContext.dateLabel}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-3 max-h-[260px] overflow-y-auto custom-scroll select-text">
                  <div className="border-l-2 border-brand-500/40 pl-3">
                    {sanitizedReplyHtml ? (
                      <div
                        style={{ backgroundColor: '#FFFFFF', color: '#000000' }}
                        className="email-body-sanitized text-xs leading-relaxed font-sans rounded-lg overflow-x-auto border border-slate-800/80 p-3"
                        dangerouslySetInnerHTML={{ __html: sanitizedReplyHtml }}
                      />
                    ) : (
                      <div
                        style={{ backgroundColor: '#FFFFFF', color: '#000000' }}
                        className="email-body-sanitized text-xs leading-relaxed whitespace-pre-wrap font-sans rounded-lg border border-slate-800/80 p-3"
                      >
                        {replyContext.body || '(Mensagem sem conteúdo de texto)'}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Anexos Inteligentes: Downloads Recentes */}
        {recentDownloads.length > 0 && (
          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center space-x-1.5 font-medium text-slate-300">
                <Download className="w-3.5 h-3.5 text-brand-400" />
                <span>Anexos Inteligentes (Arquivos Recentes em Downloads):</span>
              </span>
              <span className="text-[10px] text-slate-500 font-mono">1 clique para anexar</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              {recentDownloads.slice(0, 8).map((file) => {
                const isAttached = attachments.some((a) => a.path === file.path);
                return (
                  <div
                    key={file.path}
                    role="button"
                    tabIndex={isAttached ? -1 : 0}
                    aria-disabled={isAttached}
                    onClick={() => {
                      if (!isAttached) handleAddRecentDownload(file);
                    }}
                    onKeyDown={(e) => {
                      if (!isAttached && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleAddRecentDownload(file);
                      }
                    }}
                    title={`${file.name} (${formatFileSize(file.size)})`}
                    className={`min-w-0 flex items-center space-x-1 px-2 py-1 rounded-lg text-[11px] transition-all border ${isAttached
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 opacity-70 cursor-default'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-700/80 hover:border-brand-500/50 cursor-pointer'
                      }`}
                  >
                    <Plus className="w-3 h-3 text-brand-400 shrink-0" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleOpenAttachment(file);
                      }}
                      className="text-brand-400 hover:text-white hover:bg-brand-600/30 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                      title={`Abrir / visualizar "${file.name}"`}
                      aria-label={`Abrir / visualizar "${file.name}"`}
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    <span className="truncate font-mono">{file.name}</span>
                    <span className="text-[9px] text-slate-500 font-mono shrink-0">({formatFileSize(file.size)})</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800 shrink-0">
          <div className="flex items-center space-x-2">
            {/* Assistente IA no Editor */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsSchedulePickerOpen(false);
                  setIsAiAssistOpen((v) => !v);
                }}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors border ${isAiAssistOpen
                    ? 'bg-fuchsia-600/20 text-fuchsia-300 border-fuchsia-500/50'
                    : 'text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 border-slate-700/60'
                  }`}
                title="Assistente IA: gerar rascunho, melhorar tom ou encurtar mensagem"
              >
                <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                <span className="hidden sm:inline">IA</span>
              </button>

              {isAiAssistOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 z-50 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-brand-300 uppercase tracking-wider flex items-center gap-1.5">
                      {canUseQwenCompose ? <Cpu className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>{canUseQwenCompose ? 'IA Local Offline (Qwen 3 1.7B)' : 'Assistente de Redação IA'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (aiGenerating && aiRequestIdRef.current) {
                          void window.electronAPI?.localAiCancelGenerate?.(aiRequestIdRef.current);
                        }
                        setIsAiAssistOpen(false);
                      }}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && aiPrompt.trim() && !aiGenerating) {
                          e.preventDefault();
                          void runLocalAiCompose({
                            task: 'compose_draft',
                            prompt: aiPrompt,
                            fallbackAction: 'generate',
                          });
                        }
                      }}
                      placeholder="Descreva o que responder (ex.: confirmar entrega sexta)"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-200 focus:outline-none focus:border-brand-500"
                    />
                    <button
                      type="button"
                      disabled={aiGenerating}
                      onClick={() =>
                        void runLocalAiCompose({
                          task: 'compose_draft',
                          prompt: aiPrompt,
                          fallbackAction: 'generate',
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      {aiGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                      <span>Gerar</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>Tom:</span>
                    <select
                      value={aiToneOverride}
                      onChange={(e) => setAiToneOverride(e.target.value as any)}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200 focus:outline-none"
                    >
                      <option value="corporate">Corporativo</option>
                      <option value="formal">Formal</option>
                      <option value="concise">Direto / Objetivo</option>
                      <option value="friendly">Cordial</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-800">
                    {(
                      [
                        { id: 'grammar', fallback: 'polish', label: 'Corrigir português' },
                        { id: 'formal', fallback: 'formal', label: 'Mais formal' },
                        { id: 'friendly', fallback: 'friendly', label: 'Mais cordial' },
                        { id: 'concise', fallback: 'shorter', label: 'Encurtar texto' },
                      ] as const
                    ).map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        disabled={aiGenerating}
                        onClick={() =>
                          void runLocalAiCompose({
                            task: 'compose_rewrite',
                            rewriteMode: act.id,
                            fallbackAction: act.fallback,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-[11px] font-medium text-left transition-colors"
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>

                  {canUseQwenCompose && (localAiSettings?.useOfflineTranslation ?? true) && (
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
                      <Languages className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <select
                        value={aiTranslateTarget}
                        onChange={(e) => setAiTranslateTarget(e.target.value as 'en' | 'es' | 'pt')}
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200 focus:outline-none"
                      >
                        <option value="en">Traduzir para Inglês</option>
                        <option value="es">Traduzir para Espanhol</option>
                        <option value="pt">Traduzir para Português</option>
                      </select>
                      <button
                        type="button"
                        disabled={aiGenerating}
                        onClick={() =>
                          void runLocalAiCompose({
                            task: 'translate',
                            targetLang: aiTranslateTarget,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/40 text-sky-200 text-[11px] font-semibold"
                      >
                        Traduzir
                      </button>
                    </div>
                  )}

                  {aiErrorText && (
                    <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/35 text-[11px] text-rose-200">
                      {aiErrorText}
                    </div>
                  )}

                  {(aiGenerating || aiPreviewText) && (
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
                        <span>{aiGenerating ? 'Gerando localmente...' : 'Prévia gerada'}</span>
                        {aiGenerating && (
                          <button
                            type="button"
                            onClick={() => {
                              if (aiRequestIdRef.current) {
                                void window.electronAPI?.localAiCancelGenerate?.(aiRequestIdRef.current);
                              }
                            }}
                            className="text-rose-300 hover:text-rose-200 underline"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                      <div className="max-h-36 overflow-y-auto text-[11px] text-slate-200 whitespace-pre-wrap leading-relaxed custom-scroll">
                        {aiPreviewText || 'Carregando resposta...'}
                      </div>
                      {!aiGenerating && aiPreviewText.trim() && (
                        <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-800">
                          <button
                            type="button"
                            onClick={() => applyAiPreview('insert')}
                            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold"
                          >
                            Inserir no cursor
                          </button>
                          <button
                            type="button"
                            onClick={() => applyAiPreview('replace')}
                            className="px-2.5 py-1 rounded-md bg-brand-600 hover:bg-brand-500 text-white text-[11px] font-semibold"
                          >
                            Substituir texto
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* OpenPGP Criptografar & Assinar */}
            <button
              type="button"
              onClick={() => setPgpEncryptEnabled((v) => !v)}
              className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs transition-colors border ${pgpEncryptEnabled
                  ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/50 font-semibold'
                  : 'text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 border-slate-700/60'
                }`}
              title="Criptografar ponta-a-ponta com OpenPGP (requer chave pública do destinatário)"
            >
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden md:inline">PGP</span>
            </button>

            <button
              type="button"
              onClick={() => setPgpSignEnabled((v) => !v)}
              className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs transition-colors border ${pgpSignEnabled
                  ? 'bg-sky-600/20 text-sky-300 border-sky-500/50 font-semibold'
                  : 'text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 border-slate-700/60'
                }`}
              title="Assinar digitalmente com sua chave privada OpenPGP"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline">Assinar</span>
            </button>

            {pgpSignEnabled && findOwnKeyByEmail(currentAccount?.email)?.hasPassphrase && (
              <input
                type="password"
                value={pgpPassphraseInput}
                onChange={(e) => setPgpPassphraseInput(e.target.value)}
                placeholder="Senha PGP"
                className="w-24 px-2 py-1.5 rounded-lg bg-slate-950 border border-sky-500/40 text-[11px] text-slate-200 focus:outline-none"
              />
            )}

            {/* S/MIME X.509 (.p12 / .pfx) */}
            <button
              type="button"
              onClick={() =>
                setSmimeMode((prev) =>
                  prev === 'none' ? 'sign' : prev === 'sign' ? 'encrypt' : 'none'
                )
              }
              className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs transition-colors border ${smimeMode !== 'none'
                  ? 'bg-violet-600/20 text-violet-300 border-violet-500/50 font-semibold'
                  : 'text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 border-slate-700/60'
                }`}
              title="Alternar S/MIME X.509: Desativado → Assinar S/MIME → Criptografar S/MIME"
            >
              <Award className="w-3.5 h-3.5 text-violet-400" />
              <span className="hidden md:inline">
                {smimeMode === 'none'
                  ? 'S/MIME'
                  : smimeMode === 'sign'
                    ? 'S/MIME: Assinar'
                    : 'S/MIME: Cripto'}
              </span>
            </button>
          </div>

          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs text-slate-400 hover:text-slate-200 transition-colors"
            >
              Descartar
            </button>

            {/* Botão Agendar Envio (Send Later) */}
            <div className="relative">
              <button
                type="button"
                disabled={isSending}
                onClick={() => {
                  setIsSchedulePickerOpen((v) => !v);
                }}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-colors disabled:opacity-50"
                title="Agendar envio para data/hora futura (Send Later)"
              >
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Agendar</span>
              </button>

              {isSchedulePickerOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3 z-50 space-y-2.5 animate-in fade-in">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Agendar Envio (Send Later)
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleScheduleSend(Date.now() + 3600 * 1000)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex justify-between"
                    >
                      <span>Em 1 hora</span>
                      <span className="text-slate-400 text-[11px]">
                        {new Date(Date.now() + 3600 * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 1);
                        d.setHours(9, 0, 0, 0);
                        handleScheduleSend(d.getTime());
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex justify-between"
                    >
                      <span>Amanhã de manhã</span>
                      <span className="text-slate-400 text-[11px]">09:00</span>
                    </button>
                  </div>
                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <input
                      type="datetime-local"
                      value={scheduledDateTime}
                      onChange={(e) => setScheduledDateTime(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      disabled={!scheduledDateTime}
                      onClick={() => {
                        const ts = new Date(scheduledDateTime).getTime();
                        if (!isNaN(ts)) handleScheduleSend(ts);
                      }}
                      className="w-full py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors"
                    >
                      Confirmar Agendamento
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSending}
              className="flex items-center space-x-2 px-5 py-2 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-medium text-xs rounded-xl shadow-lg shadow-brand-600/30 transition-all disabled:opacity-50 active:scale-98"
            >
              {isSending ? (
                <>
                  <EmailSending size={18} primaryColor="#ffffff" secondaryColor="#93c5fd" />
                  <span>Despachando...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar E-mail</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </FloatingWindowShell>
  );
};
