import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { newTestAccount } from './support/credentials';

const API_BASE_URL = (process.env.API_BASE_URL ?? 'http://localhost:8080/api').replace(/\/?$/, '/');

const TAGS = ['fantasy', 'sci-fi, classic', 'favourite'];

// 1x1 PNG, so that the seed book has a cover URL to lose
const COVER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOoqqoCAALgAW+MOG7dAAAAAElFTkSuQmCC',
  'base64',
);

type StoredBook = Record<string, unknown> & { id: string; title: string };

test.describe('Saving from the book detail page keeps unchanged fields', () => {
  const account = newTestAccount();
  let api: APIRequestContext;
  let headers: Record<string, string> = {};
  const created: string[] = [];

  test.beforeAll(async ({ playwright }) => {
    api = await playwright.request.newContext({ baseURL: API_BASE_URL });
    const reg = await api.post('auth/register', { data: account });
    expect(reg.ok()).toBeTruthy();
    headers = { Authorization: `Bearer ${(await reg.json()).accessToken}` };
  });

  test.afterAll(async () => {
    for (const id of created) await api.delete(`books/${id}`, { headers });
    await api.dispose();
  });

  async function readBook(id: string): Promise<StoredBook> {
    const res = await api.get(`books/${id}`, { headers });
    expect(res.ok()).toBeTruthy();
    return res.json();
  }

  async function createBook(form: FormData): Promise<StoredBook> {
    const res = await api.post('books', { headers, multipart: form });
    expect(res.ok()).toBeTruthy();
    const { id } = await res.json();
    created.push(id);
    return readBook(id);
  }

  async function createFullBook(): Promise<StoredBook> {
    const form = new FormData();
    const fields = {
      Title: `Seed ${Date.now()}`,
      Authors: 'Ada North',
      Publisher: 'Quiet Hills Press',
      PublicationDate: '2019-04-17',
      Isbn10: '0306406152',
      Isbn13: '9780306406157',
      Pages: '321',
      Description: 'A synthetic description.',
      Annotation: 'A synthetic note.',
      Status: '2',
      StartedReadingDate: '2024-03-05T14:30:15.123Z',
      FinishedReadingDate: '2024-04-20T21:45:50.456Z',
    };
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    for (const tag of TAGS) form.append('Tags', tag);
    form.append('ImageFile', new Blob([COVER], { type: 'image/png' }), 'cover.png');

    const book = await createBook(form);
    expect(book.tags).toEqual(TAGS);
    expect(book.startedReadingDate).toBeTruthy();
    expect(book.finishedReadingDate).toBeTruthy();
    expect(book.coverImageUrl).toBeTruthy();
    return book;
  }

  async function openDetail(page: Page, book: StoredBook) {
    await page.goto('/auth');
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password').fill(account.password);
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto(`/book/${book.id}`);
    await expect(page.getByRole('heading', { level: 1, name: book.title })).toBeVisible();
  }

  // The edit and save buttons hold only an icon, so the icon class is the one stable hook.
  function iconButton(page: Page, icon: string) {
    return page.getByRole('button').filter({ has: page.locator(`svg.lucide-${icon}`) });
  }

  async function editAndSave(page: Page, newTitle?: string) {
    await iconButton(page, 'square-pen').click();
    if (newTitle) await page.getByLabel('Title').fill(newTitle);
    await iconButton(page, 'save').click();
    await expect(page.getByText('Book updated successfully')).toBeVisible();
  }

  test('TC-01 [AC1, AC3] changing the title keeps tags, reading dates and other fields', async ({ page }) => {
    const before = await createFullBook();
    const newTitle = `${before.title} edited`;

    await openDetail(page, before);
    await editAndSave(page, newTitle);

    expect(await readBook(before.id)).toEqual({ ...before, title: newTitle });

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: newTitle })).toBeVisible();
    for (const tag of TAGS) await expect(page.getByText(tag, { exact: true })).toBeVisible();
    await expect(page.getByText('Started Reading', { exact: true })).toBeVisible();
    await expect(page.getByText('Finished Reading', { exact: true })).toBeVisible();
  });

  test('TC-02 [AC2] saving with no edits leaves every field unchanged', async ({ page }) => {
    const before = await createFullBook();

    await openDetail(page, before);
    await editAndSave(page);

    expect(await readBook(before.id)).toEqual(before);
  });

  test('TC-03 [AC2] a book with only a title saves and keeps tags and dates empty', async ({ page }) => {
    const form = new FormData();
    form.append('Title', `Bare ${Date.now()}`);
    const before = await createBook(form);

    await openDetail(page, before);
    await editAndSave(page);

    const after = await readBook(before.id);
    expect(after).toEqual(before);
    expect(after.tags ?? []).toEqual([]);
    expect(after.startedReadingDate ?? null).toBeNull();
    expect(after.finishedReadingDate ?? null).toBeNull();
  });
});
