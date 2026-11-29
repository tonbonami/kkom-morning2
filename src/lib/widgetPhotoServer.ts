import type { Firestore } from 'firebase-admin/firestore';
import type { WidgetPhotoPerson } from './widgetPhotoRequest';

export async function writeWidgetDoodle(
  firestore: Pick<Firestore, 'collection'>,
  to: WidgetPhotoPerson,
  from: WidgetPhotoPerson,
  doodle: string,
  atMs: number,
): Promise<void> {
  await firestore.collection('widgetPhoto').doc(to).set({ kind: 'doodle', doodle, from, atMs });
}
