import { useRef, useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AppIcon } from '../../components/common/AppIcon';
import { Avatar } from '../../components/common/Avatar';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { Alert } from '../../components/feedback/Alert';
import { PasswordInput } from '../../components/forms/PasswordInput';
import { PasswordStrengthMeter } from '../../components/forms/PasswordStrengthMeter';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import { formatThaiDate } from '../../utils/date';
import {
  anonymizeServerAccount,
  exportServerPersonalData,
  flushServerStateSync,
  hasGasEnvironment,
} from '../../utils/gasSync';
import { getAvatarCatalog } from '../../utils/images';
import {
  preloadMediaImage,
  prepareCompressedUploadAssets,
  uploadMediaToServer,
  type PreparedMediaAssets,
} from '../../utils/storageClient';
import {
  changePasswordSchema,
  profileUpdateSchema,
  type ChangePasswordValues,
  type ProfileUpdateValues,
} from '../../validations/forms/profile.schema';

export default function ProfilePage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const currentUser = useAppStore((s) => s.users.find((u) => u.id === currentUserId) ?? null);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const changePassword = useAuthStore((s) => s.changePassword);
  const logout = useAuthStore((s) => s.logout);
  const pushToast = useUiStore((s) => s.pushToast);

  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isExportingDsar, setIsExportingDsar] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pendingAssets, setPendingAssets] = useState<PreparedMediaAssets | null>(null);
  const [pendingAvatarDataUrl, setPendingAvatarDataUrl] = useState<string | null | undefined>(
    undefined,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const avatars = getAvatarCatalog().slice(0, 12);

  const profileForm = useForm<ProfileUpdateValues>({
    resolver: zodResolver(profileUpdateSchema) as never,
    values: {
      fullName: currentUser?.fullName ?? '',
      email: currentUser?.email ?? '',
      phone: currentUser?.phone ?? '',
      avatarId: currentUser?.avatarId ?? 'avatar-01',
    },
  });

  const passwordForm = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema) as never,
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  if (!currentUser) return null;

  const handleExportMyData = async () => {
    setIsExportingDsar(true);
    try {
      let exportPayload: Record<string, unknown>;
      if (hasGasEnvironment()) {
        const res = await exportServerPersonalData(currentUser.id);
        if (!res.ok || !res.payload) {
          pushToast('danger', UI.common.errorGeneric);
          return;
        }
        exportPayload = res.payload;
      } else {
        const { password: _pwd, ...safeUser } = currentUser;
        exportPayload = {
          exportedAt: new Date().toISOString(),
          profile: safeUser,
          submissions: useAppStore
            .getState()
            .submissions.filter((s) => s.studentId === currentUser.id),
          notifications: useAppStore
            .getState()
            .notifications.filter((n) => n.userId === currentUser.id),
        };
      }
      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `personal-data-${currentUser.username}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast('success', UI.pdpa.exportDataSuccess);
    } finally {
      setIsExportingDsar(false);
    }
  };

  const handleAnonymizeAccount = async () => {
    if (!deletePassword) return;
    setDeleteError(null);
    setIsDeletingAccount(true);
    try {
      if (hasGasEnvironment()) {
        const res = await anonymizeServerAccount(currentUser.id, deletePassword);
        if (!res.ok) {
          setDeleteError(
            res.errorCode === 'WRONG_CURRENT_PASSWORD'
              ? UI.profile.wrongCurrentPassword
              : res.errorCode === 'FORBIDDEN_PRIMARY'
                ? UI.pdpa.deleteAccountPrimaryBlocked
                : UI.common.errorGeneric,
          );
          return;
        }
      } else {
        if (currentUser.password !== deletePassword) {
          setDeleteError(UI.profile.wrongCurrentPassword);
          return;
        }
        useAppStore.getState().updateUser(currentUser.id, {
          fullName: 'ผู้ใช้ที่ลบบัญชีแล้ว',
          username: `deleted_${currentUser.id.slice(0, 8)}`,
          email: '',
          phone: '',
          password: '',
          status: 'suspended',
        });
      }
      setDeleteModalOpen(false);
      pushToast('success', UI.pdpa.deleteAccountSuccess);
      logout();
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const selectedAvatarId = profileForm.watch('avatarId');
  const activeAvatarDataUrl =
    pendingAvatarDataUrl !== undefined ? pendingAvatarDataUrl : (currentUser.avatarDataUrl ?? null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      // File selection performs validation + local compressed preview only (no upload until submit)
      const assets = await prepareCompressedUploadAssets(file);
      setPendingAssets(assets);
      setPendingAvatarDataUrl(assets.previewDataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : UI.profile.avatarUploadError);
    }
  };

  const onSaveProfile = async (values: ProfileUpdateValues) => {
    setUploadError(null);
    setIsSavingProfile(true);
    try {
      let nextAvatarId = values.avatarId;
      let nextAvatarDataUrl = activeAvatarDataUrl;

      if (pendingAssets) {
        setUploadProgress(10);
        const uploaded = await uploadMediaToServer(pendingAssets, {
          category: 'avatar',
          userId: currentUser.id,
          onProgress: setUploadProgress,
        });
        if (uploaded.fileId) {
          nextAvatarId = uploaded.fileId;
          nextAvatarDataUrl = null;
        } else {
          nextAvatarDataUrl = uploaded.previewDataUrl;
        }
        await preloadMediaImage(uploaded.previewDataUrl);
      }

      updateProfile({
        ...values,
        avatarId: nextAvatarId,
        avatarDataUrl: nextAvatarDataUrl,
      });
      await flushServerStateSync();
      setPendingAssets(null);
      setPendingAvatarDataUrl(undefined);
      pushToast('success', UI.profile.profileUpdated);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : UI.profile.avatarUploadError);
    } finally {
      setIsSavingProfile(false);
      setUploadProgress(null);
    }
  };

  const onChangePassword = async (values: ChangePasswordValues) => {
    setPasswordError(null);
    setIsChangingPassword(true);
    try {
      const res = await changePassword(values.currentPassword, values.newPassword);
      if (!res.ok) {
        setPasswordError(res.errorMessage ?? UI.common.errorGeneric);
        return;
      }
      passwordForm.reset();
      pushToast('success', UI.profile.passwordUpdated);
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left Column: Summary & Personal Info */}
      <div className="lg:col-span-2 space-y-6">
        <Card>
          <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-slate-200">
            <Avatar
              avatarId={selectedAvatarId}
              avatarDataUrl={activeAvatarDataUrl}
              fullName={currentUser.fullName}
              size="lg"
            />
            <div>
              <h2 className="text-lg font-bold text-slate-900">{currentUser.fullName}</h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <Badge variant="info">{UI.roles[currentUser.role]}</Badge>
                <span className="text-xs text-slate-500">
                  {UI.profile.memberSinceLabel}: {formatThaiDate(currentUser.createdAt)}
                </span>
              </div>
            </div>
          </div>

          <form
            onSubmit={profileForm.handleSubmit(onSaveProfile)}
            autoComplete="off"
            className="mt-5 space-y-4"
            noValidate
          >
            <h3 className="text-base font-bold text-slate-900">{UI.profile.personalInfoTitle}</h3>

            <div className="space-y-3">
              <label className="inline-block text-sm font-medium text-slate-700">
                {UI.profile.avatarLabel}
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                  aria-label={UI.profile.uploadAvatarButton}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <AppIcon name="image" className="w-4 h-4" />
                  <span>{UI.profile.uploadAvatarButton}</span>
                </Button>
                {activeAvatarDataUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSavingProfile}
                    onClick={() => {
                      setPendingAssets(null);
                      setPendingAvatarDataUrl(null);
                    }}
                  >
                    <AppIcon name="trash" className="w-4 h-4 text-rose-600" />
                    <span>{UI.profile.removeUploadedAvatar}</span>
                  </Button>
                )}
              </div>
              <p className="text-xs text-slate-500">{UI.profile.avatarUploadHint}</p>
              {uploadProgress !== null && (
                <div
                  role="status"
                  aria-busy="true"
                  className="w-full max-w-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>{UI.profile.uploadingAvatar}</span>
                    <span className="tabular-nums font-medium">{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
              {uploadError && <Alert variant="danger" message={uploadError} />}

              <div className="flex flex-wrap gap-2.5 pt-1">
                {avatars.map((av) => {
                  const active = !activeAvatarDataUrl && selectedAvatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPendingAssets(null);
                        setPendingAvatarDataUrl(null);
                        profileForm.setValue('avatarId', av.id);
                      }}
                      className={`rounded-full p-0.5 border-2 transition-colors ${
                        active ? 'border-blue-600' : 'border-transparent hover:border-slate-300'
                      }`}
                    >
                      <ProtectedImage
                        mediaId={av.id}
                        fallbackUrl={av.url}
                        alt={av.alt}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                  {UI.auth.fullNameLabel}
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  aria-invalid={Boolean(profileForm.formState.errors.fullName)}
                  aria-describedby={
                    profileForm.formState.errors.fullName ? 'profile-fullname-error' : undefined
                  }
                  {...profileForm.register('fullName')}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {profileForm.formState.errors.fullName && (
                  <p id="profile-fullname-error" className="mt-1 text-xs text-rose-600">
                    {profileForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                  {UI.auth.usernameLabel}
                </label>
                <input
                  type="text"
                  value={currentUser.username}
                  disabled
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                  {UI.auth.emailLabel}
                </label>
                <input
                  type="email"
                  autoComplete="off"
                  aria-invalid={Boolean(profileForm.formState.errors.email)}
                  aria-describedby={
                    profileForm.formState.errors.email ? 'profile-email-error' : undefined
                  }
                  {...profileForm.register('email')}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {profileForm.formState.errors.email && (
                  <p id="profile-email-error" className="mt-1 text-xs text-rose-600">
                    {profileForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                  {UI.auth.phoneLabel}
                </label>
                <input
                  type="tel"
                  autoComplete="off"
                  aria-invalid={Boolean(profileForm.formState.errors.phone)}
                  aria-describedby={
                    profileForm.formState.errors.phone ? 'profile-phone-error' : undefined
                  }
                  {...profileForm.register('phone')}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {profileForm.formState.errors.phone && (
                  <p id="profile-phone-error" className="mt-1 text-xs text-rose-600">
                    {profileForm.formState.errors.phone.message}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full sm:w-auto"
                isLoading={isSavingProfile}
                loadingText={
                  uploadProgress !== null ? UI.profile.uploadingAvatar : UI.profile.savingProfile
                }
              >
                {UI.common.saveChanges}
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Right Column: Change Password */}
      <div>
        <Card>
          <h3 className="text-base font-bold text-slate-900 mb-4">
            {UI.profile.changePasswordTitle}
          </h3>
          {passwordError && <Alert variant="danger" message={passwordError} className="mb-4" />}
          <div
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void passwordForm.handleSubmit(onChangePassword)();
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.profile.currentPasswordLabel}
              </label>
              <PasswordInput
                hasError={Boolean(passwordForm.formState.errors.currentPassword)}
                aria-invalid={Boolean(passwordForm.formState.errors.currentPassword)}
                aria-describedby={
                  passwordForm.formState.errors.currentPassword ? 'curr-pw-error' : undefined
                }
                {...passwordForm.register('currentPassword')}
              />
              {passwordForm.formState.errors.currentPassword && (
                <p id="curr-pw-error" className="mt-1 text-xs text-rose-600">
                  {passwordForm.formState.errors.currentPassword.message}
                </p>
              )}
            </div>

            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.profile.newPasswordLabel}
              </label>
              <PasswordInput
                hasError={Boolean(passwordForm.formState.errors.newPassword)}
                aria-invalid={Boolean(passwordForm.formState.errors.newPassword)}
                aria-describedby={
                  passwordForm.formState.errors.newPassword ? 'new-pw-error' : undefined
                }
                {...passwordForm.register('newPassword')}
              />
              <PasswordStrengthMeter password={passwordForm.watch('newPassword') ?? ''} />
              <p className="mt-1 text-xs text-slate-500">{UI.auth.passwordHint}</p>
              {passwordForm.formState.errors.newPassword && (
                <p id="new-pw-error" className="mt-1 text-xs text-rose-600">
                  {passwordForm.formState.errors.newPassword.message}
                </p>
              )}
            </div>

            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.profile.confirmNewPasswordLabel}
              </label>
              <PasswordInput
                hasError={Boolean(passwordForm.formState.errors.confirmPassword)}
                aria-invalid={Boolean(passwordForm.formState.errors.confirmPassword)}
                aria-describedby={
                  passwordForm.formState.errors.confirmPassword ? 'confirm-pw-error' : undefined
                }
                {...passwordForm.register('confirmPassword')}
              />
              {passwordForm.formState.errors.confirmPassword && (
                <p id="confirm-pw-error" className="mt-1 text-xs text-rose-600">
                  {passwordForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              isLoading={isChangingPassword}
              loadingText={UI.profile.changingPassword}
              onClick={() => void passwordForm.handleSubmit(onChangePassword)()}
            >
              {UI.profile.changePasswordTitle}
            </Button>
          </div>
        </Card>

        <Card className="mt-6">
          <h3 className="text-base font-bold text-slate-900 mb-1">{UI.pdpa.dsarSectionTitle}</h3>
          <p className="text-xs text-slate-500 mb-4 leading-snug">{UI.pdpa.dsarSectionSubtitle}</p>
          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              isLoading={isExportingDsar}
              onClick={() => void handleExportMyData()}
            >
              <AppIcon name="download" className="w-4 h-4" />
              <span>{UI.pdpa.exportDataButton}</span>
            </Button>
            <Button
              type="button"
              variant="danger"
              className="w-full"
              disabled={Boolean(currentUser.isPrimaryAccount)}
              onClick={() => {
                setDeletePassword('');
                setDeleteError(null);
                setDeleteModalOpen(true);
              }}
            >
              <AppIcon name="trash" className="w-4 h-4" />
              <span>{UI.pdpa.deleteAccountButton}</span>
            </Button>
            {currentUser.isPrimaryAccount && (
              <p className="text-xs text-slate-500">{UI.pdpa.deleteAccountPrimaryBlocked}</p>
            )}
          </div>
        </Card>
      </div>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title={UI.pdpa.deleteAccountModalTitle}
        preventClose={isDeletingAccount}
      >
        <div className="space-y-4">
          <Alert variant="warning" message={UI.pdpa.deleteAccountWarning} />
          {deleteError && <Alert variant="danger" message={deleteError} />}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {UI.profile.currentPasswordLabel}
            </label>
            <PasswordInput
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder={UI.auth.passwordPlaceholder}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDeletingAccount}
              onClick={() => setDeleteModalOpen(false)}
            >
              {UI.common.cancel}
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isDeletingAccount}
              disabled={!deletePassword}
              onClick={() => void handleAnonymizeAccount()}
            >
              {UI.pdpa.deleteAccountConfirmButton}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
