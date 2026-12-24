import type { Metadata } from 'next';
import { getLessonById } from '@/data/lessonsData';

interface Props {
  params: Promise<{ id: string }>;
  children: React.ReactNode;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const num = parseInt(id, 10);
  const lesson = !isNaN(num) && num >= 1 && num <= 100 ? getLessonById(num) : null;
  if (!lesson) {
    return {
      title: 'Урок иврита • Ульпан Алеф',
      description: 'Интерактивный курс живого современного иврита с AI-симулятором телефонных звонков.',
    };
  }

  const levelLabel = lesson.level === 'bet' ? 'Уровень Бет' : 'Уровень Алеф';
  const title = `Урок ${lesson.number}: ${lesson.titleRussian} (${levelLabel}) • Ульпан Алеф`;
  const description = `${lesson.description}. Практика живого иврита: словарь Pealim с огласовками, упражнения, диалог и AI-симулятор телефонного звонка.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      url: `/lesson/${lesson.number}`,
      siteName: 'Ульпан Алеф',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function LessonSeoLayout({ params, children }: Props) {
  const { id } = await params;
  const num = parseInt(id, 10);
  const lesson = !isNaN(num) && num >= 1 && num <= 100 ? getLessonById(num) : null;

  const jsonLd = lesson
    ? {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: `Урок ${lesson.number}: ${lesson.titleRussian}`,
        description: lesson.description,
        educationalLevel: lesson.level === 'bet' ? 'Bet (Intermediate)' : 'Alef (Beginner)',
        inLanguage: ['ru', 'he'],
        provider: {
          '@type': 'Organization',
          name: 'Ульпан Алеф',
          url: 'https://ulpana-hebrew.vercel.app',
        },
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {children}
    </>
  );
}
