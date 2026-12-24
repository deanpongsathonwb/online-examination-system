import { useState } from 'react';
import { AppIcon } from '../../components/common/AppIcon';
import { Avatar } from '../../components/common/Avatar';
import { Alert } from '../../components/feedback/Alert';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Select } from '../../components/forms/Select';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import type { UserRole, UserStatus } from '../../types/common.types';
import type { User } from '../../types/domain.types';
import { hasGasEnvironment, issueServerOneTimeLink } from '../../utils/gasSync';

export default function AdminUsersPage() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const users = useAppStore((s) => s.users);
  const addUser = useAppStore((s) => s.addUser);
  const updateUser = useAppStore((s) => s.updateUser);
  const pushToast = useUiStore((s) => s.pushToast);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [oneTimeLinkModal, setOneTimeLinkModal] = useState<{
    url: string;
    mailSent: boolean;
    targetName: string;
  } | null>(null);
  const [issuingLinkForId, setIssuingLinkForId] = useState<string | null>(null);

  const handleIssueOneTimeLink = async (targetUser: User) => {
    if (!currentUserId || !hasGasEnvironment()) return;
    setIssuingLinkForId(targetUser.id);
    try {
      const res = await issueServerOneTimeLink(currentUserId, targetUser.id, 'password_reset');
      if (res.ok && res.oneTimeUrl) {
        setOneTimeLinkModal({
          url: res.oneTimeUrl,
          mailSent: Boolean(res.mailSent),
          targetName: targetUser.fullName,
        });
      } else {
        pushToast('danger', UI.common.errorGeneric);
      }
    } finally {
      setIssuingLinkForId(null);
    }
  };

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [status, setStatus] = useState<UserStatus>('active');

  const openCreate = () => {
    setEditingUser(null);
    setFullName('');
    setUsername('');
    setEmail('');
    setPhone('0812345678');
    setRole('student');
    setStatus('active');
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setEditingUser(u);
    setFullName(u.fullName);
    setUsername(u.username);
    setEmail(u.email);
    setPhone(u.phone);
    setRole(u.role);
    setStatus(u.status);
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!fullName.trim() || !username.trim() || !email.trim()) return;
    if (editingUser) {
      updateUser(editingUser.id, {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        role,
        status,
      });
    } else {
      addUser({
        fullName: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password: '123456',
        role,
        status,
        avatarId: 'avatar-01',
        mustChangePassword: false,
      });
    }
    setModalOpen(false);
    pushToast('success', UI.common.saveChanges);
  };

  const filtered = users.filter((u) => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      u.fullName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q);
    return matchRole && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative w-full sm:flex-1 sm:max-w-md">
            <AppIcon
              name="search"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <input
                autoComplete="off"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={UI.common.searchPlaceholder}
              className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm"
            />
          </div>

          <div className="w-full sm:w-48">
            <Select
              value={roleFilter}
              placeholderIsOption
              onChange={(val) => setRoleFilter(val as 'all' | UserRole)}
              options={[
                { value: 'all', label: `${UI.admin.users.filterRole}: ${UI.common.all}` },
                { value: 'student', label: UI.roles.student },
                { value: 'teacher', label: UI.roles.teacher },
                { value: 'admin', label: UI.roles.admin },
              ]}
            />
          </div>
        </div>

        <Button variant="primary" className="w-full sm:w-auto" onClick={openCreate}>
          <AppIcon name="userPlus" className="w-4 h-4" />
          <span>{UI.admin.users.addUser}</span>
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="users" title={UI.common.noData} />
      ) : (
        <>
          <div className="md:hidden space-y-3">
            {filtered.map((u) => {
              const isSelfOrPrimary = u.id === currentUserId || Boolean(u.isPrimaryAccount);
              return (
              <Card key={u.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="info">{UI.roles[u.role]}</Badge>
                    <Badge variant={u.status === 'active' ? 'success' : 'danger'}>
                      {UI.userStatus[u.status]}
                    </Badge>
                    {u.id === currentUserId && (
                      <Badge variant="neutral">{UI.admin.users.youBadge}</Badge>
                    )}
                    {u.isPrimaryAccount && (
                      <Badge variant="warning">{UI.admin.users.primaryAccountBadge}</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" aria-label={UI.common.edit} onClick={() => openEdit(u)}>
                      <AppIcon name="edit" className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isSelfOrPrimary}
                      title={isSelfOrPrimary ? UI.admin.users.selfLockoutNotice : undefined}
                      aria-label={u.status === 'active' ? UI.admin.users.suspendUser : UI.admin.users.activateUser}
                      onClick={() => updateUser(u.id, { status: u.status === 'active' ? 'suspended' : 'active' })}
                    >
                      <AppIcon name={u.status === 'active' ? 'shieldAlert' : 'shieldCheck'} className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Avatar
                    avatarId={u.avatarId}
                    avatarDataUrl={u.avatarDataUrl}
                    fullName={u.fullName}
                    size="md"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-900 leading-snug">{u.fullName}</p>
                    <p className="text-xs text-slate-500 leading-snug">{u.username} • {u.email}</p>
                  </div>
                </div>
              </Card>
              );
            })}
          </div>

          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[32%] xl:w-[27%]" />
                  <col className="w-[20%] xl:w-[15%]" />
                  <col className="hidden xl:table-column xl:w-[24%]" />
                  <col className="w-[16%] xl:w-[12%]" />
                  <col className="w-[18%] xl:w-[12%]" />
                  <col className="w-[14%] xl:w-[10%]" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.auth.fullNameLabel}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.auth.usernameLabel}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap hidden xl:table-cell">{UI.auth.emailLabel}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.admin.users.filterRole}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap">{UI.common.status}</th>
                    <th className="px-4 py-3.5 whitespace-nowrap text-right">{UI.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((u) => {
                    const isSelfOrPrimary = u.id === currentUserId || Boolean(u.isPrimaryAccount);
                    return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            avatarId={u.avatarId}
                            avatarDataUrl={u.avatarDataUrl}
                            fullName={u.fullName}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <span className="font-medium text-slate-900 leading-snug block">{u.fullName}</span>
                            {(u.id === currentUserId || u.isPrimaryAccount) && (
                              <div className="flex flex-wrap gap-1 mt-0.5">
                                {u.id === currentUserId && (
                                  <Badge variant="neutral">{UI.admin.users.youBadge}</Badge>
                                )}
                                {u.isPrimaryAccount && (
                                  <Badge variant="warning">{UI.admin.users.primaryAccountBadge}</Badge>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 leading-snug">{u.username}</td>
                      <td className="px-4 py-3 text-slate-600 leading-snug break-all hidden xl:table-cell">{u.email}</td>
                      <td className="px-4 py-3">
                        <Badge variant="info">{UI.roles[u.role]}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={u.status === 'active' ? 'success' : 'danger'}>
                          {UI.userStatus[u.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {hasGasEnvironment() && (!u.isPrimaryAccount || u.id === currentUserId) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              isLoading={issuingLinkForId === u.id}
                              aria-label={UI.admin.users.issueOneTimeLink}
                              title={UI.admin.users.issueOneTimeLink}
                              onClick={() => void handleIssueOneTimeLink(u)}
                            >
                              <AppIcon name="keyRound" className="w-4 h-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={UI.common.edit}
                            onClick={() => openEdit(u)}
                          >
                            <AppIcon name="edit" className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isSelfOrPrimary}
                            aria-label={
                              u.status === 'active'
                                ? UI.admin.users.suspendUser
                                : UI.admin.users.activateUser
                            }
                            title={
                              isSelfOrPrimary
                                ? UI.admin.users.selfLockoutNotice
                                : u.status === 'active'
                                  ? UI.admin.users.suspendUser
                                  : UI.admin.users.activateUser
                            }
                            onClick={() =>
                              updateUser(u.id, {
                                status: u.status === 'active' ? 'suspended' : 'active',
                              })
                            }
                          >
                            <AppIcon
                              name={u.status === 'active' ? 'shieldAlert' : 'shieldCheck'}
                              className="w-4 h-4"
                            />
                          </Button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? UI.admin.users.editUser : UI.admin.users.addUser}
      >
        <div className="space-y-4">
          {!editingUser && <Alert variant="info" message={UI.admin.users.defaultPasswordNote} />}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.fullNameLabel}
            </label>
            <input
                autoComplete="off"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.auth.usernameLabel}
              </label>
              <input
                autoComplete="off"
                type="text"
                value={username}
                disabled={Boolean(editingUser)}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {UI.auth.phoneLabel}
              </label>
              <input
                autoComplete="off"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.emailLabel}
            </label>
            <input
                autoComplete="off"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.admin.users.filterRole}
              </label>
              <Select
                value={role}
                onChange={(val) => setRole(val as UserRole)}
                options={[
                  { value: 'student', label: UI.roles.student },
                  { value: 'teacher', label: UI.roles.teacher },
                  { value: 'admin', label: UI.roles.admin },
                ]}
              />
            </div>
            <div>
              <label className="inline-block text-sm font-medium text-slate-700 mb-1">
                {UI.common.status}
              </label>
              <Select
                value={status}
                onChange={(val) => setStatus(val as UserStatus)}
                options={[
                  { value: 'active', label: UI.userStatus.active },
                  { value: 'suspended', label: UI.userStatus.suspended },
                ]}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              {UI.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {UI.common.save}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(oneTimeLinkModal)}
        onClose={() => setOneTimeLinkModal(null)}
        title={UI.admin.users.oneTimeLinkModalTitle}
        maxWidthClass="max-w-lg"
      >
        {oneTimeLinkModal && (
          <div className="space-y-4">
            <p className="text-sm font-medium text-slate-800">{oneTimeLinkModal.targetName}</p>
            <Alert
              variant={oneTimeLinkModal.mailSent ? 'success' : 'info'}
              message={
                oneTimeLinkModal.mailSent
                  ? UI.admin.users.oneTimeLinkMailSent
                  : UI.admin.users.oneTimeLinkMailFallback
              }
            />
            <p className="text-xs text-slate-500">{UI.admin.users.oneTimeLinkHint}</p>
            <input
              type="text"
              readOnly
              value={oneTimeLinkModal.url}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-mono text-slate-700"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOneTimeLinkModal(null)}>
                {UI.common.close}
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  void navigator.clipboard?.writeText(oneTimeLinkModal.url);
                  pushToast('success', UI.admin.users.oneTimeLinkCopied);
                }}
              >
                <AppIcon name="copy" className="w-4 h-4" />
                <span>{UI.admin.users.oneTimeLinkCopy}</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
