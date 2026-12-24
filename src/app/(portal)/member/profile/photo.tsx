import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import type { OwnProfile } from '@/modules/identity';
import { Card } from '@/ui/card';
import { Portrait } from '../directory/portrait';
import { addPhotoAction, removePhotoAction } from './actions';

const states: Record<string, string> = {
  pending: 'Your photo is being checked. Reload the page in a moment.',
  rejected: 'Your photo did not pass its check. Try another one.',
};

export function PhotoCard({ profile }: { profile: OwnProfile }) {
  const { photo, canEdit, memberId } = profile;
  return (
    <div id="photo" className="scroll-mt-4">
      <Card title="Your photo">
        <div className="grid gap-5">
          {photo?.status === 'clean' && (
            <Portrait id={memberId} name="you" version={photo.key} size="large" />
          )}
          {!photo && <p>You have no photo.</p>}
          {photo && states[photo.status] && <p>{states[photo.status]}</p>}
          {canEdit && (
            <UploadForm
              kind="headshot"
              attach={addPhotoAction}
              submit={photo ? 'Replace the photo' : 'Add the photo'}
              added="Added. It appears once it has been checked."
            />
          )}
          {canEdit && photo && (
            <ActionForm action={removePhotoAction} submit="Remove the photo" variant="secondary" />
          )}
        </div>
      </Card>
    </div>
  );
}
