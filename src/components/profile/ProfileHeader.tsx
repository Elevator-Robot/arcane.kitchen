import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Calendar, X } from 'lucide-react';
import AccessibleDialog from '../AccessibleDialog';
import type { User } from '../../types/profile';
import PresetGrid from './PresetGrid';
import ChefNote from './ChefNote';
import {
  loadUserProfiles,
  sanitizeUsername,
  validateUsername,
  isUsernameChangeAllowed,
  USERNAME_CHANGE_COOLDOWN_DAYS,
} from '../../utils/userProfiles';
import { randomMerlinColor } from '../../theme/merlinPalette';
import { getUserFacingErrorMessage } from '../../utils/userFacingErrors';
import { BIRTHSIGN_ARTWORK } from '../../theme/birthsignArtwork';
import {
  kitchenTheme,
  normalizeKitchenIdentity,
} from '../../utils/kitchenIdentity';

const PROFILE_BIO_LIMIT = 500;

type Props = {
  user: User;
  isOwnProfile?: boolean;
  onSelectPreset?: (file: string) => void | Promise<void>;
  onEditBirthsign?: () => void;
  showAvatarModal?: boolean;
  onCloseAvatar?: () => void;
  onProfileUpdated?: (next: {
    handle?: string;
    bio?: string;
    avatar?: string;
  }) => void | Promise<void>;
  children?: ReactNode;
};

export default function ProfileHeader({
  user,
  isOwnProfile = true,
  onSelectPreset,
  onEditBirthsign,
  showAvatarModal = false,
  onCloseAvatar,
  onProfileUpdated,
  children,
}: Props) {
  const [actionColor] = useState(randomMerlinColor);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  useEffect(() => {
    if (showAvatarModal) {
      setSelectedPreset(null);
    }
  }, [showAvatarModal]);
  const [draftHandle, setDraftHandle] = useState(user.handle || '');
  const [identityError, setIdentityError] = useState('');
  const [savingIdentity, setSavingIdentity] = useState(false);
  const savingIdentityRef = useRef(false);
  useEffect(() => {
    if (showAvatarModal) {
      setDraftHandle(user.handle || '');
      setIdentityError('');
    }
  }, [showAvatarModal, user.handle]);
  const [draftBio, setDraftBio] = useState(user.bio || '');
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioError, setBioError] = useState('');
  const [savingBio, setSavingBio] = useState(false);
  const savingBioRef = useRef(false);
  const bioInputRef = useRef<HTMLTextAreaElement>(null);
  const existingProfile = isOwnProfile
    ? loadUserProfiles()[String(user.id || 'current')]
    : null;
  const usernameCooldownMs =
    USERNAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const lastUsernameChange = existingProfile?.lastUsernameChange;
  const usernameChangeLocked = Boolean(
    lastUsernameChange && Date.now() - lastUsernameChange < usernameCooldownMs
  );
  const usernameAvailableDate = lastUsernameChange
    ? new Date(lastUsernameChange + usernameCooldownMs).toLocaleDateString()
    : '';
  const usernameCooldownMessage = usernameAvailableDate
    ? `You can change your name again on ${usernameAvailableDate}.`
    : '';

  const saveIdentity = async (event: FormEvent) => {
    event.preventDefault();
    if (savingIdentityRef.current) return;
    const desired = sanitizeUsername(draftHandle);
    const handleChanged = desired !== user.handle;
    const userId = String(user.id || 'current');
    const profiles = loadUserProfiles();
    if (handleChanged && !validateUsername(desired)) {
      setIdentityError(
        'Names must be 3-20 characters: lowercase letters, numbers, or underscores.'
      );
      return;
    }
    if (
      handleChanged &&
      !isUsernameChangeAllowed(profiles[userId] || ({} as any), desired)
    ) {
      setIdentityError('You can only change your name once every 30 days.');
      return;
    }
    savingIdentityRef.current = true;
    setSavingIdentity(true);
    setIdentityError('');
    try {
      if (onProfileUpdated)
        await onProfileUpdated({
          ...(handleChanged ? { handle: desired } : {}),
          ...(selectedPreset ? { avatar: selectedPreset } : {}),
        });
      else if (selectedPreset && onSelectPreset)
        await onSelectPreset(selectedPreset);
      onCloseAvatar?.();
    } catch (error) {
      console.error('Failed to save profile identity:', error);
      setIdentityError(
        getUserFacingErrorMessage(
          error,
          'Your profile could not be saved. Please try again.'
        )
      );
    } finally {
      savingIdentityRef.current = false;
      setSavingIdentity(false);
    }
  };

  useEffect(() => {
    if (!isEditingBio || !bioInputRef.current) return;
    const input = bioInputRef.current;
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
  }, [isEditingBio]);

  const saveBio = async () => {
    if (!onProfileUpdated || savingBioRef.current) return;
    savingBioRef.current = true;
    setSavingBio(true);
    setBioError('');
    try {
      await onProfileUpdated({ bio: draftBio });
      setIsEditingBio(false);
    } catch (error) {
      console.error('Failed to save profile bio:', error);
      setBioError(
        getUserFacingErrorMessage(
          error,
          'Your note could not be saved. Please try again.'
        )
      );
    } finally {
      savingBioRef.current = false;
      setSavingBio(false);
    }
  };

  return (
    <>
      <ChefNote profileId={String(user.id || user.handle)}>
        <section className="ak-profile-sign-entry">
          <h3 className="ak-eyebrow">Sign</h3>
          <div className="ak-profile-sign ak-profile-art-frame ak-artwork-surface relative isolate">
            <img
              src={
                BIRTHSIGN_ARTWORK[
                  kitchenTheme(
                    normalizeKitchenIdentity(user.kitchenIdentity).theme
                  ).id
                ]
              }
              alt={
                kitchenTheme(
                  normalizeKitchenIdentity(user.kitchenIdentity).theme
                ).name
              }
              className="ak-birthsign-soft-edge pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
            {isOwnProfile && onEditBirthsign && (
              <button
                type="button"
                aria-label="Change sign"
                onClick={onEditBirthsign}
                className="ak-artwork-trigger absolute inset-0"
              />
            )}
          </div>
        </section>

        <section className="ak-chef-bio min-w-0 text-left">
          <h3 className="ak-eyebrow">About</h3>
          <div className="mt-3">
            <div className="relative">
              <p
                aria-hidden={isEditingBio && isOwnProfile ? true : undefined}
                className={`ak-bio-text ${isEditingBio && isOwnProfile ? 'invisible' : ''}`}
              >
                {(isEditingBio && isOwnProfile ? draftBio : user.bio) ||
                  (isOwnProfile ? 'Add a short bio.' : 'No bio added.')}
              </p>
              {isOwnProfile && !isEditingBio && (
                <button
                  type="button"
                  aria-label="edit bio"
                  title="Click to edit your note"
                  className="absolute inset-0 w-full cursor-text rounded-sm bg-transparent transition-colors hover:bg-[var(--theme-focus)]"
                  onClick={() => {
                    setDraftBio(user.bio || '');
                    setBioError('');
                    setIsEditingBio(true);
                  }}
                />
              )}
              {isEditingBio && isOwnProfile && (
                <textarea
                  ref={bioInputRef}
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  aria-label="bio"
                  maxLength={PROFILE_BIO_LIMIT}
                  disabled={savingBio}
                  placeholder="Add a short bio."
                  className="ak-bio-text absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent outline-none"
                />
              )}
            </div>
            {isEditingBio && isOwnProfile && (
              <>
                {bioError && (
                  <p
                    role="alert"
                    className="mt-3 text-sm text-[var(--theme-error)]"
                  >
                    {bioError}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--theme-border)] pt-3">
                  <span className="text-xs tabular-nums text-[var(--theme-text-muted)]">
                    {draftBio.length}/{PROFILE_BIO_LIMIT}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingBio}
                      onClick={() => {
                        setIsEditingBio(false);
                        setDraftBio(user.bio || '');
                      }}
                      className="ak-button-secondary rounded-xl px-4 py-2 text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveBio()}
                      disabled={savingBio || !onProfileUpdated}
                      style={{ backgroundColor: actionColor }}
                      className="ak-button-primary rounded-xl px-4 py-2 text-sm"
                    >
                      {savingBio ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--theme-text-muted)]">
            {user.joinDate && (
              <div className="inline-flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[var(--theme-text-muted)]" />
                <span>{formatJoinDate(user.joinDate)}</span>
              </div>
            )}
          </div>
        </section>
        {children}
      </ChefNote>
      {showAvatarModal && isOwnProfile && (
        <AccessibleDialog
          label="Who are you?"
          onClose={() => {
            if (!savingIdentityRef.current) onCloseAvatar?.();
          }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={saveIdentity}
            className="my-auto w-full max-w-3xl shrink-0 rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-4 shadow-cozy-lg"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Who are you?</h2>
              <button
                type="button"
                disabled={savingIdentity}
                onClick={() => onCloseAvatar?.()}
                aria-label="Close avatar picker"
                className="ak-button-ghost rounded-full p-2"
              >
                <X size={16} />
              </button>
            </div>

            <fieldset disabled={savingIdentity} className="mt-4 min-w-0">
              <PresetGrid
                onSelect={(file) => setSelectedPreset(file)}
                selected={selectedPreset}
              />
              <div className="mt-6 pt-5">
                <label className="grid gap-3 text-sm font-semibold">
                  Name
                  <input
                    aria-label="Name"
                    value={draftHandle}
                    onChange={(event) => {
                      setDraftHandle(event.target.value);
                      setIdentityError('');
                    }}
                    disabled={usernameChangeLocked || !onProfileUpdated}
                    maxLength={20}
                    autoComplete="username"
                    spellCheck={false}
                    aria-describedby="identity-name-help"
                    className="ak-identity-name"
                  />
                  <span
                    id="identity-name-help"
                    className="text-xs font-normal text-[var(--theme-text-muted)]"
                  >
                    {usernameChangeLocked
                      ? usernameCooldownMessage
                      : '3–20 letters, numbers, or underscores. You can change your name once every 30 days.'}
                  </span>
                </label>
              </div>

              {identityError && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {identityError}
                </p>
              )}
              <div className="mt-6 flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    onCloseAvatar?.();
                    setSelectedPreset(null);
                  }}
                  className="ak-button-secondary rounded-xl px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    savingIdentity ||
                    (!selectedPreset &&
                      sanitizeUsername(draftHandle) === user.handle)
                  }
                  style={{ backgroundColor: actionColor }}
                  className="ak-button-primary rounded-xl px-4 py-2 text-sm disabled:opacity-50"
                >
                  {savingIdentity ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </fieldset>
          </form>
        </AccessibleDialog>
      )}
    </>
  );
}

function formatJoinDate(iso?: string) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const opts: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'short',
    };
    return `Joined ${d.toLocaleDateString(undefined, opts)}`.replace(',', '');
  } catch {
    return iso;
  }
}
