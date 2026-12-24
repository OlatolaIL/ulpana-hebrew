import type { Metadata } from 'next';
import { THEMATIC_DECKS } from '@/data/thematicDecks';
import { PROFESSIONAL_DECKS } from '@/data/professionalDecks';

const ALL_DECKS = [...THEMATIC_DECKS, ...PROFESSIONAL_DECKS];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const deck = ALL_DECKS.find((d) => d.id === id);
  if (!deck) {
    return {
      title: 'Тематический словарь иврита • Ульпан Алеф',
      description: 'Карточки слов современного иврита с огласовками, озвучкой и слуховыми комплексами.',
    };
  }

  const title = `${deck.title} (${deck.words.length} слов на иврите) • Словарь Ульпан Алеф`;
  const description = `${deck.description}. ${deck.words.length} слов и фраз современного иврита с огласовками, русской транскрипцией и слуховой тренировкой.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      url: `/decks/${deck.id}`,
      siteName: 'Ульпан Алеф',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default function DeckSeoLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
