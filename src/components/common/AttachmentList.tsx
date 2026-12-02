import { useState } from 'react';
import { Download, FileText, Image as ImageIcon, Loader2 } from 'lucide-react';
import { getFileUrl } from '@/services/files';
import { useToast } from '@/contexts/ToastContext';
import { getErrorMessage } from '@/lib/errors';
import { formatFileSize } from '@/lib/utils';
import type { Attachment } from '@/types/models';

function AttachmentRow({ attachment }: { attachment: Attachment }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const open = async () => {
    setLoading(true);
    try {
      const url = await getFileUrl(attachment.path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر فتح الملف.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void open()}
      disabled={loading}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-start transition-colors hover:border-accent/50 hover:bg-surface-2 disabled:opacity-60"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-100 text-gold-700 dark:bg-gold-500/15 dark:text-gold-300">
          {attachment.type === 'pdf' ? <FileText className="h-4 w-4" aria-hidden /> : <ImageIcon className="h-4 w-4" aria-hidden />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-fg">{attachment.name}</span>
          <span className="block text-xs text-muted">{formatFileSize(attachment.size)}</span>
        </span>
      </span>
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" aria-hidden />
      ) : (
        <Download className="h-4 w-4 shrink-0 text-muted" aria-hidden />
      )}
    </button>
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
