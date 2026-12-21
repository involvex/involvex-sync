import type { SecretKind } from "@involvex/protocol";
import type { SyncNote } from "../services/notesStore";
import type { StoredSecret } from "../services/secretsStore";

export type NotesVaultPanelProps = {
  live: boolean;
  notes: SyncNote[];
  noteTitle: string;
  noteBody: string;
  editingNoteId: string | undefined;
  onNoteTitle: (value: string) => void;
  onNoteBody: (value: string) => void;
  onSaveNote: () => void;
  onCancelEdit: () => void;
  onEditNote: (note: SyncNote) => void;
  onDeleteNote: (note: SyncNote) => void;
  vaultUnlocked: boolean;
  secrets: StoredSecret[];
  secretLabel: string;
  secretKind: SecretKind;
  secretValue: string;
  revealedSecrets: Record<string, string>;
  onSecretLabel: (value: string) => void;
  onSecretKind: (value: SecretKind) => void;
  onSecretValue: (value: string) => void;
  onLockVault: () => void;
  onUnlockVault: () => void;
  onEnableVault: () => void;
  onSaveSecret: () => void;
  onRevealSecret: (secret: StoredSecret) => void;
  onCopySecret: (secretId: string) => void;
  onDeleteSecret: (secret: StoredSecret) => void;
};

/** Notes + vault secrets — shared state that fans out to every connected host. */
export function NotesVaultPanel(props: NotesVaultPanelProps) {
  const {
    live,
    notes,
    noteTitle,
    noteBody,
    editingNoteId,
    onNoteTitle,
    onNoteBody,
    onSaveNote,
    onCancelEdit,
    onEditNote,
    onDeleteNote,
    vaultUnlocked,
    secrets,
    secretLabel,
    secretKind,
    secretValue,
    revealedSecrets,
    onSecretLabel,
    onSecretKind,
    onSecretValue,
    onLockVault,
    onUnlockVault,
    onEnableVault,
    onSaveSecret,
    onRevealSecret,
    onCopySecret,
    onDeleteSecret,
  } = props;

  return (
    <div className="workspace-grid">
      <div className="col-7">
        <article className="card">
          <div className="card-header">
            <h2>Notes</h2>
            <span className={`kv-val${live ? " live" : " warn"}`}>
              {live ? "Live sync" : "Offline · queued"}
            </span>
          </div>
          <p className="muted small">
            Quick notes sync to every connected host.
          </p>
          <label className="stack">
            Title
            <input
              value={noteTitle}
              onChange={(e) => onNoteTitle(e.target.value)}
              placeholder="Untitled"
            />
          </label>
          <label className="stack">
            Note
            <textarea
              rows={3}
              value={noteBody}
              onChange={(e) => onNoteBody(e.target.value)}
              placeholder="Write a quick note…"
            />
          </label>
          <div className="row">
            <button type="button" onClick={onSaveNote}>
              <span className="material-symbols-outlined ms-18" aria-hidden>
                save
              </span>
              {editingNoteId ? "Update note" : "Save note"}
            </button>
            {editingNoteId ? (
              <button type="button" className="ghost" onClick={onCancelEdit}>
                Cancel
              </button>
            ) : null}
          </div>
          <hr className="divider" />
          <ul className="history">
            {notes.map((n) => (
              <li key={n.id}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{n.title}</strong>
                  <p className="muted small">{n.body || "(empty)"}</p>
                </div>
                <div className="row">
                  <button
                    type="button"
                    className="ghost btn-sm"
                    onClick={() => onEditNote(n)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="ghost btn-sm"
                    onClick={() => onDeleteNote(n)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {notes.length === 0 ? (
            <p className="muted small">No notes yet.</p>
          ) : null}
        </article>
      </div>

      <div className="col-5">
        <article className="card">
          <div className="card-header">
            <h2>Secrets vault</h2>
            <span className={`kv-val${vaultUnlocked ? " live" : ""}`}>
              {vaultUnlocked ? "Unlocked" : "Locked"}
            </span>
          </div>
          <p className="muted small">
            Encrypted at rest via Windows Credential Manager. Ciphertext syncs
            to every connected host.
          </p>
          <div className="row">
            {vaultUnlocked ? (
              <button type="button" className="ghost" onClick={onLockVault}>
                <span className="material-symbols-outlined ms-18" aria-hidden>
                  lock
                </span>
                Lock
              </button>
            ) : (
              <button type="button" onClick={onUnlockVault}>
                <span className="material-symbols-outlined ms-18" aria-hidden>
                  lock_open
                </span>
                Unlock
              </button>
            )}
            <button type="button" className="ghost" onClick={onEnableVault}>
              Enable vault
            </button>
          </div>
          {vaultUnlocked ? (
            <>
              <label className="stack">
                Label
                <input
                  value={secretLabel}
                  onChange={(e) => onSecretLabel(e.target.value)}
                  placeholder="OpenAI / GitHub token"
                />
              </label>
              <label className="stack">
                Kind
                <select
                  value={secretKind}
                  onChange={(e) => onSecretKind(e.target.value as SecretKind)}
                >
                  <option value="api_key">api_key</option>
                  <option value="password">password</option>
                  <option value="token">token</option>
                  <option value="text">text</option>
                </select>
              </label>
              <label className="stack">
                Value
                <input
                  type="password"
                  value={secretValue}
                  onChange={(e) => onSecretValue(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="off"
                />
              </label>
              <div className="row">
                <button type="button" onClick={onSaveSecret}>
                  Save secret
                </button>
              </div>
            </>
          ) : (
            <p className="muted small">
              Unlock to add or reveal values. Labels stay visible while locked.
            </p>
          )}
          <hr className="divider" />
          <ul className="history">
            {secrets.map((sec) => (
              <li key={sec.id}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>
                    {sec.label} <span className="mono muted">· {sec.kind}</span>
                  </strong>
                  <p className="muted small mono">
                    {revealedSecrets[sec.id] ?? "••••••••"}
                  </p>
                </div>
                <div className="row">
                  <button
                    type="button"
                    className="ghost btn-sm"
                    onClick={() => onRevealSecret(sec)}
                  >
                    Reveal
                  </button>
                  {revealedSecrets[sec.id] ? (
                    <button
                      type="button"
                      className="ghost btn-sm"
                      onClick={() => onCopySecret(sec.id)}
                    >
                      Copy
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="ghost btn-sm"
                    onClick={() => onDeleteSecret(sec)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {secrets.length === 0 ? (
            <p className="muted small">No secrets yet.</p>
          ) : null}
        </article>
      </div>
    </div>
  );
}
