'use client';

import { useState } from 'react';
import { downloadFile } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { Button } from './Button';
import { useToast } from './Toast';

/** Downloads a PDF/CSV from the backend with the login cookie: <FileDownloadButton path={`/flight-bookings/${id}/ticket`}>E-ticket</FileDownloadButton> */
export function FileDownloadButton({
  path,
  fileName,
  children = 'Download',
  variant = 'secondary',
  size = 'sm',
}: {
  path: string;
  fileName?: string;
  children?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Button
      variant={variant}
      size={size}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await downloadFile(path, fileName);
        } catch (err) {
          toast.error(messageOf(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
    </Button>
  );
}
