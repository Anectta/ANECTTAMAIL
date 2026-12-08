import React, { useEffect } from 'react';
import { EmailItem } from '@/types/email';
import { EmailView } from './EmailView';
import { FloatingWindowShell } from './FloatingWindowShell';
import { FilledMailOpen } from './ActionIcons';

interface EmailReaderModalProps {
  isOpen: boolean;
  email: EmailItem | null;
  onClose: () => void;
  isMinimized?: boolean;
  onMinimizedChange?: (minimized: boolean) => void;
  onFocus?: () => void;
  zIndex?: number;
  minimizedOffsetRight?: number;
  onArchive: (id?: string) => void;
  onSnooze: (id?: string) => void;
  onDelete: (id?: string) => void;
  onReply: (email: EmailItem) => void;
  onReplyAll?: (email: EmailItem) => void;
  onForward?: (email: EmailItem) => void;
  onAddContact?: (contact: { name: string; email: string }) => void;
  isSenderSaved?: boolean;
  onSendReadReceipt?: (email: EmailItem) => Promise<void> | void;
  blockExternalImages?: boolean;
  blockTrackingPixels?: boolean;
  blockBlockedSenders?: boolean;
  phishingProtection?: boolean;
  confirmExternalLinks?: boolean;
  warnOnForwardOrReplyDecryptedText?: boolean;
  trustedSenders?: string[];
  onTrustSender?: (senderEmail: string) => void;
  onChangePrivacySetting?: (
    key: 'blockExternalImages' | 'blockTrackingPixels' | 'blockBlockedSenders',
    value: boolean
  ) => void;
  getSenderBlockRule?: (senderEmail?: string) => string | null;
  threadMessages?: EmailItem[];
  autoExpandThreads?: boolean;
  indentThreadReplies?: boolean;
  onRespondCalendarInvite?: (
    email: EmailItem,
    status: 'ACCEPTED' | 'TENTATIVE' | 'DECLINED'
  ) => Promise<void> | void;
}

export const EmailReaderModal: React.FC<EmailReaderModalProps> = ({
  isOpen,
  email,
  onClose,
  isMinimized = false,
  onMinimizedChange,
  onFocus,
  zIndex = 52,
  minimizedOffsetRight = 16,
  onArchive,
  onSnooze,
  onDelete,
  onReply,
  onReplyAll,
  onForward,
  onAddContact,
  isSenderSaved = false,
  onSendReadReceipt,
  blockExternalImages = false,
  blockTrackingPixels = true,
  blockBlockedSenders = true,
  phishingProtection = true,
  confirmExternalLinks = true,
  warnOnForwardOrReplyDecryptedText = true,
  trustedSenders,
  onTrustSender,
  onChangePrivacySetting,
  getSenderBlockRule,
  threadMessages,
  autoExpandThreads = false,
  indentThreadReplies = true,
  onRespondCalendarInvite,
}) => {
  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, isMinimized, onClose]);

  if (!isOpen || !email) return null;

  const subjectText = email.subject || '(Sem assunto)';

  return (
    <FloatingWindowShell
      isOpen={isOpen}
      isMinimized={isMinimized}
      onMinimizedChange={(min) => onMinimizedChange?.(min)}
      onClose={onClose}
      onFocus={onFocus}
      zIndex={zIndex}
      minimizedOffsetRight={minimizedOffsetRight}
      defaultWidth={960}
      defaultHeight={680}
      cascadeIndex={0}
      icon={<FilledMailOpen className="w-4 h-4 shrink-0" />}
      minimizedTitle={subjectText}
      title={
        <div className="flex items-center space-x-2 min-w-0">
          <span className="floating-win-title text-xs font-semibold truncate">
            {subjectText}
          </span>
          <span className="floating-win-sub text-[11px] shrink-0 hidden sm:inline">
            — Mensagem
          </span>
        </div>
      }
    >
      <div className="flex-1 flex overflow-hidden bg-slate-950">
        <EmailView
          email={email}
          threadMessages={threadMessages}
          autoExpandThreads={autoExpandThreads}
          indentThreadReplies={indentThreadReplies}
          onRespondCalendarInvite={onRespondCalendarInvite}
          isModalMode={true}
          onAddContact={onAddContact}
          isSenderSaved={isSenderSaved}
          onSendReadReceipt={onSendReadReceipt}
          blockExternalImages={blockExternalImages}
          blockTrackingPixels={blockTrackingPixels}
          blockBlockedSenders={blockBlockedSenders}
          phishingProtection={phishingProtection}
          confirmExternalLinks={confirmExternalLinks}
          warnOnForwardOrReplyDecryptedText={warnOnForwardOrReplyDecryptedText}
          trustedSenders={trustedSenders}
          onTrustSender={onTrustSender}
          onChangePrivacySetting={onChangePrivacySetting}
          getSenderBlockRule={getSenderBlockRule}
          onArchive={(id) => {
            onArchive(id);
            onClose();
          }}
          onSnooze={(id) => {
            onSnooze(id);
            onClose();
          }}
          onDelete={(id) => {
            onDelete(id);
            onClose();
          }}
          onReply={(em) => {
            onReply(em);
          }}
          onReplyAll={
            onReplyAll
              ? (em) => {
                  onReplyAll(em);
                }
              : undefined
          }
          onForward={
            onForward
              ? (em) => {
                  onForward(em);
                }
              : undefined
          }
        />
      </div>
    </FloatingWindowShell>
  );
};
