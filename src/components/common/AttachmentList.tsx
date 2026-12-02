import { ExternalLink, FileText, Image as ImageIcon } from 'lucide-react';
import { normalizeFileUrl } from '@/services/files';
import { formatFileSize } from '@/lib/utils';
import type { Attachment } from '@/types/models';

function AttachmentRow({ attachment }: { attachment: Attachment }) {
  const href = normalizeFileUrl(attachment.url) || attachment.url;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-start transition-colors hover:border-accent/50 hover:bg-surface-2"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-100 text-gold-700 dark:bg-gold-500/15 dark:text-gold-300">
          {attachment.type === 'pdf' ? <FileText className="h-4 w-4" aria-hidden /> : <ImageIcon className="h-4 w-4" aria-hidden />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-fg">{attachment.name}</span>
          <span className="block text-xs text-muted">{attachment.size ? formatFileSize(attachment.size) : 'فتح الملف'}</span>
        </span>
      </span>
      <ExternalLink className="h-4 w-4 shrink-0 text-muted" aria-hidden />
    </a>
  );
}

export function AttachmentList({ attachments, emptyMessage }: { attachments: Attachment[]; emptyMessage?: string }) {
  if (attachments.length === 0) {
    return <p className="text-sm text-muted">{emptyMessage ?? 'لا توجد مرفقات لهذه المحاضرة.'}</p>;
  }
  return (
    <ul className="space-y-2">
      {attachments.map((attachment) => (
        <li key={attachment.id}>
          <AttachmentRow attachment={attachment} />
        </li>
      ))}
    </ul>
  );
}
