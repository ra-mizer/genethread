import { useState } from 'react'
import { KeyRound, Pencil, UserPlus } from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../lib/hooks'
import type { ManagedUser } from '../lib/types'
import { fmtDate } from '../lib/format'
import { Btn, ErrorText, Field, Modal, SectionTitle, Spinner } from './ui'

/** Site managers: list, create and edit accounts. No delete: deactivate instead. */
export function UserManagement({ currentUserId, onSelfUpdated }: { currentUserId: string; onSelfUpdated: () => void }) {
  const users = useApi<ManagedUser[]>('/users/')
  const [editing, setEditing] = useState<ManagedUser | 'new' | null>(null)
  const [msg, setMsg] = useState('')

  function saved(u: ManagedUser, created: boolean) {
    setEditing(null)
    setMsg(created ? `Created ${u.username}.` : `Saved ${u.username}.`)
    users.reload()
    if (u.id === currentUserId) onSelfUpdated()
  }

  return (
    <section className="mb-10">
      <SectionTitle right={<Btn variant="primary" onClick={() => { setMsg(''); setEditing('new') }}>
        <span className="inline-flex items-center gap-1.5"><UserPlus className="w-4 h-4" aria-hidden="true" />Create user</span>
      </Btn>}>User Management</SectionTitle>
      {msg && <p role="status" className="pl-4 text-gt-blue text-[13px] -mt-2 mb-3">{msg}</p>}
      {users.loading && !users.data ? <Spinner /> : (
        <table className="w-full text-[13px]">
          <thead><tr className="bg-gt-lilac/70 text-left">
            <th className="px-3 py-1.5">Name</th><th className="px-3">Username</th><th className="px-3">Email</th>
            <th className="px-3">Role</th><th className="px-3">Status</th><th className="px-3">Last login</th><th className="px-3"></th>
          </tr></thead>
          <tbody>
            {users.data?.map((u) => (
              <tr key={u.id} className={`border-b border-gt-lilac ${u.is_active ? '' : 'text-gt-gray/60'}`}>
                <td className="px-3 py-1.5">{u.first_name} {u.last_name}{u.id === currentUserId && <span className="italic text-gt-gray/70"> (you)</span>}</td>
                <td className="px-3">{u.username}</td>
                <td className="px-3">{u.email || '—'}</td>
                <td className="px-3">{u.is_manager ? 'Site Manager' : 'User'}</td>
                <td className="px-3">
                  {u.is_active ? 'Active' : 'Deactivated'}
                  {u.pending_password_request && (
                    <span className="ml-2 inline-flex items-center gap-1 link-caps text-[10.5px] bg-tile-case text-tile-case-text px-1.5 py-0.5"
                      title="This user asked for a password change. Set a new password to complete it.">
                      <KeyRound className="w-3 h-3" aria-hidden="true" />Password request
                    </span>
                  )}
                </td>
                <td className="px-3 whitespace-nowrap">{u.last_login ? fmtDate(u.last_login) : 'Never'}</td>
                <td className="px-3 text-right">
                  <Btn onClick={() => { setMsg(''); setEditing(u) }} aria-label={`Edit ${u.username}`}>
                    <span className="inline-flex items-center gap-1"><Pencil className="w-3.5 h-3.5" aria-hidden="true" />Edit</span>
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ErrorText>{users.error}</ErrorText>
      {editing && (
        <UserDialog user={editing === 'new' ? null : editing} isSelf={editing !== 'new' && editing.id === currentUserId}
          onClose={() => setEditing(null)} onSaved={saved} />
      )}
    </section>
  )
}

/**
 * Create (user = null) or edit an account. With isSelf, role and status are fixed: you can't
 * demote or deactivate yourself (the API enforces this too).
 */
export function UserDialog({ user, isSelf, onClose, onSaved }: {
  user: ManagedUser | null; isSelf: boolean; onClose: () => void; onSaved: (u: ManagedUser, created: boolean) => void
}) {
  const creating = user === null
  const [form, setForm] = useState({
    username: user?.username ?? '', first_name: user?.first_name ?? '', last_name: user?.last_name ?? '',
    email: user?.email ?? '', role: user?.role ?? 'user', is_active: user?.is_active ?? true,
  })
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!form.username.trim()) return setError('Username is required.')
    if (creating && !password) return setError('Set an initial password for the new user.')
    if (password !== confirm) return setError('The two passwords do not match.')
    const payload: Record<string, unknown> = { ...form, username: form.username.trim() }
    if (isSelf) { delete payload.role; delete payload.is_active }
    if (password) payload.password = password
    setSaving(true)
    try {
      const saved = creating
        ? await api<ManagedUser>('/users/', { method: 'POST', json: payload })
        : await api<ManagedUser>(`/users/${user.id}/`, { method: 'PATCH', json: payload })
      onSaved(saved, creating)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const title = creating ? 'Create user' : isSelf ? 'Edit my information' : `Edit ${user.username}`
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <Btn type="button" onClick={onClose}>Cancel</Btn>
      <Btn variant="primary" type="submit" form="user-dialog-form" disabled={saving}>{saving ? 'Saving…' : creating ? 'Create user' : 'Save'}</Btn>
    </>}>
      <form id="user-dialog-form" onSubmit={submit} className="flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="First name"><input className="field" value={form.first_name} onChange={set('first_name')} autoComplete="off" /></Field>
          <Field label="Last name"><input className="field" value={form.last_name} onChange={set('last_name')} autoComplete="off" /></Field>
        </div>
        <Field label="Username"><input className="field" value={form.username} onChange={set('username')} required autoComplete="off" /></Field>
        <Field label="Email"><input className="field" type="email" value={form.email} onChange={set('email')} autoComplete="off" /></Field>
        {!isSelf && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <Field label="Role">
              <select className="field" value={form.role} onChange={set('role')}>
                <option value="user">User</option>
                <option value="manager">Site Manager</option>
              </select>
            </Field>
            {!creating && (
              <label className="flex items-center gap-2 text-[13px] pb-1.5">
                <input type="checkbox" checked={form.is_active} onChange={set('is_active')} />
                Active (can log in)
              </label>
            )}
          </div>
        )}
        <fieldset className="border border-gt-lilac px-3 pb-3 pt-1">
          <legend className="text-[13px] font-bold px-1">{creating ? 'Initial password' : 'New password'}</legend>
          {!creating && <p className="text-[12px] text-gt-gray/80 mb-2">Leave blank to keep the current password.
            {user?.pending_password_request && ' Setting one completes this user\'s pending password request.'}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Password"><input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
            <Field label="Confirm password"><input className="field" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" /></Field>
          </div>
          <p className="text-[12px] text-gt-gray/80 mt-2">At least 8 characters, not too common, not all numbers, and not too similar to the name or username.</p>
        </fieldset>
        {isSelf && <p className="text-[12px] text-gt-gray/80">Your role and active status can only be changed by another site manager.</p>}
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  )
}
