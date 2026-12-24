import type { MetadataRoute } from 'next';
import { LESSONS_CATALOG } from '@/data/lessonsData';
import { THEMATIC_DECKS } from '@/data/thematicDecks';
import { PROFESSIONAL_DECKS } from '@/data/professionalDecks';

const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://ulpana-hebrew.vercel.app').replace(/\/+$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/dialogues`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/terms`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
  ];

  for (const lesson of LESSONS_CATALOG) {
    entries.push({
      url: `${BASE_URL}/dialogues/${lesson.id}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    });
    entries.push({
      url: `${BASE_URL}/lesson/${lesson.id}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  for (const deck of [...THEMATIC_DECKS, ...PROFESSIONAL_DECKS]) {
    entries.push({
      url: `${BASE_URL}/decks/${deck.id}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.75,
    });
  }

  return entries;
}
