import { useRouter } from 'expo-router';

import { EntryType } from '@/database/types';

export interface CategoryLink {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
}

export function useOpenCategory(year: number, month: number) {
  const router = useRouter();

  return (type: EntryType, category: CategoryLink) =>
    router.push({
      pathname: '/(modal)/category-transactions',
      params: {
        categoryId: category.id,
        type,
        name: category.name,
        icon: category.icon ?? '',
        color: category.color ?? '',
        year,
        month,
      },
    });
}
