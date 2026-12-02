import React from 'react';

/**
 * Ícones preenchidos da barra de ações do e-mail (desenho próprio do Anectta MAIL).
 * A cor principal vem de `currentColor` (a cor da ação); os detalhes internos são brancos,
 * então funcionam igual nos temas claro e escuro.
 */
type IconProps = { className?: string };

const Svg: React.FC<React.PropsWithChildren<IconProps>> = ({ className, children }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
    {children}
  </svg>
);

const W = '#ffffff';

export const FilledArchive: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2" y="3" width="20" height="5.5" rx="1.6" fill="currentColor" />
    <path d="M3.6 10h16.8v8.4A2.6 2.6 0 0 1 17.8 21H6.2a2.6 2.6 0 0 1-2.6-2.6V10Z" fill="currentColor" />
    <path d="M9.5 13.6h5" stroke={W} strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

export const FilledTrash: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path d="M9 3.2c0-.7.5-1.2 1.2-1.2h3.6c.7 0 1.2.5 1.2 1.2V4.5H9V3.2Z" fill="currentColor" />
    <rect x="3" y="4.5" width="18" height="2.8" rx="1.4" fill="currentColor" />
    <path d="M5 8.8h14l-1 10.4A2.4 2.4 0 0 1 15.6 21.4H8.4A2.4 2.4 0 0 1 6 19.2L5 8.8Z" fill="currentColor" />
    <path d="M10 12v5.6M14 12v5.6" stroke={W} strokeWidth="1.9" strokeLinecap="round" />
  </Svg>
);

export const FilledPrinter: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path d="M6.5 3.5A1.5 1.5 0 0 1 8 2h8a1.5 1.5 0 0 1 1.5 1.5V7h-11V3.5Z" fill="currentColor" />
    <rect x="2" y="8" width="20" height="9.5" rx="2.6" fill="currentColor" />
    <rect x="6.6" y="13.2" width="10.8" height="8.3" rx="1.3" fill={W} stroke="currentColor" strokeWidth="1.6" />
    <circle cx="18" cy="11.2" r="1.1" fill={W} />
  </Svg>
);

export const FilledOctagonAlert: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M8.2 2h7.6c.5 0 1 .2 1.4.6l4.2 4.2c.4.4.6.9.6 1.4v7.6c0 .5-.2 1-.6 1.4l-4.2 4.2c-.4.4-.9.6-1.4.6H8.2c-.5 0-1-.2-1.4-.6l-4.2-4.2c-.4-.4-.6-.9-.6-1.4V8.2c0-.5.2-1 .6-1.4l4.2-4.2C7.2 2.2 7.7 2 8.2 2Z"
      fill="currentColor"
    />
    <path d="M12 7v6" stroke={W} strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="12" cy="16.6" r="1.35" fill={W} />
  </Svg>
);

export const FilledCheckCircle: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <circle cx="12" cy="12" r="10" fill="currentColor" />
    <path d="m7.6 12.3 3 3 5.9-6.2" stroke={W} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const FilledClock: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <circle cx="12" cy="12" r="10" fill="currentColor" />
    <path d="M12 6.8V12l3.4 2.2" stroke="#1f2937" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const FilledBellRing: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M12 3.2a5.6 5.6 0 0 0-5.6 5.6v3.6c0 .9-.3 1.7-.9 2.4l-.9 1.1c-.5.6-.1 1.6.7 1.6h13.4c.8 0 1.2-1 .7-1.6l-.9-1.1a3.7 3.7 0 0 1-.9-2.4V8.8A5.6 5.6 0 0 0 12 3.2Z"
      fill="currentColor"
    />
    <path d="M9.8 19.6a2.4 2.4 0 0 0 4.4 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M2.6 8.2a8.7 8.7 0 0 1 2.2-4.4M21.4 8.2a8.7 8.7 0 0 0-2.2-4.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
  </Svg>
);

export const FilledCheckSquare: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.5" y="2.5" width="19" height="19" rx="4.2" fill="currentColor" />
    <path d="m7.4 12.3 3 3 6.2-6.4" stroke={W} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const FilledPanelRight: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.5" y="3" width="19" height="18" rx="3.4" fill="currentColor" />
    <path d="M15 3.8v16.4" stroke="#1f2937" strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

/**
 * Tarefa: prancheta preenchida com lista de checagem (dois itens feitos e um a fazer).
 */
export const TaskChecklistIcon: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="4" y="4.2" width="16" height="17.8" rx="2.4" fill="currentColor" />
    <rect x="8.2" y="2" width="7.6" height="3.8" rx="1.3" fill={W} stroke="currentColor" strokeWidth="1.4" />
    <g stroke={W} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="m7.3 10.3 1.2 1.2 2.2-2.3" />
      <path d="m7.3 14.5 1.2 1.2 2.2-2.3" />
      <rect x="7.3" y="17.1" width="3.2" height="3.2" rx="0.7" strokeWidth="1.4" />
      <path d="M13 10.4h3.8M13 14.6h3.8M13 18.8h3.8" />
    </g>
  </Svg>
);

export const FilledReply: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M10.5 7.5V4.4c0-.7-.8-1-1.3-.6L2.7 9.6c-.5.4-.5 1.1 0 1.5l6.5 5.8c.5.4 1.3.1 1.3-.6v-3.2c4.4 0 7.4 1.4 9.5 4.8.3.5 1.1.2 1-.4-.8-5.9-4.5-10-10.5-10Z"
      fill="currentColor"
    />
  </Svg>
);

export const FilledReplyAll: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M7.6 5.2a.9.9 0 0 0-1.5-.7L1.5 8.7c-.4.4-.4 1.1 0 1.5l4.6 4.2a.9.9 0 0 0 1.5-.7v-1.7L4.7 9.5l2.9-2.6V5.2Z"
      fill="currentColor"
    />
    <path
      d="M12.8 7.5V4.5c0-.7-.8-1-1.3-.6L5.6 9.2c-.5.4-.5 1.1 0 1.5l5.9 5.3c.5.4 1.3.1 1.3-.6v-2.9c3.8 0 6.5 1.4 8.3 4.5.3.5 1.1.2 1-.4-.8-5.4-4-9.1-9.3-9.1Z"
      fill="currentColor"
    />
  </Svg>
);

export const FilledForward: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M13.5 7.5V4.4c0-.7.8-1 1.3-.6l6.5 5.8c.5.4.5 1.1 0 1.5l-6.5 5.8c-.5.4-1.3.1-1.3-.6v-3.2c-4.4 0-7.4 1.4-9.5 4.8-.3.5-1.1.2-1-.4.8-5.9 4.5-10 10.5-10Z"
      fill="currentColor"
    />
  </Svg>
);

export const FilledArrowLeft: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M11.3 4.3a1.2 1.2 0 0 0-1.7 0l-6.7 6.8a1.2 1.2 0 0 0 0 1.8l6.7 6.8a1.2 1.2 0 0 0 1.7 0l1-1a1.2 1.2 0 0 0 0-1.7l-3.1-3.1h10.3c.7 0 1.2-.5 1.2-1.2v-1.4c0-.7-.5-1.2-1.2-1.2H9.2L12.3 7a1.2 1.2 0 0 0 0-1.7l-1-1Z"
      fill="currentColor"
    />
  </Svg>
);

export const FilledLanguages: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.2" y="2.5" width="12.6" height="12.6" rx="2.8" fill="currentColor" />
    <path
      d="M5.2 6.3h6.6M8.5 5v1.3M6.3 6.3c.3 2.5 1.8 4.4 4.2 5.4M10.7 6.3c-.4 2.4-1.9 4.3-4.4 5.4"
      stroke={W}
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x="9.2" y="9.2" width="12.6" height="12.3" rx="2.8" fill="currentColor" stroke={W} strokeWidth="1.4" />
    <path
      d="M12.7 18.7 15.5 12l2.8 6.7M13.6 16.8h3.8"
      stroke={W}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledUserPlus: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <circle cx="9.2" cy="7.2" r="4" fill="currentColor" />
    <path
      d="M2.4 19.6c0-3.3 3-5.6 6.8-5.6s6.8 2.3 6.8 5.6c0 .8-.6 1.4-1.4 1.4H3.8c-.8 0-1.4-.6-1.4-1.4Z"
      fill="currentColor"
    />
    <path d="M18.6 8.2v6M15.6 11.2h6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
  </Svg>
);

export const FilledUserCheck: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <circle cx="9.2" cy="7.2" r="4" fill="currentColor" />
    <path
      d="M2.4 19.6c0-3.3 3-5.6 6.8-5.6s6.8 2.3 6.8 5.6c0 .8-.6 1.4-1.4 1.4H3.8c-.8 0-1.4-.6-1.4-1.4Z"
      fill="currentColor"
    />
    <path
      d="m15.3 11.5 2 2 4.1-4.3"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledClipboardPlus: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="4" y="4.2" width="16" height="17.8" rx="2.4" fill="currentColor" />
    <rect x="8.2" y="2" width="7.6" height="3.8" rx="1.3" fill={W} stroke="currentColor" strokeWidth="1.4" />
    <path d="M12 10.2v6.4M8.8 13.4h6.4" stroke={W} strokeWidth="2.2" strokeLinecap="round" />
  </Svg>
);

export const FilledTrophy: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M6.8 3.2h10.4v6.1a5.2 5.2 0 0 1-10.4 0V3.2Z"
      fill="currentColor"
    />
    <path
      d="M6.8 4.8H4.5a1.8 1.8 0 0 0-1.8 1.8v1.2a3.3 3.3 0 0 0 3.3 3.3h1M17.2 4.8h2.3a1.8 1.8 0 0 1 1.8 1.8v1.2a3.3 3.3 0 0 1-3.3 3.3h-1"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <rect x="10.4" y="13.8" width="3.2" height="4.2" fill="currentColor" />
    <rect x="7" y="17.8" width="10" height="3" rx="1.2" fill="currentColor" />
  </Svg>
);

export const FilledBookOpen: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M2.2 5.2c0-.9.8-1.6 1.7-1.5 2.7.2 5.4 1.1 7.3 2.5v13.8c-2-1.2-4.6-1.9-7.4-2-.9 0-1.6-.8-1.6-1.7V5.2ZM21.8 5.2c0-.9-.8-1.6-1.7-1.5-2.7.2-5.4 1.1-7.3 2.5v13.8c2-1.2 4.6-1.9 7.4-2 .9 0 1.6-.8 1.6-1.7V5.2Z"
      fill="currentColor"
    />
    <path d="M5.2 8.4h3.5M5.2 11.8h3.5M15.3 8.4h3.5M15.3 11.8h3.5" stroke={W} strokeWidth="1.6" strokeLinecap="round" />
  </Svg>
);

export const FilledTag: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M3.6 2.6h7.2c.6 0 1.2.2 1.6.7l8.2 8.2c.9.9.9 2.3 0 3.2l-5.9 5.9c-.9.9-2.3.9-3.2 0L3.3 12.4c-.4-.4-.7-1-.7-1.6V3.6c0-.6.4-1 1-1Z"
      fill="currentColor"
    />
    <circle cx="7.4" cy="7.4" r="1.7" fill={W} />
  </Svg>
);

export const FilledShieldCheck: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M12 2.2 4.2 5.4v5.7c0 5 3.3 9.4 7.8 10.8 4.5-1.4 7.8-5.8 7.8-10.8V5.4L12 2.2Z"
      fill="currentColor"
    />
    <path
      d="m8.4 12.2 2.5 2.5 4.9-5.1"
      stroke={W}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledFileDown: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M6.2 2.2h7.6l5.4 5.4v12.2a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 19.8V4.4a2.2 2.2 0 0 1 2.2-2.2Z"
      fill="currentColor"
    />
    <path d="M13.6 2.4v4.4c0 .7.5 1.2 1.2 1.2h4.2" fill={W} fillOpacity="0.32" />
    <path
      d="M12 10.6v6.2M9.2 14.3l2.8 2.8 2.8-2.8"
      stroke={W}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledExternalLink: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.6" y="4.2" width="17.2" height="17.2" rx="3.4" fill="currentColor" />
    <path
      d="M14.2 6.8h3.4v3.4M17.4 7l-6.6 6.6"
      stroke={W}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledMaximize: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.6" y="2.6" width="18.8" height="18.8" rx="3.6" fill="currentColor" />
    <path
      d="M14.2 6.4h3.4v3.4M17.4 6.6l-4 4M9.8 17.6H6.4v-3.4M6.6 17.4l4-4"
      stroke={W}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledEye: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M2.1 12C3.9 7.8 7.6 5.2 12 5.2S20.1 7.8 21.9 12c-1.8 4.2-5.5 6.8-9.9 6.8S3.9 16.2 2.1 12Z"
      fill="currentColor"
    />
    <circle cx="12" cy="12" r="3.4" fill={W} />
    <circle cx="12" cy="12" r="1.7" fill="currentColor" />
  </Svg>
);

export const FilledMailOpen: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M3.2 8.4 10.9 3.4a2 2 0 0 1 2.2 0l7.7 5c.6.4.9 1 .9 1.7v8.6a2.3 2.3 0 0 1-2.3 2.3H4.6a2.3 2.3 0 0 1-2.3-2.3v-8.6c0-.7.3-1.3.9-1.7Z"
      fill="currentColor"
    />
    <path
      d="m4.2 9.6 7.8 5 7.8-5"
      stroke={W}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledFolderInput: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M2.6 6a2.4 2.4 0 0 1 2.4-2.4h4.3c.7 0 1.3.3 1.7.9l1.1 1.4H19a2.4 2.4 0 0 1 2.4 2.4v9.3A2.4 2.4 0 0 1 19 20H5a2.4 2.4 0 0 1-2.4-2.4V6Z"
      fill="currentColor"
    />
    <path
      d="M7.5 13h7.8M12.6 10.2 15.5 13l-2.9 2.8"
      stroke={W}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const FilledMailX: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.2" y="4.5" width="17.6" height="13.2" rx="2.4" fill="currentColor" />
    <path
      d="m4 6.7 7 4.9 7-4.9"
      stroke={W}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="18.2" cy="17.2" r="4.4" fill="currentColor" stroke={W} strokeWidth="1.3" />
    <path
      d="m16.5 15.5 3.4 3.4M19.9 15.5l-3.4 3.4"
      stroke={W}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </Svg>
);

export const FilledFilter: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M3.2 4.2h17.6c.9 0 1.4 1.1.8 1.8l-6.8 7.8v5.1c0 .6-.3 1.1-.9 1.3l-2.6 1.1c-.8.3-1.7-.3-1.7-1.1v-6.4L2.4 6c-.6-.7-.1-1.8.8-1.8Z"
      fill="currentColor"
    />
  </Svg>
);

export const FilledBan: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <circle cx="12" cy="12" r="9.6" fill="currentColor" />
    <path d="M6.4 6.4 17.6 17.6" stroke={W} strokeWidth="2.6" strokeLinecap="round" />
  </Svg>
);

export const FilledAlarmClock: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <circle cx="12" cy="13" r="8.2" fill="currentColor" />
    <path
      d="M4.2 5.4 7 3M19.8 5.4 17 3M6.2 19.6l-1.4 1.6M17.8 19.6l1.4 1.6"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path d="M12 8.8V13l2.9 1.9" stroke={W} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const FilledSend: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M21.2 3.1a1 1 0 0 1 .4 1.1l-6.6 17.1c-.3.8-1.4.9-1.8.1l-3.4-6.1-6.1-3.4c-.8-.4-.7-1.5.1-1.8L20.9 3a1 1 0 0 1 .3.1Z"
      fill="currentColor"
    />
    <path d="M21 3.4 9.9 14.5" stroke={W} strokeWidth="1.9" strokeLinecap="round" />
  </Svg>
);

export const FilledMessageQuestion: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M4.6 3.5h14.8A2.6 2.6 0 0 1 22 6.1v9.8a2.6 2.6 0 0 1-2.6 2.6H9.8l-4.5 3.4c-.6.4-1.3 0-1.3-.7v-2.7A2.5 2.5 0 0 1 2 16V6.1a2.6 2.6 0 0 1 2.6-2.6Z"
      fill="currentColor"
    />
    <path
      d="M9.7 9.1a2.3 2.3 0 0 1 4.5.6c0 1.4-2.2 1.7-2.2 3"
      stroke={W}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <circle cx="12" cy="15.7" r="1.2" fill={W} />
  </Svg>
);

export const FilledStar: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M12 2.4c.4 0 .8.2 1 .6l2.4 4.9 5.4.8c.9.1 1.2 1.2.6 1.8l-3.9 3.8.9 5.4c.1.9-.8 1.5-1.6 1.1L12 18.2l-4.8 2.6c-.8.4-1.7-.2-1.6-1.1l.9-5.4-3.9-3.8c-.6-.6-.3-1.7.6-1.8l5.4-.8L11 3c.2-.4.6-.6 1-.6Z"
      fill="currentColor"
    />
  </Svg>
);

export const FilledNewspaper: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.5" y="3.5" width="19" height="17" rx="2.6" fill="currentColor" />
    <rect x="5.5" y="6.8" width="6.2" height="5.2" rx="1" fill={W} />
    <path d="M13.8 7.8h4.7M13.8 11h4.7M5.5 14.8h13M5.5 17.6h9.5" stroke={W} strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
);

export const FilledReceipt: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M5 3.6A1.6 1.6 0 0 1 6.6 2h10.8A1.6 1.6 0 0 1 19 3.6v17.6l-2.3-1.5-2.3 1.5-2.4-1.5-2.4 1.5-2.3-1.5L5 21.2V3.6Z"
      fill="currentColor"
    />
    <path d="M8.5 7.4h7M8.5 11.2h7M8.5 15h4.5" stroke={W} strokeWidth="1.9" strokeLinecap="round" />
  </Svg>
);

export const FilledCalendarClock: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <rect x="2.5" y="4.5" width="16" height="15.5" rx="2.5" fill="currentColor" />
    <path d="M7 2.5v3.2M14 2.5v3.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M5.5 9.5h10" stroke={W} strokeWidth="1.7" strokeLinecap="round" />
    <circle cx="17" cy="17" r="5" fill={W} stroke="currentColor" strokeWidth="1.6" />
    <path d="M17 14.6V17l1.6 1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const FilledSparkles: React.FC<IconProps> = ({ className }) => (
  <Svg className={className}>
    <path
      d="M11.2 2.4c.3-.8 1.3-.8 1.6 0l1.5 4.4 4.4 1.5c.8.3.8 1.3 0 1.6l-4.4 1.5-1.5 4.4c-.3.8-1.3.8-1.6 0l-1.5-4.4-4.4-1.5c-.8-.3-.8-1.3 0-1.6l4.4-1.5 1.5-4.4Z"
      fill="currentColor"
    />
    <path
      d="M18.6 14.5c.2-.5.8-.5 1 0l.6 1.7 1.7.6c.5.2.5.8 0 1l-1.7.6-.6 1.7c-.2.5-.8.5-1 0l-.6-1.7-1.7-.6c-.5-.2-.5-.8 0-1l1.7-.6.6-1.7Z"
      fill="currentColor"
    />
    <circle cx="5.2" cy="17.8" r="1.7" fill="currentColor" />
  </Svg>
);
