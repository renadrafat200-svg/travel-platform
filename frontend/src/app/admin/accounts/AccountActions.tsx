'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { AdminAccount } from '@/components/admin/types';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';

type Dialog = 'suspend' | 'reactivate' | 'reset' | null;

/** Row buttons on /admin/accounts. Admin accounts (and my own) cannot be managed: the backend refuses. */
export function AccountActions({ account }: { account: AdminAccount }) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useUser();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  if (account.role === 'admin' || account.id === user?.id || account.status === 'deactivated') return null;

  const open = (d: Dialog) => {
    setReason('');
    setDialog(d);
  };

  const changeStatus = async (action: 'suspend' | 'reactivate') => {
    setBusy(true);
    try {
      const r = await apiClient<{ message: string }>(`/admin/accounts/${account.id}/${action}`, {
        method: 'PATCH',
        json: reason.trim() ? { reason: reason.trim() } : {},
      });
      toast.success(`${r.message}: ${account.email}`);
      setDialog(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    setBusy(true);
    try {
      const r = await apiClient<{ temporaryPassword: string }>(`/admin/users/${account.id}/reset-password`, { method: 'POST' });
      setDialog(null);
      setTempPassword(r.temporaryPassword);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const reasonBox = (
    <Field label="Reason (optional, saved in the audit log)" htmlFor={`reason-${account.id}`} className="mt-4">
      <Textarea id={`reason-${account.id}`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
    </Field>
  );

  return (
    <div className="flex justify-end gap-1 whitespace-nowrap">
      {account.status === 'active' ? (
        <Button size="sm" variant="ghost" className="text-red-700" onClick={() => open('suspend')}>Suspend</Button>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => open('reactivate')}>Reactivate</Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => open('reset')}>Reset password</Button>

      <Modal
        open={dialog === 'suspend' || dialog === 'reactivate'}
        onClose={() => !busy && setDialog(null)}
        title={dialog === 'suspend' ? 'Suspend this account?' : 'Reactivate this account?'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>Go back</Button>
            <Button variant={dialog === 'suspend' ? 'danger' : 'primary'} loading={busy} onClick={() => changeStatus(dialog as 'suspend' | 'reactivate')}>
              {dialog === 'suspend' ? 'Suspend' : 'Reactivate'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          <strong>{account.firstName} {account.lastName}</strong> ({account.email}){' '}
          {dialog === 'suspend'
            ? 'will be logged out everywhere and cannot log in until reactivated.'
            : 'will be able to log in again.'}
        </p>
        {reasonBox}
      </Modal>

      <ConfirmDialog
        open={dialog === 'reset'}
        title="Reset this password?"
        message={
          <>
            A temporary password is created for <strong>{account.email}</strong>. They are logged out everywhere and must choose a new
            password at their next login. You will see the temporary password once.
          </>
        }
        confirmLabel="Reset password"
        loading={busy}
        onConfirm={resetPassword}
        onCancel={() => setDialog(null)}
      />

      <Modal
        open={tempPassword !== null}
        onClose={() => setTempPassword(null)}
        title="Temporary password"
        size="sm"
        footer={<Button onClick={() => setTempPassword(null)}>Done</Button>}
      >
        <Alert kind="warning">It is shown only now. Give it to the user in a safe way.</Alert>
        <div className="mt-4 flex items-center gap-2">
          <code className="flex-1 rounded-lg bg-slate-100 px-3 py-2 font-mono text-base select-all">{tempPassword}</code>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(tempPassword ?? '');
              toast.info('Copied');
            }}
          >
            Copy
          </Button>
        </div>
      </Modal>
    </div>
  );
}
