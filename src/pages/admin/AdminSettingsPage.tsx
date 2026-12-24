import { useState, type FormEvent } from 'react';
import { AppIcon } from '../../components/common/AppIcon';
import { Alert } from '../../components/feedback/Alert';
import { PasswordInput } from '../../components/forms/PasswordInput';
import { Select } from '../../components/forms/Select';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import {
  continueServerSystemBackup,
  hasGasEnvironment,
  startServerSystemBackup,
  transferServerPrimaryOwnership,
} from '../../utils/gasSync';

export default function AdminSettingsPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const logout = useAuthStore((s) => s.logout);
  const users = useAppStore((s) => s.users);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const pushToast = useUiStore((s) => s.pushToast);

  const currentUser = users.find((u) => u.id === currentUserId) ?? null;
  const eligibleAdmins = users.filter(
    (u) => u.role === 'admin' && u.status === 'active' && u.id !== currentUserId,
  );

  const [formState, setFormState] = useState(settings);
  const [targetAdminId, setTargetAdminId] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupProgress, setBackupProgress] = useState({ copied: 0, total: 0 });
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupResultStatus, setBackupResultStatus] = useState<'verified' | 'partial' | null>(null);

  const handleRunSystemBackup = async () => {
    if (!currentUserId) return;
    if (!hasGasEnvironment()) {
      pushToast('info', UI.admin.settings.backupUnavailableLocal);
      return;
    }

    setBackupModalOpen(true);
    setIsBackingUp(true);
    setBackupError(null);
    setBackupResultStatus(null);
    setBackupProgress({ copied: 0, total: 0 });

    try {
      let step = await startServerSystemBackup(currentUserId, 5);
      if (!step.ok) {
        setBackupError(UI.admin.settings.backupError);
        return;
      }

      setBackupProgress({
        copied: step.copiedCount ?? 0,
        total: step.totalCount ?? 0,
      });

      while (step.status === 'in_progress' && step.backupId && step.cursor !== undefined) {
        step = await continueServerSystemBackup(currentUserId, step.backupId, step.cursor);
        if (!step.ok) {
          setBackupError(UI.admin.settings.backupError);
          return;
        }
        setBackupProgress({
          copied: step.copiedCount ?? 0,
          total: step.totalCount ?? 0,
        });
      }

      const finalStatus = step.status === 'partial' ? 'partial' : 'verified';
      setBackupResultStatus(finalStatus);
      pushToast(
        finalStatus === 'verified' ? 'success' : 'warning',
        finalStatus === 'verified'
          ? UI.admin.settings.backupSuccessVerified
          : UI.admin.settings.backupSuccessPartial,
      );
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleTransferOwnership = async () => {
    if (!currentUserId || !targetAdminId || !confirmPassword) return;
    setTransferError(null);
    setIsTransferring(true);
    try {
      const res = await transferServerPrimaryOwnership(
        currentUserId,
        confirmPassword,
        targetAdminId,
      );
      if (!res.ok) {
        setTransferError(
          res.errorCode === 'WRONG_CURRENT_PASSWORD'
            ? UI.profile.wrongCurrentPassword
            : UI.common.errorGeneric,
        );
        return;
      }
      pushToast('success', UI.admin.settings.transferSuccess);
      logout();
    } finally {
      setIsTransferring(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentUserId) return;
    updateSettings(formState, currentUserId);
    pushToast('success', UI.admin.settings.savedMessage);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Card padding="lg">
        <div className="mb-6">
          <h2 className="text-lg font-bold text-slate-900">{UI.admin.settings.title}</h2>
          <p className="text-sm text-slate-500 mt-0.5">{UI.admin.settings.subtitle}</p>
        </div>

        <form autoComplete="off" onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {UI.admin.settings.systemOwnerLabel}
            </label>
            <input
                autoComplete="off"
              type="text"
              value={formState.systemOwner}
              onChange={(e) => setFormState({ ...formState, systemOwner: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.settings.defaultPassingLabel}
              </label>
              <input
                autoComplete="off"
                type="number"
                min={1}
                max={100}
                value={formState.defaultPassingPercentage}
                onChange={(e) =>
                  setFormState({ ...formState, defaultPassingPercentage: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.settings.defaultDurationLabel}
              </label>
              <input
                autoComplete="off"
                type="number"
                min={1}
                value={formState.defaultExamDurationMinutes}
                onChange={(e) =>
                  setFormState({ ...formState, defaultExamDurationMinutes: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.settings.defaultMaxAttemptsLabel}
              </label>
              <input
                autoComplete="off"
                type="number"
                min={1}
                value={formState.defaultMaxAttempts}
                onChange={(e) =>
                  setFormState({ ...formState, defaultMaxAttempts: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.settings.autoSaveIntervalLabel}
              </label>
              <input
                autoComplete="off"
                type="number"
                min={5}
                value={formState.autoSaveIntervalSeconds}
                onChange={(e) =>
                  setFormState({ ...formState, autoSaveIntervalSeconds: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.settings.tabSwitchLimitLabel}
              </label>
              <input
                autoComplete="off"
                type="number"
                min={1}
                value={formState.examTabSwitchWarningLimit}
                onChange={(e) =>
                  setFormState({ ...formState, examTabSwitchWarningLimit: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.settings.supportEmailLabel}
              </label>
              <input
                autoComplete="off"
                type="email"
                value={formState.supportEmail}
                onChange={(e) => setFormState({ ...formState, supportEmail: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.settings.supportPhoneLabel}
              </label>
              <input
                autoComplete="off"
                type="text"
                value={formState.supportPhone}
                onChange={(e) => setFormState({ ...formState, supportPhone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.allowRegistration}
                onChange={(e) =>
                  setFormState({ ...formState, allowRegistration: e.target.checked })
                }
                className="rounded border-slate-300 text-blue-600"
              />
              <span>{UI.admin.settings.allowRegistrationLabel}</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.maintenanceMode}
                onChange={(e) => setFormState({ ...formState, maintenanceMode: e.target.checked })}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>{UI.admin.settings.maintenanceModeLabel}</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.enableEmailNotification ?? true}
                onChange={(e) =>
                  setFormState({ ...formState, enableEmailNotification: e.target.checked })
                }
                className="rounded border-slate-300 text-blue-600"
              />
              <span>{UI.admin.settings.enableEmailNotificationLabel}</span>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <Button type="submit" variant="primary">
              <AppIcon name="save" className="w-4 h-4" />
              <span>{UI.common.saveChanges}</span>
            </Button>
          </div>
        </form>
      </Card>

      <Card padding="lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{UI.admin.settings.backupTitle}</h3>
            <p className="text-sm text-slate-500 mt-0.5">{UI.admin.settings.backupSubtitle}</p>
            <p className="text-xs text-slate-400 mt-1">{UI.admin.settings.backupRetentionNote}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            isLoading={isBackingUp}
            loadingText={UI.admin.settings.backupRunning}
            onClick={() => void handleRunSystemBackup()}
            className="shrink-0"
          >
            <AppIcon name="download" className="w-4 h-4" />
            <span>{UI.admin.settings.backupStartButton}</span>
          </Button>
        </div>
      </Card>

      <Modal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        title={UI.admin.settings.backupModalTitle}
        preventClose={isBackingUp}
      >
        <div className="space-y-4">
          {backupError && <Alert variant="danger" message={backupError} />}
          {backupResultStatus === 'verified' && (
            <Alert variant="success" message={UI.admin.settings.backupSuccessVerified} />
          )}
          {backupResultStatus === 'partial' && (
            <Alert variant="warning" message={UI.admin.settings.backupSuccessPartial} />
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>
                {backupProgress.total === 0 && isBackingUp
                  ? UI.admin.settings.backupPreparing
                  : UI.admin.settings.backupCopyingFiles}
              </span>
              <span className="tabular-nums">
                {backupProgress.total > 0
                  ? `${Math.round((backupProgress.copied / backupProgress.total) * 100)}% (${backupProgress.copied}/${backupProgress.total})`
                  : isBackingUp
                    ? '0%'
                    : '100%'}
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  backupError
                    ? 'bg-rose-500'
                    : backupResultStatus === 'partial'
                      ? 'bg-amber-500'
                      : 'bg-blue-600'
                }`}
                style={{
                  width: `${
                    backupProgress.total > 0
                      ? Math.min(100, Math.round((backupProgress.copied / backupProgress.total) * 100))
                      : isBackingUp
                        ? 15
                        : 100
                  }%`,
                }}
              />
            </div>
          </div>

          {!isBackingUp && (
            <div className="flex justify-end pt-2">
              <Button type="button" variant="primary" onClick={() => setBackupModalOpen(false)}>
                {UI.common.close}
              </Button>
            </div>
          )}
        </div>
      </Modal>

      {currentUser?.isPrimaryAccount && (
        <Card padding="lg">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">
              {UI.admin.settings.transferOwnershipTitle}
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              {UI.admin.settings.transferOwnershipSubtitle}
            </p>
          </div>

          {transferError && <Alert variant="danger" message={transferError} className="mb-4" />}

          {eligibleAdmins.length === 0 ? (
            <p className="text-sm text-slate-500">{UI.admin.settings.transferNoEligibleAdmin}</p>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {UI.admin.settings.transferTargetLabel}
                </label>
                <Select
                  value={targetAdminId}
                  onChange={setTargetAdminId}
                  placeholder={UI.common.selectPlaceholder}
                  options={eligibleAdmins.map((a) => ({
                    value: a.id,
                    label: `${a.fullName} (${a.username})`,
                  }))}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {UI.admin.settings.transferConfirmPasswordLabel}
                </label>
                <PasswordInput
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={UI.auth.passwordPlaceholder}
                />
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  type="button"
                  variant="danger"
                  isLoading={isTransferring}
                  disabled={!targetAdminId || !confirmPassword}
                  onClick={() => void handleTransferOwnership()}
                >
                  <AppIcon name="shieldCheck" className="w-4 h-4" />
                  <span>{UI.admin.settings.transferButton}</span>
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
