import type { Metadata } from 'next';
import { getLessonById } from '@/data/lessonsData';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const num = parseInt(id, 10);
  const lesson = !isNaN(num) && num >= 1 && num <= 100 ? getLessonById(num) : null;
  if (!lesson) {
    return {
      title: 'Тренажёр урока иврита • Ульпан Алеф',
      description: 'Интерактивный тренажёр живой речи и телефонных звонков на иврите в Израиле.',
    };
  }

  const title = `Урок ${lesson.number}: ${lesson.titleRussian} • Тренажёр речи и звонков • Ульпан Алеф`;
  const description = `${lesson.description}. Отработайте живой диалог и телефонный разговор на иврите без паники.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      url: `/lessons/${lesson.number}`,
      siteName: 'Ульпан Алеф',
    },
  };
}

export default function LessonsIdLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
