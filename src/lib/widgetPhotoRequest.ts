export type WidgetPhotoRequest = { from?: unknown; kind?: unknown };
export type WidgetPhotoPerson = '우댕' | '꼼이';

const isPerson = (value: unknown): value is WidgetPhotoPerson => value === '우댕' || value === '꼼이';

export function validateWidgetPhotoBody(value: WidgetPhotoRequest): value is { from: WidgetPhotoPerson; kind: 'photo' } {
  return isPerson(value.from) && value.kind === 'photo';
}
