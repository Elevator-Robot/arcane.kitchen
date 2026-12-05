import { FlaskConical } from 'lucide-react';

export default function PreviewControls({
  member,
  admin,
  onAdminSwitch,
  onPreviewAuth,
  onSwitch,
}: {
  member: boolean;
  admin: boolean;
  onAdminSwitch: () => void;
  onPreviewAuth: () => void | Promise<void>;
  onSwitch: () => void;
}) {
  return (
    <div className="ak-preview-controls">
      <span>
        <FlaskConical size={13} aria-hidden="true" /> Local preview
        <span className="hidden sm:inline"> · sample data</span>
      </span>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
        <button type="button" onClick={() => void onPreviewAuth()}>
          Preview sign-in
        </button>
        <button type="button" onClick={onSwitch}>
          {member ? 'View as guest' : 'Explore as Rowan'}{' '}
          <span aria-hidden="true">↗</span>
        </button>
        <button type="button" onClick={onAdminSwitch} aria-pressed={admin}>
          {admin ? 'Exit admin' : 'Preview admin'}
        </button>
      </div>
    </div>
  );
}
