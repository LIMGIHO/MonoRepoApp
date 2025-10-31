export interface DiaryEntryProps {
  id: string;
  userId: string;
  title?: string | null;
  content?: string | null;
  photoUri?: string | null;
  createdAt: string;
  location?: string | null;
}

export class DiaryEntry {
  readonly id: string;
  readonly userId: string;
  readonly title: string | null;
  readonly content: string | null;
  readonly photoUri: string | null;
  readonly createdAt: string;
  readonly location: string | null;

  constructor({ id, userId, title, content, photoUri, createdAt, location }: DiaryEntryProps) {
    this.id = id;
    this.userId = userId;
    this.title = title ?? null;
    this.content = content ?? null;
    this.photoUri = photoUri ?? null;
    this.createdAt = createdAt;
    this.location = location ?? null;
  }
}
